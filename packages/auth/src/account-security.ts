import { randomBytes } from "node:crypto";
import type { TransactionalEmailProvider } from "@ploomi/adapter-kit";
import type { BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  getSessionFromCtx,
  sessionMiddleware,
} from "better-auth/api";
import { bearer } from "better-auth/plugins";
import type { EmailLocaleOf } from "./email.js";
import { accountDeletionEmail } from "./email.js";

/** Set by the two-factor plugin once an authenticator app is verified. */
export function twoFactorEnabled(user: object | null | undefined): boolean {
  return Boolean(user && "twoFactorEnabled" in user && user.twoFactorEnabled === true);
}

export function accountSecurity(
  email: TransactionalEmailProvider | undefined,
  emailLocaleOf: EmailLocaleOf,
  twoFactorRequired: (userId: string) => Promise<boolean> = async () => false,
): BetterAuthPlugin {
  return {
    id: "account-security",
    endpoints: {
      accountSecurity: createAuthEndpoint(
        "/account-security",
        { method: "GET", use: [sessionMiddleware] },
        async (ctx) => {
          const credential = await ctx.context.internalAdapter.findCredentialAccount(
            ctx.context.session.user.id,
          );
          const accounts = await ctx.context.internalAdapter.findAccounts(
            ctx.context.session.user.id,
          );
          const [stored, required] = await Promise.all([
            ctx.context.internalAdapter.findUserById(ctx.context.session.user.id),
            twoFactorRequired(ctx.context.session.user.id),
          ]);
          return ctx.json({
            linkedProviderIds: [...new Set(accounts.map((account) => account.providerId))],
            hasPassword: Boolean(credential?.password),
            emailDeletion: Boolean(email),
            twoFactorEnabled: twoFactorEnabled(stored),
            twoFactorRequired: required,
          });
        },
      ),
      requestAccountDeletion: createAuthEndpoint(
        "/request-account-deletion",
        { method: "POST", use: [sessionMiddleware] },
        async (ctx) => {
          const user = ctx.context.session.user;
          if (
            !email ||
            (await ctx.context.internalAdapter.findCredentialAccount(user.id))?.password
          ) {
            throw new APIError("BAD_REQUEST", {
              message: "Email deletion is not available",
              code: "EMAIL_DELETION_UNAVAILABLE",
            });
          }
          const token = randomBytes(16).toString("hex");
          await ctx.context.internalAdapter.createVerificationValue({
            identifier: `delete-account-${token}`,
            value: user.id,
            expiresAt: new Date(Date.now() + 10 * 60_000),
          });
          const locale = await emailLocaleOf({ id: user.id }, ctx.headers);
          await email.send(await accountDeletionEmail(user.email, token, locale));
          return ctx.json({ success: true });
        },
      ),
    },
    hooks: {
      before: [
        {
          matcher: (ctx) => ctx.path === "/delete-user" || ctx.path === "/delete-user/callback",
          handler: createAuthMiddleware(async (ctx) => {
            // Deletion codes are submitted through the CSRF-protected POST endpoint.
            // Never delete an account through a navigable GET callback.
            if (ctx.path === "/delete-user/callback") throw new APIError("FORBIDDEN");
            const session = await sessionForAuthHook(ctx);
            if (!session) throw new APIError("UNAUTHORIZED");
            const credential = await ctx.context.internalAdapter.findCredentialAccount(
              session.user.id,
            );
            if (credential?.password) {
              if (!ctx.body?.password) {
                throw new APIError("BAD_REQUEST", {
                  message: "Invalid password",
                  code: "INVALID_PASSWORD",
                });
              }
              return;
            }
            // Better Auth consumes and validates email deletion tokens against this user.
            if (ctx.body?.token) return;
            throw new APIError("FORBIDDEN", {
              code: "REAUTHENTICATION_REQUIRED",
              message: "Use an email code to delete your account",
            });
          }),
        },
      ],
    },
  };
}

/**
 * Session rows hold the raw token, so a raw bearer could be replayed from a database
 * copy. A bearer must carry the signature the session cookie has.
 */
export const signedBearer = bearer({ requireSignature: true });

/** Hook results are applied after all before hooks, so native bearer conversion is explicit here. */
export async function sessionForAuthHook(ctx: Parameters<typeof getSessionFromCtx>[0]) {
  const converted = await signedBearer.hooks.before[0]!.handler({ ...ctx, returnHeaders: false });
  return getSessionFromCtx(
    { ...ctx, headers: converted?.context.headers ?? ctx.headers },
    { disableCookieCache: true },
  );
}
