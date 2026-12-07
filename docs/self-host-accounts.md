# Sign-in and accounts

Choose who can create an account and how people sign in: allowlists, email verification,
passkeys and password rules.

## Who can sign up

```env
SIGNUPS_ENABLED=true
SIGNUP_ALLOWLIST=you@example.com,@company.com
```

`SIGNUPS_ENABLED` and `SIGNUP_ALLOWLIST` come from the operator's environment on every start. An empty allowlist clears any old stored list; signup order never grants privileges.

Server configuration belongs in the operator's environment. App accounts cannot change signup policy or
server integration credentials, and cannot read deployment security logs.

The first account to sign up gets no special rights. Two kinds of admin exist, and neither can
change server configuration:

- **Server admins** are the accounts named in `PLOOMI_ADMIN_EMAILS`, comma-separated, once their
  email is verified. They review plugin submissions at `/admin/plugins`, add stdio MCP servers
  ([integrations](self-host-integrations.md)) and choose the model for everyone
  ([models](self-host-models.md#default-for-everyone)). Nothing else.
- **Organization admins** manage the members of their own organization
  ([Set up a team](#set-up-a-team)). They have no rights over the server or other organizations.

## Set up a team

A team shares one organization. Everyone in it gets their own private space, and shares the spaces
they choose.

1. **Let teammates sign up.** An invitation does not bypass signup policy. Keep
   `SIGNUPS_ENABLED=true` and list the team's addresses or domain in `SIGNUP_ALLOWLIST`.
2. **Give everyone a model.** Teammates without a model of their own use the
   [deployment model](./self-host-models.md#deployment-model), billed to the operator's key. Each
   person can still connect their own.
3. **Invite them to the organization.** In **Settings → Organization → Members**, enter an email
   and choose **Invite**. The invitee signs in with that address and chooses **Join**. Without
   [email](#verification-and-password-recovery-email), nothing is sent: choose **Copy invite link**
   on the pending invitation and send it yourself. Invitations expire after 7 days.
4. **Share spaces.** In a space's **Settings**, **Invite** lists organization members to add
   directly. See [Share a space](./spaces.md#share-a-space).

The owner and admins invite people, change roles and remove members; the owner can't be removed. A
removed member's spaces that nobody else uses pass to whoever removed them.

## Email verification, sign-in codes and links

With a nonempty signup allowlist and SMTP configured, users must verify their email to sign in,
including existing accounts. Without an allowlist, verification never blocks: a password signup
signs in at once and is sent a verification link that only marks the address verified.

SMTP also enables sign-in with a six-digit emailed code, which expires after ten minutes and allows
three attempts. A code can create an account, so it follows the same registration and allowlist
rules as password signup. Signing in with a code to an existing unverified account removes that
account's password, linked sign-in accounts, authenticator app and sessions, since nothing proved they belonged
to the mailbox owner. This is what stops someone who registered another person's address from keeping access.
A password reset proves the mailbox the same way, so resetting an unverified account's password
also removes its linked sign-in accounts, passkeys and paired devices.

On the web, **Email me a link** sends a sign-in link instead of a code. A link works once, expires
after 15 minutes, and is stored only as a hash. It follows the same registration, allowlist and
cleanup rules as a code, and an address the policy refuses gets the same answer as any other, so
the reply does not reveal which accounts exist. The link opens `WEB_ORIGIN/sign-in/link`, which
signs in only when the person presses **Continue**, so a mail scanner that opens links spends
nothing. Code and link requests share the credential rate limit. The desktop app offers codes only,
since a link signs in whichever browser opens it.

Allowlisted signup requires mailbox verification and email delivery, including the first account.
Without email delivery, use the server-side account bootstrap described below; public signup never marks an address verified or assigns server permissions.

## Installations without email

For an installation without email, first set `SIGNUPS_ENABLED=false` in `.env` and start the stack.
Create the intended account privately (the password stays in the shell environment):

```bash
read -r -p "Account email: " OWNER_EMAIL
read -r -s -p "Account password (at least 16 characters): " OWNER_PASSWORD
export OWNER_EMAIL OWNER_PASSWORD
docker compose --env-file .env -f infra/compose/docker-compose.yml exec -e OWNER_EMAIL -e OWNER_PASSWORD api node dist/cli/bootstrap-owner.js
unset OWNER_EMAIL OWNER_PASSWORD
```

Run it from the repository root. This creates an ordinary verified account and a personal workspace, with no server privileges. For an existing unverified account, its password must match before it can be verified; an existing verified account is left unchanged.
Keep an installation without email on a trusted local network.

## Verification and password recovery email

Password changes for signed-in users require no email configuration. Forgotten-password recovery
appears on sign-in only when a transactional email provider is available. Ploomi uses a
provider-neutral contract with Resend API and SMTP adapters. Templates render locally with React
Email into HTML and plain text, independent of the sending provider.

To use the Resend HTTP API, verify a sending domain and create a sending-only API key restricted
to that domain, then configure:

```env
EMAIL_PROVIDER=resend
EMAIL_API_KEY=replace-with-sending-api-key
EMAIL_FROM=Ploomi <hello@mail.example.com>
```

Disable click and open tracking for account email in the provider's domain settings. Resend delivery
has a ten-second deadline and bounded retries with the same idempotency key, including when a
response is lost. Errors omit provider response bodies and credentials.

For Amazon SES or another SMTP server, use:

```env
SMTP_URL=smtps://smtp-user:replace-with-password@smtp.example.com:465
EMAIL_FROM=Ploomi <no-reply@example.com>
```

Set `EMAIL_REPLY_TO` to send replies somewhere other than `EMAIL_FROM`.

`EMAIL_PROVIDER=smtp` is optional: an existing `SMTP_URL` continues to select SMTP when no provider
is specified. `EMAIL_PROVIDER=none` disables external sending. Explicit provider settings take
precedence over an old `SMTP_URL`; incomplete or unknown provider configurations fail at startup.

Resend also supports SMTP: use `smtp.resend.com`, username `resend`, and an API key as the password. For Amazon
SES, use the regional SMTP endpoint and SES SMTP credentials; these are different from ordinary AWS
access keys. Verify the sender/domain with the provider before testing delivery. Keep credentials in
`.env`, never in tracked files. `smtps://` uses implicit TLS; `smtp://` is also supported but requires
STARTTLS. Ploomi rejects configuration that disables TLS or certificate verification.

Local source development can use the offline email emulator instead. It captures email without
contacting a provider:

```env
EMAIL_EMULATOR=true
```

The emulator is forcibly disabled when `NODE_ENV=production` and requires the API to bind to a
loopback host. In `NODE_ENV=development`, captured messages are available from
`http://127.0.0.1:3100/api/dev/emails` with cache disabled; the API logs only delivery
metadata, never reset tokens. The inbox route is not registered in test, staging, or production.

Ploomi can also send a welcome email, with an unsubscribe link, after a new account first signs
in. This repository holds no wording for it, so it goes out only when you supply its copy, and
only with one of the providers above.

Copy is a folder with one `<email>.json` file per email (today only `welcome`). Each file maps an
app language (`en`, `de`, `pt-BR`, ...) to that email's strings by key:

```json
{
  "en": { "subject": "...", "body": "... {weeks} ..." },
  "de": { "subject": "...", "body": "... {weeks} ..." }
}
```

Every key must be present, and a string must use exactly the `{placeholders}` its key lists in
`packages/auth/src/email-copy/email-keys.ts`. An email is sent only when its file's English has a
valid string for every key; a missing or invalid string in another language falls back to that
English. The API logs once when an email is off and why.

The app reads the folder from `EMAIL_COPY_DIR` (`/app/email-copy` in the image), so mount yours
there for the `api` service, or point `EMAIL_COPY_DIR` at it.
`node packages/auth/scripts/check-email-copy.ts <dir>` checks a folder and fails on anything that
would leave an email unsent or falling back.

## Password policy

New passwords (signup, reset and change) must be 8 to 128 characters, with no composition rules.
Optionally reject new passwords that appear in known breaches:

```env
AUTH_BREACHED_PASSWORD_CHECK_ENABLED=true
```

This queries the Have I Been Pwned range API, sending only the first five characters of the
password's SHA-1 hash. It is off by default so the server makes no outside request. If the service
is unreachable or takes longer than three seconds, the password is accepted and the failure logged.

## Account deletion

Deleting an account asks a password account for its password. A stale or borrowed session alone
cannot authorize deletion. With transactional email configured, **Send deletion code** sends a
single-use code to the account email, valid for ten minutes. Enter it in account settings to
confirm deletion. Email-code requests are rate-limited; invalid, expired or wrong-account codes
fail. No password needs to be created for deletion. Submit deletion codes through the account
settings or the CSRF-protected `POST /api/auth/delete-user` endpoint; the GET deletion callback is
disabled.

## Google, Apple and GitHub sign-in

Google, Apple and GitHub sign-in are off until you set their credentials on the API. With nothing set,
sign-in stays email and password. Each provider turns on only when its own values are complete. Email and password stay available next
to the buttons.

```env
GOOGLE_CLIENT_ID=replace-with-client-id
GOOGLE_CLIENT_SECRET=replace-with-client-secret

APPLE_CLIENT_ID=replace-with-services-id
APPLE_TEAM_ID=replace-with-team-id
APPLE_KEY_ID=replace-with-key-id
APPLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nreplace-with-key\n-----END PRIVATE KEY-----"

GITHUB_CLIENT_ID=replace-with-client-id
GITHUB_CLIENT_SECRET=replace-with-client-secret
```

Leave a pair empty to keep that provider off. `APPLE_PRIVATE_KEY` is the contents of the Sign in
with Apple `.p8` file. A line break in the env value can be a real newline or the two characters
`\n`. To mount the file instead, set `APPLE_PRIVATE_KEY_FILE` to its path and leave
`APPLE_PRIVATE_KEY` empty. Set one of them, not both. In Compose, this path is inside the API
container: add an override for the `api` service with a read-only bind mount, for example
`./secrets/apple.p8:/run/secrets/apple.p8:ro`, and set
`APPLE_PRIVATE_KEY_FILE=/run/secrets/apple.p8`. The base Compose file does not mount host keys.

The API signs Apple's client secret itself (ES256, from the key, team id, and key id), caches
it, and signs a new one before it expires. Apple refuses a secret dated more than six months
ahead, so there is nothing to rotate by hand and no client-secret JWT to paste in.

Register these redirect URIs, using your public `BETTER_AUTH_URL` origin:

```text
https://app.example.com/api/auth/callback/google
https://app.example.com/api/auth/callback/apple
https://app.example.com/api/auth/callback/github
```

For Google, create a web OAuth client and add that redirect URI. For Apple, create a Services ID
(that value is `APPLE_CLIENT_ID`), enable Sign in with Apple on it, and return to the same
redirect URI. The key is created under Keys with Sign in with Apple enabled; its id is
`APPLE_KEY_ID`, and the team id is on the account page. Download the `.p8` once and store it
with the API's other secrets.

For GitHub, create an OAuth app under **Settings > Developer settings > OAuth Apps** (or your
organization's settings), set its homepage to your web origin and its authorization callback URL to
the GitHub redirect URI above. Its client id and a generated client secret are `GITHUB_CLIENT_ID`
and `GITHUB_CLIENT_SECRET`. Ploomi asks only for the `user:email` scope: the public profile needs
none, and the email list is how it reads an address the person keeps private on GitHub. A GitHub
App works too if it requests read access to email addresses.

Web, desktop, and mobile use browser OAuth with the same callback URLs. iOS renders the native
Apple button when available; it starts browser authorization rather than acquiring a bare identity
token. Native token submission is not supported: the browser flow binds authorization to one-use
server state and a nonce.

Existing accounts connect Google, Apple or GitHub through authenticated linking in account settings. Matching provider and account emails do not implicitly link them:
historical provider verification does not prove current control of a mailbox hosted elsewhere.
The exception is a mailbox the provider hosts (Gmail or the signed-in Workspace domain for Google,
Apple's own mailboxes and relay addresses for Apple): signing in there joins an existing account
with the same address once that account's email is verified.

Linking requires the provider's verified email to match the verified Ploomi email. A different
provider address, including Apple's Hide My Email relay address, cannot be linked to that account.

Signup through Google or Apple follows the same closed registration and allowlist as email
signup. The provider email must be verified before any social account is created. Google verification
counts only for Gmail or a matching verified Workspace domain. Apple verification counts only for
Apple-managed mailboxes and relay addresses. Other provider mailboxes cannot
create an account through social signup; verify an account through email and link it in settings.

GitHub sign-in uses the GitHub account's primary address, and only once GitHub has verified it;
an account whose primary address is unverified cannot sign in with GitHub. GitHub hosts no
mailboxes, so its verification is historical: a GitHub signup creates an account whose email is not
yet verified, as a password signup does, and is refused while a signup allowlist is set. Signing in
later with an emailed code or link proves the mailbox and removes the GitHub link, as it does for
any unverified account. An existing account links GitHub from account settings; that link counts
GitHub's verified primary address when it matches the account's verified email.

Google, Apple and GitHub sign-in and linking do not confirm sensitive actions. Their browser sessions
may be cached; an account chooser, consent screen, or nonce does not prove fresh authentication.
Use a password or an emailed confirmation code. Social-only accounts on servers without a supported confirmation method or email delivery cannot
self-confirm sensitive actions, including account deletion. The operator must configure a supported
method; the interface hides unavailable confirmation options.

## Two-factor authentication

People turn on two-factor authentication under **Settings > Security** (web and desktop) or
**Profile > Two-factor authentication** (mobile). Setup shows the key to add to an authenticator
app, also as an `otpauth://` link that opens one on the same device, and turns on only after the
app's first code is accepted. It then shows ten single-use backup codes; **New backup codes**
replaces all of them. The secret and the backup codes are encrypted with `BETTER_AUTH_SECRET`.

Once it is on, signing in with a password, an emailed code or an emailed link asks for the app's
current code or a backup code. On the web, **Trust this device for 30 days** skips the code on that
browser until then. Passkeys already prove possession of a device, and Google, Apple and GitHub run
their own checks, so those sign-ins do not ask. Five wrong codes end the
attempt, and ten in a row lock the second step for 15 minutes.

Turning it on, off, or replacing backup codes asks a password account for its password and any
other account to confirm it's them with an emailed code. The account is emailed
when it is turned on or off, and each change is recorded in the security log as
`auth.two_factor.enabled`, `auth.two_factor.disabled` or
`auth.two_factor.backup_codes_regenerated`. An account without a password on a server without email
delivery has no way to confirm, so it cannot set it up.

### Requiring it in an organization

An organization's owner and admins can turn on **Require two-factor authentication** in the
organization's members settings, once they use it themselves. From then on the API refuses every
app request from a member without an authenticator app with the code `TWO_FACTOR_REQUIRED`, and the
apps show setup before anything else. Members of a requiring organization cannot turn it off. Guests
invited to a single Space are not members and are not asked.

## Turning an account off

The operator can turn an account off, or back on, from the API container:

```bash
docker compose --env-file .env -f infra/compose/docker-compose.yml exec api \
  node dist/cli/account-status.js deactivate person@example.com   # or reactivate
```

Turning an account off ends every sign-in and paired computer, removes notification
registrations, cancels runs it started, and refuses any new sign-in or run until it is turned back
on. Its bots, chats, memory, files and connections stay. It also leaves every shared space someone
else invited it into, as if removed: what it made there passes to that space's owner. Spaces it
owns stay its own. Turning it back on restores sign-in and its own spaces; shared spaces it left
need a new invite. Running `deactivate` again on an account that is already off finishes a
cleanup that failed.

Deactivation and reactivation are recorded as `auth.account.deactivated` and
`auth.account.reactivated` [security events](./self-host-observability.md#security-events) and in
each of the person's organizations' [audit log](./self-host-audit-log.md). Turning an account off
never deletes it or its content.

## Passkeys

Passkeys are on whenever `WEB_ORIGIN` is an HTTPS domain (or `localhost` in development); the
relying party is that origin's host, so existing passkeys keep working only while `WEB_ORIGIN`
stays on the same domain. On web, a browser offers them where it has a platform authenticator.
The macOS desktop app uses the system passkey sheet, which only serves the domain the build is
associated with, so it hides passkeys for other servers.

Native apps can use a domain's passkeys only when the domain vouches for them, and Apple's apps
only for the domain they were built for. To let an app use this server's passkeys, set:

```bash
# iOS and the macOS desktop app (dev.ploomi.desktop): <Apple Team ID>.<bundle id>, comma-separated.
# Served as /.well-known/apple-app-site-association.
PASSKEY_APPLE_APP_IDS=ABCDE12345.io.ploomi.app,ABCDE12345.dev.ploomi.desktop
# Android: SHA-256 fingerprints of the app signing certificates, comma-separated.
# Served as /.well-known/assetlinks.json and accepted as passkey origins.
PASSKEY_ANDROID_CERT_SHA256=AA:BB:...:FF
```

Until a platform's setting is set, the native app on that platform hides passkeys for this
server. Both files are served through the web origin, so a reverse proxy in front of the web container
must pass `/.well-known/` through to it.
