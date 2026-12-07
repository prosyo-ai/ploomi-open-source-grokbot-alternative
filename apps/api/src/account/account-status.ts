import type { MeetingCalendarService, PushTokenStore } from "@ploomi/adapters";
import type { PrismaClient, SpaceDeparture, ThreadEvents } from "@ploomi/db";
import {
  cancelDeactivatedAccountRuns,
  leaveInvitedSpaces,
  recordSecurityEvent,
  runAsSystem,
} from "@ploomi/db";
import type { DeviceStore } from "../auth/user-devices.js";
import { revokeUserDevices } from "../auth/user-devices.js";

export interface AccountStatusDeps {
  prisma: PrismaClient;
  pushTokens: Pick<PushTokenStore, "remove">;
  devices: DeviceStore;
  events: Pick<ThreadEvents, "notify">;
  meetingCalendar?: Pick<MeetingCalendarService, "disconnectUser">;
  /** What follows leaving a Space (as after `afterSpaceDeparture`); never throws. */
  afterDeparture(
    actor: { spaceId: string; userId: string },
    departure: SpaceDeparture,
  ): Promise<void>;
}

/**
 * The operator turns an account off or back on. Deactivating an account that already is off
 * still finishes ending its access.
 */
export async function setAccountActive(
  deps: AccountStatusDeps,
  userId: string,
  active: boolean,
): Promise<"changed" | "unchanged"> {
  return runAsSystem("change an account's status", async () => {
    const { count } = await deps.prisma.user.updateMany({
      where: { id: userId, deactivatedAt: active ? { not: null } : null },
      data: { deactivatedAt: active ? null : new Date() },
    });
    await finishStatusChange(deps, userId, active, count > 0);
    return count ? "changed" : "unchanged";
  });
}

/**
 * Records a real change first, so a failed cleanup can be retried as no change. Ending a
 * deactivated account's access is repeatable. No sign-in is admitted while an account is off,
 * so any session left at reactivation slipped in around the deactivation; it goes rather than
 * come back to life.
 */
async function finishStatusChange(
  deps: AccountStatusDeps,
  userId: string,
  active: boolean,
  changed: boolean,
) {
  if (changed)
    await recordSecurityEvent({
      type: active ? "auth.account.reactivated" : "auth.account.deactivated",
      userId,
      metadata: { by: "operator" },
    });
  if (!active) await endDeactivatedAccess(deps, userId);
  else if (changed) {
    await deps.prisma.session.deleteMany({ where: { userId } });
    await revokeUserPageApps(deps.prisma, userId);
  }
}

/** Page apps are system rows: their tokens are looked up before any member context exists. */
function revokeUserPageApps(prisma: AccountStatusDeps["prisma"], userId: string) {
  return runAsSystem("revoke a deactivated account's page apps", () =>
    prisma.pageApp.deleteMany({ where: { userId } }),
  );
}

/**
 * Ends what a deactivated account had going: sign-ins, paired computers, notification
 * registrations, views of its bots' screens, runs, and membership of other people's Spaces. Its
 * own bots, chats, memory, files and connections stay. Sign-in and new runs are refused separately for as long as the account
 * stays deactivated. Every step is tried even when an earlier one fails, and running it again
 * is safe; the operator's `account-status.js deactivate` does.
 */
export async function endDeactivatedAccess(deps: AccountStatusDeps, userId: string) {
  const { prisma } = deps;
  const steps: Array<() => Promise<unknown>> = [
    () => prisma.session.deleteMany({ where: { userId } }),
    () => revokeUserDevices(deps.devices, userId),
    () => deps.pushTokens.remove(userId),
    async () => deps.meetingCalendar?.disconnectUser(userId),
    () => prisma.callPushDevice.deleteMany({ where: { userId } }),
    // A pending code would otherwise link a chat app to the account after this.
    () => prisma.messagingLinkCode.deleteMany({ where: { userId } }),
    // Installed page apps hold their own tokens, which a reactivation must not bring back.
    () => revokeUserPageApps(prisma, userId),
    // Screen links issued before now stop working; people still allowed get new ones.
    () =>
      prisma.bot.updateMany({ where: { userId }, data: { screenGeneration: { increment: 1 } } }),
    // Other people's Spaces keep what the account made there, handed to each Space's owner;
    // Spaces it owns stay its own.
    // Before the account-wide cancel, so each departure stops its own runs there and starts
    // the teammates' follow-ups that waited behind them.
    () =>
      leaveInvitedSpaces(
        prisma,
        userId,
        (departure) => deps.afterDeparture({ spaceId: departure.spaceId, userId }, departure),
        { deactivated: true },
      ),
    () => cancelDeactivatedAccountRuns(prisma, deps.events, userId),
  ];
  const failures: unknown[] = [];
  for (const step of steps)
    await (async () => step())().catch((error: unknown) => failures.push(error));
  if (failures.length)
    throw new AggregateError(failures, "Could not finish ending a deactivated account's access");
}
