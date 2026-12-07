import type { Actor } from "@ploomi/contracts";
import { asSystem, createDb, runAsTenant } from "@ploomi/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { VoiceDeps } from "../calls/voice.js";
import { effectiveVoiceStatus, synthesizeVoice, transcribeVoice } from "../calls/voice.js";
import { deploymentVoiceFromEnv } from "./deployment-config.js";

const suite = process.env.VERIFY_DATABASE && process.env.DATABASE_URL ? describe : describe.skip;
suite("hosted speech dispatch (PostgreSQL, offline adapter)", () => {
  let db: ReturnType<typeof createDb>;
  let deps: VoiceDeps;
  const actor = { userId: "fake-speech-user", spaceId: "fake-speech-space" } as Actor;
  const price = {
    model: "fake-model",
    unit: "characters",
    microsPerUnit: 1,
    maxRequestMicros: 3_000_000,
    source: "https://pricing.example/speech",
    version: "test-v1",
  };
  const suffix = `${process.pid}-${Date.now()}`;
  const organizations: string[] = [];
  async function createSpace(spaceId: string) {
    const system = asSystem(db.prisma);
    const organizationId = `fake-speech-organization-${spaceId}-${suffix}`;
    organizations.push(organizationId);
    await system.organization.create({
      data: {
        id: organizationId,
        name: organizationId,
        slug: organizationId,
        createdAt: new Date(),
      },
    });
    await system.space.create({ data: { id: spaceId, organizationId, name: "General" } });
  }
  beforeAll(async () => {
    db = createDb(process.env.DATABASE_URL!);
    deps = {
      prisma: db.prisma,
      secrets: {} as VoiceDeps["secrets"],
      env: {
        deploymentVoice: deploymentVoiceFromEnv(
          JSON.stringify({
            provider: "scripted",
            allowUnmeteredUsage: true,
            voiceId: "alloy-test",
            connection: { plaintext: "fake-server-key" },
            pricing: { synthesize: price, transcribe: price },
          }),
        ),
      },
    };
  });
  afterAll(async () => {
    const system = asSystem(db.prisma);
    const spaces = await system.space.findMany({
      where: { organizationId: { in: organizations } },
      select: { id: true },
    });
    await system.speechCost.deleteMany({ where: { spaceId: { in: spaces.map((s) => s.id) } } });
    await system.space.deleteMany({ where: { organizationId: { in: organizations } } });
    await system.organization.deleteMany({ where: { id: { in: organizations } } });
    await db.prisma.$disconnect();
    await db.pool.end();
  });
  it("uses the default without member keys, settles counted speech, and retains unknown costs", async () => {
    const system = asSystem(db.prisma);
    await createSpace(actor.spaceId);
    await runAsTenant(actor, async () => {
      expect(await effectiveVoiceStatus(deps, actor)).toMatchObject({
        ready: true,
        transcribe: true,
      });
      expect(
        (await synthesizeVoice(deps, actor, { text: "Synthetic sample", callId: "fake-call" }))
          .mimeType,
      ).toBe("audio/mpeg");
      expect(
        (
          await transcribeVoice(deps, actor, {
            audio: new Uint8Array([1]),
            mimeType: "audio/wav",
            callId: "fake-call",
          })
        ).text,
      ).toBeTruthy();
    });
    const costs = await system.speechCost.findMany({
      where: { userId: actor.userId },
      orderBy: { operation: "asc" },
    });
    const owner = { userId: actor.userId, spaceId: actor.spaceId, callId: "fake-call" };
    expect(costs).toMatchObject([
      {
        ...owner,
        operation: "synthesize",
        state: "estimated",
        accountedMicros: BigInt("Synthetic sample".length),
      },
      { ...owner, operation: "transcribe", state: "unresolved", accountedMicros: 3_000_000n },
    ]);
  });
});
