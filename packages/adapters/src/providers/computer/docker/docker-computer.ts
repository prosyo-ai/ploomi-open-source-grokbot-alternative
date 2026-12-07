import { DEFAULT_COMPUTER_SCREEN } from "@ploomi/core";
import type { ComputerProviderDefinition } from "../../../computers/computer-provider-descriptor.js";
import { optional } from "../../../computers/computer-provider-descriptor.js";

export const dockerComputer: ComputerProviderDefinition = {
  capabilities: {
    terminal: true,
    inPlaceUpdate: true,
    nativeShell: false,
    runsOnUserMachine: false,
    screen: DEFAULT_COMPUTER_SCREEN,
    serverHomeMount: "always",
    serverOwnsStoredTeamHome: false,
    storedHomeIsBackup: true,
    offersHostComputer: true,
    sizesComputersItself: true,
  },
  // Production without a supervisor token cannot run Docker computers; boot as none instead of exiting.
  unavailable: (source) =>
    source.NODE_ENV === "production" && !optional(source.SANDBOX_SUPERVISOR_TOKEN),
  // The supervisor's health route is public and starts nothing.
  async checkHealth(opts, signal) {
    const response = await fetch(
      new URL("/health", opts.supervisorUrl ?? "http://127.0.0.1:7091"),
      {
        signal,
        redirect: "error",
      },
    );
    await response.body?.cancel();
    if (!response.ok) throw new Error(`Computer supervisor answered ${response.status}`);
  },
  async create(opts) {
    const { DockerSandboxProvider } = await import("./docker-sandbox.js");
    return new DockerSandboxProvider(
      opts.supervisorUrl ?? "http://127.0.0.1:7091",
      opts.supervisorToken,
    );
  },
};
