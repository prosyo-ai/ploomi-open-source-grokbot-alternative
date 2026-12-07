import * as z from "zod";

/** The parts of the server the status page reports, most visible first. */
export const STATUS_COMPONENTS = ["web", "api", "database", "jobs", "email", "computers"] as const;
export const StatusComponentIdSchema = z.enum(STATUS_COMPONENTS);
export type StatusComponentId = z.infer<typeof StatusComponentIdSchema>;

/** What one probe found, from best to worst. */
export const COMPONENT_STATES = ["operational", "degraded", "outage"] as const;
export const ComponentStateSchema = z.enum(COMPONENT_STATES);
export type ComponentState = z.infer<typeof ComponentStateSchema>;

/** A day on the uptime bar: `none` when nothing was checked that day. */
export const DayStateSchema = z.enum(["operational", "degraded", "outage", "none"]);
export type DayState = z.infer<typeof DayStateSchema>;

/** How many days the uptime bars cover. */
export const STATUS_HISTORY_DAYS = 90;

export const StatusDaySchema = z.object({
  /** `YYYY-MM-DD`, in UTC. */
  date: z.string(),
  state: DayStateSchema,
  /** Share of the day's checks that found the component up, 0 to 1; null without checks. */
  uptime: z.number().nullable(),
});
export type StatusDay = z.infer<typeof StatusDaySchema>;

export const PublicStatusComponentSchema = z.object({
  id: StatusComponentIdSchema,
  state: ComponentStateSchema,
  /** When it was last checked; null before the first check. */
  checkedAt: z.string().nullable(),
  /** Over the days shown, 0 to 1; null without any checks. */
  uptime: z.number().nullable(),
  /** Oldest first, one per day. */
  days: z.array(StatusDaySchema),
});
export type PublicStatusComponent = z.infer<typeof PublicStatusComponentSchema>;

/** `GET /api/status`: what anyone may read about the service, with no account data. */
export const PublicStatusSchema = z.object({
  state: ComponentStateSchema,
  updatedAt: z.string().nullable(),
  components: z.array(PublicStatusComponentSchema),
});
export type PublicStatus = z.infer<typeof PublicStatusSchema>;

export const PUBLIC_STATUS_PATH = "/api/status";
