import { z } from "zod";

/** Why a sign-in that issued a link or code did not connect. */
export const ModelSignInEndReason = z.enum([
  // The provider said the code ran out.
  "expired",
  // The person chose Cancel, or an older app that sends no reason stopped it.
  "cancelled",
  // A newer try, or another provider, method or model, took its place.
  "replaced",
  // The person left the screen or closed it.
  "left",
  "provider_refused",
  // The wait for the person ran out.
  "timed_out",
  // The provider accepted the sign-in, and saving the connection failed.
  "save_failed",
  // Its server stopped, or the app gave up on its own error.
  "interrupted",
]);
export type ModelSignInEndReason = z.infer<typeof ModelSignInEndReason>;

/** The reasons an app gives when it stops a sign-in itself. */
export const ModelSignInCancelReason = ModelSignInEndReason.extract([
  "cancelled",
  "replaced",
  "left",
  "interrupted",
]);
export type ModelSignInCancelReason = z.infer<typeof ModelSignInCancelReason>;

/** What the provider refused, as a class. Never its message. */
export const ModelSignInErrorClass = z.enum([
  "denied",
  "invalid_code",
  "rejected",
  "rate_limited",
  "unavailable",
  "other",
]);
export type ModelSignInErrorClass = z.infer<typeof ModelSignInErrorClass>;
