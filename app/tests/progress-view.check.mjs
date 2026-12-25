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
import { NOW, catalog, day, plan } from "./lib/progress-fixture.mjs";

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
const view = async ({ p: plan_ = plan(), days = MIXED, width = 375, scheme = "light", hold = false, fail = false } = {}) => {
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
  const p = await context.newPage();
  p.errors = [];
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main class="wrap"><section id="app"></section></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  await p.addScriptTag({ path: viewJs });
  await p.evaluate(([pl, ds, h, f, cat, now]) => {
    window.__reads = 0; window.__release = null;
    window.__store = {
      plan: () => { window.__reads++; if (f) return Promise.reject(Object.assign(new Error("read failed"), { code: "unavailable" })); return h ? new Promise((res) => { window.__release = () => res(structuredClone(pl)); }) : Promise.resolve(structuredClone(pl)); },
      days: (list) => Promise.resolve(list.map((d) => ds[d] ?? null)),
    };
    window.__inst = null;
    window.__show = () => {
      window.__inst = window.ProgressView.showProgress(window.__inst, { store: window.__store, cat, now });
      const h1 = Object.assign(document.createElement("h1"), { className: "view-title", textContent: "Progress" });
      document.getElementById("app").replaceChildren(h1, ...window.__inst.kids);
    };
    window.__show();
  }, [plan_, days, hold, fail, catalog(), NOW]);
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

await browser.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
