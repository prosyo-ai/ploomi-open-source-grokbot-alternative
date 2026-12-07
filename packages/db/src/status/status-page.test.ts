import { describe, expect, it } from "vitest";
import {
  currentComponentState,
  dayState,
  historyDays,
  missedProbes,
  STATUS_JOBS_STALE_MS,
  uptimeShare,
  worstState,
} from "./status-page.js";

const at = (iso: string) => new Date(iso);

describe("status page math", () => {
  it("colours a day by how many of its checks were down", () => {
    expect(dayState(undefined)).toBe("none");
    expect(dayState({ checks: 1440, degraded: 0, down: 0 })).toBe("operational");
    expect(dayState({ checks: 1440, degraded: 3, down: 0 })).toBe("degraded");
    // A short blip stays amber; a long outage turns the day red.
    expect(dayState({ checks: 1440, degraded: 0, down: 10 })).toBe("degraded");
    expect(dayState({ checks: 1440, degraded: 0, down: 200 })).toBe("outage");
  });

  it("counts degraded checks as up and down checks against uptime", () => {
    expect(uptimeShare([])).toBeNull();
    expect(
      uptimeShare([
        { checks: 1000, degraded: 100, down: 10 },
        { checks: 1000, degraded: 0, down: 0 },
      ]),
    ).toBe(0.995);
  });

  it("counts the probes a stopped worker never ran, capped at a day", () => {
    expect(missedProbes(null, at("2027-01-08T12:00:00Z"))).toBe(0);
    expect(missedProbes(at("2027-01-08T11:59:00Z"), at("2027-01-08T12:00:00Z"))).toBe(0);
    expect(missedProbes(at("2027-01-08T11:50:00Z"), at("2027-01-08T12:00:00Z"))).toBe(9);
    expect(missedProbes(at("2027-01-01T00:00:00Z"), at("2027-01-08T12:00:00Z"))).toBe(1440);
  });

  it("lists the 90 UTC days ending today, oldest first", () => {
    const days = historyDays(at("2027-03-01T23:30:00-05:00"));
    expect(days).toHaveLength(90);
    expect(days.at(-1)).toBe("2027-03-02");
    expect(days[0]).toBe("2026-12-03");
  });

  it("shows background jobs as down once no probe has run for a while", () => {
    const now = at("2027-01-08T12:00:00Z");
    const old = {
      state: "operational",
      checkedAt: new Date(now.getTime() - STATUS_JOBS_STALE_MS - 1),
    };
    expect(currentComponentState("jobs", old, now)).toBe("outage");
    expect(currentComponentState("web", old, now)).toBe("operational");
  });

  it("takes the worst state", () => {
    expect(worstState([])).toBe("operational");
    expect(worstState(["degraded", "operational"])).toBe("degraded");
    expect(worstState(["degraded", "outage", "operational"])).toBe("outage");
  });
});
