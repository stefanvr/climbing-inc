// Drives AN33, AN34, AN36 to AN38 and AN40 (scenarios/analyse.md) on a fixture page: the view function of src/progress-view.ts with a fake
// store that the check controls, rendered with the stylesheet of the app, without sign-in and without the emulators. The decisions (the
// cards, the step, the share, the status) are proved in progress-data; this check proves that the view calls them and shows the result,
// and that the layout and the colours hold. Set PROGRESS_SHOTS to a folder to write screenshots.
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { darkTokens, noHorizontalScroll } from "./lib/layout.mjs";
import { MEASURES, NOW, catalog, day, plan, withTests } from "./lib/progress-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const SHOTS = process.env.PROGRESS_SHOTS;
const T = { timeout: 5000 };
let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "progress-view-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "v"), emptyOutDir: true, minify: false, lib: { entry: SRC + "progress-view.ts", name: "ProgressView", formats: ["iife"], fileName: "v" } } });
const viewJs = join(out, "v", "v.iife.js");

// The days that give five statuses at once: Set A 13 of 14 (good), Set H 7 of 14 (fair), Set B 6 of 20 (low), Set D 1 of 14 (very low), Set C none (no data).
const dates = Array.from({ length: 14 }, (_, i) => `2026-12-${String(12 + i)}`);
const MIXED = Object.fromEntries(dates.map((d, i) => {
  const keys = [];
  if (i > 0) keys.push("exercise:set-a:ex-b");
  if (i % 2 === 0) keys.push("habit:habit-h");
  if (i < 6) keys.push("habit:habit-b");
  if (i === 13) keys.push("habit:habit-d");
  return [d, day(d, keys)];
}));

const browser = await launchOffline(chromium);
// `days` maps a date to its stored day; the fake store answers at once unless the check holds the read or makes it fail.
// The default plan has a test on 12 Dec 2026, so that the current cycle is the 14 days of the days above. `choice` is the shared choice of Analyse
// (src/period.ts): a page that passes the same object to another view shows the same period.
const withTest = (p = plan(), from = "2026-12-12") => { p.planning.entries = [{ id: "t", kind: "test", from }]; return p; };
const view = async ({ p: plan_ = withTest(), days = MIXED, width = 375, scheme = "light", hold = false, fail = false, choice = null, now = NOW, ms = MEASURES, failMeasures = false } = {}) => {
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
  const p = await context.newPage();
  p.errors = [];
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main class="wrap"><section id="app"></section></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  await p.addScriptTag({ path: viewJs });
  await p.evaluate(([pl, ds, h, f, cat, now, ch, mlist, fm]) => {
    window.__reads = 0; window.__measuresAsked = []; window.__release = null; window.__asked = []; window.__choice = ch;
    window.__store = {
      plan: () => { window.__reads++; if (f) return Promise.reject(Object.assign(new Error("read failed"), { code: "unavailable" })); return h ? new Promise((res) => { window.__release = () => res(structuredClone(pl)); }) : Promise.resolve(structuredClone(pl)); },
      measures: (from, to) => { window.__measuresAsked.push([from, to]); if (fm) return Promise.reject(new Error("measures failed")); return Promise.resolve(mlist.filter((m) => (from === null || m.date >= from) && (to === null || m.date <= to))); },
      days: (list) => { window.__asked.push(list); return Promise.resolve(list.map((d) => ds[d] ?? null)); },
    };
    window.__inst = null;
    window.__show = () => {
      window.__inst = window.ProgressView.showProgress(window.__inst, { store: window.__store, cat, now, ...(window.__choice ? { choice: window.__choice } : {}) });
      const h1 = Object.assign(document.createElement("h1"), { className: "view-title", textContent: "Progress" });
      document.getElementById("app").replaceChildren(h1, ...window.__inst.kids);
    };
    window.__show();
  }, [plan_, days, hold, fail, catalog(), now, choice, ms, failMeasures]);
  return { p, context };
};
const state = (p, s) => p.waitForFunction((x) => document.querySelector("#app .analyse")?.dataset.state === x, s, T);
const shot = async (p, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, name), fullPage: true }); } };
const cardsOf = (p) => p.locator(".hcard").evaluateAll((l) => l.map((c) => ({
  quest: c.querySelector(".hname b").textContent,
  dash: c.querySelector(".hsep").textContent,
  step: c.querySelector(".hstep").textContent,
  words: c.querySelector(".sr").textContent.trim(),
  cls: [...c.classList].filter((x) => x.startsWith("h-")),
  segments: [...c.querySelectorAll(".hmeter li")].map((li) => [li.textContent, li.classList.contains("on")]),
  text: c.textContent,
})));

