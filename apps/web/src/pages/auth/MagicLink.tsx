import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@ploomi/ui-web";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { authClient } from "../../lib/auth/auth";
import { useSave } from "../../lib/query/query";
import { clearSpaceSelection } from "../../lib/query/rpc";
import { authErrorText } from "../../lib/query/user-error";
import { AuthFrame, asksSecondFactor, submitClass } from "./Auth";
import { TwoFactorStep } from "./TwoFactorStep";

/**
 * Where an emailed sign-in link lands. The link is spent only when the person continues, so a
 * mail scanner that opens it signs nobody in. The routes leave once the session arrives.
 */
export function MagicLinkPage() {
  const { t } = useLingui();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token");
  const [secondStep, setSecondStep] = useState(false);
  const signedIn = () => {
    clearSpaceSelection();
    authClient.$store.notify("$sessionSignal");
  };
  const follow = useSave({
    save: async (link: string) => {
      const result = await authClient.magicLink.verify({ query: { token: link } }).catch(() => {
        throw new Error(t`Could not reach the server`);
      });
      if (result.error || !result.data)
        throw new Error(authErrorText(result.error, t`This link is invalid or has expired`));
      return result.data;
    },
    onSaved: (data) => {
      if (asksSecondFactor(data)) setSecondStep(true);
      else signedIn();
    },
    closesScreen: true,
  });
  if (secondStep)
    return <TwoFactorStep onSignedIn={signedIn} onBack={() => navigate("/sign-in")} />;
  const error = token ? follow.error?.message : t`This link is invalid or has expired`;
  return (
    <AuthFrame
      title={<Trans>Sign in to Ploomi</Trans>}
      onSubmit={(event) => {
        event.preventDefault();
        if (token) follow.run(token);
      }}
    >
      {error ? (
        <p role="alert" className="w-full text-center text-body text-destructive">
          {error}
        </p>
      ) : (
        <Button type="submit" size="xl" disabled={follow.pending} className={submitClass}>
          {follow.pending ? <Trans>Working…</Trans> : <Trans>Continue</Trans>}
        </Button>
      )}
      <Link to="/sign-in" className="mt-6 font-medium text-foreground">
        <Trans>Back to sign in</Trans>
      </Link>
    </AuthFrame>
  );
}
