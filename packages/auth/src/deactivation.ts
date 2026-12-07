import type { BetterAuthOptions } from "better-auth";

/** The user field an operator sets to turn an account off; read with every session. */
export const DEACTIVATED_AT_FIELD = {
  deactivatedAt: { type: "date", required: false, input: false },
} as const satisfies NonNullable<BetterAuthOptions["user"]>["additionalFields"];
