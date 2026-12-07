import { createHash } from "node:crypto";
import type { BetterAuthPlugin } from "better-auth";
import { magicLink } from "better-auth/plugins";

export const SEND_MAGIC_LINK_PATH = "/sign-in/magic-link";
export const MAGIC_LINK_VERIFY_PATH = "/magic-link/verify";

/** Sign-in links are single use, short-lived, and only their hash is stored. */
export const MAGIC_LINK_EXPIRES_IN_SECONDS = 15 * 60;

/** The web page an emailed link opens. Signing in waits for a click, so link scanners spend nothing. */
export const MAGIC_LINK_PAGE = "/sign-in/link";

/** The verification row of a pending link, keyed the way the plugin stores a hashed token. */
export function magicLinkIdentifier(token: string): string {
  return `magic-link:${createHash("sha256").update(token).digest("base64url")}`;
}

export function magicLinkUrl(webOrigin: string, token: string): string {
  const url = new URL(MAGIC_LINK_PAGE, webOrigin);
  url.searchParams.set("token", token);
  return url.href;
}

/** The address an unused, unexpired link signs in to, or null. Reading it spends nothing. */
export async function pendingMagicLinkEmail(
  adapter: {
    findVerificationValue(identifier: string): Promise<{ value: string; expiresAt: Date } | null>;
  },
  token: unknown,
): Promise<string | null> {
  if (typeof token !== "string" || !token) return null;
  const pending = await adapter.findVerificationValue(magicLinkIdentifier(token));
  if (!pending || pending.expiresAt.getTime() <= Date.now()) return null;
  try {
    const record: unknown = JSON.parse(pending.value);
    return record &&
      typeof record === "object" &&
      "email" in record &&
      typeof record.email === "string"
      ? record.email.trim().toLowerCase()
      : null;
  } catch {
    return null;
  }
}

/**
 * Emailed sign-in links beside sign-in codes. The link opens the web app, which redeems the token
 * through `/magic-link/verify` without a callback, so the answer is JSON a second step can follow.
 */
export function magicLinkSignIn(
  webOrigin: string,
  send: (email: string, url: string, headers: Headers | undefined) => void,
): BetterAuthPlugin {
  return magicLink({
    expiresIn: MAGIC_LINK_EXPIRES_IN_SECONDS,
    storeToken: "hashed",
    sendMagicLink: async ({ email, token }, ctx) => {
      send(email, magicLinkUrl(webOrigin, token), ctx?.headers);
    },
  });
}
