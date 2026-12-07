# Routines

A routine is a prompt a bot runs on its own: on a schedule, when something changes, or when another
service calls it.

## Ask for one in chat

The quickest way is to ask:

- "Every weekday at 8am, summarize my inbox."
- "Remind me in 20 minutes to call Dana."
- "Every Monday, check our competitors' pricing pages and tell me what changed."

The bot creates the routine and reports each run back in the same chat.

## Create or edit one yourself

On web or desktop, click the bot's name at the top of its chat to open the bot panel. In
**Routines**, choose **New routine** if the list is empty, or **+** (labeled **Create routine**) if
it already has routines. To edit a routine, select it from the list.

1. **Name** the routine and write the **Instruction**: what it should do each time it runs.
2. Under **When to run**, choose **Add trigger**.
3. Choose **Save**.

Under **Advanced** you can give a routine its own **Model** and **Thinking** level, for example a
cheaper model for a simple daily check.

## Triggers

### On a schedule

Every hour, every day, weekdays, every week, every month, or a custom interval. **Advanced...**
accepts a cron expression. Times use your timezone, set in **Settings → General**.

### When something changes

The bot checks something at a set interval (**Check every**, from 5 minutes to a day) and runs only
when it changed. **What to watch** can be files or folders on the computer, a command's output, or a
tool from a connected app. A tool's arguments can hold a date that moves with the calendar: ask the
bot to watch, say, what is due before `{{today+2d}}`. Turn on **Post "No changes" in chat** if you want a note every time. A
watch can't be combined with a schedule.

### Webhook

Gives you a URL and key. Any service that can send a POST request can start the routine.
A service that signs its requests with `webhook-id`, `webhook-timestamp` and `webhook-signature`
headers can use the key as its signing secret, so the key is never sent.

### Git event

Gives you a URL to add as a GitHub webhook, so pushes, issues and pull requests can start the
routine.

### Email

Runs when mail arrives at the bot's own address, such as `scout@bots.example.com`. The first
time, pick the part before the @; it stays the bot's for good. Forward or CC mail to it, by hand
or with a mailbox rule, and the routine runs with that email. A rule has to forward, not redirect:
redirected mail keeps its original sender and recipients, so it never names the bot. Choose who can start it: **Only me**, or **Anyone at** your own
email domain. Mail from anyone else, and mail sent BCC, starts nothing, but the bot keeps every
email in its inbox either way. If mail from your own address can't be verified, the chat says so;
your email provider then needs DKIM signing turned on for your domain. Appears only when your
server [receives email](./self-host-inbound-email.md).

### Slack message

Runs when the bot receives a message in Slack. Needs [Slack connected](./messaging-apps.md).

### Computer restarted

Runs when the bot's computer starts again after being stopped, for example after it went to sleep,
was recovered or was replaced. Programs that were running on it have stopped, so this is the place
to start them again. Each start runs the routine once.

### App disconnected

Runs when one of your connected apps stops working, for example when its sign-in expires, so the
routine can tell you or switch to another way. The run is told which app it was. Each lost
connection runs the routine once.

Neither of these is outside text, so they don't change what the routine may do or use.

> [!NOTE]
> A routine run started by a webhook, an email or a Slack message follows your
> [approval](./approvals.md) mode and Always allow list. Since outside text could steer it, tools
> that change something are checked even if they never ask in your own chats. Nobody may be
> watching, so an approval card it posts expires after 30 minutes by default and the action isn't done.
> `UNATTENDED_APPROVAL_EXPIRE_AFTER_MS` changes that window. Always allow on a
> tool such as shell or the browser lets outside text use it freely.

## Test, pause and review

- **Test run** runs a saved routine now.
- Turn off **Active** to pause a routine without deleting it.
- **Run history** shows each past run and its result. A run marked **Unverified** finished
  without any tool result showing its work was done (see [Unverified replies](#unverified-replies)).
- A running routine shows **Running** in the list, with **Stop**.

A recurring timer skips new runs while an earlier run from that timer is still active. If it is
waiting for your input, answer in the chat where the question appeared to continue that run.

## Alerts

A routine that notifies (the default) tells you, as a push and an alert in the app, when:

- a scheduled time passes and its run still hasn't started five minutes later, for example
  because nothing was running to start it. You hear once per missed time; the run still starts
  late when it can, and its history says how late.
- a run stopped because the server running it went away, and another one picked it up again.
  That happens when its lease ran out, about five minutes after the server stopped.

## Unverified replies

When a routine run finishes, Ploomi checks what its tools returned. If an action it took
completed and returned an id, a link, a hash or a file path, the reply counts as verified. If the
routine tried to change something and none of its actions shows that it happened, the reply shows
**Unverified** under it, in the chat and in **Run history**: the bot may say it did something, but
nothing it ran shows it. Messages to you and changes to a ticket's
own status or comments don't count as evidence. The check reads only the structure of tool
results, never the wording of the reply.

A routine that only reads and reports, such as a daily summary, is not flagged: it claims no
change, so there is nothing to confirm.

## On mobile

The mobile app lists a bot's routines from its profile. Tap **+** to create one. Tapping a routine
shows its instruction, schedule, next run and run history, with a switch to pause it and a button to
test it; **Edit routine** changes its name, instruction and schedules, or deletes it. Webhook, Git event, Slack
message, change, computer restarted and app disconnected triggers, and a routine's own model, are
set up in chat or the web or desktop app; mobile shows them and keeps them as they are. Mobile's run
history and chat show **Unverified** the same way.
