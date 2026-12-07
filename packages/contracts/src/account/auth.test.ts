import { expect, it, vi } from "vitest";
import {
  accountSecuritySchema,
  authCapabilitiesSchema,
  IDENTITY_CONFIRMATION_REQUIRED,
  lastSignInChoice,
  runWithIdentityConfirmation,
  totpSetupKey,
  twoFactorEnrollmentPending,
} from "./auth.js";

it("requires the sign-in provider list", () => {
  expect(authCapabilitiesSchema.safeParse({ passwordReset: false, resetUrl: null }).success).toBe(
    false,
  );
  const providers = [
    { id: "google", name: "Google" },
    { id: "apple", name: "Apple" },
  ];
  expect(
    authCapabilitiesSchema.parse({ providers, passwordReset: false, resetUrl: null }).providers,
  ).toEqual(providers);
});

it("treats email code sign-in as an optional boolean capability", () => {
  const base = { providers: [], passwordReset: true, resetUrl: null };
  expect(authCapabilitiesSchema.parse(base).emailCode).toBeUndefined();
  expect(authCapabilitiesSchema.parse({ ...base, emailCode: true }).emailCode).toBe(true);
  expect(authCapabilitiesSchema.safeParse({ ...base, emailCode: "true" }).success).toBe(false);
});

const confirmationRequired = () =>
  Object.assign(new Error("Confirm it's you"), { code: IDENTITY_CONFIRMATION_REQUIRED });

it("runs an action without asking when the server does not require confirmation", async () => {
  const confirm = vi.fn(async () => true);
  await expect(runWithIdentityConfirmation(async () => "value", confirm)).resolves.toBe("value");
  expect(confirm).not.toHaveBeenCalled();
});

it("confirms identity, then retries the action once", async () => {
  const action = vi
    .fn<() => Promise<string>>()
    .mockRejectedValueOnce(confirmationRequired())
    .mockResolvedValueOnce("value");
  const confirm = vi.fn(async () => true);
  await expect(runWithIdentityConfirmation(action, confirm)).resolves.toBe("value");
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(action).toHaveBeenCalledTimes(2);
});

it("does not ask again when the retry still needs confirmation", async () => {
  const action = vi.fn(async () => {
    throw confirmationRequired();
  });
  const confirm = vi.fn(async () => true);
  await expect(runWithIdentityConfirmation(action, confirm)).rejects.toMatchObject({
    code: IDENTITY_CONFIRMATION_REQUIRED,
  });
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(action).toHaveBeenCalledTimes(2);
});

it("rethrows without retrying when the prompt is dismissed", async () => {
  const action = vi.fn(async () => {
    throw confirmationRequired();
  });
  await expect(runWithIdentityConfirmation(action, async () => false)).rejects.toMatchObject({
    code: IDENTITY_CONFIRMATION_REQUIRED,
  });
  expect(action).toHaveBeenCalledTimes(1);
});

it("passes other failures through without asking", async () => {
  const confirm = vi.fn(async () => true);
  const failure = Object.assign(new Error("Missing"), { code: "NOT_FOUND" });
  await expect(
    runWithIdentityConfirmation(async () => Promise.reject(failure), confirm),
  ).rejects.toBe(failure);
  expect(confirm).not.toHaveBeenCalled();
});

it("remembers an emailed link as the email choice, like a code", () => {
  expect(lastSignInChoice("magic-link")).toBe("email");
  expect(lastSignInChoice("github")).toBe("github");
});

it("reads the key an authenticator app is set up with from its URI", () => {
  expect(totpSetupKey("otpauth://totp/Ploomi:a%40example.test?secret=JBSWY3DP&issuer=Ploomi")).toBe(
    "JBSWY3DP",
  );
  expect(totpSetupKey("https://example.test/?secret=JBSWY3DP")).toBeNull();
});

it("asks for setup only while an organization requires an app the account lacks", () => {
  const security = accountSecuritySchema.parse({
    hasPassword: true,
    emailDeletion: false,
  });
  expect(twoFactorEnrollmentPending(security)).toBe(false);
  expect(twoFactorEnrollmentPending({ ...security, twoFactorRequired: true })).toBe(true);
  expect(
    twoFactorEnrollmentPending({ ...security, twoFactorRequired: true, twoFactorEnabled: true }),
  ).toBe(false);
});
