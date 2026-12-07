# Account

Manage your sign-in, preferences and data.

Open **Settings** from the account menu (your avatar at the bottom of the sidebar).

## Preferences

**Settings → General** holds your name, **Appearance** (light, dark or system), **Bot style**,
**Sidebar density**, **Language** and **Timezone**. Routines run on your timezone. **Bot style** is
the mascot new bots wear, **Ploo** or **Pip**; changing it restyles every bot you haven't given its
own mascot.

Under **Advanced**:

- **Send with Enter**: on by default on desktop, off on touch devices.
- **Stream replies**: show replies as they're written.
- **Show tool activity**: list the tools a bot used under its reply. Off by default.
- **Load web images automatically**: show images from outside sites in chat.

When you open an outside link from a chat, Ploomi asks first. Choose **Always open** for a site you
trust; those sites are listed under **Trusted sites**, where you can remove them.

## Sign-in and security

Under **Security** you can **Change password** and **Add passkey** to sign in with your device
instead of a password. Some actions, such as exporting data, ask you to confirm it's you first.

**Two-factor authentication** (on mobile, under **Profile**) adds a code from an authenticator app
to signing in with a password, an emailed code or an emailed link. **Set up** shows the key to add
to the app, then asks for its first code and shows ten backup codes; keep them somewhere safe, as
each signs you in once without the app. At sign-in, **Trust this device for 30 days** skips the code
on that browser. **New backup codes** replaces them all, and **Turn off** removes the app. Passkeys
and Google, Apple or GitHub sign-in do not ask for the code.

Without a password, you can sign in with an emailed code, or on the web with **Email me a link**.
A link works once within 15 minutes.

## Credentials

**Settings → Vault** lists the API keys and website logins your bots can use. Protected values
show only after you confirm it's you.
You can add one, replace its value, or remove it. See [Reusable credentials](./bot-secrets.md).

## Organizations

Keep work and personal use apart, each with its own bots. The account menu names the
organization you're in; open it to switch to another or choose **New organization** (on mobile, the
**Organization** row under **Account**). Rename or delete the current one in
**Settings → Organization**; deleting one removes its bots and data.

To bring your team in, open **Members** there (on mobile, the **Organization** row under
**Account**, then **Organization settings**), enter an email and choose **Invite**. Each person
gets a private space of their own; [share a space](./spaces.md#share-a-space) to work together.
The owner and admins invite people, change roles and remove members. They can also turn on
**Require two-factor authentication** once they use it themselves; members who have not set it up
are asked to before they can continue.

## Usage

On web and desktop, **Settings → Usage** shows runs, tokens and cost by model. On mobile,
**Settings** shows a **Usage** summary. For a breakdown by model, type `/` at the start of a draft
in a bot chat and choose **Settings: Usage**.

## Your data

In **Settings → General**:

- **Export data** downloads a zip of your account: every space's chats, files and bot workspaces.
- **Import data** loads an export, for example to move your account to another server.
- **Import an agent** brings in an OpenClaw, Hermes or ChatGPT assistant. See
  [Import an agent](./import-an-agent.md).
- **Delete account** emails you a code, then permanently deletes your account and data.
