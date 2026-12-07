import { passkeyClient } from "@better-auth/passkey/client";
import type { OrganizationClientOptions } from "better-auth/client/plugins";
import {
  emailOTPClient,
  magicLinkClient,
  organizationClient,
  twoFactorClient,
} from "better-auth/client/plugins";
import type { ReactAuthClient } from "better-auth/react";
import { createAuthClient } from "better-auth/react";

export const authClient: ReactAuthClient<{
  // An uninstantiated generic resolves to `any`, which would erase every plugin's actions.
  plugins: [
    ReturnType<typeof organizationClient<OrganizationClientOptions>>,
    ReturnType<typeof emailOTPClient>,
    ReturnType<typeof passkeyClient>,
    ReturnType<typeof magicLinkClient>,
    ReturnType<typeof twoFactorClient>,
  ];
}> = createAuthClient({
  plugins: [
    organizationClient(),
    emailOTPClient(),
    passkeyClient(),
    magicLinkClient(),
    twoFactorClient(),
  ],
});