await check("AN33", "one card for each side quest of Program, in plan order, under the heading \"Side quest steps\"", async () => {
  const { p, context } = await view();
  await state(p, "ready");
  eq(await p.locator(".analyse h2").innerText(), "SIDE QUEST STEPS", "heading (the CSS makes it upper case)");
  eq(await p.locator(".analyse h2").evaluate((e) => e.textContent), "Side quest steps", "heading text");
  eq((await cardsOf(p)).map((c) => c.quest), ["Set B", "Set A", "Set H", "Set C", "Set D"], "plan order");
  eq(p.errors, [], "no console error");
  await context.close();
});
await check("AN34", "the header reads quest name, a muted dash and the step name; no percentage, no badge; the bar has a segment for each step, filled up to the current step", async () => {
  const { p, context } = await view();
  await state(p, "ready");
  const cs = await cardsOf(p);
  const a = cs[1];
  eq([a.quest, a.dash, a.step], ["Set A", " — ", "Exercise B"], "header");
  eq(a.segments, [["1", true], ["2", true], ["3", false]], "bar of set-a");
  eq(cs[0].segments, [["1", true], ["2", false]], "bar of set-b");
  eq(cs[3].segments, [["1", true]], "one step, one segment");
  eq(cs.every((c) => !/%|badge/.test(c.text)), true, "no percentage");
  eq(await p.locator(".hcard .hname b").first().evaluate((e) => getComputedStyle(e).fontWeight), "700", "the quest name is bold");
  eq(await p.locator(".hcard .hstep").first().evaluate((e) => getComputedStyle(e).fontWeight), "600", "the step is semibold");
  eq(await p.locator(".hcard .hsep").first().evaluate((e) => getComputedStyle(e).color === getComputedStyle(document.body).color), false, "the dash is muted");
  eq(await p.locator(".hmeter li[aria-current], .hmeter li.ring").count(), 0, "no mark on the current segment");
  await context.close();
});
await check("AN36", "a card carries its status class and the status in words for a screen reader", async () => {
  const { p, context } = await view();
  await state(p, "ready");
  const cs = await cardsOf(p);
  eq(cs.map((c) => [c.quest, c.cls, c.words]), [
    ["Set B", ["h-alert"], "(low)"], ["Set A", ["h-ok"], "(good)"], ["Set H", ["h-caution"], "(fair)"], ["Set C", ["h-none"], "(no data)"], ["Set D", ["h-danger"], "(very low)"],
  ], "status");
  const hidden = await p.locator(".hcard .sr").first().evaluate((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
  eq(hidden, [1, 1], "the words are hidden from the eye");
  await context.close();
});
await check("AN37", "a side quest with nothing planned shows a grey card with the bar in neutral grey", async () => {
  const { p, context } = await view();
  await state(p, "ready");
  const grey = await p.locator(".hcard.h-none").evaluate((c) => ({ muted: getComputedStyle(c).getPropertyValue("--hc").trim(), seg: getComputedStyle(c.querySelector(".hmeter li.on")).backgroundColor, text: getComputedStyle(c.querySelector(".hstep")).color }));
  eq(grey.muted, "#69707e", "the neutral grey token");
  eq(grey.seg, "rgb(105, 112, 126)", "the filled segment is grey");
  await context.close();
});
await check("AN38", "a plan record without parts shows \"No Plan data yet.\"; a failed read shows the failure line; a read that has not ended shows no card; the view reads once", async () => {
  let c = await view({ p: { strategy: { text: "s" } } });
  await state(c.p, "empty");
  eq(await c.p.locator(".analyse .empty").innerText(), "No Plan data yet.", "no plan");
  eq(await c.p.locator(".hcard").count(), 0, "no card");
  await c.context.close();
  c = await view({ fail: true });
  await state(c.p, "failed");
  eq(await c.p.locator(".analyse .err").innerText(), "The progress did not load. Try again later.", "failed");
  eq(await c.p.locator(".hcard").count(), 0, "no card");
  eq(c.p.errors.length, 1, "one console error");
  await c.context.close();
  c = await view({ hold: true });
  eq([await c.p.locator("#app h1").innerText(), await c.p.locator(".hcard").count(), await c.p.locator(".analyse").getAttribute("data-state")], ["Progress", 0, "loading"], "loading");
  await c.p.evaluate(() => window.__release());
  await state(c.p, "ready");
  await c.p.evaluate(() => window.__show());
  eq([await c.p.evaluate(() => window.__reads), await c.p.locator(".hcard").count()], [1, 5], "another render gives the same nodes, one read");
  await c.context.close();
});
for (const scheme of ["light", "dark"]) {
  await check("AN40", `${scheme}: no sideways scroll at 375 and 320 px; one column on a phone; the status tokens; the step text reaches 4.5 to 1`, async () => {
    for (const width of [375, 320]) {
      const { p, context } = await view({ width, scheme });
      await state(p, "ready");
      await noHorizontalScroll(p, `Progress at ${width}`);
      if (scheme === "dark") await darkTokens(p, `Progress at ${width}`, [{ selector: ".hcard", prop: "backgroundColor", isNot: "rgb(255, 255, 255)" }]);
      const g = await p.locator(".hgrid").evaluate((grid) => ({
        gap: getComputedStyle(grid).columnGap, cols: new Set([...grid.children].map((c) => Math.round(c.getBoundingClientRect().left))).size,
      }));
      eq(g, { gap: "14px", cols: 1 }, `grid at ${width}`);
      if (width === 375) {
        const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return s.startsWith("color(") ? m.slice(0, 3).map((x) => x * 255) : m.slice(0, 3); };
        const lum = (c) => { const [r, g2, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g2 + 0.0722 * b; };
        const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
        const got = await p.locator(".hcard").evaluateAll((l) => l.map((c) => {
          const on = c.querySelector(".hmeter li.on");
          return { cls: c.className, bg: getComputedStyle(c).backgroundColor, step: getComputedStyle(c.querySelector(".hstep")).color, seg: getComputedStyle(on).backgroundColor, num: getComputedStyle(on).color, token: getComputedStyle(c).getPropertyValue("--hc").trim() };
        }));
        for (const c of got) {
          if (ratio(rgb(c.step), rgb(c.bg)) < 4.5) throw new Error(`${c.cls}: the step text is ${ratio(rgb(c.step), rgb(c.bg)).toFixed(2)} to 1 on the card`);
          if (ratio(rgb(c.num), rgb(c.seg)) < 4.5) throw new Error(`${c.cls}: the number is ${ratio(rgb(c.num), rgb(c.seg)).toFixed(2)} to 1 on its segment`);
        }
        const tokens = await p.evaluate(() => { const s = getComputedStyle(document.documentElement); return ["--ok", "--caution", "--alert-orange", "--danger"].map((t) => s.getPropertyValue(t).trim()); });
        eq(got.map((c) => c.token).filter((t) => t !== "#69707e" && t !== "#8d94a2").sort(), [...tokens].sort(), "the cards use the tokens ok, caution, alert-orange and danger");
        const yellow = got.find((c) => c.cls.includes("h-caution"));
        const ink = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--caution-ink").trim());
        eq([scheme, yellow.step === (await p.evaluate((i) => { const e = document.createElement("i"); e.style.color = i; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; }, ink))], [scheme, true], "the yellow step text is --caution-ink");
        if (scheme === "light") eq(yellow.step, "rgb(26, 26, 26)", "dark ink on light");
        await shot(p, `progress-${scheme}.png`);
      }
      await context.close();
    }
  });
}
await check("AN40", "at 1100 px the cards stand in columns of at least 260 px", async () => {
  const { p, context } = await view({ width: 1100 });
  await state(p, "ready");
  const g = await p.locator(".hgrid").evaluate((grid) => ({ cols: new Set([...grid.children].map((c) => Math.round(c.getBoundingClientRect().left))).size, min: Math.min(...[...grid.children].map((c) => c.getBoundingClientRect().width)) }));
  if (g.cols < 2 || g.min < 260) throw new Error(`columns ${g.cols}, narrowest card ${g.min}`);
  await context.close();
});

// The periods of Progress (AN42 to AN47). The plan has tests on 1 Oct and 12 Dec 2026; set-a ticks every second day of the quarter.
const QUARTER = (() => { const o = {}; for (let i = 0; i < 86; i++) { const d = new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10); if (i % 2 === 0) o[d] = day(d, ["exercise:set-a:ex-b"]); } return o; })();
const twoTests = () => { const p = plan(); p.planning.entries = [{ id: "t1", kind: "test", from: "2026-10-01" }, { id: "t2", kind: "test", from: "2026-12-12" }]; return p; };
const chipsOf = (p) => p.locator(".dock button").evaluateAll((l) => l.map((b) => b.getAttribute("aria-label") ?? b.textContent));
const pressed = (p) => p.locator(".chips.period .chip[aria-pressed=true]").evaluateAll((l) => l.map((b) => b.getAttribute("aria-label") ?? b.textContent));
const labelOf = (p) => p.locator(".period-nav .datetext").innerText();
const statuses = (p) => p.locator(".hcard").evaluateAll((l) => l.map((c) => c.dataset.status));
await check("AN42", "four period chips in the dock and no Hide repeats; Progress opens on Cycle with the picker above the heading; All time has no picker", async () => {
  const { p, context } = await view({ p: twoTests(), days: QUARTER });
  await state(p, "ready");
  eq(await chipsOf(p), ["All time", "Cycle", "Quarter", "Year"], "the chips of the dock");
  eq(await p.locator(".dock .chips.period").getAttribute("aria-label"), "Period", "the group is named Period");
  eq(await p.locator(".dock .chip[aria-pressed]").count(), 4, "four chips");
  eq(await p.getByRole("button", { name: "Hide repeats" }).count(), 0, "no Hide repeats chip");
  eq([await pressed(p), await labelOf(p)], [["Cycle"], "12 Dec – 25 Dec"], "opens on the current cycle");
  eq(await p.evaluate(() => { const n = document.querySelector(".period-nav"), h = document.querySelector(".analyse h2"); return n.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING ? "above" : "below"; }), "above", "the picker stands above the heading");
  await p.getByRole("button", { name: "All time", exact: true }).click();
  eq([await pressed(p), await p.locator(".period-nav").count()], [["All time"], 0], "All time has no picker");
  await context.close();
  const c = await view({ p: { strategy: { text: "s" } } });
  await state(c.p, "empty");
  eq([await c.p.locator(".dock").count(), await c.p.locator(".period-nav").count()], [0, 0], "no plan, no dock and no picker");
  await c.context.close();
});
await check("AN44", "the share follows the chip: the cycle is fair (7 of 14), the quarter fair (43 of 86), the year low; the days that the view asks for are those of the period up to today", async () => {
  const { p, context } = await view({ p: twoTests(), days: QUARTER });
  await state(p, "ready");
  const setA = async () => (await cardsOf(p)).find((c) => c.quest === "Set A").cls[0];
  eq(await setA(), "h-caution", "cycle: 7 of 14 is 50");
  await p.getByRole("button", { name: "Quarter", exact: true }).click();
  await p.waitForFunction(() => document.querySelector(".period-nav .datetext")?.textContent === "Q4 2026", null, T);
  eq(await setA(), "h-caution", "quarter: 43 of 86 is 50");
  await p.getByRole("button", { name: "Year", exact: true }).click();
  await p.waitForFunction(() => document.querySelector(".hcard.h-alert .hname b")?.textContent === "Set A", null, T);
  eq(await setA(), "h-alert", "year: 43 of 359 is 12, low");
  eq(await p.evaluate(() => window.__asked.map((l) => [l.length, l[0], l.at(-1)])), [[14, "2026-12-12", "2026-12-25"], [86, "2026-10-01", "2026-12-25"], [359, "2026-01-01", "2026-12-25"]], "the dates asked from the store: the period up to today, nothing else");
  await context.close();
});
await check("AN45", "an earlier period shows the step that was active on its last day", async () => {
  const pl = twoTests();
  pl.planning.activations.push({ id: "9", date: "2026-11-01", change: "stop", side_quest: "set-a", exercise: "ex-b" }, { id: "10", date: "2026-11-01", change: "start", side_quest: "set-a", exercise: "ex-c" });
  const { p, context } = await view({ p: pl, days: QUARTER });
  await state(p, "ready");
  const step = async () => (await cardsOf(p)).find((c) => c.quest === "Set A").step;
  eq([await step(), await labelOf(p)], ["Exercise C", "12 Dec – 25 Dec"], "today");
  await p.getByRole("button", { name: "Previous period" }).click();
  await p.getByRole("button", { name: "Previous period" }).click();
  await p.waitForFunction(() => document.querySelector(".period-nav .datetext")?.textContent === "1 Jan – 30 Sep", null, T);
  eq(await step(), "Exercise B", "the step on 30 Sep");
  await context.close();
});
await check("AN43", "the shared choice: a page that gets the same choice object shows the period of the other view, and a press changes it", async () => {
  const { p, context } = await view({ p: twoTests(), days: QUARTER, choice: { kind: "quarter", back: 1 } });
  await state(p, "ready");
  eq([await pressed(p), await labelOf(p)], [["Quarter"], "Q3 2026"], "the choice of the other view");
  await p.getByRole("button", { name: "Next period" }).click();
  eq(await p.evaluate(() => window.__choice), { kind: "quarter", back: 0 }, "a step writes the choice");
  await p.getByRole("button", { name: "Cycle", exact: true }).click();
  eq(await p.evaluate(() => window.__choice), { kind: "cycle", back: 0 }, "a chip writes the choice");
  await context.close();
  const c = await view({ p: twoTests(), days: QUARTER, choice: { kind: "year", back: 5 } });
  await state(c.p, "ready");
  eq([await pressed(c.p), await labelOf(c.p), await c.p.evaluate(() => window.__choice)], [["Year"], "2026", { kind: "year", back: 0 }], "a choice past the first period is clamped");
  await c.context.close();
});
await check("AN46", "Next is disabled at the current period and Previous at the first period with a planned day; the focus moves to the other arrow; the label is announced; a period with nothing planned shows grey cards", async () => {
  const { p, context } = await view({ p: twoTests(), days: QUARTER });
  await state(p, "ready");
  const dis = () => p.evaluate(() => [document.querySelector("[aria-label='Previous period']").disabled, document.querySelector("[aria-label='Next period']").disabled]);
  eq(await dis(), [false, true], "current cycle");
  await p.getByRole("button", { name: "Previous period" }).click();
  await p.getByRole("button", { name: "Previous period" }).click();
  await p.waitForFunction(() => document.querySelector(".period-nav .datetext")?.textContent === "1 Jan – 30 Sep", null, T);
  eq(await dis(), [true, false], "the first cycle");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Next period", "the focus moved off the disabled arrow");
  eq(await p.locator(".sr-only[role=status]").innerText(), "1 Jan – 30 Sep", "the label is announced");
  await context.close();
  const empty = plan(); empty.planning.activations = [];
  const c = await view({ p: empty, days: {} });
  await state(c.p, "ready");
  eq(await statuses(c.p), ["no data", "no data", "no data", "no data", "no data"], "nothing planned: grey cards");
  await c.context.close();
});
for (const scheme of ["light", "dark"]) {
  await check("AN47", `${scheme}: the picker is 44 px high and sticks 12 px below the top bar; the dock holds the chips at least 44 px high; no sideways scroll at 375 and 320 px`, async () => {
    for (const width of [375, 320]) {
      const { p, context } = await view({ p: twoTests(), days: QUARTER, width, scheme });
      await state(p, "ready");
      if (width === 375 && SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `analyse-period-progress-${scheme}.png`) }); } // the viewport as the climber sees it: picker, cards and dock
      await p.evaluate(() => { const bar = document.createElement("nav"); bar.className = "top"; bar.style.cssText = "position:fixed;top:0;left:0;right:0;height:60px"; document.body.prepend(bar); document.documentElement.style.setProperty("--topbar-h", "60px"); const d = document.createElement("div"); d.style.height = "2400px"; document.querySelector(".period-body").after(d); });
      await noHorizontalScroll(p, `Progress with the dock at ${width}`);
      if (scheme === "dark") await darkTokens(p, `Progress with the dock at ${width}`, [{ selector: ".hcard", prop: "backgroundColor", isNot: "rgb(255, 255, 255)" }]);
      const sizes = await p.evaluate(() => ({
        nav: document.querySelector(".period-nav").getBoundingClientRect().height,
        chips: [...document.querySelectorAll(".dock .chip")].map((c) => Math.round(c.getBoundingClientRect().height)),
        dock: getComputedStyle(document.querySelector(".dock")).position,
        inside: [...document.querySelectorAll(".dock .chip")].every((c) => c.getBoundingClientRect().right <= innerWidth && c.getBoundingClientRect().left >= 0),
      }));
      eq([sizes.nav, sizes.dock, sizes.inside, sizes.chips.every((h) => h >= 44)], [44, "fixed", true, true], `sizes at ${width}`);
      await p.evaluate(() => window.scrollTo({ top: 400, behavior: "instant" }));
      await p.waitForTimeout(120);
      eq(await p.evaluate(() => ({ pos: getComputedStyle(document.querySelector(".period-nav")).position, gap: Math.round(document.querySelector(".period-nav").getBoundingClientRect().top - document.querySelector("nav.top").getBoundingClientRect().bottom) })), { pos: "sticky", gap: 12 }, `sticky at ${width}`);
      await context.close();
    }
  });
}

