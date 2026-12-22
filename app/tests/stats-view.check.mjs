// Drives AN1, AN14 to AN19 (scenarios/analyse.md) on a fixture page: the view function of src/stats-view.ts with a fake store that the
// check controls, rendered with the stylesheet of the app, without sign-in and without the emulators. The decisions (which routes
// count, the tiles, the rows, the repeats filter) are proved in stats-data; this check proves that the view calls them and shows the
// result, and that the layout holds. Set STATS_SHOTS to a folder to write screenshots.
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { ONLY_REPEATS, ROUTES, ROWS, ROWS_NO_REPEATS, TILES, items } from "./lib/stats-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const SHOTS = process.env.STATS_SHOTS;
const T = { timeout: 5000 };
let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "stats-view-"));
const bundle = async (entry, name, file) => {
  await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, file), emptyOutDir: true, minify: false, lib: { entry: SRC + entry, name, formats: ["iife"], fileName: file } } });
  return join(out, file, `${file}.iife.js`);
};
const viewJs = await bundle("stats-view.ts", "StatsView", "sv");
const modelJs = await bundle("stats.ts", "Stats", "sm");

const browser = await launchOffline(chromium);
// A page as the app has it. The fake store answers with `routes` (the stored items) at once, unless the check holds the read
// (`__hold`) or makes it fail (`__fail`). `__reads` counts the reads.
const view = async ({ routes = items(), width = 375, height = 900, scheme = "light", hold = false, fail = false } = {}) => {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  const p = await context.newPage();
  p.errors = [];
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main class="wrap"><section id="app"></section></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  for (const f of [viewJs, modelJs]) await p.addScriptTag({ path: f });
  await p.evaluate(([rs, h, f]) => {
    window.__items = rs; window.__reads = 0; window.__release = null;
    window.__store = { all: () => {
      window.__reads++;
      if (f) return Promise.reject(Object.assign(new Error("read failed"), { code: "unavailable" }));
      if (h) return new Promise((res) => { window.__release = () => res(structuredClone(window.__items)); });
      return Promise.resolve(structuredClone(window.__items));
    } };
    window.__inst = null;
    window.__show = () => {
      window.__inst = window.StatsView.showStats(window.__inst, { store: window.__store });
      const h1 = Object.assign(document.createElement("h1"), { className: "view-title", textContent: "Stats" });
      document.getElementById("app").replaceChildren(h1, ...window.__inst.kids);
    };
    window.__show();
  }, [routes, hold, fail]);
  return { p, context };
};
const state = (p, s) => p.waitForFunction((x) => document.querySelector("#app .analyse")?.dataset.state === x, s, T);
const tiles = (p) => p.locator("#stats .stat").evaluateAll((l) => l.map((e) => [e.querySelector("b").textContent, e.querySelector("span").textContent]));
const table = (p) => p.locator("table.grades tbody tr").evaluateAll((l) => l.map((r) => [...r.children].map((c, i) => (i > 1 ? Number(c.textContent) : c.textContent))));
const heads = (p) => p.locator("table.grades thead th").evaluateAll((l) => l.map((e) => e.textContent)); // the CSS makes them upper case
const button = (p) => p.getByRole("button", { name: /repeats$/ });
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shot = async (p, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, name), fullPage: true }); } };
// The bars of the chart as the view drew them: grade, side, kind and count of each segment.
const bars = (p) => p.locator(".chart svg rect").evaluateAll((l) => l.map((r) => `${r.dataset.grade} ${r.dataset.side} ${r.dataset.kind} ${r.dataset.n}`));
const sendsText = (p) => p.locator(".chart svg text[data-sends]").evaluateAll((l) => l.map((t) => `${t.dataset.grade} ${t.dataset.side} ${t.textContent}`));

