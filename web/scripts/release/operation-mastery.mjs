// Slow, opt-in check of a packaged game. Save only prerequisite Normal clears.
// Run from web/ with AVA_ARCHIVE_URL pointing at the extracted site/ directory.
import { chromium, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const url = new URL(process.env.AVA_ARCHIVE_URL ?? "http://127.0.0.1:4183/site/");
if (url.hostname !== "127.0.0.1" || !url.pathname.endsWith("/site/"))
  throw Error("Use a local 127.0.0.1 preview of the extracted site/ directory.");
const output = path.resolve(process.env.AVA_RELEASE_EVIDENCE ?? ".release-verification", "mastery");
fs.mkdirSync(output, { recursive: true });
const ids = ["first-contact", "canyon-escalation", "broken-ground", "bridge-under-siege", "into-the-nest", "heart-of-the-swarm"];
const save = JSON.stringify({ version: 1, best: Object.fromEntries(ids.map(id =>
  [id, { stars: 2, shields: 2, duration: 130, kills: 34 }])) });
const prices = { bush: 60, astro: 50, tars: 100, explosive: 85, zeus: 125, wall: 35 };
const browser = await chromium.launch(process.platform === "darwin" && process.env.AVA_TEST_NATIVE_GPU === "1"
  ? { args: ["--use-angle=metal"] } : {});
try {
  const page = await browser.newPage({ viewport: {width:1280, height:800}, hasTouch:true });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
  const el = id => page.locator("#" + id);
  const tap = id => el(id).tap();
  const shot = name => page.screenshot({path: path.join(output, name + ".png")});
  const storage = key => page.evaluate(key => localStorage.getItem(key), key);
  const build = await (await page.request.get(new URL("build-info.json", url).href)).json();
  expect(build.dirtyAtBuild).toBe(false);
  const checks = [];
  await page.goto(url.href);
  await page.evaluate(s => localStorage.setItem("ava-campaign", s), save);
  const deploy = async (kind, lanes) => {
    await page.locator('[data-tower="' + kind + '"]').tap();
    for (const lane of lanes) {
      await expect.poll(async () => Number(await el("credits").textContent()), { timeout:45000 })
        .toBeGreaterThanOrEqual(prices[kind]);
      const empty = page.getByRole("gridcell", {name: new RegExp("^Lane " + lane + ", tile [1-9], empty$")}).first();
      const label = await empty.getAttribute("aria-label");
      const cell = page.getByRole("gridcell").nth((lane - 1) * 9 + Number(label.match(/tile (\d)/)[1]) - 1);
      await cell.tap();
      await expect(cell).toHaveAccessibleName(/health/);
    }
  };
  const all = [1,2,3,4,5,6];
  for (const [op, honor] of [["blackout","Night Watch"],["crossfire","Elite Twelve"],["containment","Guard Detail"]]) {
    console.log("Starting", op);
    await page.reload();
    await tap("campaign-nav");
    await page.locator("#operations summary").tap();
    await page.locator('[data-operation="' + op + '"]').tap();
    await shot(op + "-briefing");
    await tap("campaign-launch");
    await expect(el("objective-track")).toContainText(honor);
    await tap("speed");
    if (op === "blackout") await deploy("bush", [1]);
    await deploy(op === "crossfire" ? "explosive" : "astro", all);
    await deploy("tars", all);
    await expect(el("wave-number")).toHaveText("3", {timeout:90000});
    const diagram = el("op-forecast");
    await expect(diagram).toContainText(/L\d \+ L\d/);
    const heavy = (await diagram.innerText()).match(/L(\d) \+ L(\d)/).slice(1).map(Number);
    await shot(op + "-forecast");
    if (op === "blackout") await deploy("explosive", heavy);
    if (op === "containment") {
      await deploy("zeus", heavy);
      await deploy("wall", heavy);
    }
    await expect(el("wave-number")).toHaveText("4", {timeout:70000});
    if (op === "containment") await expect(el("boss-track").getByRole("meter")).toHaveCount(2, {timeout:30000});
    if (op === "crossfire") await expect(el("countdown")).toContainText(/(?:[89]|1\d) ACTIVE/, {timeout:30000});
    await shot(op + "-final");
    await expect(el("result-distinction")).toContainText(honor + " · New Mastery", {timeout:100000});
    const outcome = await el("result-distinction").innerText();
    await shot(op + "-award");
    await page.locator("#tactical-report > summary").tap();
    await page.locator("#lane-review summary").tap();
    await expect(page.locator("#lane-review li")).toHaveCount(6);
    await page.locator("#lane-review li").first().scrollIntoViewIfNeeded();
    await shot(op + "-lanes");
    await page.reload();
    await tap("campaign-nav");
    await page.locator("#operations summary").tap();
    await expect(el("op-" + op)).toContainText("Mastered · " + honor);
    expect(await storage("ava-campaign")).toBe(save);
    expect(await storage("ava-mastery-v1")).toBeNull();
    expect(await storage("ava-challenge-badges-v1")).toBeNull();
    const earned = [...checks.map(c => c.op), op];
    for (const key of ["ava-operations-v1","ava-operation-mastery-v1"])
      expect(JSON.parse(await storage(key))).toEqual(earned);
    checks.push({op, heavy, outcome, savedAfterReload: true});
    console.log(outcome);
    fs.writeFileSync(path.join(output, "results.json"), JSON.stringify({ build, checks, errors }, null, 2));
    expect(errors).toEqual([]);
  }
} finally {
  await browser.close();
}
