import type { TransactionalEmailProvider } from "@ploomi/adapter-kit";
import { IDENTITY_CONFIRMATION_REQUIRED } from "@ploomi/contracts";
import type { PrismaClient } from "@ploomi/db";
import { organizationRequiresTwoFactor, recordSecurityEvent } from "@ploomi/db";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { twoFactor } from "better-auth/plugins";
import { sessionForAuthHook, twoFactorEnabled } from "./account-security.js";
import type { EmailLocaleOf } from "./email.js";
import { twoFactorChangedEmail } from "./email.js";
import { hasRecentIdentityConfirmation } from "./identity-confirmation.js";

/**
 * Sign-ins that ask an enrolled account for a code from its authenticator app: a password, or
 * proof of the mailbox. A passkey is already strong, and an identity provider runs its own checks.
 */
export const TWO_FACTOR_SIGN_IN_PATHS: ReadonlySet<string> = new Set([
  "/sign-in/email",
  "/sign-in/email-otp",
  "/magic-link/verify",
]);

/** "Trust this device" skips the code on this browser for this long. */
export const TRUST_DEVICE_SECONDS = 30 * 24 * 60 * 60;
export const BACKUP_CODE_COUNT = 10;

/** Settings changes a stolen session must not make on its own. */
const SETTINGS_PATHS: ReadonlySet<string> = new Set([
  "/two-factor/enable",
  "/two-factor/disable",
  "/two-factor/generate-backup-codes",
]);
/** Emailed and texted codes are not offered, and the secret is shown only while enrolling. */
const CLOSED_PATHS: ReadonlySet<string> = new Set([
  "/two-factor/send-otp",
  "/two-factor/verify-otp",
  "/two-factor/get-totp-uri",
]);

type SignInRequest = { path?: string; headers?: Headers };

type SignedInSession = {
  id: string;
  userId: string;
  createdAt: Date;
  ipAddress?: string | null;
  userAgent?: string | null;
};

/** A sign-in the second step still decides: the session it makes now may not stand. */
export async function secondFactorDecides(
  ctx:
    | {
        path?: string;
        context: { internalAdapter: { findUserById(id: string): Promise<object | null> } };
      }
    | null
    | undefined,
  userId: string,
): Promise<boolean> {
  if (!ctx || !TWO_FACTOR_SIGN_IN_PATHS.has(ctx.path ?? "")) return false;
  return twoFactorEnabled(await ctx.context.internalAdapter.findUserById(userId));
}

export interface TwoFactorOptions {
  prisma: Pick<PrismaClient, "member">;
  email: TransactionalEmailProvider | undefined;
  emailLocaleOf: EmailLocaleOf;
  onEmailError?: (error: unknown) => void;
  /** The sign-in effects held back while `secondFactorDecides`, run once the sign-in stands. */
  onSignedIn: (session: SignedInSession, ctx: SignInRequest) => Promise<void>;
}

/**
 * Authenticator apps with single-use backup codes. Better Auth asks for the code after a password
 * sign-in only; emailed codes and links prove no more than a password, so they ask too.
 */
export function twoFactorAuthentication(options: TwoFactorOptions): BetterAuthPlugin[] {
  const plugin = twoFactor({
    issuer: "Ploomi",
    allowPasswordless: true,
    trustDeviceMaxAge: TRUST_DEVICE_SECONDS,
    backupCodeOptions: { amount: BACKUP_CODE_COUNT, storeBackupCodes: "encrypted" },
  });
  const challenge: BetterAuthPlugin = {
    ...plugin,
    hooks: {
      after: plugin.hooks.after.map((hook) => ({
        ...hook,
        matcher: (ctx) => TWO_FACTOR_SIGN_IN_PATHS.has(ctx.path ?? ""),
      })),
    },
  };
  return [challenge, twoFactorGuards(options)];
}

/** Runs after the challenge above, so it sees whether the first step's session survived. */
function twoFactorGuards(options: TwoFactorOptions): BetterAuthPlugin {
  const announce = (user: { id: string; email: string }, enabled: boolean, headers?: Headers) => {
    if (!options.email) return;
    const email = options.email;
    void options
      .emailLocaleOf({ id: user.id }, headers)
      .then(async (locale) => email.send(await twoFactorChangedEmail(user.email, enabled, locale)))
      .catch((error) => options.onEmailError?.(error));
  };
  return {
    id: "two-factor-guards",
    init() {
      return {
        options: {
          databaseHooks: {
            user: {
              update: {
                // Only these two routes turn the flag, enrolling and turning it off.
                after: async (user, ctx) => {
                  const enabled = twoFactorEnabled(user);
                  const changed =
                    (ctx?.path === "/two-factor/verify-totp" && enabled) ||
                    (ctx?.path === "/two-factor/disable" && !enabled);
                  if (!changed) return;
                  await recordSecurityEvent({
                    type: enabled ? "auth.two_factor.enabled" : "auth.two_factor.disabled",
                    userId: user.id,
                    metadata: { via: ctx?.path ?? null },
                  });
                  announce(user, enabled, ctx?.headers);
                },
              },
            },
          },
        },
      };
    },
    hooks: {
      before: [
        {
          matcher: (ctx) => CLOSED_PATHS.has(ctx.path ?? ""),
          handler: createAuthMiddleware(async () => {
            throw new APIError("NOT_FOUND");
          }),
        },
        {
          matcher: (ctx) => SETTINGS_PATHS.has(ctx.path ?? ""),
          handler: createAuthMiddleware(async (ctx) => {
            const session = await sessionForAuthHook(ctx);
            if (!session) throw new APIError("UNAUTHORIZED");
            const adapter = ctx.context.internalAdapter;
            // The plugin asks a password account for its password; anyone else confirms it's them.
            if (
              !(await adapter.findCredentialAccount(session.user.id))?.password &&
              !(await hasRecentIdentityConfirmation(adapter, {
                sessionId: session.session.id,
                userId: session.user.id,
              }))
            )
              throw new APIError("FORBIDDEN", {
                code: IDENTITY_CONFIRMATION_REQUIRED,
                message: "Confirm it's you",
              });
            if (
              ctx.path === "/two-factor/disable" &&
              (await organizationRequiresTwoFactor(options.prisma, session.user.id))
            )
              throw new APIError("FORBIDDEN", {
                code: "TWO_FACTOR_REQUIRED_BY_ORGANIZATION",
                message: "Your organization requires two-factor authentication",
              });
          }),
        },
      ],
      after: [
        {
          matcher: (ctx) => TWO_FACTOR_SIGN_IN_PATHS.has(ctx.path ?? ""),
          handler: createAuthMiddleware(async (ctx) => {
            const created = ctx.context.newSession;
            if (created && twoFactorEnabled(created.user))
              await options.onSignedIn(created.session, ctx);
          }),
        },
        {
          matcher: (ctx) => ctx.path === "/two-factor/generate-backup-codes",
          handler: createAuthMiddleware(async (ctx) => {
            const userId = ctx.context.session?.user.id;
            if (!userId || ctx.context.returned instanceof APIError) return;
            await recordSecurityEvent({
              type: "auth.two_factor.backup_codes_regenerated",
              userId,
              metadata: { via: ctx.path },
            });
          }),
        },
      ],
    },
  };
}
