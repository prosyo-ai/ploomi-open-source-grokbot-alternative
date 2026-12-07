import type { AdapterContext, ManagedConnectorProvider } from "@ploomi/adapter-kit";
import type { PrismaClient } from "@ploomi/db";
import { describe, expect, it, vi } from "vitest";
import { InfisicalSecretStore } from "../providers/secret-store/infisical/infisical-secret-store.js";
import { infisicalFake } from "../secrets/secret-store-fake.js";
import { EncryptedSecretStore } from "../secrets/secrets.js";
import {
  IntegrationProviderSettings,
  prepareManagedConnectorForTransaction,
} from "./integration-provider-settings.js";

const context: AdapterContext = {
  operationId: "test",
  traceId: "test",
  spaceId: "space",
  userId: "user",
  signal: new AbortController().signal,
};
function fixture() {
  const rows = new Map<string, { id: string; ciphertext: string }>();
  const prisma = {
    integrationProviderConfig: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => rows.get(where.id) ?? null),
    },
  };
  const adapter = {
    listConnectedExternalIds: vi.fn(async () => []),
    catalog: vi.fn(async () => []),
    discoverTools: vi.fn(async () => []),
  } as unknown as ManagedConnectorProvider;
  const factory = vi.fn(() => adapter);
  const secrets = new EncryptedSecretStore("test-encryption-key");
  const settings = new IntegrationProviderSettings(
    prisma as unknown as PrismaClient,
    secrets,
    "test-identity",
    {},
    factory,
  );
  async function saveConfig(config: { provider: string } & Record<string, string>) {
    const id = config.provider;
    const sealed = await secrets.put(JSON.stringify(config), context, {
      recordId: `integration-provider:${id}`,
    });
    rows.set(id, { id, ciphertext: sealed.ref });
  }
  return { rows, prisma, adapter, factory, secrets, settings, saveConfig };
}
describe("integration provider settings", () => {
  it.each([true, false])("forwards app tools with discovery fallback: %s", async (hasCatalog) => {
    const f = fixture();
    const tools = [{ name: "example_action", description: "An action", inputSchema: {} }];
    const listAppTools = vi.fn(async () => tools);
    if (hasCatalog) f.adapter.listAppTools = listAppTools;
    vi.mocked(f.adapter.discoverTools).mockResolvedValue(tools);
    await f.saveConfig({ provider: "composio", apiKey: "fake-key" });
    const provider = f.settings.providers().find((entry) => entry.describe().id === "composio")!;
    expect(await provider.listAppTools!(context, "example")).toEqual(tools);
    if (hasCatalog) {
      expect(listAppTools).toHaveBeenCalledWith(context, "example");
      expect(f.adapter.discoverTools).not.toHaveBeenCalled();
    } else {
      expect(f.adapter.discoverTools).toHaveBeenCalledWith(context);
    }
  });
  it("reads a provider as configured from saved credentials or the environment", async () => {
    const f = fixture();
    const withEnvironment = new IntegrationProviderSettings(
      f.prisma as unknown as PrismaClient,
      f.secrets,
      "test-identity",
      { pipedream: f.adapter },
      f.factory,
    );
    await f.saveConfig({ provider: "composio", apiKey: "fake-key" });
    expect(await withEnvironment.configured("composio")).toBe(true);
    expect(await withEnvironment.configured("pipedream")).toBe(true);
    expect(await withEnvironment.configured("digitalocean")).toBe(false);
  });
  it("reads saved credentials on every resolve, so a replacement takes effect", async () => {
    const f = fixture();
    expect(await f.settings.resolve("composio")).toBeUndefined();
    await f.saveConfig({ provider: "composio", apiKey: "fake-first-key" });
    expect(await f.settings.resolve("composio")).toBe(f.adapter);
    expect(f.factory).toHaveBeenLastCalledWith({ provider: "composio", apiKey: "fake-first-key" });
    await f.saveConfig({ provider: "composio", apiKey: "fake-replacement-key" });
    await f.settings.resolve("composio");
    expect(f.factory).toHaveBeenLastCalledWith({
      provider: "composio",
      apiKey: "fake-replacement-key",
    });
  });
  it("knows its own providers and reads any other id as unavailable", async () => {
    const f = fixture();
    const known = f.settings.providers().map((provider) => provider.describe().id);
    expect(known.length).toBeGreaterThan(0);
    for (const id of known) expect(f.settings.has(id)).toBe(true);
    // A stored row for a provider this build no longer has is never read or built.
    f.rows.set("a-provider-since-removed", { id: "a-provider-since-removed", ciphertext: "x" });
    for (const id of ["a-provider-since-removed", "", "toString"]) {
      expect(f.settings.has(id)).toBe(false);
      await expect(f.settings.configured(id)).resolves.toBe(false);
      await expect(f.settings.resolve(id)).resolves.toBeUndefined();
    }
    expect(f.prisma.integrationProviderConfig.findUnique).not.toHaveBeenCalled();
    expect(f.factory).not.toHaveBeenCalled();
  });
  it("lists connected plugin slugs for the user, or none before setup", async () => {
    const f = fixture();
    expect(await f.settings.listConnectedPlugins("user-1")).toEqual({ slugs: [] });
    await f.saveConfig({ provider: "composio", apiKey: "fake-plugin-key" });
    vi.mocked(f.adapter.listConnectedExternalIds).mockResolvedValueOnce(["gmail"]);
    expect((await f.settings.listConnectedPlugins("user-1")).slugs).toEqual(["gmail"]);
    expect(f.adapter.listConnectedExternalIds).toHaveBeenLastCalledWith(
      expect.objectContaining({ userId: "user-1" }),
    );
  });
  it("declines routeless lookups for unconfigured providers but still requires setup for routed calls", async () => {
    const f = fixture();
    for (const provider of f.settings.providers()) {
      expect(await provider.catalog(context)).toEqual([]);
      expect(await provider.discoverTools(context)).toEqual([]);
      const call = { tool: "mcp__demo__read", args: {}, executionId: "watch" };
      await expect(provider.resolveCall?.(call, context)).resolves.toBeUndefined();
      await expect(
        provider.resolveCall?.(
          { ...call, route: { connectorId: provider.describe().id, toolName: "read" } },
          context,
        ),
      ).rejects.toThrow("Set up an integration provider");
      await expect(
        provider.begin({ provider: "slack", redirectUrl: "https://example.test" }, context),
      ).rejects.toThrow("Set up an integration provider");
    }
    expect(f.factory).not.toHaveBeenCalled();
  });
  it("propagates configured provider resolution errors", async () => {
    const f = fixture();
    const error = new Error("Tool access denied");
    const resolveCall = vi.fn().mockRejectedValue(error);
    f.adapter.resolveCall = resolveCall;
    await f.saveConfig({ provider: "composio", apiKey: "fake-key" });
    const provider = f.settings.providers().find((entry) => entry.describe().id === "composio")!;
    const call = { tool: "read", args: {}, executionId: "watch" };
    await expect(provider.resolveCall?.(call, context)).rejects.toBe(error);
    expect(resolveCall).toHaveBeenCalledWith(call, context);
  });
  it("warms directories only for configured providers", async () => {
    const f = fixture();
    const warm = vi.fn(async () => undefined);
    const adapter = {
      listConnectedExternalIds: vi.fn(async () => []),
      catalog: vi.fn(async () => []),
      discoverTools: vi.fn(async () => []),
      warmDirectory: warm,
    } as unknown as ManagedConnectorProvider;
    f.factory.mockReturnValue(adapter);
    const fallbackWarm = vi.fn(async () => undefined);
    const settings = new IntegrationProviderSettings(
      f.prisma as unknown as PrismaClient,
      f.secrets,
      "test-identity",
      {
        pipedream: {
          warmDirectory: fallbackWarm,
        } as unknown as ManagedConnectorProvider,
      },
      f.factory,
    );
    settings.warmDirectories();
    await vi.waitFor(() => expect(fallbackWarm).toHaveBeenCalledOnce());
    expect(warm).not.toHaveBeenCalled();
    await f.saveConfig({ provider: "composio", apiKey: "fake-warm-key" });
    settings.warmDirectories();
    await vi.waitFor(() => expect(warm).toHaveBeenCalledOnce());
  });
  it.each([false, true, undefined])(
    "forwards the prepared provider's reconnect requirement %s",
    async (reconnect) => {
      const f = fixture();
      const needsReconnect = vi.fn(async () => reconnect ?? false);
      if (reconnect !== undefined) f.adapter.needsReconnect = needsReconnect;
      await f.saveConfig({ provider: "composio", apiKey: "fake-key" });
      const wrapper = f.settings
        .providers()
        .find((provider) => provider.describe().id === "composio")!;
      const { provider } = await prepareManagedConnectorForTransaction(wrapper);

      expect(await provider?.needsReconnect?.(context, "gmail")).toBe(reconnect ?? false);
      if (reconnect !== undefined) {
        expect(needsReconnect).toHaveBeenCalledExactlyOnceWith(context, "gmail");
      } else {
        expect(needsReconnect).not.toHaveBeenCalled();
      }
    },
  );
  it("exposes the prepared provider's account resolution bound to that provider", async () => {
    const f = fixture();
    class AccountAdapter {
      private readonly accounts = new Map([["request-1", "account-1"]]);
      async listConnectedExternalIds() {
        return [];
      }
      async resolveConnectedAccountId(_userId: string, _slug: string, ref?: string | null) {
        return ref ? this.accounts.get(ref) : undefined;
      }
    }
    f.factory.mockReturnValue(new AccountAdapter() as unknown as ManagedConnectorProvider);
    await f.saveConfig({ provider: "composio", apiKey: "fake-key" });
    const wrapper = f.settings
      .providers()
      .find((provider) => provider.describe().id === "composio");

    const { provider } = await prepareManagedConnectorForTransaction(wrapper!);
    const resolve = provider?.resolveConnectedAccountId;

    expect(provider?.cancelAuthorizationRequest).toBeUndefined();
    await expect(resolve?.("user", "gmail", "request-1")).resolves.toBe("account-1");
  });
});

