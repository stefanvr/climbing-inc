// Drives AN1, AN14 to AN19, AN21 to AN28 and AN31 (scenarios/analyse.md) on a fixture page: the view function of src/stats-view.ts with a fake store that the
// check controls, rendered with the stylesheet of the app, without sign-in and without the emulators. The decisions (which routes
// count, the tiles, the rows, the repeats filter) are proved in stats-data; this check proves that the view calls them and shows the
// result, and that the layout holds. Set STATS_SHOTS to a folder to write screenshots.
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { ONLY_REPEATS, PERIOD_NOW, PERIOD_PLAN, PERIOD_ROUTES, ROUTES, ROWS, ROWS_NO_REPEATS, TILES, items } from "./lib/stats-fixture.mjs";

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
const view = async ({ routes = items(), plan = null, now = "2026-04-02", width = 375, height = 900, scheme = "light", hold = false, fail = false, failPlan = false, choice = null, origin = false } = {}) => {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  const p = await context.newPage();
  p.errors = [];
  if (origin) { // a page with an origin has a local storage; about:blank has none
    await context.route("http://localhost:9/**", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
    await p.goto("http://localhost:9/");
  }
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main class="wrap"><section id="app"></section></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  for (const f of [viewJs, modelJs]) await p.addScriptTag({ path: f });
  await p.evaluate(([rs, h, f, pl, fp, nw, ch]) => {
    window.__choice = ch;
    window.__items = rs; window.__reads = 0; window.__planReads = 0; window.__release = null;
    window.__store = { plan: () => {
      window.__planReads++;
      return fp ? Promise.reject(Object.assign(new Error("read failed"), { code: "unavailable" })) : Promise.resolve(structuredClone(pl));
    }, all: () => {
      window.__reads++;
      if (f) return Promise.reject(Object.assign(new Error("read failed"), { code: "unavailable" }));
      if (h) return new Promise((res) => { window.__release = () => res(structuredClone(window.__items)); });
      return Promise.resolve(structuredClone(window.__items));
    } };
    window.__inst = null;
    window.__show = () => {
      window.__inst = window.StatsView.showStats(window.__inst, { store: window.__store, now: nw, ...(window.__choice ? { choice: window.__choice } : {}) });
      const h1 = Object.assign(document.createElement("h1"), { className: "view-title", textContent: "Stats" });
      document.getElementById("app").replaceChildren(h1, ...window.__inst.kids);
    };
    window.__show();
  }, [routes, hold, fail, plan, failPlan, now, choice]);
  return { p, context };
};
const state = (p, s) => p.waitForFunction((x) => document.querySelector("#app .analyse")?.dataset.state === x, s, T);
const tiles = (p) => p.locator("#stats .stat").evaluateAll((l) => l.map((e) => [e.querySelector("b").textContent, e.querySelector("span").textContent]));
const table = (p) => p.locator("table.grades tbody tr").evaluateAll((l) => l.map((r) => [...r.children].map((c, i) => (i > 1 ? Number(c.textContent) : c.textContent))));
const heads = (p) => p.locator("table.grades thead th").evaluateAll((l) => l.map((e) => e.textContent)); // the CSS makes them upper case
const button = (p) => p.locator(".dock").getByRole("button", { name: /Hide repeats$/ }); // the check mark of an on chip is part of the name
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
  eq(await p.locator("#app h2").allTextContents(), ["Ascents by grade and style", "Table"], "headings");
  eq(await heads(p), ["Grade", "Rope", "OS", "FL", "RP", "Go", "Sends", "First"], "columns");
  eq(await table(p), ROWS, "rows");
  eq(await p.locator(".legend li").allInnerTexts(), ["OS", "FL", "RP", "Go", "Hide goes"], "legend above the chart");
  eq(await p.evaluate(() => { const l = document.querySelector(".legend"), c = document.querySelector(".chart"); return !!(l.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING); }), true, "the legend stands above the chart");
  eq(await p.evaluate(() => {
    const s = [...document.querySelectorAll(".chart svg > text")].map((t) => t.textContent);
    return s.slice(0, 2);
  }), ["Lead", "Top-rope"], "side captions");
  // The domain's pyramid rows, drawn: hardest grade on top, lead bars left of the middle, top-rope bars right of it, OS at the middle.
  eq(await bars(p), ["6a+ top go 1", "6a lead rp 1", "5b lead fl 1", "5b lead go 1", "5a top os 1", "5a top rp 1"], "segments");
  eq(await sendsText(p), ["6a+ top 0", "6a lead 1", "5b lead 1", "5a top 2"], "the send count after each bar");
  const geo = await p.evaluate(() => {
    const mid = Number(document.querySelector(".chart svg").getAttribute("viewBox").split(" ")[2]) / 2, r = (g, s, k) => { const e = document.querySelector(`.chart rect[data-grade="${g}"][data-side="${s}"][data-kind="${k}"]`).getBBox(); return e; };
    const y = (g) => document.querySelector(`.chart text[data-grade-label="${g}"]`).getBBox().y;
    const fl = r("5b", "lead", "fl"), go = r("5b", "lead", "go"), os = r("5a", "top", "os"), rp = r("5a", "top", "rp"), lead6 = r("6a", "lead", "rp");
    return { leftOfMid: fl.x + fl.width <= mid && go.x + go.width <= fl.x + 0.5, rightOfMid: os.x >= mid && rp.x >= os.x + os.width - 0.5, order: y("6a+") < y("6a") && y("6a") < y("5b") && y("5b") < y("5a"), lead6: lead6.x + lead6.width <= mid };
  });
  eq(geo, { leftOfMid: true, rightOfMid: true, order: true, lead6: true }, "geometry");
  await context.close();
});
await check("AN15", "Hide repeats is a toggle chip that keeps its label and is pressed while the repeats are out; the tiles keep all; the chip keeps the focus; a second press brings them back", async () => {
  const { p, context } = await view();
  await state(p, "ready");
  eq(await button(p).getAttribute("aria-pressed"), "false", "not pressed");
  await button(p).focus();
  await button(p).click();
  eq(await button(p).innerText(), "Hide repeats", "label");
  eq(await button(p).getAttribute("aria-pressed"), "true", "pressed");
  eq(await table(p), ROWS_NO_REPEATS, "rows without repeats");
  eq(await bars(p), ["6a+ top go 1", "6a lead rp 1", "5b lead fl 1", "5b lead go 1", "5a top os 1"], "bars without the repeat");
  eq(await tiles(p), TILES, "tiles");
  eq(await p.evaluate(() => document.activeElement?.textContent), "Hide repeats", "focus");
  eq(await p.getByText("Show repeats").count(), 0, "no Show repeats text");
  await button(p).click();
  eq(await button(p).getAttribute("aria-pressed"), "false", "not pressed again");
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
  eq(await button(ok.p).getAttribute("aria-pressed"), "true", "the choice stays");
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
    const { p, context } = await view({ width, scheme, routes: items(PERIOD_ROUTES), plan: PERIOD_PLAN, now: PERIOD_NOW });
    await state(p, "ready");
    eq(await overflow(p), 0, "overflow");
    const boxes = await p.evaluate(() => [".chart", ".scroll"].map((s) => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return r.right <= window.innerWidth + 0.5 && r.left >= -0.5; }));
    eq(boxes, [true, true], "boxes inside the page");
    // The period rows (AN19): the chips wrap inside the page, the stepper stays on one line inside the page.
    const rowsFit = await p.evaluate(() => [".chips.period", ".daynav.period-nav"].map((q) => {
      const e = document.querySelector(q), r = e.getBoundingClientRect();
      return r.left >= -0.5 && r.right <= window.innerWidth + 0.5 && e.scrollWidth <= e.clientWidth && [...e.querySelectorAll("button, .datepick")].every((c) => { const b = c.getBoundingClientRect(); return b.right <= window.innerWidth + 0.5 && b.left >= -0.5 && b.height >= 44; });
    }));
    eq(rowsFit, [true, true], "period rows inside the page, controls at least 44 px high");
    const dark = await p.evaluate(() => { const m = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number); return m[0] + m[1] + m[2] < 300; });
    eq(dark, scheme === "dark", "dark tokens");
    const fills = await p.evaluate(() => [...document.querySelectorAll(".chart rect")].map((r) => getComputedStyle(r).fill));
    eq(fills.every((f) => f && f !== "none" && f !== "rgb(0, 0, 0)"), true, "bars have a token fill");
    eq(await p.evaluate(() => Math.round(document.querySelector(".dock button.toggle").getBoundingClientRect().height) >= 44), true, "toggle chip height");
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
// The periods on the fixture page: PERIOD_ROUTES, the plan record PERIOD_PLAN and "today" 22 Dec 2026.
const periodPage = (o = {}) => view({ routes: items(PERIOD_ROUTES), plan: PERIOD_PLAN, now: PERIOD_NOW, ...o });
const chip = (p, name) => p.locator(".chips.period").getByRole("button", { name, exact: true });
const label = (p) => p.locator(".period-nav .datetext").innerText();
const arrow = (p, which) => p.getByRole("button", { name: which === "prev" ? "Previous period" : "Next period" });
const pressed = (p) => p.locator(".chips.period .chip[aria-pressed=true]").evaluateAll((l) => l.map((b) => b.getAttribute("aria-label") ?? b.textContent)); // the full name, as a screen reader says it
const TILES_CYCLE = [["Dec 2026", "Start"], ["5c+", "Highest: top-rope"], ["6c", "Highest: lead"], ["3", "Ascents logged"], ["67%", "First sends (2 of 3)"], ["67%", "Lead share (2 of 3)"]];
const TILES_Q3 = [["Sep 2026", "Start"], ["6b", "Highest: top-rope"], ["6b+", "Highest: lead"], ["2", "Ascents logged"], ["100%", "First sends (2 of 2)"], ["50%", "Lead share (1 of 2)"]];
await check("AN21", "Stats opens on the Cycle chip with the current cycle: the four chips, one pressed, the label with the dates, and the tiles, chart and table of its routes only", async () => {
  const { p, context } = await periodPage();
  await state(p, "ready");
  // At 375 px (the mobile rule, up to 599 px) the short names show; the accessible names stay in full (AN21, backlog #108).
  eq(await p.locator(".chips.period .chip").allInnerTexts(), ["All", "Cycle", "Q", "Year"], "chips, short names");
  eq(await p.locator(".chips.period .chip").evaluateAll((l) => l.map((b) => b.getAttribute("aria-label") ?? b.textContent)), ["All time", "Cycle", "Quarter", "Year"], "accessible names");
  eq(await p.getByRole("button", { name: "All time", exact: true }).count() + await p.getByRole("button", { name: "Quarter", exact: true }).count(), 2, "buttons found by the full names");
  eq(await p.locator(".chips.period").getAttribute("aria-label"), "Period", "group name");
  eq(await p.locator(".chips.period .chip.toggle").count(), 0, "the toggle chip is not in the Period group");
  const wide = await periodPage({ width: 700 });
  await state(wide.p, "ready");
  eq(await wide.p.locator(".chips.period .chip").allInnerTexts(), ["All time", "Cycle", "Quarter", "Year"], "chips, full names from 600 px");
  await wide.context.close();
  eq(await pressed(p), ["Cycle"], "pressed");
  eq(await label(p), "14 Dec – 22 Dec", "label");
  eq(await tiles(p), TILES_CYCLE, "tiles");
  eq(await table(p), [["5c+", "TR", 1, 0, 0, 0, 1, 1], ["6b", "Lead", 0, 0, 1, 0, 1, 0], ["6c", "Lead", 1, 0, 0, 0, 1, 1]], "rows");
  eq(await bars(p), ["6c lead os 1", "6b lead rp 1", "5c+ top os 1"], "the chart follows the period");
  eq(await p.evaluate(() => [window.__reads, window.__planReads]), [1, 1], "one read of the routes and one of the plan");
  await context.close();
});
await check("AN43", "the shared choice: Stats shows the period of the choice object and writes a chip and a step to it; a choice past the first period is clamped", async () => {
  const { p, context } = await periodPage({ choice: { kind: "quarter", back: 1 } });
  await state(p, "ready");
  eq([await pressed(p), await label(p), (await tiles(p))[3][0]], [["Quarter"], "Q3 2026", "2"], "the period of the choice");
  await arrow(p, "next").click();
  eq(await p.evaluate(() => window.__choice), { kind: "quarter", back: 0 }, "a step writes the choice");
  await chip(p, "Year").click();
  eq(await p.evaluate(() => window.__choice), { kind: "year", back: 0 }, "a chip writes the choice");
  await context.close();
  const c = await periodPage({ choice: { kind: "year", back: 9 } });
  await state(c.p, "ready");
  eq([await label(c.p), await c.p.evaluate(() => window.__choice)], ["2025", { kind: "year", back: 1 }], "clamped to the first year with a route");
  await c.context.close();
});
await check("AN28", "a chip changes the period: Quarter shows Q4 2026, Year shows 2026, All time has no stepper; the tiles follow", async () => {
  const { p, context } = await periodPage();
  await state(p, "ready");
  await chip(p, "Quarter").click();
  eq([await pressed(p), await label(p)], [["Quarter"], "Q4 2026"], "quarter");
  await chip(p, "Year").click();
  eq([await pressed(p), await label(p), (await tiles(p))[0], (await tiles(p))[3]], [["Year"], "2026", ["Jan 2026", "Start"], ["8", "Ascents logged"]], "year");
  eq(await p.getByRole("button", { name: "Year to date" }).count(), 0, "no chip Year to date");
  await chip(p, "Year").click();
  eq(await pressed(p), ["Year"], "a press on the pressed chip keeps it pressed");
  await chip(p, "All time").click();
  eq([await pressed(p), await p.locator(".period-nav").count(), (await tiles(p))[0], (await tiles(p))[3]], [["All time"], 0, ["Nov 2025", "Start"], ["9", "Ascents logged"]], "all time");
  await chip(p, "Cycle").click();
  eq([await label(p), await tiles(p)], ["14 Dec – 22 Dec", TILES_CYCLE], "back on the current cycle");
  eq(await p.evaluate(() => [window.__reads, window.__planReads]), [1, 1], "no new read");
  await context.close();
});
await check("AN28", "the arrows step the period: previous goes back, next goes forward and is disabled at the current period, previous is disabled at the first period with a route; the pressed arrow keeps the focus", async () => {
  const { p, context } = await periodPage();
  await state(p, "ready");
  await chip(p, "Quarter").click();
  eq([await arrow(p, "next").isDisabled(), await arrow(p, "prev").isDisabled()], [true, false], "at the current quarter");
  await arrow(p, "prev").focus();
  await arrow(p, "prev").click();
  eq([await label(p), await tiles(p), await arrow(p, "next").isDisabled()], ["Q3 2026", TILES_Q3, false], "Q3");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Previous period", "focus stays");
  eq(await p.locator("#app [role=status]").innerText(), "Q3 2026", "announced");
  await arrow(p, "next").click();
  eq([await label(p), await arrow(p, "next").isDisabled()], ["Q4 2026", true], "back at Q4");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Previous period", "next became disabled: the focus moves to previous");
  for (let i = 0; i < 4; i++) await arrow(p, "prev").click();
  eq([await label(p), await arrow(p, "prev").isDisabled(), (await tiles(p))[3]], ["Q4 2025", true, ["1", "Ascents logged"]], "first quarter with a route");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Next period", "previous became disabled: the focus moves to next");
  await chip(p, "Year").click();
  await arrow(p, "prev").click();
  eq([await label(p), await arrow(p, "prev").isDisabled(), await arrow(p, "next").isDisabled()], ["2025", true, false], "year");
  await chip(p, "Cycle").click();
  for (let i = 0; i < 3; i++) await arrow(p, "prev").click();
  eq([await label(p), await arrow(p, "prev").isDisabled(), (await tiles(p))[0]], ["3 Nov – 19 Apr", true, ["Nov 2025", "Start"]], "first cycle");
  await arrow(p, "next").click();
  eq(await label(p), "20 Apr – 6 Sep", "next cycle");
  await context.close();
});
await check("AN28", "the Hide repeats chip works inside the period and its choice stays when the period changes", async () => {
  const { p, context } = await periodPage();
  await state(p, "ready");
  await button(p).click();
  eq(await table(p), [["5c+", "TR", 1, 0, 0, 0, 1, 1], ["6c", "Lead", 1, 0, 0, 0, 1, 1]], "the repeat is out");
  eq((await tiles(p))[3], ["3", "Ascents logged"], "the tiles keep the repeats");
  await chip(p, "Quarter").click();
  await arrow(p, "prev").click();
  eq([await button(p).getAttribute("aria-pressed"), await table(p)], ["true", [["6b", "TR", 0, 1, 0, 0, 1, 1], ["6b+", "Lead", 0, 1, 0, 0, 1, 1]]], "still hidden in Q3");
  await context.close();
});
await check("AN26", "a period without a route shows the line \"No routes in this period.\" with the chips and the arrows, and no tiles, chart, table or Hide repeats chip; stepping back brings the routes", async () => {
  const { p, context } = await periodPage({ now: "2027-01-03" });
  await state(p, "ready");
  eq([await label(p), (await tiles(p))[0]], ["14 Dec – 3 Jan", ["Dec 2026", "Start"]], "the cycle goes on");
  await chip(p, "Quarter").click();
  eq(await label(p), "Q1 2027", "label");
  eq(await p.locator("#app .empty").innerText(), "No routes in this period.", "line");
  eq(await p.locator("#stats, .chart, table, .legend button, .dock button.toggle:visible").count(), 0, "no body");
  eq([await p.locator(".chips.period .chip").count(), await arrow(p, "prev").isDisabled(), await arrow(p, "next").isDisabled()], [4, false, true], "chips and arrows stay");
  await arrow(p, "prev").click();
  eq([await label(p), (await tiles(p))[3]], ["Q4 2026", ["3", "Ascents logged"]], "Q4 2026 has its routes");
  await context.close();
});
await check("AN23", "with no plan record the cycle runs from the first logged route", async () => {
  const { p, context } = await periodPage({ plan: null });
  await state(p, "ready");
  eq([await label(p), await arrow(p, "prev").isDisabled(), (await tiles(p))[0], (await tiles(p))[3]], ["3 Nov – 22 Dec", true, ["Nov 2025", "Start"], ["9", "Ascents logged"]], "one cycle");
  await context.close();
});
await check("AN27", "a plan record that cannot be read gives the failed line and no stats", async () => {
  const { p, context } = await periodPage({ failPlan: true });
  await state(p, "failed");
  eq(await p.locator("#app .err").innerText(), "The stats did not load. Try again later.", "line");
  eq(await p.locator("#stats, .chart, table, .chips").count(), 0, "no stats");
  await context.close();
});
// AN31: the period chips stand in the bottom dock, as the exercise filter of Fitness (C37).
for (const width of [320, 360, 375, 1280]) {
  await check("AN31", `at ${width} px the period chips and the chip Hide repeats are the content of the bottom dock: fixed at the bottom, at least 44 px high, inside the dock, the end of the view clear of the dock, a press changes the period and does not scroll the page`, async () => {
    const { p, context } = await periodPage({ width, height: 700 });
    await state(p, "ready");
    await p.evaluate(() => { const d = document.createElement("div"); d.id = "filler"; d.style.height = "1800px"; document.querySelector(".period-body").after(d); }); // a long page: the filler stays in the view when the period changes
    const geo = () => p.evaluate(() => {
      const dock = document.querySelector(".dock"), chips = document.querySelector(".dock .chips.period-row"), d = dock?.getBoundingClientRect();
      const last = document.querySelector("#filler").getBoundingClientRect();
      return { n: document.querySelectorAll(".dock").length, inDock: !!dock?.contains(chips), pos: dock && getComputedStyle(dock).position, kids: dock?.children.length, chipsPos: getComputedStyle(chips).position,
        dockTop: d?.top, dockBottom: d?.bottom, h: innerHeight, endBottom: last.bottom, sw: document.documentElement.scrollWidth - innerWidth, y: scrollY,
        cb: [...chips.querySelectorAll(".chip")].map((b) => { const r = b.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height, over: b.scrollWidth > b.clientWidth + 1 }; }) };
    });
    const top = await geo();
    eq([top.n, top.inDock, top.pos, top.kids, top.chipsPos !== "sticky", top.cb.length], [1, true, "fixed", 1, true, 5], "one fixed dock with the four period chips and the toggle chip");
    eq(Math.abs(top.dockBottom - top.h) <= 1, true, "the dock is at the bottom");
    for (const c of top.cb) eq([c.h >= 43.5, c.l >= 0, c.r <= width, c.t >= top.dockTop, c.b <= top.dockBottom + 1, c.over], [true, true, true, true, true, false], `chip ${JSON.stringify(c)}`);
    await p.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await p.waitForTimeout(200);
    const end = await geo();
    eq([end.y > 500, Math.abs(end.dockBottom - end.h) <= 1, end.endBottom <= end.dockTop + 0.5, end.sw], [true, true, true, 0], "scrolled to the end: the dock stays, the end is clear of it, no sideways scroll");
    await p.evaluate(() => window.scrollTo({ top: 300, behavior: "instant" }));
    await p.waitForTimeout(100);
    await chip(p, "Quarter").click();
    await p.waitForTimeout(400);
    eq([await pressed(p), await label(p), await p.evaluate(() => scrollY)], [["Quarter"], "Q4 2026", 300], "a press changes the period and keeps the scroll position");
    if (width === 360 || width === 375) { // backlog #107: one row from 360 px, with Hide repeats pressed or not. No row count at 320 px: the check runs offline, so the web font does not load and the fallback font is narrower than on a phone.
      const rows = () => p.evaluate(() => new Set([...document.querySelectorAll(".dock .chip")].map((b) => Math.round(b.getBoundingClientRect().top))).size);
      const want = 1;
      eq(await rows(), want, `rows of chips, Hide repeats not pressed`);
      await button(p).click();
      eq(await rows(), want, `rows of chips, Hide repeats pressed`);
    }
    await shot(p, `stats-dock-${width}.png`);
    await context.close();
  });
}
await check("AN31", "a view with no routes shows no dock", async () => {
  const { p, context } = await view({ routes: [] });
  await state(p, "empty");
  eq(await p.locator(".dock, .chips").count(), 0, "no dock, no chips");
  await context.close();
});
await check("AN31", "the dock of Stats has the markup of the Fitness dock: a div with the class dock, holding one row of chips: the group Period, then the toggle chip Hide repeats as the last chip", async () => {
  const { p, context } = await periodPage();
  await state(p, "ready");
  eq(await p.evaluate(() => { const d = document.querySelector(".dock"), row = d.firstElementChild, g = row.children[0], t = row.children[1], all = [...d.querySelectorAll(".chip")]; return [d.tagName, d.className.split(" ").includes("dock"), d.children.length, row.className, g.className, g.getAttribute("role"), g.children.length, t.tagName, t.getAttribute("aria-pressed"), t.textContent, all[all.length - 1] === t, t.getAttribute("aria-label")]; }), ["DIV", true, 1, "chips period-row", "chips period", "group", 4, "BUTTON", "false", "Hide repeats", true, null], "dock markup");
  await context.close();
});
await check("AN19", "screenshots of the periods: Cycle and Quarter at 375 px and on a wide page", async () => {
  for (const [width, tag] of [[375, "375"], [1100, "desktop"]]) {
    const { p, context } = await periodPage({ width });
    await state(p, "ready");
    await shot(p, `stats-periods-cycle-${tag}.png`);
    await chip(p, "Quarter").click();
    await arrow(p, "prev").click();
    await shot(p, `stats-periods-quarter-${tag}.png`);
    await context.close();
  }
});
const diagram = (p) => p.locator(".legend .legend-tool button");
await check("AN60", "Hide goes is the last item of the legend, a small ghost button with a switching caption; pressed, the chart has no go segment, the tiles and the table keep the goes; a second press brings them back", async () => {
  const { p, context } = await view();
  await state(p, "ready");
  eq(await p.locator(".legend li:last-child").getByRole("button").count(), 1, "the chip is the last legend item");
  eq(await p.locator(".dock").getByText(/goes$/).count(), 0, "not in the dock");
  eq([await diagram(p).getAttribute("class"), await diagram(p).innerText()], ["ghost mini", "Hide goes"], "class and caption");
  eq(await diagram(p).getAttribute("aria-pressed"), "false", "not pressed");
  await diagram(p).focus();
  await diagram(p).click();
  eq(await diagram(p).innerText(), "Show goes", "caption while hidden");
  eq(await diagram(p).getAttribute("aria-pressed"), "true", "pressed");
  eq(await bars(p), ["6a lead rp 1", "5b lead fl 1", "5a top os 1", "5a top rp 1"], "bars without goes");
  eq(await sendsText(p), ["6a lead 1", "5b lead 1", "5a top 2"], "sends");
  eq(await table(p), ROWS, "the table keeps the goes");
  eq(await tiles(p), TILES, "tiles");
  eq(await p.evaluate(() => document.activeElement?.textContent), "Show goes", "focus");
  await diagram(p).click();
  eq(await diagram(p).innerText(), "Hide goes", "caption back");
  eq(await p.getByText("Diagram only").count(), 0, "no old label");
  eq(await bars(p), ["6a+ top go 1", "6a lead rp 1", "5b lead fl 1", "5b lead go 1", "5a top os 1", "5a top rp 1"], "bars back");
  await context.close();
});
await check("AN61", "only goes give the line No sends to show.; with Hide repeats too, the chart has neither", async () => {
  const { p, context } = await view({ routes: items([ROUTES[3]]) });
  await state(p, "ready");
  await diagram(p).click();
  eq(await p.locator(".chart").innerText(), "No sends to show.", "line");
  eq(await table(p), [["5b", "Lead", 0, 0, 0, 1, 0, 0]], "table keeps its row");
  await context.close();
  const b = await view();
  await state(b.p, "ready");
  await diagram(b.p).click();
  await button(b.p).click();
  eq(await bars(b.p), ["6a lead rp 1", "5b lead fl 1", "5a top os 1"], "neither goes nor repeats");
  eq(await table(b.p), ROWS_NO_REPEATS, "table without the repeat");
  await b.context.close();
});
await check("AN60", "screenshots of the legend with Hide goes in both states at 375 and 320 px, light and dark", async () => {
  for (const width of [375, 320]) for (const scheme of ["light", "dark"]) {
    const { p, context } = await view({ scheme, width });
    await state(p, "ready");
    eq(await overflow(p) <= 0, true, `no horizontal scroll at ${width} in ${scheme}`);
    const area = async (name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.locator(".legend").evaluate((e) => e.scrollIntoView({ block: "center" })); await p.screenshot({ path: join(SHOTS, name) }); } };
    await area(`stats-diagram-only-tweak-${width}-${scheme}-hide.png`);
    await diagram(p).click();
    await area(`stats-diagram-only-tweak-${width}-${scheme}-show.png`);
    await context.close();
  }
});
await check("AN62", "the choice is kept in the storage and holds across a period and a reload; a broken value means not pressed", async () => {
  const { p, context } = await view({ origin: true });
  await state(p, "ready");
  await diagram(p).click();
  eq(await p.evaluate(() => localStorage.getItem("climbing-inc.statsDiagramOnly")), "1", "stored");
  await p.locator(".dock .chip", { hasText: /^All$|All time/ }).first().click();
  eq(await diagram(p).getAttribute("aria-pressed"), "true", "after a period");
  await p.evaluate(() => { document.getElementById("app").replaceChildren(); window.__inst = null; window.__show(); });
  await state(p, "ready");
  eq(await diagram(p).getAttribute("aria-pressed"), "true", "after a reload of the view");
  await diagram(p).click();
  eq(await p.evaluate(() => localStorage.getItem("climbing-inc.statsDiagramOnly")), null, "removed");
  await p.evaluate(() => { localStorage.setItem("climbing-inc.statsDiagramOnly", "{"); document.getElementById("app").replaceChildren(); window.__inst = null; window.__show(); });
  await state(p, "ready");
  eq(await diagram(p).getAttribute("aria-pressed"), "false", "broken value");
  await context.close();
});
await browser.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
