import { randomUUID } from "node:crypto";
import { onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import type { Actor } from "@ploomi/contracts";
import type { PrismaClient } from "@ploomi/db";
import { asSystem, createDb, replaceSkillDirectorySource } from "@ploomi/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RouterDeps } from "../router.js";
import { createRouter } from "../router.js";
import { handleRpcError } from "../rpc-errors.js";

const describePostgres =
  process.env.VERIFY_DATABASE && process.env.DATABASE_URL ? describe : describe.skip;

const CONTENT =
  "---\nname: meeting-minutes\ndescription: Write minutes after a meeting.\n---\n\nList decisions first.\n";
const LICENSE = "MIT License\n\nCopyright (c) 2026 Example Authors";

describePostgres("adding a skill from the directory (PostgreSQL)", () => {
  let db: ReturnType<typeof createDb>;
  let system: PrismaClient;
  let handler: RPCHandler<Record<string, unknown>>;
  let actor: Actor;

  async function call(path: string, input: unknown) {
    const { response } = await handler.handle(
      new Request(`http://127.0.0.1/rpc/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ json: input }),
      }),
      { prefix: "/rpc", context: { actor } },
    );
    const body = (await response!.json()) as { json: unknown };
    return { status: response!.status, json: body.json };
  }

  beforeAll(async () => {
    db = createDb(process.env.DATABASE_URL!);
    system = asSystem(db.prisma);
    const deps = {
      prisma: db.prisma,
      env: {
        agentRuntime: "scripted",
        defaultProvider: "fake",
        defaultModel: "fake-model",
        webOrigin: "https://app.example.test",
        screenProxySecret: "fake-test-secret",
        sandboxProvider: "fake",
      },
      dataDir: "/tmp/ploomi-skill-directory-test",
    } as unknown as RouterDeps;
    handler = new RPCHandler(createRouter(deps), {
      clientInterceptors: [
        onError((error, { path, signal }) => handleRpcError(error, path, signal)),
      ],
    });
    const id = `directory-${randomUUID()}`;
    const createdAt = new Date();
    await system.user.create({
      data: { id, name: "Reader", email: `${id}@example.test`, emailVerified: true },
    });
    await system.organization.create({ data: { id, name: "Personal", slug: id, createdAt } });
    await system.member.create({
      data: { id: `m-${id}`, organizationId: id, userId: id, role: "owner", createdAt },
    });
    await system.space.create({
      data: { id, organizationId: id, name: "Personal", isDefault: true, createdByUserId: id },
    });
    await system.spaceMember.create({
      data: {
        id: `sm-${id}`,
        spaceId: id,
        organizationId: id,
        userId: id,
        role: "owner",
        createdAt,
      },
    });
    actor = { userId: id, spaceId: id, email: `${id}@example.test`, isDeploymentOwner: false };
    await replaceSkillDirectorySource(system, {
      source: { id: "examples", label: "Example Skills", skillCount: 1 },
      skills: [
        {
          id: "examples:skills/meeting-minutes",
          sourceId: "examples",
          name: "meeting-minutes",
          description: "Write minutes after a meeting.",
          categories: ["communication"],
          license: "MIT",
          url: "https://example.test/skills/meeting-minutes",
          content: CONTENT,
          files: { "LICENSE.txt": LICENSE },
          rank: 1,
        },
      ],
    });
  });

  afterAll(async () => {
    if (!system) return;
    await system.organization.deleteMany({ where: { id: actor.userId } });
    await system.user.deleteMany({ where: { id: actor.userId } });
    await db.prisma.$disconnect();
    await db.pool.end();
  });

  it("copies the skill and its license notice into the account as a skill the person can edit", async () => {
    const added = await call("skillDirectory/add", { id: "examples:skills/meeting-minutes" });

    expect(added).toMatchObject({
      status: 200,
      json: { name: "meeting-minutes", source: "user", readOnly: false },
    });
    const row = await system.agentSkill.findFirstOrThrow({
      where: { userId: actor.userId, name: "meeting-minutes" },
    });
    expect(row.files).toEqual({ "LICENSE.txt": LICENSE });
    expect(row.content).toContain("List decisions first.");
    expect((await call("skillDirectory/add", { id: "examples:skills/gone" })).status).toBe(404);
  });
});
