import { test, expect } from "@playwright/test";

test(
  "briefing starts once, validates practice and preserves the formation on restart",
  { tag: "@regression" },
  async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.locator("#launch-campaign").click();
    const launch = page.locator("#campaign-launch");
    await expect(launch).toBeInViewport({ ratio: 1 });
    await expect(page.locator("#briefing-objective")).toContainText("850");
    await page.screenshot({ path: info.outputPath("briefing.png") });
    await page.locator("#briefing-intel summary").click();
    await expect(page.locator("#briefing-waves li")).toHaveCount(4);
    await page.locator("#randomize").check();
    const seed = page.locator("#formation-seed");
    await seed.fill("4294967296");
    await expect(launch).toBeDisabled();
    await seed.fill("12");
    await launch.click();
    await expect(page.getByRole("gridcell").first()).toBeFocused();
    await expect(page.locator("#objective-track")).toContainText("Practice · Seed 12");
    await page.locator("#restart").click();
    await page.locator("#restart-confirm").click();
    await expect(page.locator("#overlay-body")).toContainText("Seed 12");
    await page.locator("#start").click();
    await page.locator("#map-open").click();
    await page.locator('[data-review="first-contact"]').click();
    await expect(page.locator("#randomize")).not.toBeChecked();
    await launch.click();
    await expect(page.locator("#objective-track")).toContainText("850 budget left");
    await page.keyboard.press("Enter");
    await expect(page.locator("#objective-track")).toContainText("800 budget left");
  },
);

test(
  "rotation keeps the upgrade panel close to the live battlefield",
  { tag: "@regression" },
  async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.locator("#quick-play").click();
    const cell = page.getByRole("gridcell").first();
    await cell.click();
    await cell.click();
    await expect(page.locator('[data-upgrade="precision"]')).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath("specialize-portrait.png") });
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator('[data-upgrade="precision"]')).toBeInViewport({ ratio: 1 });
    await expect(page.locator("#battle-grid")).toBeInViewport({ ratio: 0.95 });
    await page.screenshot({ path: info.outputPath("specialize.png") });
    await page.locator('[data-upgrade="precision"]').click();
    await expect(cell).toHaveAccessibleName(/Precision Barrel/);
  },
);

test(
  "a Normal win awards mastery and keeps Next visible after rotation",
  { tag: "@combat" },
  async ({ page }, info) => {
    test.setTimeout(190000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await page.locator("#launch-campaign").click();
    await page.locator("#campaign-launch").click();
    await expect(page.getByRole("gridcell").first()).toBeFocused();
    for (const [kind, cost, col] of [
      ["astro", 50, 1],
      ["explosive", 85, 2],
    ] as const) {
      await page.locator('[data-tower="' + kind + '"]').click();
      for (let row = 1; row <= 6; row++) {
        await expect
          .poll(async () => Number(await page.locator("#credits").innerText()), { timeout: 30000 })
          .toBeGreaterThanOrEqual(cost);
        await page
          .getByRole("gridcell", { name: "Lane " + row + ", tile " + col + ", empty", exact: true })
          .click();
      }
    }
    await page.locator("#speed").click();
    await expect(page.locator("#campaign-next")).toBeFocused({ timeout: 95000 });
    await expect(page.locator("#result-distinction")).toContainText("Mastered");
    for (const [width, height] of [
      [390, 844],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(page.locator("#campaign-next")).toBeInViewport({ ratio: 1 });
      await expect(page.locator("#overlay-title")).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: info.outputPath("victory-" + width + ".png") });
    }
    await expect(page.locator(".crew-panel")).toBeHidden();
    const requests: string[] = [];
    page.on("request", request => {
      if (request.url().includes("/art/")) requests.push(request.url());
    });
    await page.locator("#campaign-next").click();
    await expect(page.locator("#briefing-title")).toHaveText("Canyon Escalation");
    await page.locator("#campaign-launch").click();
    await expect(page.getByRole("gridcell").first()).toBeFocused();
    await expect(page.locator(".crew-panel")).toBeVisible();
    await page.locator("#pause").click();
    expect(requests).toEqual([]);
    await page.reload();
    await page.locator("#campaign-nav").click();
    await expect(page.locator("#medal-first-contact")).toContainText("Mastered");
    await page.locator("#campaign-records summary").click();
    await expect(page.locator("#record-list")).toContainText("810 credits");
  },
);

test(
  "incoming threats flag a lane until a defender covers it",
  { tag: "@regression" },
  async ({ page }, info) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await page.locator("#quick-play").click();
    const warning = page.locator("#lane-alerts");
    await expect(warning).toContainText(/L[1-6] · Exposed/);
    const message = await warning.innerText();
    const row = Number(message.match(/L([1-6]) · Exposed/)![1]);
    const cell = page.getByRole("gridcell").nth((row - 1) * 9);
    await expect(cell).toHaveAttribute("data-alert", "open");
    await page.screenshot({ path: info.outputPath("incoming.png") });
    await cell.click();
    await expect(cell).toHaveAccessibleName(/Astro Joe/);
    await expect(cell).not.toHaveAttribute("data-alert", "open");
    await expect(warning).not.toContainText("L" + row + " · Exposed");
  },
);
