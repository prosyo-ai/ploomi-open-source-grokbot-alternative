# Desktop app

The desktop app runs the same Ploomi as the web app. It is free and connects to a Ploomi server
you run, for example the Compose stack from [Self-hosting](./self-host.md).

## Install

Download it for [Windows](https://app.ploomi.io/downloads/ploomi-windows-x64.exe) (x64) or
[Linux](https://app.ploomi.io/downloads/ploomi-linux-x86_64.AppImage) (x86-64 AppImage, needs FUSE 2). The app is a
ready-made build and its source is not part of this repository.

## Choose a server

The first time it opens, the app asks which server to use. Choose **Existing instance**, enter the
**Server address** of your Ploomi server, such as `http://127.0.0.1:5173` for a local Compose
stack, and choose **Check connection**.
**Headers** adds request headers the app sends to that server, one `Name: value` per line, for a
server behind an access gate that needs them.

To switch later, use **Change Ploomi Server…** in the app menu (Cmd+Shift+K, or Ctrl+Shift+K on
Windows and Linux).

## Let bots use this computer

The desktop app can give bots access to the computer it runs on, to run commands and work with your
files. With any HTTPS server, or a loopback server, turn on **Let bots use this computer** in
**Settings → Computers** under **Your devices**. Your computer then shows as **Connected** or
**Offline** there. Access belongs to the account that turned it on and ends when that account
signs out, resets its password or signs out everywhere. Signing back in to the same account
restores it without asking again.

The app asks **Allow bots to use this computer?** before access is granted. See
[The bot's computer](./computer.md#use-your-own-computer).

## Dictation

On a Mac, dictation uses the Mac's own speech recognition, so it works without a
[voice provider](./voice-and-calls.md). If you declined the permission prompt, allow Ploomi under
**Speech Recognition** and **Microphone** in System Settings.

## Shortcuts

Windows and Linux use Ctrl where macOS uses Cmd. Press Cmd+/ to see every shortcut that works where
you are.

- Cmd+N: create a bot, group or space.
- Cmd+Shift+N (desktop app): start a group chat.
- Cmd+K: open the command menu to jump to a bot, page or setting, or run an action.
- Cmd+Shift+A (desktop app): connect apps.
- Cmd+Shift+M: choose the chat's model, when the model shows beside Send.
- Cmd+Shift+E: switch to the model's next thinking level.
- Cmd+Shift+, : open the chat's details.
- Cmd+I: jump to the message box.
- Cmd+D in an empty message box: dictate. Press it again to send.
- Cmd+1 to Cmd+9 (desktop app): open one of the first nine bots in the sidebar.
- Ctrl+Tab / Ctrl+Shift+Tab (desktop app): switch to the next or previous bot.
- Cmd/Ctrl+Shift+Down / Cmd/Ctrl+Shift+Up (browser): switch to the next or previous bot.
- Cmd+[ / Cmd+] (Alt+Left / Alt+Right on Windows and Linux, desktop app): go back or forward.
- Cmd+F (desktop app): find text in the open chat.
- Cmd+Shift+F (desktop app): search for bots in the sidebar.
- Cmd+B: show or hide the sidebar.
- Cmd+, (desktop app): open Settings.
- Esc in the message box: stop the bot's reply.
- Typing anywhere outside a text field starts a message.

The dock icon shows a badge count of unread chats.
