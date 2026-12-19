// Drives C1-C7, C9, C10 (scenarios/catalog.md) and V5, V6 in Chromium against `vite preview` of the production build.
// Catalog is public, so the check runs signed out.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");

const URL_ = "http://127.0.0.1:4174/";
const DATA = new URL("../../data/catalog/", import.meta.url).pathname;
const training = JSON.parse(readFileSync(DATA + "training-catalog.json", "utf8"));
const fitness = JSON.parse(readFileSync(DATA + "fitness-catalog.json", "utf8"));

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { timeout: 8000 };

const preview = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", "4174", "--strictPort"], { stdio: "ignore" });
const stop = () => preview.kill();
process.on("exit", stop);
for (let i = 0; i < 50; i++) {
  try { if ((await fetch(URL_)).ok) break; } catch {}
  await sleep(200);
}

const browser = await chromium.launch();
const context = await browser.newContext();
context.setDefaultTimeout(8000);
const page = await context.newPage();
const open = async (hash) => {
  await page.goto(URL_ + hash);
  await page.reload();
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
};

// A blank page with the catalog view functions (window.CatalogView), bundled from src/catalog-view.ts.
let bundle;
const bundlePage = async () => {
  if (!bundle) {
    const { build } = await import("vite");
    const out = mkdtempSync(join(tmpdir(), "catalog-view-"));
    await build({ configFile: false, logLevel: "silent", build: { outDir: out, emptyOutDir: true, minify: false, lib: { entry: new URL("../src/catalog-view.ts", import.meta.url).pathname, name: "CatalogView", formats: ["iife"], fileName: "cv" } } });
    bundle = join(out, "cv.iife.js");
  }
  const p = await context.newPage();
  await p.setContent("<main id=m></main>");
  await p.addScriptTag({ path: bundle });
  return p;
};

const LEVELS = ["beginner", "intermediate", "advanced"];
const BAND = { beginner: "Beginner · up to 5b", intermediate: "Intermediate · 5c–6b", advanced: "Advanced · 6b+" };
const TYPE_ORDER = ["warmup", "core", "mobility", "strength", "balance"];
const TYPE_LABEL = { warmup: "Warmup", core: "Core", mobility: "Mobility", strength: "Strength", balance: "Balance" };
const UNIT = { seconds: "Seconds", reps: "Reps", kg: "Kg" };
const SIDE = { leg: "per leg", hand: "per hand" };
const norm = (s) => s.replace(/\s+/g, " ").trim();

const sortedSkills = LEVELS.flatMap((l) => training.skills.filter((s) => s.level === l));
const drillById = Object.fromEntries(training.drills.map((d) => [d.id, d]));
const exById = Object.fromEntries(fitness.exercises.map((e) => [e.id, e]));

await check("C1", "Catalog shows Training and Fitness in the second row; Training is the first view", async () => {
  await open("#profile");
  await page.getByRole("navigation").getByRole("link", { name: "Catalog" }).click();
  await page.waitForFunction(() => location.hash === "#training", null, T);
  const sub = await page.getByRole("navigation").locator(".row.sub a").allInnerTexts();
  if (JSON.stringify(sub) !== JSON.stringify(["Training", "Fitness"])) throw new Error(`sub row: ${sub}`);
  if (await page.getByRole("navigation").locator('.row.sub a[aria-current="page"]').innerText() !== "Training") throw new Error("Training is not current");
});

await check("C2", "Training lists one card per skill, sorted by level, data order within a level", async () => {
  await open("#training");
  const ids = await page.locator("article.skill").evaluateAll((a) => a.map((x) => x.id));
  const want = sortedSkills.map((s) => "skill-" + s.id);
  if (JSON.stringify(ids) !== JSON.stringify(want)) throw new Error(`order: ${ids}`);
});

