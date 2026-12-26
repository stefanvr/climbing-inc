// Drives AN48 to AN51 and AN53 to AN55 (scenarios/analyse.md) on a fixture page: the view function of src/trends-view.ts with a fake store that
// the check controls, rendered with the stylesheet of the app, without sign-in and without the emulators. The decisions (the trends, the
// layout, the marks) are proved in trends-data; this check proves that the view calls them and shows the result, that the period bar and the
// dock work, and that the layout and the colours hold. Set TRENDS_SHOTS to a folder to write screenshots.
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { darkTokens, noHorizontalScroll } from "./lib/layout.mjs";
import { MEASURES, NOW, catalog, plan, withTests } from "./lib/progress-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const SHOTS = process.env.TRENDS_SHOTS;
const T = { timeout: 5000 };
let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "trends-view-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "v"), emptyOutDir: true, minify: false, lib: { entry: SRC + "trends-view.ts", name: "TrendsView", formats: ["iife"], fileName: "v" } } });
const viewJs = join(out, "v", "v.iife.js");

const browser = await launchOffline(chromium);
// The plan has tests on 1 Oct and 12 Dec 2026 and the test values of tests/lib/progress-fixture.mjs. `choice` is the shared choice of Analyse.
const trendPlan = () => { const p = withTests(plan()); p.planning.entries = [{ id: "t1", kind: "test", from: "2026-10-01" }, { id: "t2", kind: "test", from: "2026-12-12" }]; return p; };
const view = async ({ p: plan_ = trendPlan(), width = 375, scheme = "light", hold = false, fail = false, choice = null, ms = MEASURES, failMeasures = false } = {}) => {
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
  const p = await context.newPage();
  p.errors = [];
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main class="wrap"><section id="app"></section></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  await p.addScriptTag({ path: viewJs });
  await p.evaluate(([pl, h, f, cat, now, ch, mlist, fm]) => {
    window.__reads = 0; window.__measuresAsked = []; window.__release = null; window.__choice = ch;
    window.__store = {
      plan: () => { window.__reads++; if (f) return Promise.reject(Object.assign(new Error("read failed"), { code: "unavailable" })); return h ? new Promise((res) => { window.__release = () => res(structuredClone(pl)); }) : Promise.resolve(structuredClone(pl)); },
      measures: (from, to) => { window.__measuresAsked.push([from, to]); if (fm) return Promise.reject(new Error("measures failed")); return Promise.resolve(mlist.filter((m) => (from === null || m.date >= from) && (to === null || m.date <= to))); },
    };
    window.__inst = null;
    window.__show = () => {
      window.__inst = window.TrendsView.showTrends(window.__inst, { store: window.__store, cat, now, ...(window.__choice ? { choice: window.__choice } : {}) });
      const h1 = Object.assign(document.createElement("h1"), { className: "view-title", textContent: "Trends" });
      document.getElementById("app").replaceChildren(h1, ...window.__inst.kids);
    };
    window.__show();
  }, [plan_, hold, fail, catalog(), NOW, choice, ms, failMeasures]);
  return { p, context };
};
const state = (p, s) => p.waitForFunction((x) => document.querySelector("#app .analyse")?.dataset.state === x, s, T);
const charted = (p) => p.waitForFunction(() => document.querySelectorAll(".trend svg circle").length > 0, null, T);
const QUARTER = { kind: "quarter", back: 0 };
const charts = (p) => p.locator(".trend").evaluateAll((l) => l.map((c) => ({
  id: c.dataset.test, title: c.querySelector("h4").textContent, latest: [...c.querySelectorAll(".trend-latest li")].map((li) => li.textContent),
  dots: c.querySelectorAll("svg circle").length, lines: c.querySelectorAll("svg polyline").length, dashes: [...c.querySelectorAll("svg line")].map((x) => x.querySelector("title")?.textContent),
  empty: c.querySelector(".trend-empty")?.textContent ?? null, dates: c.querySelector(".trend-dates")?.textContent ?? null, svgText: c.querySelectorAll("svg text").length,
})));
const chipsOf = (p) => p.locator(".dock button").evaluateAll((l) => l.map((b) => b.getAttribute("aria-label") ?? b.textContent));
const labelOf = (p) => p.locator(".period-nav .datetext").innerText();

