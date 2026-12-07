import type { TransactionalEmailProvider } from "@ploomi/adapter-kit";
import type { Auth } from "@ploomi/auth";
import { publicSignInProviders } from "@ploomi/auth";
import type { AuthCapabilities } from "@ploomi/contracts";
import type { Hono } from "hono";
import type { AppEnv } from "../env.js";
import { nativePasskeys } from "../http/app-association.js";

/** `GET /api/auth/capabilities`: the sign-in options this deployment offers. */
export function mountAuthCapabilities(
  app: Hono,
  {
    env,
    auth,
    email,
  }: {
    env: AppEnv;
    auth: Auth;
    email: TransactionalEmailProvider | undefined;
  },
) {
  app.get("/api/auth/capabilities", (c) =>
    c.json({
      providers: publicSignInProviders(env.social),
      passwordReset: Boolean(email),
      resetUrl: email ? new URL("/reset-password", env.webOrigin).href : null,
      emailCode: auth.emailCodeSignIn,
      magicLink: auth.magicLinkSignIn,
      passkeyRpId: auth.passkeyRpId,
      nativePasskeys: nativePasskeys(env, auth.passkeyRpId),
      demoAccount: env.demoAccount ?? null,
    } satisfies AuthCapabilities),
  );
}
