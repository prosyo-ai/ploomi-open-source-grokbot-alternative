import { twoFactorEnrollmentPending } from "@ploomi/contracts";
import { bestEffort } from "@ploomi/logging/best-effort";
import type { ReactNode } from "react";
import { Suspense, useEffect, useState } from "react";
import { fetchAccountSecurity } from "../../lib/auth/account-security";
import { lazyComponent } from "../../lib/platform/preload-recovery";

const TwoFactorRequiredPage = lazyComponent(() =>
  import("./TwoFactorSettings").then((module) => module.TwoFactorRequiredPage),
);

/**
 * Holds the app back while an organization requires an authenticator app this account lacks; the
 * server refuses its requests until then. An account that has one is never asked.
 */
export function TwoFactorGate({ enrolled, children }: { enrolled: boolean; children: ReactNode }) {
  const [required, setRequired] = useState<{ hasPassword: boolean } | null>(null);
  useEffect(() => {
    if (enrolled) return;
    let active = true;
    void bestEffort(
      "two-factor requirement",
      fetchAccountSecurity().then((security) => {
        if (active && twoFactorEnrollmentPending(security))
          setRequired({ hasPassword: security.hasPassword });
      }),
    );
    return () => {
      active = false;
    };
  }, [enrolled]);
  // Stays until the backup codes are put away, even once the session reports the app.
  if (!required) return children;
  return (
    <Suspense fallback={null}>
      <TwoFactorRequiredPage hasPassword={required.hasPassword} onDone={() => setRequired(null)} />
    </Suspense>
  );
}
