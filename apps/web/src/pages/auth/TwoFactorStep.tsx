import { Trans, useLingui } from "@lingui/react/macro";
import {
  Button,
  Checkbox,
  Field,
  FieldLabel,
  Input,
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@ploomi/ui-web";
import { useId, useState } from "react";
import { authClient } from "../../lib/auth/auth";
import { useSave } from "../../lib/query/query";
import { authErrorText } from "../../lib/query/user-error";
import { AuthFrame, submitClass } from "./Auth";

const CODE_LENGTH = 6;

/** The second sign-in step for an account with an authenticator app: its code, or a backup code. */
export function TwoFactorStep({
  onSignedIn,
  onBack,
}: {
  onSignedIn: () => void;
  onBack: () => void;
}) {
  const { t } = useLingui();
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(false);
  const trustId = useId();
  const verify = useSave({
    save: async (entered: string) => {
      const input = { code: entered, trustDevice };
      const result = await (backup
        ? authClient.twoFactor.verifyBackupCode(input)
        : authClient.twoFactor.verifyTotp(input)
      ).catch(() => {
        throw new Error(t`Could not reach the server`);
      });
      if (result.error) throw new Error(authErrorText(result.error, t`Could not continue`));
    },
    onSaved: onSignedIn,
    onFailed: () => setCode(""),
    closesScreen: true,
  });
  const ready = backup ? code.trim().length > 0 : code.length === CODE_LENGTH;
  return (
    <AuthFrame
      title={<Trans>Two-factor authentication</Trans>}
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) verify.run(code.trim());
      }}
    >
      <div className="flex w-full flex-col items-center gap-4">
        {backup ? (
          <Field className="w-full">
            <FieldLabel htmlFor="backup-code">
              <Trans>Backup code</Trans>
            </FieldLabel>
            <Input
              id="backup-code"
              autoComplete="off"
              autoFocus
              size="xl"
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </Field>
        ) : (
          <InputOTP
            aria-label={t({ message: "Code", context: "authenticator app" })}
            maxLength={CODE_LENGTH}
            pattern={"^\\d+$"}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            value={code}
            onChange={setCode}
            onComplete={(value: string) => verify.run(value)}
          >
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <InputOTPSlot
                  key={index}
                  index={index}
                  className="size-12 text-heading3 first:rounded-l-xl last:rounded-r-xl"
                />
              ))}
            </InputOTPGroup>
          </InputOTP>
        )}
        <Field orientation="horizontal" className="w-full items-center gap-3">
          <Checkbox
            id={trustId}
            checked={trustDevice}
            onCheckedChange={(checked) => setTrustDevice(checked === true)}
          />
          <FieldLabel htmlFor={trustId}>
            <Trans>Trust this device for 30 days</Trans>
          </FieldLabel>
        </Field>
      </div>
      {verify.error ? (
        <p role="alert" className="mt-3 w-full text-body text-destructive">
          {verify.error.message}
        </p>
      ) : null}
      <Button type="submit" size="xl" disabled={verify.pending || !ready} className={submitClass}>
        {verify.pending ? <Trans>Working…</Trans> : <Trans>Continue</Trans>}
      </Button>
      <Button
        type="button"
        variant="link"
        size="sm"
        className="mt-3 text-muted-foreground"
        disabled={verify.pending}
        onClick={() => {
          setBackup((value) => !value);
          setCode("");
          verify.reset();
        }}
      >
        {backup ? <Trans>Use your authenticator app</Trans> : <Trans>Use a backup code</Trans>}
      </Button>
      <Button
        type="button"
        variant="link"
        size="sm"
        className="text-muted-foreground"
        disabled={verify.pending}
        onClick={onBack}
      >
        <Trans>Back</Trans>
      </Button>
    </AuthFrame>
  );
}
