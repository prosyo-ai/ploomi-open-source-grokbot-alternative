import { ClientError } from "@ploomi/core";

export class UnsupportedThinkingLevelError extends ClientError {
  constructor() {
    super("BAD_REQUEST", "Unsupported thinking level", "UNSUPPORTED_THINKING_LEVEL");
  }
}
