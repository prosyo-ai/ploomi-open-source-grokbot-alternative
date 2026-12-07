import { z } from "zod";

export const signInProviderSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  presentation: z
    .object({
      variant: z.enum(["solid", "outline"]),
      mark: z
        .object({
          viewBox: z.string().max(64),
          paths: z
            .array(
              z.object({
                d: z.string().max(4096),
                /** Brand color; omitted paths follow the button's text color. */
                fill: z
                  .string()
                  .regex(/^#[0-9a-fA-F]{6}$/)
                  .optional(),
              }),
            )
            .max(8),
        })
        .optional(),
    })
    .optional(),
});
export type SignInProvider = z.infer<typeof signInProviderSchema>;

/** Readable by the sign-in page; set only after a sign-in succeeds. Holds a provider id or `email`. */
export const LAST_SIGN_IN_COOKIE = "ploomi_last_sign_in";

/** The chooser button a remembered sign-in method belongs to: a provider id, or `email`. */
export function lastSignInChoice(method: string | null | undefined): string | null {
  if (!method) return null;
  return method === "email" || method === "email-otp" || method === "magic-link" ? "email" : method;
}

export const authCapabilitiesSchema = z.object({
  /** Sign-in buttons; an empty list means this server configured none. */
  providers: z.array(signInProviderSchema).max(8),
  passwordReset: z.boolean(),
  resetUrl: z.string().url().nullable(),
  // Older servers omit this field; clients treat omission as unavailable.
  emailCode: z.boolean().optional(),
  /** Emailed sign-in links; older servers omit it, which means unavailable. */
  magicLink: z.boolean().optional(),
  /** WebAuthn relying party ID; null or omitted when this server does not offer passkeys. */
  passkeyRpId: z.string().min(1).nullable().optional(),
  /** Native apps this domain vouches for; omitted by older servers, which means none. */
  nativePasskeys: z.object({ ios: z.boolean(), android: z.boolean() }).optional(),
  /** A shared account whose login is public, offered on sign-in and sign-up; only throwaway demo servers set it. */
  demoAccount: z
    .object({ email: z.string().min(1), password: z.string().min(1) })
    .nullable()
    .optional(),
});
export type AuthCapabilities = z.infer<typeof authCapabilitiesSchema>;

export const accountSecuritySchema = z.object({
  hasPassword: z.boolean(),
  linkedProviderIds: z.array(z.string()).optional(),
  emailDeletion: z.boolean(),
  /** An authenticator app is set up; older servers omit it, which means not. */
  twoFactorEnabled: z.boolean().optional(),
  /** An organization the account belongs to requires two-factor authentication. */
  twoFactorRequired: z.boolean().optional(),
});
export type AccountSecurity = z.infer<typeof accountSecuritySchema>;

/** The RPC error code while an organization requires two-factor authentication the account lacks. */
export const TWO_FACTOR_REQUIRED = "TWO_FACTOR_REQUIRED";

/** Signed in, but an organization requires an authenticator app before anything else. */
export function twoFactorEnrollmentPending(security: AccountSecurity | null | undefined): boolean {
  return Boolean(security?.twoFactorRequired && !security.twoFactorEnabled);
}

/** What setting up an authenticator app answers: the app's `otpauth://` URI and backup codes. */
export const twoFactorSetupSchema = z.object({
  totpURI: z.string().startsWith("otpauth://"),
  backupCodes: z.array(z.string()),
});

export const backupCodesSchema = z.object({ backupCodes: z.array(z.string()) });

/** The key to type into an authenticator app that cannot scan the `otpauth://` URI. */
export function totpSetupKey(totpURI: string): string | null {
  // A plain match rather than URL, so web and mobile runtimes read a custom scheme alike.
  if (!totpURI.startsWith("otpauth://")) return null;
  const secret = /[?&]secret=([^&#]*)/.exec(totpURI)?.[1];
  return secret ? decodeURIComponent(secret) : null;
}

/**
 * The RPC error code for a sensitive action the session must confirm its
 * identity for first. Clients confirm, then retry the action once.
 */
export const IDENTITY_CONFIRMATION_REQUIRED = "IDENTITY_CONFIRMATION_REQUIRED";

export function isIdentityConfirmationRequired(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === IDENTITY_CONFIRMATION_REQUIRED
  );
}

/**
 * Runs an action that may need a recent identity confirmation. When the server asks for one,
 * `confirm` prompts; once confirmed, the action is retried a single time.
 * A dismissed prompt rethrows the server's error.
 */
export async function runWithIdentityConfirmation<T>(
  action: () => Promise<T>,
  confirm: () => Promise<boolean>,
): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (!isIdentityConfirmationRequired(error) || !(await confirm())) throw error;
  }
  return action();
}
