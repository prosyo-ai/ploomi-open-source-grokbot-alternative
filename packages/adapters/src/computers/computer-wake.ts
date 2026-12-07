import type { ComputerRef } from "@ploomi/adapter-kit";
import { toComputerRef } from "./screens/computer-support.js";

/**
 * A reference to a running computer that, if a call through it has to wake the machine, starts
 * it at the standard size. Kept out of the screen helpers, which the desktop app bundles without
 * the database.
 */
export function wakeableComputerRef(computer: {
  id: string;
  homeKey: string;
  kind: string;
  providerRef: string | null;
}): ComputerRef {
  return { ...toComputerRef(computer), startSize: "standard" };
}
