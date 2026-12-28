// Drives P58, P61 to P64 (scenarios/plan.md) on a fixture page: the view function of src/progression-view.ts with a plan record, the two catalogs and a
// fixed date, rendered with the stylesheet of the app, without sign-in and without the emulators. The decisions (the cards, the steps, the stages) are
// proved in progression-data; this check proves that the view shows them, and that the layout and the colours hold. Set PROGRESSION_SHOTS to a folder
// to write screenshots. The data is the generic fixture of tests/fixtures/plan/ (P1).
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { darkTokens, noHorizontalScroll } from "./lib/layout.mjs";
import { fixtureCatalog, fixturePlan, fixtureTraining } from "./lib/plan-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const SHOTS = process.env.PROGRESSION_SHOTS;
const T = { timeout: 5000 };
let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "progression-view-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "v"), emptyOutDir: true, minify: false, lib: { entry: SRC + "progression-view.ts", name: "ProgressionView", formats: ["iife"], fileName: "v" } } });
const viewJs = join(out, "v", "v.iife.js");

const NOW = "2026-12-28";
// The fixture training catalog has two skills; two more give the types Move and Tactics.
const training = () => {
  const t = fixtureTraining();
  t.skills.push({ ...t.skills[0], id: "TEST-003", title: "Skill C", type: "move" }, { ...t.skills[0], id: "TEST-004", title: "Skill D", type: "tactics" });
  return t;
};
const ev = (id, date, skill, stage, reason) => ({ id, date, skill, stage, ...(reason ? { reason } : {}) });
// A plan with every stage, a reason, a skill that the Catalog lacks and a date of another year.
const rich = () => {
  const p = fixturePlan();
  p.progression = { evaluations: [
    ev("a", "2025-12-30", "TEST-001", "refining"), ev("b", "2026-12-27", "TEST-002", "validating", "Reason text A."),
    ev("c", "2026-12-28", "TEST-003", "learning"), ev("d", "2026-12-28", "TEST-004", "not-a-priority"), ev("e", "2026-12-20", "TEST-999", "familiar"),
  ] };
  return p;
};

const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return s.startsWith("color(") ? m.slice(0, 3).map((x) => x * 255) : m.slice(0, 3); };
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const browser = await launchOffline(chromium);
const view = async ({ plan = rich(), width = 375, scheme = "light", now = NOW } = {}) => {
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
  const p = await context.newPage();
  p.errors = [];
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main class="wrap"><section id="app"></section></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  await p.addScriptTag({ path: viewJs });
  await p.evaluate(([pl, fit, tr, now]) => {
    const h1 = Object.assign(document.createElement("h1"), { className: "view-title", textContent: "Progress" });
    document.getElementById("app").replaceChildren(h1, ...window.ProgressionView.renderProgress(pl, fit, tr, now));
  }, [plan, fixtureCatalog(), training(), now]);
  return { p, context };
};
const shot = async (p, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, name), fullPage: true }); } };
const headings = (p) => p.locator("#app > h2").allTextContents();
const cardsOf = (p) => p.locator(".hcard").evaluateAll((l) => l.map((c) => ({
  header: c.querySelector(".hname").textContent,
  segments: [...c.querySelectorAll(".hmeter li")].map((li) => [li.textContent, li.classList.contains("on")]),
  label: c.querySelector(".hmeter").getAttribute("aria-label"),
  line: c.querySelector(".hline")?.textContent ?? null,
  cls: [...c.classList].filter((x) => x.startsWith("h-")),
  buttons: c.querySelectorAll("button").length,
  hidden: c.querySelectorAll(".sr").length,
})));
const stagesOf = (p) => p.locator(".stage").evaluateAll((l) => l.map((s) => ({
  title: s.querySelector("h3").textContent,
  meaning: s.querySelector(".stage-meaning").textContent,
  skills: [...s.querySelectorAll(".sk-list > li")].map((li) => [li.querySelector(".sk-title").textContent, li.querySelector(".sk-meta").textContent, li.querySelector(".sk-reason")?.textContent ?? null]),
  bars: s.querySelectorAll(".hmeter, progress, meter").length,
})));

await check("P58", "the view shows the headings Fitness and Climbing, in this order, under the view title", async () => {
  const { p, context } = await view();
  eq(await p.locator("#app h1").innerText(), "Progress", "title");
  eq(await headings(p), ["Fitness", "Climbing"], "headings");
  await context.close();
});

