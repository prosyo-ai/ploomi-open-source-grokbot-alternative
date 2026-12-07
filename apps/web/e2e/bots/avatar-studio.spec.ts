import { expect, test } from "@playwright/test";
import { captureScreenshot, completeOnboarding, openBotPanel, signup } from "../helpers/helpers";

test("bot settings open Avatar Studio on the Bot tab", async ({ page }, testInfo) => {
  const stamp = Date.now();
  await signup(page, `avatar-studio-${stamp}@ploomi.test`, "password12", "Avatar Studio");
  await completeOnboarding(page);
  await page.goto("/app");
  await page.waitForURL(/\/app\/[^/]+$/);

  await page.getByTestId("bot-settings-trigger").click();
  const settings = page.getByTestId("bot-settings");
  await expect(settings).toBeVisible();

  await settings.getByTestId("avatar-studio-trigger").click();
  const studio = page.getByTestId("avatar-studio");
  await expect(studio).toBeVisible();
  await expect(studio.getByText("Avatar Studio", { exact: true })).toBeVisible();
  await expect(studio.getByRole("tab", { name: "Bot", exact: true })).toBeVisible();
  await expect(studio.getByRole("tab", { name: "Upload", exact: true })).toBeVisible();
  await expect(studio.getByTestId("avatar-studio-bot-tab")).toBeVisible();

  // A new account's bot wears Ploo in Ploomi violet; the studio offers the two mascots.
  await expect(studio.getByRole("tab", { name: "Ploo", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(studio.locator('.ploomi-logo-avatar[data-mascot="ploomi"]').first()).toBeVisible();
  await expect(studio.getByRole("button", { name: "Color #6D4AFF" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(studio.getByRole("button", { name: "wedge", exact: true })).toHaveCount(0);

  await studio.getByRole("button", { name: "Color #FFAF38" }).click();
  await expect(studio.locator('.ploomi-logo-avatar[data-color="#FFAF38"]').first()).toBeVisible();
  await studio.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(studio.getByRole("button", { name: "Color #FFAF38" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await captureScreenshot(page, testInfo, "avatar-studio-bot-tab");
  await studio.getByRole("tab", { name: "Pip", exact: true }).click();
  await expect(studio.locator('.ploomi-logo-avatar[data-mascot="pip"]').first()).toBeVisible();
  await studio.getByRole("button", { name: "Done", exact: true }).click();
  await page.reload();
  await openBotPanel(page);
  await page.getByTestId("bot-settings").getByTestId("avatar-studio-trigger").click();
  await expect(
    page.getByTestId("avatar-studio").getByRole("tab", { name: "Pip", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await captureScreenshot(page, testInfo, "avatar-studio-pip-set");
});
