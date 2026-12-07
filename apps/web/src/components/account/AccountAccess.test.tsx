// @vitest-environment jsdom
import type { AccountSecurity } from "@ploomi/contracts";
import type { ComponentProps, ReactNode } from "react";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fetchAccountSecurity, requestAccountDeletionCode } from "../../lib/auth/account-security";
import { authClient } from "../../lib/auth/auth";
import { hasSignedInBefore, rememberSignedIn } from "../../lib/auth/returning-user";
import { runSsoFlow } from "../../lib/auth/sso-flow";
import { readComposerDraft, writeComposerDraft } from "../../lib/composer/composer-draft";
import { createQueryRoot as createRoot } from "../../lib/query/query-root.test-support";
import { AccountAccess, LinkProviderRow } from "./AccountAccess";

vi.mock("@lingui/react/macro", () => ({
  useLingui: () => ({ t: (strings: TemplateStringsArray) => strings.join("") }),
  Trans: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@ploomi/ui-web", () => ({
  Button: ({ variant: _variant, ...props }: ComponentProps<"button"> & { variant?: string }) => (
    <button {...props} />
  ),
  Input: (props: ComponentProps<"input">) => <input {...props} />,
  Label: ({ htmlFor, children, ...props }: ComponentProps<"label">) => (
    <label htmlFor={htmlFor} {...props}>
      {children}
    </label>
  ),
}));
vi.mock("../../lib/auth/account-security", () => ({
  fetchAccountSecurity: vi.fn(),
  requestAccountDeletionCode: vi.fn(),
}));
vi.mock("../../lib/auth/auth", () => ({
  authClient: { linkSocial: vi.fn(), deleteUser: vi.fn() },
}));
vi.mock("../../lib/auth/sso-flow", () => ({ runSsoFlow: vi.fn() }));
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const security: AccountSecurity = { hasPassword: false, emailDeletion: false };
const google = { id: "google", name: "Google" };
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchAccountSecurity).mockResolvedValue(security);
  vi.mocked(runSsoFlow).mockImplementation(async (begin) => begin(true, (url) => `popup:${url}`));
  vi.mocked(authClient.linkSocial).mockResolvedValue({
    data: { url: "https://identity.example.test/authorize", redirect: true },
    error: null,
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});
async function render() {
  await act(async () =>
    root.render(
      <>
        <LinkProviderRow provider={google} />
        <AccountAccess />
      </>,
    ),
  );
}
async function click(label: string) {
  const button = Array.from(host.querySelectorAll("button")).find(
    (button) => button.textContent === label,
  );
  expect(button).toBeDefined();
  await act(async () => button!.click());
}
async function enter(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
it("uses the shared desktop flow for linking", async () => {
  await render();
  await click("Link Google");
  const failed = `${window.location.origin}${window.location.pathname}?link-provider=google`;
  expect(runSsoFlow).toHaveBeenCalledWith(expect.any(Function), [window.location.href, failed]);
  expect(authClient.linkSocial).toHaveBeenCalledWith(
    expect.objectContaining({
      provider: "google",
      disableRedirect: true,
      callbackURL: `popup:${window.location.href}`,
      errorCallbackURL: `popup:${failed}`,
    }),
  );
});
it("shows a failed link's redirect error on the provider row, not under Delete account", async () => {
  window.history.replaceState(null, "", "/?link-provider=google&error=account_not_linked");
  try {
    await render();
    await click("Delete");
    const alerts = host.querySelectorAll('[role="alert"]');
    expect(alerts).toHaveLength(1);
    expect(host.firstElementChild?.contains(alerts[0]!)).toBe(true);
  } finally {
    window.history.replaceState(null, "", "/");
  }
});
it("asks for the password when the account has one", async () => {
  vi.mocked(fetchAccountSecurity).mockResolvedValue({ ...security, hasPassword: true });
  await render();
  await click("Delete");
  expect(host.querySelector('input[type="password"]')).not.toBeNull();
  expect(host.textContent).not.toContain("Send deletion code");
});

function deleteButton() {
  return Array.from(host.querySelectorAll("button")).filter(
    (button) => button.textContent === "Delete account",
  )[0]!;
}
it("disables passwordless deletion without a nonempty code", async () => {
  await render();
  await click("Delete");
  expect(deleteButton().disabled).toBe(true);
});
it("keeps linking available for retry", async () => {
  vi.mocked(runSsoFlow).mockReturnValue(new Promise(() => undefined));
  await render();
  await click("Link Google");
  await click("Link Google");
  expect(runSsoFlow).toHaveBeenCalledTimes(2);
});

it("requires a nonempty code and allows it after the proof expires", async () => {
  vi.mocked(fetchAccountSecurity).mockResolvedValue({ ...security, emailDeletion: true });
  vi.mocked(requestAccountDeletionCode).mockResolvedValue(undefined);
  vi.mocked(authClient.deleteUser).mockResolvedValue({
    data: null,
    error: {
      code: "REAUTHENTICATION_REQUIRED",
      message: "Sign in again",
      status: 403,
      statusText: "Forbidden",
    },
  });
  await render();
  await click("Delete");
  await click("Send deletion code");
  const input = host.querySelector<HTMLInputElement>("#deletion-code")!;
  await enter(input, "   ");
  expect(deleteButton().disabled).toBe(true);
  await enter(input, " 123456 ");
  expect(deleteButton().disabled).toBe(false);
  await act(async () => deleteButton().click());
  expect(fetchAccountSecurity).toHaveBeenCalledTimes(2);
  expect(authClient.deleteUser).toHaveBeenCalledWith({ token: "123456" });
});

it("clears saved drafts and the returning-user mark only once the account is deleted", async () => {
  const location = { assign: vi.fn() };
  vi.stubGlobal("location", location);
  try {
    writeComposerDraft("bot:bot-1", "unsent thought");
    rememberSignedIn();
    vi.mocked(fetchAccountSecurity).mockResolvedValue({ ...security, hasPassword: true });
    vi.mocked(authClient.deleteUser)
      .mockResolvedValueOnce({
        data: null,
        error: { message: "Server error", status: 500, statusText: "Internal Server Error" },
      })
      .mockResolvedValueOnce({ data: { success: true }, error: null });
    await render();
    await click("Delete");
    await enter(host.querySelector<HTMLInputElement>("#delete-password")!, "secret-value");
    await act(async () => deleteButton().click());
    expect(authClient.deleteUser).toHaveBeenCalledWith({ password: "secret-value" });
    expect(readComposerDraft("bot:bot-1")).toBe("unsent thought");
    expect(hasSignedInBefore()).toBe(true);
    await act(async () => deleteButton().click());
    expect(location.assign).toHaveBeenCalledWith("/sign-in");
    expect(readComposerDraft("bot:bot-1")).toBe("");
    expect(hasSignedInBefore()).toBe(false);
  } finally {
    vi.unstubAllGlobals();
    localStorage.clear();
  }
});

it("shows a provider return error only on the row that started linking", async () => {
  window.history.replaceState(null, "", "/?link-provider=google&error=account_not_linked");
  try {
    await act(async () =>
      root.render(
        <>
          <LinkProviderRow provider={google} />
          <LinkProviderRow provider={{ id: "apple", name: "Apple" }} />
        </>,
      ),
    );
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(host.querySelector('[role="alert"]')?.parentElement?.textContent).toContain("Google");
  } finally {
    window.history.replaceState(null, "", "/");
  }
});

it("refreshes authenticated linked-account state after a successful provider link", async () => {
  const onSecurity = vi.fn();
  const linked = { ...security, linkedProviderIds: ["google"] };
  vi.mocked(fetchAccountSecurity).mockResolvedValue(linked);
  await act(async () => root.render(<LinkProviderRow provider={google} onSecurity={onSecurity} />));
  await click("Link Google");
  expect(onSecurity).toHaveBeenCalledWith(linked);
});