await check("C2", "the level sort holds for mixed levels (fixture): beginner, intermediate, advanced, data order within a level", async () => {
  const p = await bundlePage();
  const mk = (id, level) => ({ id, title: id, type: "feet", level, description: "d", look_at: [], common_errors: [], sources: [], drills: [] });
  const ids = await p.evaluate((skills) => window.CatalogView.renderTraining({ skills, drills: [] }).map((a) => a.id), [mk("a", "advanced"), mk("b1", "beginner"), mk("i1", "intermediate"), mk("b2", "beginner"), mk("a2", "advanced"), mk("i2", "intermediate")]);
  const want = ["skill-b1", "skill-b2", "skill-i1", "skill-i2", "skill-a", "skill-a2"];
  if (JSON.stringify(ids) !== JSON.stringify(want)) throw new Error(JSON.stringify(ids));
  await p.close();
});

await check("C3", "a skill card shows title, type, level with band, description, What to look at, Common errors, Sources and drills", async () => {
  await open("#training");
  for (const s of training.skills) {
    const card = page.locator("#skill-" + s.id);
    const text = norm(await card.innerText());
    const need = [s.title, s.type.toUpperCase(), BAND[s.level], s.description, "What to look at", ...s.look_at, "Common errors", ...s.common_errors, "Sources", ...s.sources.map((x) => x.title), "Drills"];
    for (const n of need) if (!text.includes(norm(n))) throw new Error(`${s.id}: missing "${n}"`);
    const meta = norm(await card.locator("p.meta").innerText());
    if (meta !== `${s.type.toUpperCase()} · ${BAND[s.level]}`) throw new Error(`${s.id}: meta "${meta}"`);
    if (await card.locator("details.dr").count() !== s.drills.length) throw new Error(`${s.id}: drill count`);
  }
});

await check("C4", "a source with a URL is a link to that URL", async () => {
  await open("#training");
  let n = 0;
  for (const s of training.skills) for (const src of s.sources) {
    if (!src.url) continue;
    n++;
    const href = await page.locator("#skill-" + s.id).getByRole("link", { name: src.title, exact: true }).first().getAttribute("href");
    if (href !== src.url) throw new Error(`${s.id}: ${href}`);
  }
  if (!n) throw new Error("no source with a URL in the data");
});

await check("C5", "a drill shows title and short description; opened, it shows the complete description on --holiday and the check on --tint", async () => {
  await open("#training");
  const s = sortedSkills[0];
  const d = drillById[s.drills[0]];
  const dr = page.locator("#skill-" + s.id + " details.dr").first();
  const sum = norm(await dr.locator("summary").innerText());
  if (!sum.includes(d.title) || !sum.includes(d.short_description)) throw new Error(`summary: ${sum}`);
  if (await dr.evaluate((x) => x.open)) throw new Error("drill is open at the start");
  if (await dr.locator(".dr-desc").isVisible()) throw new Error("complete description visible while closed");
  await dr.locator("summary").click();
  await dr.locator(".dr-desc").waitFor({ state: "visible", ...T });
  const text = norm(await dr.innerText());
  for (const x of [...d.complete_description, d.check]) if (!text.includes(norm(x))) throw new Error(`missing "${x}"`);
  const bg = (sel) => dr.locator(sel).evaluate((e) => getComputedStyle(e).backgroundColor);
  const token = (name) => page.evaluate((n) => { const p = document.createElement("div"); p.style.background = `var(${n})`; document.body.append(p); const c = getComputedStyle(p).backgroundColor; p.remove(); return c; }, name);
  if (await bg(".dr-desc") !== await token("--holiday")) throw new Error("complete description is not on --holiday");
  if (await bg(".dr-check") !== await token("--tint")) throw new Error("check is not on --tint");
  await dr.locator("summary").click();
  await dr.locator(".dr-desc").waitFor({ state: "hidden", ...T });
});