await check("AN48", "one chart for each test value in plan order under the heading Trends and no second heading: title, latest line, a dot for each measure, dates", async () => {
  const { p, context } = await view({ choice: QUARTER });
  await state(p, "ready");
  eq([await p.locator("#app h1").innerText(), await p.locator(".analyse h2").count()], ["Trends", 0], "the view title and no second heading");
  const cs = await charts(p);
  eq(cs.map((c) => [c.id, c.title]), [["push-test", "Set A (Exercise B)"], ["grip-test", "Set C (Exercise F)"], ["weight-test", "Weight test (kg)"], ["strength-test", "Set B (kg)"]], "plan order and titles");
  eq(cs[0].latest, ["7 reps"], "latest of the ladder: number and unit, no step");
  eq([cs[0].dots, cs[0].lines, cs[0].dates], [4, 1, "5 Oct – 14 Dec"], "four dots, one line, the dates");
  eq(cs[2].latest, ["63.5 kg"], "own value");
  eq(cs.map((c) => c.svgText), [0, 0, 0, 0], "no text in the svg");
  eq(await p.evaluate(() => getComputedStyle(document.querySelector(".trend svg polyline")).stroke), await p.evaluate(() => { const e = document.createElement("i"); e.style.color = getComputedStyle(document.documentElement).getPropertyValue("--accent"); document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; }), "the line uses --accent");
  eq(p.errors, [], "no console error");
  await context.close();
});
await check("AN49", "a dashed line between two dots where the step changed, with the new step in its hover text; none on an own value", async () => {
  const { p, context } = await view({ choice: QUARTER });
  await state(p, "ready");
  eq((await charts(p)).map((c) => c.dashes), [["New step: Exercise B"], [], [], []], "dashes");
  eq(await p.locator(".trend svg line").first().evaluate((l) => [l.getAttribute("stroke-dasharray"), getComputedStyle(l).stroke !== getComputedStyle(document.querySelector(".trend polyline")).stroke]), ["3 3", true], "dashed and muted");
  await context.close();
});
await check("AN50", "the charts follow the period; a test value with no measure keeps its chart with the line; the store gets the dates of each period, All time with no first date", async () => {
  const { p, context } = await view();
  await state(p, "ready");
  let cs = await charts(p);
  eq(cs.map((c) => [c.id, c.dots, c.lines, c.empty]), [["push-test", 1, 0, null], ["grip-test", 0, 0, "No value in this period."], ["weight-test", 1, 0, null], ["strength-test", 0, 0, "No value in this period."]], "cycle: one dot, no line; grip and strength have none");
  eq([cs[1].title, cs[3].title], ["Set C", "Set B (kg)"], "an empty chart keeps its name: no brackets for a ladder test, the unit for an own value");
  await p.getByRole("button", { name: "Previous period" }).click();
  await p.waitForFunction(() => document.querySelector(".period-nav .datetext")?.textContent === "1 Oct – 11 Dec", null, T);
  await p.waitForFunction(() => document.querySelector(".trend[data-test=grip-test] svg") !== null, null, T);
  eq((await charts(p)).map((c) => [c.id, c.dots]), [["push-test", 3], ["grip-test", 4], ["weight-test", 2], ["strength-test", 1]], "the cycle before");
  await p.getByRole("button", { name: "All time", exact: true }).click();
  await p.waitForFunction(() => document.querySelector(".trend[data-test=push-test]")?.querySelectorAll("circle").length === 4, null, T);
  eq(await p.evaluate(() => window.__measuresAsked), [["2026-12-12", "2026-12-25"], ["2026-10-01", "2026-12-11"], [null, "2026-12-25"]], "the range asked for each period");
  await context.close();
});
await check("AN51", "two sides draw two lines in one chart with a latest line for each side and a swatch; one side shows no word", async () => {
  const { p, context } = await view({ choice: QUARTER });
  await state(p, "ready");
  const cs = await charts(p);
  eq([cs[1].lines, cs[1].dots, cs[1].latest], [2, 4, ["Left: 14 seconds", "Right: 11 seconds"]], "grip");
  eq(cs[0].latest[0].startsWith("Left") || cs[0].latest[0].startsWith("Right"), false, "no side word on a single value");
  eq(await p.locator(".trend[data-test=grip-test] .trend-latest li").evaluateAll((l) => l.map((li) => getComputedStyle(li, "::before").backgroundColor)).then((c) => new Set(c).size), 2, "two swatch colours");
  await context.close();
});
await check("AN54", "the dock holds the four period chips and no Hide repeats; the picker stands above the charts; a page that gets the same choice object shows the period of the other views, and a press writes it", async () => {
  const { p, context } = await view({ choice: { kind: "quarter", back: 1 } });
  await state(p, "ready");
  eq(await chipsOf(p), ["All time", "Cycle", "Quarter", "Year"], "the chips");
  eq(await p.getByRole("button", { name: "Hide repeats" }).count(), 0, "no Hide repeats");
  eq(await labelOf(p), "Q3 2026", "the choice of the other views");
  eq(await p.evaluate(() => { const n = document.querySelector(".period-nav"), g = document.querySelector(".spark-grid"); return n.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING ? "above" : "below"; }), "above", "the picker stands above the charts");
  await p.getByRole("button", { name: "Next period" }).click();
  eq(await p.evaluate(() => window.__choice), { kind: "quarter", back: 0 }, "a step writes the choice");
  await p.getByRole("button", { name: "Year", exact: true }).click();
  eq(await p.evaluate(() => window.__choice), { kind: "year", back: 0 }, "a chip writes the choice");
  await context.close();
});
await check("AN55", "no plan data, no test value, a failed read of the plan or of the measures, and a read that has not ended", async () => {
  let c = await view({ p: { strategy: { text: "s" } } });
  await state(c.p, "empty");
  eq([await c.p.locator(".analyse .empty").innerText(), await c.p.locator(".trend").count(), await c.p.locator(".dock").count(), await c.p.locator(".period-nav").count()], ["No Plan data yet.", 0, 0, 0], "no plan");
  await c.context.close();
  c = await view({ p: plan() });
  await state(c.p, "ready");
  eq([await c.p.locator(".analyse .empty").innerText(), await c.p.locator(".trend").count(), await c.p.evaluate(() => window.__measuresAsked.length), await c.p.locator(".dock").count(), await c.p.locator(".period-nav").count()], ["No test values in Program.", 0, 0, 1, 1], "no test value: the line, no read, the bar stays");
  await c.context.close();
  c = await view({ fail: true });
  await state(c.p, "failed");
  eq([await c.p.locator(".analyse .err").innerText(), await c.p.locator(".trend").count(), c.p.errors.length], ["The trends did not load. Try again later.", 0, 1], "plan read failed");
  await c.context.close();
  c = await view({ failMeasures: true });
  await state(c.p, "failed");
  eq([await c.p.locator(".analyse .err").innerText(), await c.p.locator(".trend").count()], ["The trends did not load. Try again later.", 0], "measure read failed");
  await c.context.close();
  c = await view({ hold: true });
  eq([await c.p.locator("#app h1").innerText(), await c.p.locator(".trend").count(), await c.p.locator(".analyse").getAttribute("data-state")], ["Trends", 0, "loading"], "loading");
  await c.p.evaluate(() => window.__release());
  await state(c.p, "ready");
  await c.p.evaluate(() => window.__show());
  eq(await c.p.evaluate(() => window.__reads), 1, "another render gives the same nodes, one read");
  await c.context.close();
});
for (const scheme of ["light", "dark"]) {
  await check("AN53", `${scheme}: no sideways scroll at 375 and 320 px, one column, the dark tokens, the picker 44 px high, the dock chips at least 44 px`, async () => {
    for (const width of [375, 320]) {
      const { p, context } = await view({ width, scheme, choice: QUARTER });
      await state(p, "ready");
      await charted(p);
      await noHorizontalScroll(p, `Trends at ${width}`);
      if (scheme === "dark") await darkTokens(p, `Trends at ${width}`, [{ selector: ".trend", prop: "backgroundColor", isNot: "rgb(255, 255, 255)" }]);
      eq(await p.locator(".spark-grid").evaluate((g) => new Set([...g.children].map((c) => Math.round(c.getBoundingClientRect().left))).size), 1, `one column at ${width}`);
      const sizes = await p.evaluate(() => ({ nav: document.querySelector(".period-nav").getBoundingClientRect().height, chips: [...document.querySelectorAll(".dock .chip")].map((c) => Math.round(c.getBoundingClientRect().height)), dock: getComputedStyle(document.querySelector(".dock")).position }));
      eq([sizes.nav, sizes.dock, sizes.chips.every((h) => h >= 44)], [44, "fixed", true], `sizes at ${width}`);
      if (width === 375 && SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `trends-tab-${scheme}.png`) }); }
      await context.close();
    }
  });
}
await check("AN53", "at 1100 px the charts stand in columns of at least 240 px", async () => {
  const { p, context } = await view({ width: 1100, choice: QUARTER });
  await state(p, "ready");
  const g = await p.locator(".spark-grid").evaluate((grid) => ({ cols: new Set([...grid.children].map((c) => Math.round(c.getBoundingClientRect().left))).size, min: Math.min(...[...grid.children].map((c) => c.getBoundingClientRect().width)) }));
  if (g.cols < 2 || g.min < 240) throw new Error(`columns ${g.cols}, narrowest chart ${g.min}`);
  await context.close();
});

await browser.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
