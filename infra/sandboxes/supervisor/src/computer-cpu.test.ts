import { describe, expect, it } from "vitest";
import { computerCpuHostConfig, computerCpuMatches } from "./computer-cpu.js";

describe("plan CPU for a computer", () => {
  it("gives whole CPUs at the normal weight, and a shared one at half of it", () => {
    expect(computerCpuHostConfig({ cpus: 2 }, 8)).toEqual({ NanoCpus: 2e9, CpuShares: 1024 });
    expect(computerCpuHostConfig({ cpus: 1, shared: true }, 8)).toEqual({
      NanoCpus: 1e9,
      CpuShares: 512,
    });
  });

  it("never asks for more CPUs than the host has, which Docker would refuse", () => {
    expect(computerCpuHostConfig({ cpus: 4 }, 2).NanoCpus).toBe(2e9);
  });

  it("keeps the deployment's own limit without a plan", () => {
    expect(computerCpuHostConfig(undefined, 8)).toEqual({});
    expect(computerCpuMatches({ NanoCpus: 3e9 }, undefined, 8)).toBe(true);
  });

  it("updates a computer only when its CPU differs from its plan's", () => {
    // Docker reports the default weight as 0.
    expect(computerCpuMatches({ NanoCpus: 2e9, CpuShares: 0 }, { cpus: 2 }, 8)).toBe(true);
    expect(computerCpuMatches({ NanoCpus: 2e9, CpuShares: 0 }, { cpus: 4 }, 8)).toBe(false);
    expect(computerCpuMatches({ NanoCpus: 1e9, CpuShares: 0 }, { cpus: 1, shared: true }, 8)).toBe(
      false,
    );
  });
});
