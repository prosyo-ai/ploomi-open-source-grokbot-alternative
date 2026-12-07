import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "../database/client.js";
import {
  OrganizationAdminRequiredError,
  setOrganizationTwoFactorRequirement,
  TwoFactorSetupFirstError,
} from "./organization-members.js";

function organization(role: string, twoFactorEnabled: boolean) {
  const update = vi.fn(async () => ({}));
  const tx = {
    member: { findFirst: vi.fn(async () => ({ role })) },
    user: { findUnique: vi.fn(async () => ({ twoFactorEnabled })) },
    organization: { update },
  };
  const prisma = {
    $transaction: async (run: (client: typeof tx) => Promise<unknown>) => run(tx),
  } as unknown as PrismaClient;
  return { prisma, update };
}

const input = { organizationId: "org-1", userId: "user-1" };

describe("requiring two-factor authentication in an organization", () => {
  it("takes an authenticator app of the admin's own before requiring one", async () => {
    const without = organization("admin", false);
    await expect(
      setOrganizationTwoFactorRequirement(without.prisma, { ...input, required: true }),
    ).rejects.toBeInstanceOf(TwoFactorSetupFirstError);
    expect(without.update).not.toHaveBeenCalled();
    await setOrganizationTwoFactorRequirement(without.prisma, { ...input, required: false });
    expect(without.update).toHaveBeenCalledWith({
      where: { id: "org-1" },
      data: { requireTwoFactor: false },
    });

    const owner = organization("owner", true);
    await setOrganizationTwoFactorRequirement(owner.prisma, { ...input, required: true });
    expect(owner.update).toHaveBeenCalledWith({
      where: { id: "org-1" },
      data: { requireTwoFactor: true },
    });
  });

  it("leaves the setting to owners and admins", async () => {
    const member = organization("member", true);
    await expect(
      setOrganizationTwoFactorRequirement(member.prisma, { ...input, required: true }),
    ).rejects.toBeInstanceOf(OrganizationAdminRequiredError);
    expect(member.update).not.toHaveBeenCalled();
  });
});
