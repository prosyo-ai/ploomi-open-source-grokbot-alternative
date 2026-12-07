import { Trans, useLingui } from "@lingui/react/macro";
import type { AccountSecurity } from "@ploomi/contracts";
import { totpSetupKey, twoFactorSetupSchema } from "@ploomi/contracts";
import {
  Button,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@ploomi/ui-web";
import { Check, Copy } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { toQR } from "toqr";
import { authClient } from "../../lib/auth/auth";
import { useSignOut } from "../../lib/auth/sign-out";
import { useCopyText } from "../../lib/copy-text";
import { useSave } from "../../lib/query/query";
import { authErrorText } from "../../lib/query/user-error";
import { SettingsRow } from "../settings/SettingsRows";
import { useIdentityConfirmation } from "./ConfirmIdentityDialog";

const CODE_LENGTH = 6;

type Result<T> = { data: T | null; error: unknown };

/**
 * A password account proves it with its password. The client types always ask for one, but this
 * server takes none from an account without a password, which confirms it's them instead.
 */
const proofOf = (hasPassword: boolean, password: string) =>
  (hasPassword ? { password } : {}) as { password: string };

/**
 * Runs an auth request that changes two-factor settings. A password account sends its password;
 * any other confirms it's them when the server asks, then the request runs once more.
 */
function useTwoFactorRequest() {
  const { t } = useLingui();
  const { withIdentityConfirmation, identityDialog } = useIdentityConfirmation();
  const send = <T,>(request: () => Promise<Result<T>>) =>
    withIdentityConfirmation(async () => {
      const result = await request().catch(() => {
        throw new Error(t`Could not reach the server`);
      });
      if (result.error) throw result.error;
      return result.data as T;
    }).catch((error: unknown) => {
      throw error instanceof Error ? error : new Error(authErrorText(error, t`Could not continue`));
    });
  return { send, identityDialog };
}

/** Sets up an authenticator app: the account's proof, the app's key, its first code, then backup codes. */
export function TwoFactorSetup({
  hasPassword,
  onDone,
  onCancel,
}: {
  hasPassword: boolean;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const { t } = useLingui();
  const passwordId = useId();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<{ totpURI: string; backupCodes: string[] } | null>(null);
  const [verified, setVerified] = useState(false);
  const { send, identityDialog } = useTwoFactorRequest();
  const enable = useSave({
    save: async () =>
      twoFactorSetupSchema.parse(
        await send(() => authClient.twoFactor.enable(proofOf(hasPassword, password))),
      ),
    onSaved: (result) => {
      setPassword("");
      setSetup(result);
    },
  });
  const verify = useSave({
    save: (entered: string) => send(() => authClient.twoFactor.verifyTotp({ code: entered })),
    onSaved: () => setVerified(true),
    onFailed: () => setCode(""),
  });
  const error = (setup ? verify.error : enable.error)?.message;
  if (setup && verified) return <BackupCodes codes={setup.backupCodes} onDone={onDone} />;
  return (
    <form
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!setup) enable.run();
        else if (code.length === CODE_LENGTH) verify.run(code);
      }}
    >
      <FieldGroup>
        {setup ? (
          <>
            <SetupKey totpURI={setup.totpURI} />
            <Field>
              <FieldLabel>
                <Trans>Code from the app</Trans>
              </FieldLabel>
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
                    <InputOTPSlot key={index} index={index} />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </Field>
          </>
        ) : hasPassword ? (
          <Field>
            <FieldLabel htmlFor={passwordId}>
              <Trans>Current password</Trans>
            </FieldLabel>
            <Input
              id={passwordId}
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
        ) : null}
      </FieldGroup>
      {error ? (
        <p role="alert" className="mt-3 text-body-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex items-center gap-3">
        <Button
          type="submit"
          disabled={
            setup
              ? verify.pending || code.length < CODE_LENGTH
              : enable.pending || (hasPassword && !password)
          }
        >
          {setup ? <Trans>Verify</Trans> : <Trans>Continue</Trans>}
        </Button>
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            <Trans>Cancel</Trans>
          </Button>
        ) : null}
      </div>
      {identityDialog}
    </form>
  );
}

function SetupKey({ totpURI }: { totpURI: string }) {
  const { t } = useLingui();
  const [copied, copy] = useCopyText();
  const key = totpSetupKey(totpURI) ?? "";
  return (
    <Field>
      <FieldLabel>
        <Trans>Scan with your authenticator app, or add the key</Trans>
      </FieldLabel>
      <SetupQrCode totpURI={totpURI} />
      <div className="flex items-center gap-1 rounded-lg bg-muted py-0.5 pr-0.5 pl-2.5">
        <span className="min-w-0 flex-1 break-all font-mono text-label text-foreground/75">
          {key.match(/.{1,4}/g)?.join(" ")}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={copied ? t`Copied` : t`Copy key`}
          onClick={() => copy(key)}
          className="text-muted-foreground"
        >
          {copied ? <Check /> : <Copy />}
        </Button>
      </div>
      <a href={totpURI} className="text-body-sm font-medium text-foreground underline">
        <Trans>Open in authenticator app</Trans>
      </a>
    </Field>
  );
}