await check("AN17", "while the read runs the view shows no stats; when it ends the stats show", async () => {
  const { p, context } = await view({ hold: true });
  await state(p, "loading");
  eq(await p.locator("#stats, .chart, table, .empty").count(), 0, "nothing yet");
  await p.evaluate(() => window.__release());
  await state(p, "ready");
  eq(await p.locator("#app h1").innerText(), "Stats", "heading");
  await context.close();
});
await check("AN1", "with no counted route the view shows the line \"No stats yet. They appear here once routes are logged.\" and no tiles, chart or table", async () => {
  for (const routes of [[], items([ROUTES[7], ROUTES[8]])]) {
    const { p, context } = await view({ routes });
    await state(p, "empty");
    eq(await p.locator("#app .empty").innerText(), "No stats yet. They appear here once routes are logged.", "line");
    eq(await p.locator("#stats, .chart, table, button").count(), 0, "no body");
    eq(p.errors, [], "console errors");
    await context.close();
  }
});
await check("AN14", "the view shows the six tiles, the chart with its legend and the table as the domain works them out for the routes of the store", async () => {
  const { p, context } = await view();
  await state(p, "ready");
  eq(await tiles(p), TILES.map(([v, l]) => [v, l]), "tiles");
  eq(await p.locator("#app h2").allInnerTexts(), ["Ascents by grade and style", "Table"], "headings");
  eq(await heads(p), ["Grade", "Rope", "OS", "FL", "RP", "Att.", "Sends", "First"], "columns");
  eq(await table(p), ROWS, "rows");
  eq(await p.locator(".legend li").allInnerTexts(), ["OS", "FL", "RP", "Attempt", "Hide repeats"], "legend above the chart, with the button");
  eq(await p.evaluate(() => { const l = document.querySelector(".legend"), c = document.querySelector(".chart"); return !!(l.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING); }), true, "the legend stands above the chart");
  eq(await p.evaluate(() => {
    const s = [...document.querySelectorAll(".chart svg > text")].map((t) => t.textContent);
    return s.slice(0, 2);
  }), ["Lead", "Top-rope"], "side captions");
  // The domain's pyramid rows, drawn: hardest grade on top, lead bars left of the middle, top-rope bars right of it, OS at the middle.
  eq(await bars(p), ["6a+ top att 1", "6a lead rp 1", "5b lead fl 1", "5b lead att 1", "5a top os 1", "5a top rp 1"], "segments");
  eq(await sendsText(p), ["6a+ top 0", "6a lead 1", "5b lead 1", "5a top 2"], "the send count after each bar");
  const geo = await p.evaluate(() => {
    const mid = Number(document.querySelector(".chart svg").getAttribute("viewBox").split(" ")[2]) / 2, r = (g, s, k) => { const e = document.querySelector(`.chart rect[data-grade="${g}"][data-side="${s}"][data-kind="${k}"]`).getBBox(); return e; };
    const y = (g) => document.querySelector(`.chart text[data-grade-label="${g}"]`).getBBox().y;
    const fl = r("5b", "lead", "fl"), att = r("5b", "lead", "att"), os = r("5a", "top", "os"), rp = r("5a", "top", "rp"), lead6 = r("6a", "lead", "rp");
    return { leftOfMid: fl.x + fl.width <= mid && att.x + att.width <= fl.x + 0.5, rightOfMid: os.x >= mid && rp.x >= os.x + os.width - 0.5, order: y("6a+") < y("6a") && y("6a") < y("5b") && y("5b") < y("5a"), lead6: lead6.x + lead6.width <= mid };
  });
  eq(geo, { leftOfMid: true, rightOfMid: true, order: true, lead6: true }, "geometry");
  await context.close();
});
await check("AN15", "Hide repeats takes the repeats out of the chart and the table and reads Show repeats; the tiles keep all; the button keeps the focus; a second press brings them back", async () => {
  const { p, context } = await view();
  await state(p, "ready");
  eq(await button(p).getAttribute("aria-pressed"), "false", "not pressed");
  await button(p).focus();
  await button(p).click();
  eq(await button(p).innerText(), "Show repeats", "label");
  eq(await button(p).getAttribute("aria-pressed"), "true", "pressed");
  eq(await table(p), ROWS_NO_REPEATS, "rows without repeats");
  eq(await bars(p), ["6a+ top att 1", "6a lead rp 1", "5b lead fl 1", "5b lead att 1", "5a top os 1"], "bars without the repeat");
  eq(await tiles(p), TILES, "tiles");
  eq(await p.evaluate(() => document.activeElement?.textContent), "Show repeats", "focus");
  await button(p).click();
  eq(await button(p).innerText(), "Hide repeats", "label back");
  eq(await table(p), ROWS, "rows back");
  eq(await p.evaluate(() => window.__reads), 1, "one read for the whole time");
  await context.close();
});
await check("AN16", "when only repeats are logged and they are hidden, the chart says \"Only repeats are logged so far.\" and the table has no rows", async () => {
  const { p, context } = await view({ routes: items(ONLY_REPEATS) });
  await state(p, "ready");
  eq(await p.locator(".chart svg").count(), 1, "the chart draws while repeats show");
  await button(p).click();
  eq(await p.locator(".chart").innerText(), "Only repeats are logged so far.", "line");
  eq(await p.locator(".chart svg").count(), 0, "no drawing");
  eq(await table(p), [], "no rows");
  eq((await tiles(p))[3], ["1", "Ascents logged"], "the tiles keep the repeat");
  await button(p).click();
  eq(await p.locator(".chart svg").count(), 1, "back");
  await context.close();
});
await check("AN17", "a read that fails shows the line \"The stats did not load. Try again later.\" and no stats; a render that comes from another read gives the same nodes back", async () => {
  const { p, context } = await view({ fail: true });
  await state(p, "failed");
  eq(await p.locator("#app .empty, #app .err").first().innerText(), "The stats did not load. Try again later.", "line");
  eq(await p.locator("#stats, .chart, table").count(), 0, "no stats");
  await context.close();
  const ok = await view();
  await state(ok.p, "ready");
  await button(ok.p).click();
  eq(await ok.p.evaluate(() => { const before = window.__inst; window.__show(); return [before === window.__inst, window.__reads]; }), [true, 1], "same instance, one read");
  eq(await button(ok.p).innerText(), "Show repeats", "the choice stays");
  await ok.context.close();
});
await check("AN18", "the tiles show 3 to a row on a wide page and 2 to a row at 375 px, filled by column: the three tiles of the first row stand in the left column", async () => {
  const wide = await view({ width: 1100 });
  await state(wide.p, "ready");
  const pos = (p) => p.locator("#stats .stat").evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }));
  const w = await pos(wide.p);
  eq([w[0][1] === w[1][1] && w[1][1] === w[2][1], w[3][1] === w[4][1] && w[4][1] === w[5][1], w[3][1] > w[0][1], w[0][0] < w[1][0] && w[1][0] < w[2][0]], [true, true, true, true], "3 per row");
  await shot(wide.p, "stats-desktop.png");
  await wide.context.close();
  const narrow = await view({ width: 375 });
  await state(narrow.p, "ready");
  const n = await pos(narrow.p);
  eq([n[0][0] === n[1][0] && n[1][0] === n[2][0], n[3][0] === n[4][0] && n[4][0] === n[5][0], n[3][0] > n[0][0], n[0][1] < n[1][1] && n[1][1] < n[2][1], n[3][1] === n[0][1]], [true, true, true, true, true], "2 columns, filled by column");
  await shot(narrow.p, "stats-375.png");
  await narrow.context.close();
});
for (const width of [375, 320]) for (const scheme of ["light", "dark"]) {
  await check("AN19", `at ${width} px, ${scheme}: no horizontal scroll of the page, nothing is wider than the chart or the table box and neither scrolls, the dark tokens in dark, the button is at least 32 px high`, async () => {
    const { p, context } = await view({ width, scheme });
    await state(p, "ready");
    eq(await overflow(p), 0, "overflow");
    const boxes = await p.evaluate(() => [".chart", ".scroll"].map((s) => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return r.right <= window.innerWidth + 0.5 && r.left >= -0.5; }));
    eq(boxes, [true, true], "boxes inside the page");
    const dark = await p.evaluate(() => { const m = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number); return m[0] + m[1] + m[2] < 300; });
    eq(dark, scheme === "dark", "dark tokens");
    const fills = await p.evaluate(() => [...document.querySelectorAll(".chart rect")].map((r) => getComputedStyle(r).fill));
    eq(fills.every((f) => f && f !== "none" && f !== "rgb(0, 0, 0)"), true, "bars have a token fill");
    eq(await p.evaluate(() => Math.round(document.querySelector(".legend button").getBoundingClientRect().height) >= 32), true, "button height");
    // The fit (AN19): nothing is wider than its box, neither box scrolls, the drawing has the width of its box at scale 1 (the text keeps its size), and the eight columns stay.
    const fit = await p.evaluate(() => {
      const bad = [];
      for (const box of document.querySelectorAll(".chart, .scroll")) {
        const b = box.getBoundingClientRect();
        if (box.scrollWidth > box.clientWidth) bad.push(`${box.className} scrolls ${box.scrollWidth} > ${box.clientWidth}`);
        for (const e of box.querySelectorAll("*")) { const r = e.getBoundingClientRect(); if (r.width > 0 && r.right > b.right + 0.5) bad.push(`${e.tagName}.${e.textContent.slice(0, 8)} right ${Math.round(r.right)} > ${Math.round(b.right)}`); }
      }
      const svg = document.querySelector(".chart svg"), ctm = svg.getScreenCTM();
      const ch = document.querySelector(".chart"), cs = getComputedStyle(ch), inner = ch.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      return { bad, scale: Math.round(ctm.a * 100) / 100, wide: Math.abs(svg.getBoundingClientRect().width - inner) < 1, cols: document.querySelectorAll("table.grades thead th").length };
    });
    eq(fit, { bad: [], scale: 1, wide: true, cols: 8 }, "fit");
    if (width === 375) await shot(p, `stats-${scheme}.png`);
    await context.close();
  });
}
await check("AN19", "a side with 300 routes at 320 px: the bar and its number stay inside the drawing, which stays inside its box", async () => {
  const many = Array.from({ length: 300 }, (_, i) => ({ id: `2026-03-02-app-${i + 1}`, data: { ...ROUTES[2], id: `2026-03-02-app-${i + 1}`, result: i % 3 ? "redpoint" : "flash", repeat: i % 5 === 0 } }));
  const { p, context } = await view({ width: 320, routes: many });
  await state(p, "ready");
  const g = await p.evaluate(() => {
    const svg = document.querySelector(".chart svg"), w = svg.viewBox.baseVal.width, box = document.querySelector(".chart");
    const edges = [...svg.querySelectorAll("rect, text")].map((e) => e.getBBox()).map((b) => [b.x, b.x + b.width]);
    return { inside: edges.every(([l, r]) => l >= -0.5 && r <= w + 0.5), boxScroll: box.scrollWidth - box.clientWidth, bars: svg.querySelectorAll("rect").length };
  });
  eq(g, { inside: true, boxScroll: 0, bars: 2 }, "300 routes");
  eq((await tiles(p))[3], ["300", "Ascents logged"], "ascents");
  await context.close();
});
await browser.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
