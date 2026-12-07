import { z } from "zod";

/** Screens a client may name in an error report; anything else is reported as "other". */
export const MonitoringScreen = z.enum([
  "home",
  "chat",
  "onboarding",
  "settings",
  "integrations",
  "artifacts",
  "board",
  "computer",
  "search",
  "bot_profile",
  "routine",
  "new_bot",
]);
export type MonitoringScreen = z.infer<typeof MonitoringScreen>;

export const ClientSurface = z.enum(["web", "desktop", "ios", "android"]);
export type ClientSurface = z.infer<typeof ClientSurface>;