await check("P61", "Fitness: one accent card for each side quest with a ladder, with the header, the filled segments and the line under the bar; no button, no status", async () => {
  const { p, context } = await view();
  eq(await cardsOf(p), [
    { header: "Set C — not started", segments: [["1", false], ["2", false]], label: "No step started, 2 steps", line: "Starts 29 Dec: Exercise F", cls: ["h-accent"], buttons: 0, hidden: 0 },
    { header: "Set D — not started", segments: [["1", false]], label: "No step started, 1 step", line: "Starts 13 Jan: Exercise J", cls: ["h-accent"], buttons: 0, hidden: 0 },
    { header: "Set B — Exercise A", segments: [["1", true], ["2", false]], label: "Step 1 of 2", line: "Next: Exercise D", cls: ["h-accent"], buttons: 0, hidden: 0 },
    { header: "Set A — Exercise B", segments: [["1", true], ["2", true]], label: "Step 2 of 2", line: null, cls: ["h-accent"], buttons: 0, hidden: 0 },
  ], "cards");
  eq(await p.locator(".hgrid").count(), 1, "one grid");
  await context.close();
});

await check("P61", "the filled segments and the card carry the accent colour, not a status colour", async () => {
  const { p, context } = await view();
  const got = await p.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    const tok = (t) => { const e = document.createElement("i"); e.style.color = s.getPropertyValue(t).trim(); document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; };
    const on = document.querySelector(".hcard .hmeter li.on");
    return { seg: getComputedStyle(on).backgroundColor, accent: tok("--accent-fill"), status: ["--ok", "--caution", "--alert-orange", "--danger"].map(tok) };
  });
  eq(got.seg, got.accent, "the filled segment is the accent fill");
  if (got.status.includes(got.seg)) throw new Error("a status colour");
  await context.close();
});

await check("P61", "a card with no active step shows \"not started\" in the muted colour, a card with a step shows the step in the accent colour; both reach 4.5 to 1", async () => {
  for (const scheme of ["light", "dark"]) {
    const { p, context } = await view({ scheme });
    const got = await p.evaluate(() => {
      const c = (e) => getComputedStyle(e).color;
      const probe = (t) => { const i = document.createElement("i"); i.style.color = getComputedStyle(document.documentElement).getPropertyValue(t).trim(); document.body.append(i); const r = c(i); i.remove(); return r; };
      return { muted: probe("--muted"), accent: probe("--accent"), bg: getComputedStyle(document.querySelector(".hcard")).backgroundColor, steps: [...document.querySelectorAll(".hcard")].map((h) => [h.querySelector(".hstep").textContent, c(h.querySelector(".hstep"))]) };
    });
    for (const [text, color] of got.steps) {
      eq(color, text === "not started" ? got.muted : got.accent, `${scheme}: ${text}`);
      if (ratio(rgb(color), rgb(got.bg)) < 4.5) throw new Error(`${scheme}: ${text} ${ratio(rgb(color), rgb(got.bg)).toFixed(2)} to 1`);
    }
    await context.close();
  }
});

await check("P62", "Climbing: one card for each stage that holds a skill, in the order of the stages, with the meaning, the skills in the order of the Training catalog, no bar", async () => {
  const { p, context } = await view();
  eq(await stagesOf(p), [
    { title: "Learning", meaning: "Not yet familiar, I am learning it.", skills: [["Skill C", "Move · 28 Dec", null]], bars: 0 },
    { title: "Refining", meaning: "I can use it, I improve timing and consistency.", skills: [["Skill A", "Feet · 30 Dec 2025", null]], bars: 0 },
    { title: "Validating", meaning: "I check how well and how naturally I use it.", skills: [["Skill B", "Body · 27 Dec", "Reason text A."]], bars: 0 },
    { title: "Familiar", meaning: "I know it and have used it.", skills: [["TEST-999 (not in Catalog)", "20 Dec", null]], bars: 0 },
    { title: "Not a current priority", meaning: "I leave it for later.", skills: [["Skill D", "Tactics · 28 Dec", null]], bars: 0 },
  ], "stages");
  eq(await p.locator(".stage .mark").allInnerTexts(), ["(not in Catalog)"], "the mark of P55");
  await context.close();
});

