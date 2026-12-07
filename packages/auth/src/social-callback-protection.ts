import type { BetterAuthPlugin } from "better-auth";
import { getOAuthState } from "better-auth/api";
import { verifyProviderIdToken } from "better-auth/oauth2";

/** Providers that sign an ID token, so the callback also checks its nonce. */
const ID_TOKEN_PROVIDERS: ReadonlySet<string> = new Set(["google", "apple"]);
/** GitHub has no ID token; its callback is still claimed once before the code exchange. */
const CLAIMED_PROVIDERS: ReadonlySet<string> = new Set([...ID_TOKEN_PROVIDERS, "github"]);

const claimKey = (state: string) => `identity-callback-${state}`;

/** Guard the verified provider identity before Better Auth can create or link accounts. */
export function socialCallbackProtection(): BetterAuthPlugin {
  return {
    id: "social-callback-protection",
    init(ctx) {
      return {
        context: {
          socialProviders: ctx.socialProviders.map((provider) => {
            if (!CLAIMED_PROVIDERS.has(provider.id)) return provider;
            const idToken = ID_TOKEN_PROVIDERS.has(provider.id);
            // Match Better Auth's OAuth state lifetime, including ordinary sign-in.
            const claim = (state: string, value: string) =>
              ctx.internalAdapter.createVerificationValue({
                identifier: claimKey(state),
                value,
                expiresAt: new Date(Date.now() + 10 * 60_000),
              });
            return {
              ...provider,
              ...(idToken ? { requiresIdTokenNonce: true } : {}),
              createAuthorizationURL: async (data) => {
                const url = await provider.createAuthorizationURL(data);
                if (!idToken) {
                  await claim(data.state, provider.id);
                } else if (data.idTokenNonce) {
                  url.searchParams.set("nonce", data.idTokenNonce);
                  await claim(data.state, `${provider.id}:${data.idTokenNonce}`);
                }
                return url;
              },
              getUserInfo: async (tokens) => {
                if (
                  idToken &&
                  tokens.expectedIdTokenNonce &&
                  (!tokens.idToken ||
                    !(await verifyProviderIdToken(
                      provider,
                      tokens.idToken,
                      tokens.expectedIdTokenNonce,
                    )))
                )
                  return null;
                return provider.getUserInfo(tokens);
              },
              validateAuthorizationCode: async (data) => {
                const state = await getOAuthState();
                // Claim before exchange so parallel callbacks cannot both authorize a session.
                if (!state) return null;
                const marker = await ctx.internalAdapter.consumeVerificationValue(
                  claimKey(state.oauthState),
                );
                const expected = idToken ? `${provider.id}:${state.idTokenNonce}` : provider.id;
                if (
                  !marker ||
                  marker.expiresAt.getTime() <= Date.now() ||
                  marker.value !== expected
                )
                  return null;
                return provider.validateAuthorizationCode(data);
              },
            };
          }),
        },
      };
    },
  };
}
