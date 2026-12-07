/** Where the user finds what a sender needs; the key itself never reaches the bot. */
export const ROUTINE_WEBHOOK_SETUP_NOTE =
  "The user copies the URL and key from this routine in Routines on the web or desktop app, or a webhook's from the routine's row in its chat. Never ask them for the key.";

/** A chat trigger takes each message in that app, so the bot stops replying there as usual. */
export const ROUTINE_CHAT_TRIGGER_NOTE =
  "Each message the bot receives in that chat app now starts this routine instead of a normal reply, until it is paused or removed.";

/** Ends the prompt of a run the bot's computer starting again started, so the bot knows why. */
export const ROUTINE_COMPUTER_RESTARTED_NOTE =
  "This run started because the computer started again after being stopped. Programs that were running on it before have stopped.";

/** Ends the prompt of a run a lost app connection started; `app` is the connection's name. */
export function routineConnectorDisconnectedNote(app: string): string {
  return `This run started because the connection to ${app} stopped working. Its tools fail until the user connects it again.`;
}