// The trends (AN48 to AN53). The plan has tests on 1 Oct and 12 Dec 2026 and the test values of tests/lib/progress-fixture.mjs.
const trendPlan = () => withTests(twoTests());
const charts = (p) => p.locator(".trend").evaluateAll((l) => l.map((c) => ({
  id: c.dataset.test, title: c.querySelector("h4").textContent, latest: [...c.querySelectorAll(".trend-latest li")].map((li) => li.textContent),
  dots: c.querySelectorAll("svg circle").length, lines: c.querySelectorAll("svg polyline").length, dashes: [...c.querySelectorAll("svg line")].map((x) => x.querySelector("title")?.textContent),
  empty: c.querySelector(".trend-empty")?.textContent ?? null, dates: c.querySelector(".trend-dates")?.textContent ?? null, svgText: c.querySelectorAll("svg text").length,
})));
await check("AN48", "the section Trends stands below the cards with one chart for each test value in plan order: title, latest line, a dot for each measure, dates", async () => {
  const { p, context } = await view({ p: trendPlan(), days: QUARTER });
  await state(p, "ready");
  await p.getByRole("button", { name: "Quarter", exact: true }).click();
  await p.waitForFunction(() => document.querySelectorAll(".trend svg circle").length > 0, null, T);
  eq(await p.evaluate(() => { const g = document.querySelector(".hgrid"), t = document.querySelector(".trends"); return [g.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING ? "below" : "above", t.querySelector("h2").textContent]; }), ["below", "Trends"], "the section stands below the cards");
  const cs = await charts(p);
  eq(cs.map((c) => [c.id, c.title]), [["push-test", "Push test"], ["grip-test", "Grip test"], ["weight-test", "Weight test (kg)"]], "plan order and titles");
  eq(cs[0].latest, ["7 reps (Exercise B)"], "latest of the ladder");
  eq([cs[0].dots, cs[0].lines, cs[0].dates], [4, 1, "5 Oct – 14 Dec"], "four dots, one line, the dates");
  eq(cs[2].latest, ["63.5 kg"], "own value");
  eq(cs.map((c) => c.svgText), [0, 0, 0], "no text in the svg");
  eq(await p.evaluate(() => getComputedStyle(document.querySelector(".trend svg polyline")).stroke), await p.evaluate(() => { const e = document.createElement("i"); e.style.color = getComputedStyle(document.documentElement).getPropertyValue("--accent"); document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; }), "the line uses --accent");
  await context.close();
});
await check("AN49", "a dashed line between two dots where the step changed, with the new step in its hover text; none on an own value", async () => {
  const { p, context } = await view({ p: trendPlan(), days: QUARTER, choice: { kind: "quarter", back: 0 } });
  await state(p, "ready");
  await p.waitForFunction(() => document.querySelectorAll(".trend svg circle").length > 0, null, T);
  const cs = await charts(p);
  eq(cs.map((c) => c.dashes), [["New step: Exercise B"], [], []], "dashes");
  eq(await p.locator(".trend svg line").first().evaluate((l) => [l.getAttribute("stroke-dasharray"), getComputedStyle(l).stroke !== getComputedStyle(document.querySelector(".trend polyline")).stroke]), ["3 3", true], "dashed and muted");
  await context.close();
});
await check("AN50", "the charts follow the period: Cycle shows the measure of 14 Dec only, a step back shows an earlier cycle, and a test value with no measure keeps its chart with the line; the store gets the dates of the period", async () => {
  const { p, context } = await view({ p: trendPlan(), days: QUARTER });
  await state(p, "ready");
  await p.waitForFunction(() => document.querySelectorAll(".trend").length === 3, null, T);
  let cs = await charts(p);
  eq(cs.map((c) => [c.id, c.dots, c.lines, c.empty]), [["push-test", 1, 0, null], ["grip-test", 0, 0, "No value in this period."], ["weight-test", 1, 0, null]], "cycle: one dot, no line; grip has none");
  eq(cs[1].title, "Grip test", "an empty chart keeps its title");
  await p.getByRole("button", { name: "Previous period" }).click();
  await p.waitForFunction(() => document.querySelector(".period-nav .datetext")?.textContent === "1 Oct – 11 Dec", null, T);
  await p.waitForFunction(() => document.querySelector(".trend[data-test=grip-test] svg") !== null, null, T);
  cs = await charts(p);
  eq(cs.map((c) => [c.id, c.dots]), [["push-test", 3], ["grip-test", 4], ["weight-test", 2]], "the cycle before");
  await p.getByRole("button", { name: "All time", exact: true }).click();
  await p.waitForFunction(() => document.querySelector(".trend[data-test=push-test]")?.querySelectorAll("circle").length === 4, null, T);
  eq(await p.evaluate(() => window.__measuresAsked), [["2026-12-12", "2026-12-25"], ["2026-10-01", "2026-12-11"], [null, "2026-12-25"]], "the range asked for each period; All time has no first date");
  await context.close();
});
await check("AN51", "two sides draw two lines in one chart with a latest line for each side and a swatch; one side shows no word", async () => {
  const { p, context } = await view({ p: trendPlan(), days: QUARTER, choice: { kind: "quarter", back: 0 } });
  await state(p, "ready");
  await p.waitForFunction(() => document.querySelectorAll(".trend svg circle").length > 0, null, T);
  const cs = await charts(p);
  eq([cs[1].lines, cs[1].dots, cs[1].latest], [2, 4, ["Left: 14 seconds (Exercise F)", "Right: 11 seconds (Exercise F)"]], "grip");
  eq(cs[0].latest[0].startsWith("Left") || cs[0].latest[0].startsWith("Right"), false, "no side word on a single value");
  eq(await p.locator(".trend[data-test=grip-test] .trend-latest li").evaluateAll((l) => l.map((li) => getComputedStyle(li, "::before").backgroundColor)).then((c) => new Set(c).size), 2, "two swatch colours");
  await context.close();
});
await check("AN53", "a Program with no test value shows no section and reads no measure; a failed read of the measures shows the failure line and no card", async () => {
  let c = await view({ p: twoTests(), days: QUARTER });
  await state(c.p, "ready");
  eq([await c.p.locator(".trends").count(), await c.p.evaluate(() => window.__measuresAsked.length)], [0, 0], "no section, no read");
  await c.context.close();
  c = await view({ p: trendPlan(), days: QUARTER, failMeasures: true });
  await state(c.p, "failed");
  eq([await c.p.locator(".analyse .err").innerText(), await c.p.locator(".hcard").count(), await c.p.locator(".trends").count()], ["The progress did not load. Try again later.", 0, 0], "failed");
  await c.context.close();
});
for (const scheme of ["light", "dark"]) {
  await check("AN53", `${scheme}: the charts at 375 and 320 px have no sideways scroll, stand in one column and show the dark tokens in dark`, async () => {
    for (const width of [375, 320]) {
      const { p, context } = await view({ p: trendPlan(), days: QUARTER, width, scheme, choice: { kind: "quarter", back: 0 } });
      await state(p, "ready");
      await p.waitForFunction(() => document.querySelectorAll(".trend svg circle").length > 0, null, T);
      await noHorizontalScroll(p, `Trends at ${width}`);
      if (scheme === "dark") await darkTokens(p, `Trends at ${width}`, [{ selector: ".trend", prop: "backgroundColor", isNot: "rgb(255, 255, 255)" }]);
      eq(await p.locator(".trends .spark-grid").evaluate((g) => new Set([...g.children].map((c) => Math.round(c.getBoundingClientRect().left))).size), 1, `one column at ${width}`);
      if (width === 375 && SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.evaluate(() => document.querySelector(".trends").scrollIntoView()); await p.screenshot({ path: join(SHOTS, `trends-${scheme}.png`) }); }
      await context.close();
    }
  });
}

await browser.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