function SetupQrCode({ totpURI }: { totpURI: string }) {
  const { t } = useLingui();
  const path = useMemo(() => qrPath(totpURI), [totpURI]);
  return (
    <svg
      role="img"
      aria-label={t`QR code for your authenticator app`}
      viewBox={`-4 -4 ${path.size + 8} ${path.size + 8}`}
      className="size-40 rounded-lg bg-white p-1"
      shapeRendering="crispEdges"
    >
      <path d={path.d} fill="black" />
    </svg>
  );
}

function qrPath(text: string) {
  const modules = toQR(text);
  const size = Math.round(Math.sqrt(modules.length));
  let d = "";
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (modules[y * size + x]) d += `M${x} ${y}h1v1h-1z`;
  return { d, size };
}

function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { t } = useLingui();
  const [copied, copy] = useCopyText();
  return (
    <div className="mt-3 space-y-3" data-testid="backup-codes">
      <p className="text-body-sm text-muted-foreground">
        <Trans>Save these backup codes. Each one signs you in once without your app.</Trans>
      </p>
      <ul className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-3 font-mono text-label">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex items-center gap-3">
        <Button type="button" variant="secondary" onClick={() => copy(codes.join("\n"))}>
          {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
          {copied ? t`Copied` : t`Copy`}
        </Button>
        <Button type="button" onClick={onDone}>
          <Trans>Done</Trans>
        </Button>
      </div>
    </div>
  );
}

/** Turning it off or replacing backup codes: the password, or confirming it's you. */
function PasswordStep({
  hasPassword,
  action,
  onDone,
  onCancel,
}: {
  hasPassword: boolean;
  action: "disable" | "codes";
  onDone: (codes: string[] | null) => void;
  onCancel: () => void;
}) {
  const passwordId = useId();
  const [password, setPassword] = useState("");
  const { send, identityDialog } = useTwoFactorRequest();
  const proof = proofOf(hasPassword, password);
  const change = useSave({
    save: async () => {
      if (action === "codes")
        return (await send(() => authClient.twoFactor.generateBackupCodes(proof))).backupCodes;
      await send(() => authClient.twoFactor.disable(proof));
      return null;
    },
    onSaved: onDone,
  });
  return (
    <form
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault();
        change.run();
      }}
    >
      {hasPassword ? (
        <Field>
          <FieldLabel htmlFor={passwordId}>
            <Trans>Current password</Trans>
          </FieldLabel>
          <Input
            id={passwordId}
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
      ) : null}
      {change.error ? (
        <p role="alert" className="mt-3 text-body-sm text-destructive">
          {change.error.message}
        </p>
      ) : null}
      <div className="mt-4 flex items-center gap-3">
        <Button
          type="submit"
          variant={action === "disable" ? "destructive" : "default"}
          disabled={change.pending || (hasPassword && !password)}
        >
          {action === "disable" ? <Trans>Turn off</Trans> : <Trans>Continue</Trans>}
        </Button>
        <Button type="button" variant="ghost" disabled={change.pending} onClick={onCancel}>
          <Trans>Cancel</Trans>
        </Button>
      </div>
      {identityDialog}
    </form>
  );
}

/** The account's authenticator app: set it up, replace its backup codes, or turn it off. */
export function TwoFactorSettings({
  security,
  onChanged,
}: {
  security: AccountSecurity;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState<"setup" | "disable" | "codes" | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const enabled = security.twoFactorEnabled === true;
  const close = () => setOpen(null);
  return (
    <SettingsRow
      label={<Trans>Two-factor authentication</Trans>}
      control={
        open || codes ? null : enabled ? (
          <>
            <Button variant="secondary" size="sm" onClick={() => setOpen("codes")}>
              <Trans>New backup codes</Trans>
            </Button>
            {security.twoFactorRequired ? null : (
              <Button variant="secondary" size="sm" onClick={() => setOpen("disable")}>
                <Trans>Turn off</Trans>
              </Button>
            )}
          </>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => setOpen("setup")}>
            <Trans>Set up</Trans>
          </Button>
        )
      }
    >
      {codes ? <BackupCodes codes={codes} onDone={() => setCodes(null)} /> : null}
      {open === "setup" ? (
        <TwoFactorSetup
          hasPassword={security.hasPassword}
          onCancel={close}
          onDone={() => {
            close();
            onChanged();
          }}
        />
      ) : open ? (
        <PasswordStep
          hasPassword={security.hasPassword}
          action={open}
          onCancel={close}
          onDone={(next) => {
            close();
            if (next) setCodes(next);
            else onChanged();
          }}
        />
      ) : null}
    </SettingsRow>
  );
}

/** Shown instead of the app until an organization's required authenticator app is set up. */
export function TwoFactorRequiredPage({
  hasPassword,
  onDone,
}: {
  hasPassword: boolean;
  onDone: () => void;
}) {
  const { signingOut, logOut } = useSignOut("/sign-in", () => undefined);
  return (
    <div className="flex min-h-full items-center justify-center bg-background px-6 py-16">
      <div className="w-full max-w-[460px]">
        <h1 className="text-center text-display font-medium tracking-tight">
          <Trans>Set up two-factor authentication</Trans>
        </h1>
        <p className="mt-3 text-center text-muted-foreground">
          <Trans>Your organization requires it.</Trans>
        </p>
        <TwoFactorSetup hasPassword={hasPassword} onDone={onDone} />
        <Button
          variant="link"
          size="sm"
          className="mt-6 text-muted-foreground"
          disabled={signingOut}
          onClick={() => void logOut()}
        >
          <Trans>Sign out</Trans>
        </Button>
      </div>
    </div>
  );
}
