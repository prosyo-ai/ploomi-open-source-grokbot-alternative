import type { SignInProvider } from "@ploomi/contracts";
import type { AppleProfile, GithubProfile } from "better-auth/social-providers";
import { appleSigningKey } from "./apple-client-secret.js";
import { socialPresentation } from "./social-presentation.js";

interface AppleAccountLookup {
  account: {
    findFirst(args: {
      where: { providerId: "apple"; accountId: string };
      select: { user: { select: { email: true; emailVerified: true; name: true } } };
    }): Promise<{ user: { email: string; emailVerified: boolean; name: string } } | null>;
  };
}

export interface GoogleProviderConfig {
  id: "google";
  name: "Google";
  clientId: string;
  clientSecret: string;
}

export interface AppleProviderConfig {
  id: "apple";
  name: "Apple";
  /** Services ID. It is the OAuth client id and the subject of the client-secret JWT. */
  clientId: string;
  teamId: string;
  keyId: string;
  privateKey: string;
}

export interface GithubProviderConfig {
  id: "github";
  name: "GitHub";
  clientId: string;
  clientSecret: string;
}

export type BuiltinSocialProvider =
  | GoogleProviderConfig
  | AppleProviderConfig
  | GithubProviderConfig;

const BUILTIN_SOCIAL_IDS: ReadonlySet<string> = new Set(["google", "apple", "github"]);

/** The personal sign-in providers configured from the environment, as opposed to the deployment's SSO. */
export function isBuiltinSocialProvider(providerId: unknown): boolean {
  return typeof providerId === "string" && BUILTIN_SOCIAL_IDS.has(providerId);
}

/**
 * Google and Apple vouch only for mailboxes they host, so their sign-up needs that proof. GitHub
 * hosts none: its verified address starts a new account unverified, as a password sign-up does.
 */
export function providerHostsMailboxes(providerId: unknown): boolean {
  return providerId === "google" || providerId === "apple";
}

export interface SocialAuthConfig {
  providers: BuiltinSocialProvider[];
}

export interface SocialAuthFields {
  googleClientId?: string;
  googleClientSecret?: string;
  appleClientId?: string;
  appleTeamId?: string;
  appleKeyId?: string;
  applePrivateKey?: string;
  githubClientId?: string;
  githubClientSecret?: string;
}

export interface PublicSignInProvider {
  presentation?: SignInProvider["presentation"];
  id: string;
  name: string;
}

const GOOGLE_TOGETHER = "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured together";
const GITHUB_TOGETHER = "GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must be configured together";
const APPLE_TOGETHER =
  "APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID and an Apple private key must be configured together";

/** Enables each provider only when its credentials are complete. Anything partial refuses to start. */
export function socialAuthFromFields(fields: SocialAuthFields): SocialAuthConfig | undefined {
  const googleClientId = blank(fields.googleClientId);
  const googleClientSecret = blank(fields.googleClientSecret);
  if (Boolean(googleClientId) !== Boolean(googleClientSecret)) throw new Error(GOOGLE_TOGETHER);
  const appleClientId = blank(fields.appleClientId);
  const teamId = blank(fields.appleTeamId);
  const keyId = blank(fields.appleKeyId);
  const privateKey = blank(fields.applePrivateKey);
  const appleParts = [appleClientId, teamId, keyId, privateKey];
  if (appleParts.some(Boolean) && !appleParts.every(Boolean)) throw new Error(APPLE_TOGETHER);
  const githubClientId = blank(fields.githubClientId);
  const githubClientSecret = blank(fields.githubClientSecret);
  if (Boolean(githubClientId) !== Boolean(githubClientSecret)) throw new Error(GITHUB_TOGETHER);
  for (const [label, value] of [
    ["GOOGLE_CLIENT_ID", googleClientId],
    ["GITHUB_CLIENT_ID", githubClientId],
    ["APPLE_CLIENT_ID", appleClientId],
    ["APPLE_TEAM_ID", teamId],
    ["APPLE_KEY_ID", keyId],
  ] as const) {
    if (value && /\s/.test(value)) throw new Error(`${label} must not contain spaces`);
  }
  if (privateKey) appleSigningKey(privateKey);

  const providers: BuiltinSocialProvider[] = [];
  if (googleClientId && googleClientSecret) {
    providers.push({
      id: "google",
      name: "Google",
      clientId: googleClientId,
      clientSecret: googleClientSecret,
    });
  }
  if (appleClientId && teamId && keyId && privateKey) {
    providers.push({
      id: "apple",
      name: "Apple",
      clientId: appleClientId,
      teamId,
      keyId,
      privateKey,
    });
  }
  if (githubClientId && githubClientSecret) {
    providers.push({
      id: "github",
      name: "GitHub",
      clientId: githubClientId,
      clientSecret: githubClientSecret,
    });
  }
  return providers.length ? { providers } : undefined;
}

/**
 * What the public capabilities endpoint may say. Names only: secrets stay on the server.
 */
export function publicSignInProviders(
  social: SocialAuthConfig | undefined,
): PublicSignInProvider[] {
  const providers: PublicSignInProvider[] = [];
  for (const provider of social?.providers ?? []) {
    providers.push({
      id: provider.id,
      name: provider.name,
      presentation: socialPresentation(provider.id),
    });
  }
  return providers;
}

const AUTHORIZE: Record<string, { origin: string; pathname: string }> = {
  google: { origin: "https://accounts.google.com", pathname: "/o/oauth2/v2/auth" },
  apple: { origin: "https://appleid.apple.com", pathname: "/auth/authorize" },
  github: { origin: "https://github.com", pathname: "/login/oauth/authorize" },
};