describe("integration credentials with Infisical", () => {
  it("reloads credentials rotated in the store", async () => {
    vi.useFakeTimers();
    const fake = infisicalFake();
    const store = new InfisicalSecretStore({
      ...fake.options,
      cacheTtlMs: 100,
      cacheMaxEntries: 1,
    });
    await store.start();
    const saved = await store.put(
      JSON.stringify({ provider: "composio", apiKey: "fake-initial" }),
      context,
      { recordId: "integration-provider:composio" },
    );
    const row = { id: "composio", ciphertext: saved.ref };
    const prisma = { integrationProviderConfig: { findUnique: vi.fn(async () => row) } };
    const adapter = {
      listConnectedExternalIds: vi.fn(async () => []),
    } as unknown as ManagedConnectorProvider;
    const factory = vi.fn(() => adapter);
    const settings = new IntegrationProviderSettings(
      prisma as unknown as PrismaClient,
      store,
      "fake",
      {},
      factory,
    );
    const rotate = (apiKey: string) =>
      fake.values.set(
        row.ciphertext.split(":").at(-1)!,
        JSON.stringify({ provider: "composio", apiKey }),
      );
    try {
      rotate("fake-rotated");
      await vi.advanceTimersByTimeAsync(100);
      const changed = vi.fn();
      store.onChange(changed);
      await settings.resolve("composio");
      expect(changed).toHaveBeenCalledExactlyOnceWith(row.ciphertext);
      expect(factory).toHaveBeenLastCalledWith({ provider: "composio", apiKey: "fake-rotated" });
      changed.mockClear();
      const calls = factory.mock.calls.length;
      await vi.advanceTimersByTimeAsync(100);
      await settings.resolve("composio");
      expect(factory).toHaveBeenCalledTimes(calls);
      expect(changed).not.toHaveBeenCalled();
      await store.put("unrelated", context);
      changed.mockClear();
      rotate("fake-again");
      await vi.advanceTimersByTimeAsync(100);
      await settings.resolve("composio");
      expect(factory).toHaveBeenLastCalledWith({ provider: "composio", apiKey: "fake-again" });
      expect(changed).not.toHaveBeenCalled();
    } finally {
      await store.close();
      vi.useRealTimers();
    }
  });
});