await check("P62", "the meaning and the type and date lines are muted; the title is bold", async () => {
  const { p, context } = await view();
  const got = await p.evaluate(() => {
    const c = (sel) => getComputedStyle(document.querySelector(sel));
    return { muted: c(".stage-meaning").color === c(".sk-meta").color && c(".stage-meaning").color === getComputedStyle(document.documentElement).getPropertyValue("--muted") , title: Number(c(".sk-title").fontWeight) };
  });
  if (got.title < 600) throw new Error(`title weight ${got.title}`);
  const cols = await p.evaluate(() => [getComputedStyle(document.querySelector(".stage-meaning")).color, getComputedStyle(document.querySelector(".sk-meta")).color, getComputedStyle(document.querySelector(".sk-title")).color]);
  if (cols[0] !== cols[1] || cols[0] === cols[2]) throw new Error(`colours ${cols}`);
  await context.close();
});

await check("P63", "no evaluation shows the line under Climbing; a record without progression does not fail; no plan record or no Program shows the line and no heading", async () => {
  const none = fixturePlan(); none.progression = { evaluations: [] };
  let v = await view({ plan: none });
  eq(await headings(v.p), ["Fitness", "Climbing"], "headings");
  eq(await v.p.locator("#app > p.empty").allInnerTexts(), ["No evaluation yet."], "line");
  await v.context.close();
  const old = fixturePlan(); delete old.progression;
  v = await view({ plan: old });
  eq([await v.p.locator("#app > p.empty").allInnerTexts(), await v.p.locator(".stage").count(), v.p.errors], [["No evaluation yet."], 0, []], "no progression");
  await v.context.close();
  const noProgram = fixturePlan(); delete noProgram.program;
  for (const plan of [null, noProgram]) {
    v = await view({ plan });
    eq([await headings(v.p), await v.p.locator("#app > p.empty").allInnerTexts(), await v.p.locator(".hcard, .stage").count()], [[], ["No Progress data yet."], 0], "no data");
    await v.context.close();
  }
});

await check("P63", "a Program with no ladder shows no heading Fitness (PROVISIONAL)", async () => {
  const p0 = fixturePlan(); p0.program.side_quests = p0.program.side_quests.filter((q) => !q.set);
  const { p, context } = await view({ plan: p0 });
  eq(await headings(p), ["Climbing"], "headings");
  await context.close();
});

for (const scheme of ["light", "dark"]) {
  await check("P64", `${scheme}: no sideways scroll at 320, 375 and 1280 px; the cards stand in columns; the text reaches 4.5 to 1`, async () => {
    for (const width of [320, 375, 1280]) {
      const { p, context } = await view({ width, scheme });
      await noHorizontalScroll(p, `Progress at ${width}`);
      if (scheme === "dark") await darkTokens(p, `Progress at ${width}`, [{ selector: ".hcard", prop: "backgroundColor", isNot: "rgb(255, 255, 255)" }, { selector: ".stage", prop: "backgroundColor", isNot: "rgb(255, 255, 255)" }]);
      const cols = await p.locator(".hgrid").evaluate((g) => new Set([...g.children].map((c) => Math.round(c.getBoundingClientRect().left))).size);
      if (width < 600 && cols !== 1) throw new Error(`${cols} columns at ${width}`);
      if (width === 1280 && cols < 2) throw new Error(`${cols} column at 1280`);
      const texts = await p.evaluate(() => {
        const pairs = [[".hcard .hstep", ".hcard"], [".hcard .hline", ".hcard"], [".hcard .hmeter li.on", ".hcard .hmeter li.on"], [".stage .stage-meaning", ".stage"], [".stage .sk-meta", ".stage"], [".stage .sk-title", ".stage"], [".stage .sk-reason", ".stage"], ["h2", "body"]];
        return pairs.map(([t, b]) => { const e = document.querySelector(t); const s = getComputedStyle(e); return { t, fg: s.color, bg: t.endsWith("li.on") ? s.backgroundColor : getComputedStyle(document.querySelector(b)).backgroundColor }; });
      });
      for (const x of texts) if (ratio(rgb(x.fg), rgb(x.bg)) < 4.5) throw new Error(`${x.t}: ${ratio(rgb(x.fg), rgb(x.bg)).toFixed(2)} to 1 at ${width}, ${scheme}`);
      eq(p.errors, [], "console errors");
      if (SHOTS && width !== 320) await shot(p, `progression-${scheme}-${width}.png`);
      await context.close();
    }
  });
}

await browser.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
