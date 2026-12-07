import { t } from "@lingui/core/macro";
import type { RoutineSystemEvent } from "@ploomi/contracts";

/** A system event that starts a routine, as its trigger is named. */
export function routineSystemEventLabel(event: RoutineSystemEvent): string {
  switch (event) {
    case "computer_restarted":
      return t`Computer restarted`;
    case "connector_disconnected":
      return t`App disconnected`;
  }
}

/** What a system event trigger waits for, under its name in the routine editor. */
export function routineSystemEventDescription(event: RoutineSystemEvent): string {
  switch (event) {
    case "computer_restarted":
      return t`Runs when this bot's computer starts again after being stopped.`;
    case "connector_disconnected":
      return t`Runs when one of your connected apps stops working.`;
  }
}