await check("C6", "Fitness lists one card per exercise, grouped by type in the concept order", async () => {
  await open("#fitness");
  const groups = await page.locator("div.group").evaluateAll((gs) => gs.map((g) => ({ title: g.querySelector("h2").textContent, ids: [...g.querySelectorAll("article.ex")].map((a) => a.id) })));
  const want = TYPE_ORDER.filter((t) => fitness.exercises.some((e) => e.type === t)).map((t) => ({ title: TYPE_LABEL[t], ids: fitness.exercises.filter((e) => e.type === t).map((e) => "ex-" + e.id) }));
  if (JSON.stringify(groups) !== JSON.stringify(want)) throw new Error(`groups: ${JSON.stringify(groups.map((g) => [g.title, g.ids.length]))}`);
  // The Side quests section shows before the type groups, with one card per side quest set.
  const sec = await page.evaluate(() => {
    const h = [...document.querySelectorAll("#app h2")].find((x) => x.textContent === "Side quests");
    const grid = h?.nextElementSibling;
    return { found: !!h, first: document.querySelector("#app h2") === h, cards: grid ? grid.querySelectorAll(":scope > li.lcard").length : -1, beforeGroups: !!h && !!(h.compareDocumentPosition(document.querySelector("div.group")) & Node.DOCUMENT_POSITION_FOLLOWING) };
  });
  if (!sec.found || !sec.first || !sec.beforeGroups) throw new Error(`Side quests section: ${JSON.stringify(sec)}`);
  if (sec.cards !== fitness.side_quest_sets.length) throw new Error(`side quest cards: ${sec.cards}`);
});

await check("C7", "an exercise card shows title, type, How, Look at, Common errors, Stop, the Log unit line and, for warm-up, the dose", async () => {
  await open("#fitness");
  let units = 0, none = 0, sides = 0, doses = 0;
  for (const e of fitness.exercises) {
    const card = page.locator("#ex-" + e.id);
    const text = norm(await card.innerText());
    const need = [e.title, TYPE_LABEL[e.type]];
    if (e.how) need.push("How: " + e.how);
    if (e.look_at?.length) need.push("Look at", ...e.look_at);
    if (e.common_errors?.length) need.push("Common errors", ...e.common_errors);
    if (e.stop) need.push("Stop: " + e.stop);
    for (const n of need) if (!text.includes(norm(n))) throw new Error(`${e.id}: missing "${n}"`);
    const unitLine = e.unit ? `Log unit: ${UNIT[e.unit]}${e.per_side ? " " + SIDE[e.per_side] : ""}` : null;
    if (unitLine) { units++; if (e.per_side) sides++; if (!text.includes(unitLine)) throw new Error(`${e.id}: missing "${unitLine}"`); }
    else { none++; if (text.includes("Log unit")) throw new Error(`${e.id}: unit line without a unit`); }
    if (e.suggested_dose) { doses++; if (!text.includes("Suggested dose: " + e.suggested_dose)) throw new Error(`${e.id}: dose`); }
    else if (text.includes("Suggested dose")) throw new Error(`${e.id}: dose line without a dose`);
  }
  if (!units || !none || !sides || !doses) throw new Error(`data does not cover every case: ${units} ${none} ${sides} ${doses}`);
});

