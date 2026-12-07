import { Trans, useLingui } from "@lingui/react/macro";
import type { AccountSecurity, SignInProvider } from "@ploomi/contracts";
import { Button, Input, Label } from "@ploomi/ui-web";
import { Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchAccountSecurity, requestAccountDeletionCode } from "../../lib/auth/account-security";
import { authClient } from "../../lib/auth/auth";
import { forgetSignedIn } from "../../lib/auth/returning-user";
import { runSsoFlow } from "../../lib/auth/sso-flow";
import { clearComposerDrafts } from "../../lib/composer/composer-draft";
import { useSave } from "../../lib/query/query";
import { authErrorText } from "../../lib/query/user-error";
import { SettingsRow } from "../settings/SettingsRows";

export function AccountAccess({
  onSecurity,
}: {
  onSecurity?: (security: AccountSecurity) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <SettingsRow
      label={<Trans>Delete account</Trans>}
      control={
        <Button
          variant="destructive-secondary"
          size="sm"
          data-testid="delete-account"
          onClick={() => setOpen((value) => !value)}
        >
          <Trash2 data-icon="inline-start" />
          <Trans>Delete</Trans>
        </Button>
      }
    >
      <DeleteAccountForm open={open} onSecurity={onSecurity} />
    </SettingsRow>
  );
}

/**
 * Confirms it's the account owner, then deletes the account. Security is looked up while closed
 * too, so settings can report it.
 */
export function DeleteAccountForm({
  open,
  onSecurity,
}: {
  open: boolean;
  onSecurity?: (security: AccountSecurity) => void;
}) {
  const { t } = useLingui();
  const [security, setSecurity] = useState<AccountSecurity | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const step = useSave({ save: (run: () => Promise<unknown>) => run() });
  const pending = step.pending;
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void fetchAccountSecurity()
      .then((value) => {
        if (active) {
          setSecurity(value);
          onSecurity?.(value);
        }
      })
      .catch(() => {
        if (active) setError(t`Could not continue`);
      });
    return () => {
      active = false;
    };
  }, [attempt, onSecurity]);
  function action(run: () => Promise<unknown>) {
    setError(null);
    step.run(run);
  }
  const shownError = step.error?.message ?? error;
  return (
    <>
      {open ? (
        <div className="mt-3 space-y-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3">
          <div className="flex gap-2.5 text-body">
            <TriangleAlert
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-destructive"
              strokeWidth={1.75}
            />
            <p>
              <Trans>This permanently deletes your account and data.</Trans>
            </p>
          </div>
          {!security ? (
            <Button variant="outline" onClick={() => setAttempt((value) => value + 1)}>
              <Trans>Retry</Trans>
            </Button>
          ) : security.hasPassword ? (
            <div className="space-y-2">
              <Label htmlFor="delete-password">
                <Trans>Current password</Trans>
              </Label>
              <Input
                id="delete-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
          ) : (
            <>
              {security.emailDeletion ? (
                <Button
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    action(async () => {
                      await requestAccountDeletionCode();
                      setSent(true);
                    })
                  }
                >
                  <Trans>Send deletion code</Trans>
                </Button>
              ) : null}
              {sent ? (
                <div className="space-y-2">
                  <Label htmlFor="deletion-code">
                    <Trans>Deletion code</Trans>
                  </Label>
                  <Input
                    id="deletion-code"
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                  />
                </div>
              ) : null}
            </>
          )}
          <Button
            variant="destructive"
            disabled={
              pending ||
              !security ||
              (security.hasPassword && !password) ||
              (!security.hasPassword && !code.trim())
            }
            onClick={() =>
              action(async () => {
                const current = await fetchAccountSecurity();
                setSecurity(current);
                onSecurity?.(current);
                if (current.hasPassword ? !password : !code.trim()) return;
                const result = await authClient.deleteUser(
                  current.hasPassword ? { password } : { token: code.trim() },
                );
                if (result.error)
                  throw new Error(authErrorText(result.error, t`Could not continue`));
                clearComposerDrafts();
                forgetSignedIn();
                window.location.assign("/sign-in");
              })
            }
          >
            <Trans>Delete account</Trans>
          </Button>
        </div>
      ) : null}
      {shownError ? (
        <p role="alert" className="mt-2 text-body-sm text-destructive">
          {shownError}
        </p>
      ) : null}
    </>
  );
}

/** Links a sign-in provider to an account that signed up another way. */
export function LinkProviderRow({
  provider,
  onSecurity,
}: {
  provider: SignInProvider;
  onSecurity?: (security: AccountSecurity) => void;
}) {
  const { t } = useLingui();
  const [error, setError] = useState<string | null>(() => {
    const code = linkRedirectError(provider.id);
    return code ? authErrorText({ code }, t`Could not continue`) : null;
  });
  async function link() {
    setError(null);
    const returnTo = linkReturnURL();
    const failed = linkReturnURL(provider.id);
    try {
      const result = await runSsoFlow(
        (disableRedirect, callbackURL) =>
          authClient.linkSocial({
            disableRedirect,
            provider: provider.id,
            callbackURL: callbackURL(returnTo),
            errorCallbackURL: callbackURL(failed),
          }),
        [returnTo, failed],
      );
      if (result.error) setError(authErrorText(result.error, t`Could not continue`));
      else if (onSecurity) onSecurity(await fetchAccountSecurity());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t`Could not continue`);
    }
  }
  return (
    <SettingsRow
      label={provider.name}
      control={
        <Button variant="secondary" size="sm" onClick={() => void link()}>
          <Trans>Link {provider.name}</Trans>
        </Button>
      }
    >
      {error ? (
        <p role="alert" className="mt-2 text-body-sm text-destructive">
          {error}
        </p>
      ) : null}
    </SettingsRow>
  );
}

const LINK_RETURN = "link-provider";

/** This page without an earlier redirect's result; a failed link's return names its provider. */
function linkReturnURL(failedProviderId?: string): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("error");
  url.searchParams.delete(LINK_RETURN);
  if (failedProviderId) url.searchParams.set(LINK_RETURN, failedProviderId);
  return url.href;
}

/** The error a provider's link redirect came back with, for the row that started it. */
function linkRedirectError(providerId: string): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get(LINK_RETURN) === providerId ? params.get("error") : null;
}
