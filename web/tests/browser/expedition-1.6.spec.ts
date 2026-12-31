import { expect, test } from "@playwright/test";
import { CAMPAIGN_ORDER } from "../../src/game/missions";

test.use({ hasTouch:true });

test("a scrolled portrait selection rotates into the full field before opening Crew", {tag:"@regression"}, async ({page}) => {
  // A short visible portrait viewport models expanded mobile browser controls.
  await page.setViewportSize({width:390,height:690});
  await page.goto("/");
  await page.locator("#launch-campaign").tap();
  await page.locator("#campaign-launch").tap();
  await expect(page.getByRole("meter",{name:"Cumulative mastery spending"})).toHaveAttribute("value","0");
  const first = page.getByRole("gridcell").first();
  await first.press("7");
  const augie = page.locator('[data-tower="tars"]');
  await expect(augie).toHaveAttribute("aria-pressed","true");
  await page.evaluate(() => window.scrollTo({top:116,behavior:"instant"}));
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await page.setViewportSize({width:844,height:390});
  // Check before Playwright can scroll anything into view by activating it.
  for (const id of ["credits","pause","speed","battle-grid"])
    await expect(page.locator("#"+id)).toBeInViewport({ratio:0.98});
  await expect(page.getByRole("gridcell").last()).toBeInViewport({ratio:0.99});
  await expect(page.locator("#crew-jump")).toHaveAttribute("aria-expanded","false");
  await first.tap();
  await expect(first).toHaveAccessibleName(/Augie/);
  await first.tap();
  await expect(page.locator("#upgrade-options .target-estimate")).toHaveCount(2);
  await page.setViewportSize({width:390,height:844});
  await expect(augie).toHaveAttribute("aria-pressed","true");
  await expect(page.locator("[data-upgrade=rail]")).toBeInViewport({ratio:0.98});
  await page.locator("#back-deploy").tap();
  await expect(augie).toBeFocused();
  await expect(first).toHaveAccessibleName(/Augie/);
  await page.locator("#pause").tap();
  await page.locator("#plan").tap();
  await page.setViewportSize({width:667,height:375});
  await expect(page.locator("#intel-dialog")).toBeVisible();
  await expect(page.locator(".lane-readiness")).toHaveCount(6);
  await page.keyboard.press("Escape");
  await expect(page.locator("#status")).toHaveText("Mission paused");
  await page.locator("#start").tap();
  await expect(first).toBeFocused();
  await expect(page.locator("#credits")).toBeInViewport();
});

test("operation mastery stays separate through briefing, inspection and reset", {tag:"@regression"}, async ({page}) => {
  await page.setViewportSize({width:375,height:667});
  await page.emulateMedia({ reducedMotion:"reduce" });
  await page.goto("/");
  await page.evaluate(best => {
    localStorage.setItem("ava-campaign", JSON.stringify({version:1,best}));
    localStorage.setItem("ava-operation-mastery-v1",'["blackout","unknown"]');
    localStorage.setItem("ava-operations-v1",'["crossfire","blackout"]');
  }, Object.fromEntries(CAMPAIGN_ORDER.map(id=>[id,{stars:2,shields:2,duration:120,kills:30}])));
  await page.reload();
  await page.locator("#campaign-nav").tap();
  await page.locator("#operations summary").tap();
  await expect(page.locator("#commendation-count")).toContainText("2/3 commendations · 1/3 mastered");
  await page.locator("[data-operation=blackout]").tap();
  await expect(page.locator("#briefing-objective")).toContainText("Already mastered · Night Watch");
  await page.locator("#briefing-intel summary").tap();
  const last = page.locator("#briefing-waves .formation").last();
  await expect(last.locator(".wave-plot")).toHaveAccessibleName(/^Arrival groups, not lane numbers.*Gargantua/);
  await expect(last.locator(".wave-plot i").first()).toHaveCSS("animation-name","none");
  await expect(last.locator(".wave-key")).toContainText("Tank");
  await last.locator(".arrival-toggle").tap();
  await expect(last.locator(".arrival-times")).toContainText("+0s · Group A");
  await page.locator("#campaign-launch").tap();
  await expect(page.locator("#objective-track")).toContainText("Night Watch");
  await page.locator("#pause").tap();
  await page.locator("#plan").tap();
  await expect(page.locator("#intel-content")).toContainText("Night Watch");
  await page.keyboard.press("Escape");
  await page.locator("#map-open").tap();
  await page.locator("#campaign-reset").tap();
  await page.locator("#campaign-reset-confirm").tap();
  expect(await page.evaluate(() => localStorage.getItem("ava-operation-mastery-v1"))).toBeNull();
  await expect(page.locator("#commendation-count")).toContainText("0/3 mastered");
});