await check("C9", "a ladder card shows the set title and its exercises in order, on a line of points, with no done or current step", async () => {
  await open("#fitness");
  const ladders = fitness.side_quest_sets.filter((s) => s.form === "ladder");
  if (!ladders.length) throw new Error("no ladder in the data");
  const cards = await page.locator("li.lcard").evaluateAll((cs) => cs.map((c) => ({
    title: c.querySelector("h3").textContent,
    steps: [...c.querySelectorAll("ol.lsteps > li")].map((l) => ({ text: l.textContent, cls: l.className, dot: getComputedStyle(l, "::after").width, round: getComputedStyle(l, "::after").borderRadius })),
  })));
  if (cards.length !== fitness.side_quest_sets.length) throw new Error(`cards: ${cards.length}`);
  for (const s of ladders) {
    const c = cards.find((x) => x.title === s.title);
    if (!c) throw new Error(`no card for ${s.id}`);
    const got = c.steps.map((x) => x.text), want = s.steps.map((id) => exById[id].title);
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${s.id}: ${got}`);
    for (const st of c.steps) {
      if (/done|current/.test(st.cls)) throw new Error(`${s.id}: step class ${st.cls}`);
      if (st.dot !== "10px" || !/50%|5px/.test(st.round)) throw new Error(`${s.id}: no point (${st.dot}, ${st.round})`);
    }
  }
});

await check("C10", "a levels set shows its exercises in the groups beginner, intermediate, advanced (fixture, the data has no such set)", async () => {
  const p = await bundlePage();
  const fx = {
    exercises: [
      { id: "a", title: "Alpha", type: "core", how: "x" },
      { id: "b", title: "Bravo", type: "core", how: "x" },
      { id: "c", title: "Charlie", type: "core", how: "x" },
    ],
    side_quest_sets: [{ id: "s", title: "Fixture set", form: "levels", levels: { beginner: ["a"], intermediate: ["b", "a"], advanced: ["c"] } }],
  };
  const res = await p.evaluate((f) => {
    document.getElementById("m").append(...window.CatalogView.renderFitness(f));
    const card = document.querySelector("li.lcard");
    return [...card.querySelectorAll("h4, li")].map((n) => n.tagName + ":" + n.textContent);
  }, fx);
  const want = ["H4:Beginner", "LI:Alpha", "H4:Intermediate", "LI:Bravo", "LI:Alpha", "H4:Advanced", "LI:Charlie"];
  if (JSON.stringify(res) !== JSON.stringify(want)) throw new Error(JSON.stringify(res));
  await p.close();
});

await check("C13", "Fitness section headings are 16 px, muted, uppercase, with no top border; the view title has no rule above it", async () => {
  await open("#fitness");
  const muted = await page.evaluate(() => { const p = document.createElement("div"); p.style.color = "var(--muted)"; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
  const st = await page.evaluate(() => [...document.querySelectorAll("#app > h2, #app div.group > h2")].map((h) => { const c = getComputedStyle(h); return { t: h.textContent, fs: c.fontSize, tt: c.textTransform, color: c.color, bt: c.borderTopWidth }; }));
  if (st.length !== 1 + TYPE_ORDER.filter((t) => fitness.exercises.some((e) => e.type === t)).length) throw new Error(`headings: ${st.length}`);
  for (const h of st) if (h.fs !== "16px" || h.tt !== "uppercase" || h.color !== muted || h.bt !== "0px") throw new Error(JSON.stringify(h));
  const t = await page.evaluate(() => { const c = getComputedStyle(document.querySelector("h1.view-title")); return [c.borderTopWidth, c.paddingTop]; });
  if (t.join() !== "0px,0px") throw new Error(`view title border and padding above: ${t}`);
});

await check("V5", "Training and Fitness have no horizontal scroll at 375 px", async () => {
  await page.setViewportSize({ width: 375, height: 740 });
  for (const h of ["#training", "#fitness"]) {
    await open(h);
    const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (o > 0) throw new Error(`${h} overflows by ${o}px`);
  }
});

await check("V6", "with a dark system, Training and Fitness use the dark tokens", async () => {
  const c = await browser.newContext({ colorScheme: "dark" });
  const p = await c.newPage();
  for (const h of ["#training", "#fitness"]) {
    await p.goto(URL_ + h);
    await p.reload();
    await p.getByRole("heading", { level: 1 }).first().waitFor(T);
    await p.locator("article").first().waitFor(T);
    const r = await p.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      return { bg: getComputedStyle(document.body).backgroundColor, card: getComputedStyle(document.querySelector("article")).backgroundColor, tint: root.getPropertyValue("--tint").trim(), holiday: root.getPropertyValue("--holiday").trim() };
    });
    if (r.bg !== "rgb(26, 26, 26)" || r.card !== "rgb(36, 36, 36)") throw new Error(`${h}: ${JSON.stringify(r)}`);
    if (r.tint !== "#163030" || r.holiday !== "#2b2d31") throw new Error(`${h}: tokens ${JSON.stringify(r)}`);
  }
  await c.close();
});

await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
