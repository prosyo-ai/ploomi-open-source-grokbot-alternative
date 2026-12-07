import { DEFAULT_BOT_AVATAR_COLOR, newClientId } from "@ploomi/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "../database/client.js";
import { createDb } from "../database/client.js";
import { asSystem, runAsSystem, runAsTenant } from "../database/row-security.js";
import { provisionMessagingIdentity } from "../messaging/messaging.js";
import { createRepos } from "./bot-repository.js";

const databaseUrl = process.env.DATABASE_URL;
const describePostgres = process.env.VERIFY_DATABASE && databaseUrl ? describe : describe.skip;

describePostgres("new bot avatars (PostgreSQL)", () => {
  const provider = "sendblue";
  // A prefix no other test file uses, so parallel files never share this account.
  const address = `+1554${Math.floor(Math.random() * 9_000_000 + 1_000_000)}`;
  let prisma: PrismaClient;
  let close: () => Promise<void>;
  let owner: { userId: string; spaceId: string };

  const actor = () => ({
    userId: owner.userId,
    spaceId: owner.spaceId,
    email: "avatars@example.com",
    isDeploymentOwner: false,
  });
  const botInput = (name: string) => ({
    name,
    title: "",
    description: "",
    instructions: "",
    notifyOnFinish: true,
  });

  beforeAll(async () => {
    const db = createDb(databaseUrl!);
    prisma = db.prisma;
    close = async () => {
      await db.prisma.$disconnect();
      await db.pool.end();
    };
    owner = await runAsSystem("test fixture", () =>
      provisionMessagingIdentity(prisma, { provider, address }),
    );
  });

  afterAll(async () => {
    if (prisma && owner) {
      const system = asSystem(prisma, "test fixture cleanup");
      await system.messagingIdentity.deleteMany({ where: { provider, address } });
      await system.organization.deleteMany({ where: { id: owner.spaceId } });
      await system.user.deleteMany({ where: { id: owner.userId } });
    }
    await close?.();
  });

  it("creates Ploo in Ploomi violet by default, stores Original as Ploo, and keeps photos and shapes", async () => {
    const repos = createRepos(prisma);
    const created = await runAsTenant(owner, () => repos.createBot(actor(), botInput("Default")));
    expect(created).toMatchObject({ avatarSet: "ploomi", color: DEFAULT_BOT_AVATAR_COLOR });
    const retired = await runAsTenant(owner, () =>
      repos.createBot(actor(), { ...botInput("Old app"), avatarSet: "organic" }),
    );
    expect(
      await asSystem(prisma).bot.findUnique({
        where: { id: retired.id },
        select: { avatarSet: true },
      }),
    ).toEqual({ avatarSet: "ploomi" });
    for (const color of ["#8B5CF6", "#8B5CF6::shape_3", "data:image/png;base64,aGVsbG8="]) {
      const original = await runAsTenant(owner, () =>
        repos.createBot(actor(), { ...botInput("Pip look"), avatarSet: "pip", color }),
      );
      expect(original).toMatchObject({ avatarSet: "pip", color });
      await asSystem(prisma).bot.update({
        where: { id: original.id },
        data: { avatarSet: "ploomi" },
      });
      const reloaded = await runAsTenant(owner, () => repos.listBots(actor()));
      expect(reloaded.find((bot) => bot.id === original.id)).toMatchObject({
        avatarSet: "ploomi",
        color,
      });
    }
  });

  it("persists the preview seed and colour through a lost response and retry", async () => {
    const repos = createRepos(prisma);
    for (const explicit of [undefined, "#123456"]) {
      const id = `c${newClientId().replaceAll("-", "").slice(0, 24)}`;
      const input = { ...botInput("Preview"), id, avatarSet: "ploomi" as const, color: explicit };
      const [first, retry] = await runAsTenant(owner, () =>
        Promise.all([repos.createBot(actor(), input), repos.createBot(actor(), input)]),
      );
      expect(first).toMatchObject({ id, color: explicit ?? DEFAULT_BOT_AVATAR_COLOR });
      expect(retry).toMatchObject({ id: first.id, color: first.color, threadId: first.threadId });
      expect(await runAsTenant(owner, () => repos.getBot(actor(), id))).toMatchObject({
        id,
        color: first.color,
      });
      const system = asSystem(prisma);
      expect(await system.thread.count({ where: { botId: id } })).toBe(1);
      await system.bot.update({ where: { id }, data: { archivedAt: new Date() } });
      await expect(runAsTenant(owner, () => repos.createBot(actor(), input))).rejects.toThrow();
      expect(await system.bot.findUnique({ where: { id } })).toMatchObject({
        color: first.color,
        spawnKey: id,
        archivedAt: expect.any(Date),
      });
    }
  });

  it("rejects identity collisions instead of changing or returning another bot", async () => {
    const repos = createRepos(prisma);
    const id = `c${newClientId().replaceAll("-", "").slice(0, 24)}`;
    const original = await runAsTenant(owner, () =>
      repos.createBot(actor(), {
        ...botInput("Keep me"),
        id,
        spawnKey: "different-key",
        color: "#123456",
      }),
    );
    await expect(
      runAsTenant(owner, () =>
        repos.createBot(actor(), {
          ...botInput("Collision"),
          id,
          color: "#654321",
        }),
      ),
    ).rejects.toThrow();
    const otherAddress = `${address}1`;
    const other = await runAsSystem("test fixture", () =>
      provisionMessagingIdentity(prisma, { provider, address: otherAddress }),
    );
    try {
      await expect(
        runAsTenant(other, () =>
          repos.createBot(
            { ...actor(), ...other },
            {
              ...botInput("Foreign collision"),
              id,
              spawnKey: "different-key",
            },
          ),
        ),
      ).rejects.toThrow();
      expect(await runAsTenant(owner, () => repos.getBot(actor(), id))).toMatchObject({
        id: original.id,
        name: "Keep me",
        color: "#123456",
      });
    } finally {
      const system = asSystem(prisma, "test fixture cleanup");
      await system.messagingIdentity.deleteMany({ where: { provider, address: otherAddress } });
      await system.organization.deleteMany({ where: { id: other.spaceId } });
      await system.user.deleteMany({ where: { id: other.userId } });
    }
  });
});
