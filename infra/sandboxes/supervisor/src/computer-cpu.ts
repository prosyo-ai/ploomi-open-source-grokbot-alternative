import { availableParallelism } from "node:os";
import { z } from "zod";

/** The CPU a computer's plan gives it: whole CPUs, or one it shares with other computers. */
export const ComputerCpuSchema = z.object({
  cpus: z.number().positive().max(256),
  shared: z.boolean().optional(),
});
export type ComputerCpu = z.infer<typeof ComputerCpuSchema>;

/** Docker's default CPU weight. A shared computer gets half of it while the host is busy. */
const DEFAULT_CPU_SHARES = 1024;

/**
 * HostConfig for the CPU a plan gives, never more CPUs than the host has, which Docker refuses.
 * Without one the computer keeps the deployment's own limit (PLOOMI_COMPUTER_CPUS).
 */
export function computerCpuHostConfig(
  cpu: ComputerCpu | undefined,
  hostCpus = availableParallelism(),
): { NanoCpus?: number; CpuShares?: number } {
  if (!cpu) return {};
  return {
    NanoCpus: Math.round(Math.min(cpu.cpus, hostCpus) * 1e9),
    CpuShares: cpu.shared ? DEFAULT_CPU_SHARES / 2 : DEFAULT_CPU_SHARES,
  };
}

/** Whether a computer already has the CPU its plan gives; Docker reports the default weight as 0. */
export function computerCpuMatches(
  current: { NanoCpus?: number; CpuShares?: number },
  cpu: ComputerCpu | undefined,
  hostCpus = availableParallelism(),
): boolean {
  const wanted = computerCpuHostConfig(cpu, hostCpus);
  return (
    wanted.NanoCpus === undefined ||
    (current.NanoCpus === wanted.NanoCpus &&
      (current.CpuShares || DEFAULT_CPU_SHARES) === wanted.CpuShares)
  );
}
