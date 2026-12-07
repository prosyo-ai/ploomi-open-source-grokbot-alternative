import { expect, test } from "@playwright/test";
import { captureScreenshot } from "../helpers/helpers";

test("photo working avatars show a visible ring while idle avatars stay plain", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/e2e/fixtures/avatar-motion.html");

  const working = page.locator(".avatar-working");
  await expect(working).toBeVisible();
  await expect(working).toHaveAttribute("data-working", "true");
  const picture = working.locator(".ploomi-bot-avatar-picture");
  const ring = working.locator(".ploomi-bot-avatar-ring");
  await expect(picture).toBeVisible();
  await expect(ring).toBeVisible();

  const overflow = await working.evaluate((el) => getComputedStyle(el).overflowX);
  const pictureOverflow = await picture.evaluate((el) => getComputedStyle(el).overflowX);
  const ringAnimation = await ring.evaluate((el: SVGElement) => getComputedStyle(el).animationName);
  const ringColor = await ring.locator("circle").evaluate((el) => getComputedStyle(el).stroke);
  const pictureAnimation = await picture.evaluate((el) => getComputedStyle(el).animationName);
  const workingColor = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--status-working)";
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });
  expect(overflow).not.toBe("hidden");
  expect(pictureOverflow).toBe("hidden");
  expect(ringAnimation).toBe("ploomi-avatar-spin");
  expect(ringColor).toBe(workingColor);
  expect(pictureAnimation).toBe("ploomi-avatar-breathe");
  const firstPictureTransform = await picture.evaluate((el) => getComputedStyle(el).transform);
  await page.waitForTimeout(300);
  const secondPictureTransform = await picture.evaluate((el) => getComputedStyle(el).transform);
  expect(secondPictureTransform).not.toBe(firstPictureTransform);

  const idle = page.locator(".avatar-idle");
  await expect(idle).toHaveAttribute("data-working", "false");
  await expect(idle.locator(".ploomi-bot-avatar-ring")).toHaveCount(0);
  await expect(idle.locator(".ploomi-bot-avatar-picture")).toHaveCSS("animation-name", "none");
  await captureScreenshot(page, testInfo, "avatar-photo-working-and-idle");
});

test("photo avatar animations stay still when reduced motion is enabled", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/e2e/fixtures/avatar-motion.html");

  const avatar = page.locator(".avatar-working");
  await expect(avatar).toBeVisible();
  await expect(avatar).toHaveAttribute("data-working", "true");

  const ring = avatar.locator(".ploomi-bot-avatar-ring");
  const picture = avatar.locator(".ploomi-bot-avatar-picture");
  await expect(ring).toBeVisible();
  const snapshot = () =>
    Promise.all([
      ring.evaluate((el: SVGElement) => ({
        animationName: getComputedStyle(el).animationName,
        transform: getComputedStyle(el).transform,
      })),
      picture.evaluate((el) => ({
        animationName: getComputedStyle(el).animationName,
        transform: getComputedStyle(el).transform,
      })),
    ]);
  const first = await snapshot();
  await page.waitForTimeout(300);
  const second = await snapshot();

  expect(first[0]?.animationName).toBe("none");
  expect(first[1]?.animationName).toBe("none");
  expect(second).toEqual(first);
});

test("a retired studio shape draws as a working mascot, with no ring", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/e2e/fixtures/avatar-motion.html");
  const shape = page.locator(".avatar-shape-working");
  await expect(shape).toHaveAttribute("data-working", "true");
  await expect(shape).toHaveAttribute("data-mascot", "ploomi");
  await expect(page.locator(".ploomi-bot-avatar-ring")).toHaveCount(1);
  await expect(shape.locator(".logo-avatar-body").first()).toHaveCSS(
    "animation-name",
    "logo-avatar-breathe",
  );
});

test("Pip holds its antenna light still while idle and pauses its working beat offscreen or hidden", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/e2e/fixtures/avatar-motion.html");
  const avatar = page.locator(".avatar-pip");
  await expect(avatar).toBeVisible();
  await expect(avatar).toHaveAttribute("data-mascot", "pip");
  const light = (activity: string) =>
    avatar.locator(`.logo-avatar-layer[data-activity="${activity}"] .pip-avatar-light`);
  // Idle avatars draw no light frames: SVG motion repaints on the main thread.
  await expect(light("idle")).toHaveCSS("animation-name", "none");
  await page.getByRole("button", { name: "Idle" }).click();
  await expect(avatar).toHaveAttribute("data-working", "true");
  await expect(light("working")).toHaveCSS("animation-name", "pip-avatar-working-light");
  await expect(light("working")).toHaveCSS("animation-play-state", "running");
  await captureScreenshot(page, testInfo, "avatar-pip-working");

  await avatar.evaluate((svg) => {
    svg.closest<HTMLElement>(".avatar-example")!.style.marginTop = "2200px";
  });
  await expect(avatar).toHaveAttribute("data-paused", "true");
  await expect(light("working")).toHaveCSS("animation-play-state", "paused");
  await avatar.evaluate((svg) => {
    svg.closest<HTMLElement>(".avatar-example")!.style.marginTop = "0";
  });
  await expect(avatar).toHaveAttribute("data-paused", "false");

  const setHidden = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await setHidden(true);
  await expect(avatar).toHaveAttribute("data-paused", "true");
  await expect(light("working")).toHaveCSS("animation-play-state", "paused");
  await setHidden(false);
  await expect(avatar).toHaveAttribute("data-paused", "false");
  await expect(light("working")).toHaveCSS("animation-play-state", "running");
});