/** The mobile authorization proxy may open only these endpoints, and only for enabled providers. */
export function isBuiltinAuthorizationURL(providerId: string, value: string): boolean {
  const expected = AUTHORIZE[providerId];
  if (!expected) return false;
  const url = URL.parse(value);
  return url?.origin === expected.origin && url.pathname === expected.pathname;
}

/** Only Apple's form POST callback needs the provider origin. OAuth state checks still apply. */
export function socialTrustedOrigins(
  social: SocialAuthConfig | undefined,
  request?: Request,
): string[] {
  return social?.providers.some((provider) => provider.id === "apple") &&
    request?.method === "POST" &&
    new URL(request.url).pathname === "/api/auth/callback/apple"
    ? ["https://appleid.apple.com"]
    : [];
}

/** Google is authoritative for Gmail and verified Workspace addresses, not third-party mailboxes. */
export function googleEmailVerified(profile: {
  email?: string;
  email_verified?: boolean;
  hd?: string;
}): boolean {
  return (
    profile.email_verified === true &&
    (["gmail.com", "googlemail.com"].includes(profile.email?.split("@")[1]?.toLowerCase() ?? "") ||
      (typeof profile.hd === "string" &&
        profile.hd.length > 0 &&
        profile.email?.split("@")[1]?.toLowerCase() === profile.hd.toLowerCase()))
  );
}

interface GithubEmail {
  email?: unknown;
  primary?: unknown;
  verified?: unknown;
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/**
 * GitHub's user and primary address. A private address is only in `/user/emails`; an address GitHub
 * has not verified is never used. GitHub verified it once but does not host it, so it counts as
 * proven only when a signed-in account links GitHub on purpose.
 */
export async function githubUserInfo(
  token: { accessToken?: string },
  authenticatedLink: boolean,
  fetcher: Fetch = fetch,
) {
  if (!token.accessToken) return null;
  const headers = {
    authorization: `Bearer ${token.accessToken}`,
    accept: "application/vnd.github+json",
    "user-agent": "Ploomi",
  };
  const [profileResponse, emailsResponse] = await Promise.all([
    fetcher("https://api.github.com/user", { headers }),
    fetcher("https://api.github.com/user/emails", { headers }),
  ]);
  if (!profileResponse.ok || !emailsResponse.ok) return null;
  const body: unknown = await profileResponse.json();
  if (!body || typeof body !== "object" || !("id" in body) || !body.id) return null;
  const profile = body as GithubProfile;
  const emails: unknown = await emailsResponse.json();
  const primary = Array.isArray(emails)
    ? (emails as GithubEmail[]).find((entry) => entry.primary === true && entry.verified === true)
    : undefined;
  const email = typeof primary?.email === "string" ? primary.email : undefined;
  const name = profile.name || profile.login || "";
  return {
    user: {
      name,
      email,
      image: profile.avatar_url,
      emailVerified: Boolean(email) && authenticatedLink,
    },
    data: { ...profile, email: email ?? null },
  };
}

export function requestProviderId(ctx: {
  path?: string;
  params?: Record<string, unknown>;
  body?: { provider?: unknown };
}): string | undefined {
  if (ctx.path === "/callback/:id" && typeof ctx.params?.id === "string") return ctx.params.id;
  if (
    (ctx.path === "/sign-in/social" || ctx.path === "/link-social") &&
    typeof ctx.body?.provider === "string"
  ) {
    return ctx.body.provider;
  }
  return undefined;
}

interface AppleIdentityToken {
  idToken?: string;
  user?: { name?: { firstName?: string; lastName?: string }; email?: string };
}

/**
 * Apple includes the email on the first authorization and often omits it later.
 * A returning account keeps the address already stored for that subject.
 */
export async function appleUserInfo(
  prisma: AppleAccountLookup,
  token: AppleIdentityToken,
  authenticatedLink = false,
) {
  if (!token.idToken) return null;
  const profile = jwtPayload(token.idToken);
  const subject = profile?.sub;
  if (!profile || typeof subject !== "string" || !subject.trim()) return null;
  const claimEmail = typeof profile.email === "string" ? profile.email.trim() : undefined;
  let email = claimEmail || undefined;
  const verifiedClaim = profile.email_verified === true || profile.email_verified === "true";
  // Historical verification of an external mailbox does not establish current ownership.
  const domain = claimEmail?.split("@")[1]?.toLowerCase();
  const managedMailbox =
    domain !== undefined &&
    ["icloud.com", "me.com", "mac.com", "privaterelay.appleid.com", "private.icloud.com"].includes(
      domain,
    );
  let emailVerified = verifiedClaim && (managedMailbox || authenticatedLink);
  let storedName = "";
  if (!email) {
    const account = await prisma.account.findFirst({
      where: { providerId: "apple", accountId: subject },
      select: { user: { select: { email: true, emailVerified: true, name: true } } },
    });
    if (account?.user.email) {
      email = account.user.email;
      emailVerified = account.user.emailVerified;
      storedName = account.user.name;
    }
  }
  const given = token.user?.name?.firstName?.trim() ?? "";
  const family = token.user?.name?.lastName?.trim() ?? "";
  const provided = `${given} ${family}`.trim();
  const profileName = typeof profile.name === "string" ? profile.name.trim() : "";
  return {
    user: { name: provided || profileName || storedName, email, emailVerified },
    // The decoded token is the provider profile. Cast keeps fields the library's
    // profile type requires even when Apple omits them on a later sign-in.
    data: {
      ...profile,
      sub: subject,
      email,
      name: provided || profileName || storedName,
      email_verified: emailVerified,
    } as AppleProfile,
  };
}

function jwtPayload(token: string): Record<string, unknown> | undefined {
  try {
    const part = token.split(".")[1];
    if (!part) return undefined;
    const parsed: unknown = JSON.parse(Buffer.from(part, "base64url").toString());
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

function blank(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed || undefined;
}
