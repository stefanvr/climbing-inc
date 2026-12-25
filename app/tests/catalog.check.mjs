// Drives C1-C7, C9, C10, C13, C14-C21, C24-C34, C37, C38, C40, C41 (scenarios/catalog.md) and V5, V6 in Chromium against `vite preview` of the production build.
// Catalog is public, so the check runs signed out.
import { spawn } from "node:child_process";
import { previewPort } from "../scripts/ports.mjs";
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";

const PORT = previewPort(4174);
const URL_ = `http://127.0.0.1:${PORT}/`;
const DATA = new URL("../../data/catalog/", import.meta.url).pathname;
const training = JSON.parse(readFileSync(DATA + "training-catalog.json", "utf8"));
const fitness = JSON.parse(readFileSync(DATA + "fitness-catalog.json", "utf8"));
const gyms = JSON.parse(readFileSync(DATA + "gyms.json", "utf8"));

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { timeout: 8000 };

const preview = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
const stop = () => preview.kill();
process.on("exit", stop);
for (let i = 0; i < 50; i++) {
  try { if ((await fetch(URL_)).ok) break; } catch {}
  await sleep(200);
}

const browser = await launchOffline(chromium);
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
let gymBundle;
const bundleOf = async (entry, name, file) => {
  const { build } = await import("vite");
  const out = mkdtempSync(join(tmpdir(), name + "-"));
  await build({ configFile: false, logLevel: "silent", build: { outDir: out, emptyOutDir: true, minify: false, lib: { entry: new URL(entry, import.meta.url).pathname, name, formats: ["iife"], fileName: file } } });
  return join(out, file + ".iife.js");
};
// A blank page with the gym view (window.GymView), bundled from src/gym-view.ts.
const gymPage = async () => {
  gymBundle ??= await bundleOf("../src/gym-view.ts", "GymView", "gv");
  const p = await context.newPage();
  await p.setContent("<main id=m></main>");
  await p.addScriptTag({ path: gymBundle });
  return p;
};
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
const TYPE_LABEL = { warmup: "Warm-up", core: "Core", mobility: "Mobility", strength: "Strength", balance: "Balance" };
const UNIT = { seconds: "Seconds", reps: "Reps", kg: "Kg", "mm-edge": "Edge mm" };
const unitsOf = (e) => (Array.isArray(e.unit) ? e.unit : [e.unit]).map((u) => UNIT[u]).join(", ");
// Parts of the Fitness view (C6): the intro, the side quest cards, the exercise filter, the cards of the chosen type, the footer.
const chipOf = (label) => page.locator("#app .chips.types button.chip", { hasText: new RegExp("^" + label + "$") });
const pressChip = async (label) => { await chipOf(label).click(); await page.locator(`#app .chips.types button.chip[aria-pressed="true"]`).filter({ hasText: label }).waitFor(T); };
const shownIds = () => page.locator("#app article.ex").evaluateAll((as) => as.map((a) => a.id.replace("ex-", "")));
const SIDE = { leg: "per leg", hand: "per hand" };
const norm = (s) => s.replace(/\s+/g, " ").trim();

const sortedSkills = LEVELS.flatMap((l) => training.skills.filter((s) => s.level === l));
const drillById = Object.fromEntries(training.drills.map((d) => [d.id, d]));
const exById = Object.fromEntries(fitness.exercises.map((e) => [e.id, e]));

await check("C1", "Catalog shows Training, Fitness and Location in the second row; Training is the first view", async () => {
  await open("#profile");
  await page.getByRole("navigation").getByRole("link", { name: "Catalog" }).click();
  await page.waitForFunction(() => location.hash === "#training", null, T);
  const sub = await page.getByRole("navigation").locator(".row.sub a").allInnerTexts();
  if (JSON.stringify(sub) !== JSON.stringify(["Training", "Fitness", "Location"])) throw new Error(`sub row: ${sub}`);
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
  const ids = await p.evaluate((skills) => window.CatalogView.renderTraining({ skills, drills: [] }).map((a) => a.id).filter((id) => id), [mk("a", "advanced"), mk("b1", "beginner"), mk("i1", "intermediate"), mk("b2", "beginner"), mk("a2", "advanced"), mk("i2", "intermediate")]);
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

await check("C6", "Fitness shows the intro, the ladders, the exercise filter, the cards of one type and the footer, in this order, with no fold", async () => {
  await open("#fitness");
  const parts = await page.evaluate(() => [...document.getElementById("app").children].map((e) => e.tagName.toLowerCase() + (e.className ? "." + String(e.className).trim().split(/\s+/).join(".") : "")));
  const want = ["header.intro", "h2", "ul.lgrid", "h2", "div.ex-list", "p.foot", "div.dock.types-dock"];
  if (JSON.stringify(parts) !== JSON.stringify(want)) throw new Error(`parts: ${parts}`);
  if (await page.locator("#app details").count()) throw new Error("a fold exists");
  if (await page.locator("li.lcard").count() !== fitness.side_quest_sets.length) throw new Error("side quest cards do not match the data");
  const rank = await page.evaluate(() => { const top = (s) => document.querySelector(s).getBoundingClientRect().top; return [top("header.intro"), top("ul.lgrid"), top("article.ex"), top("p.foot")]; });
  if (rank.some((v, i) => i && v <= rank[i - 1])) throw new Error(`vertical order: ${rank}`);
  if (await page.locator("#app > .dock > .chips.types").count() !== 1) throw new Error("the exercise filter is not in the dock");
});

await check("C7", "an exercise card shows title, type, How, Look at, Common errors, Stop, the notes, the Log unit line and, for warm-up, the dose", async () => {
  await open("#fitness");
  let units = 0, none = 0, sides = 0, doses = 0, several = 0;
  for (const e of fitness.exercises) {
    await pressChip(TYPE_LABEL[e.type]);
    const card = page.locator("#ex-" + e.id);
    const text = norm(await card.innerText());
    const need = [e.title, TYPE_LABEL[e.type]];
    if (e.how) need.push("How: " + e.how);
    if (e.look_at?.length) need.push("Look at", ...e.look_at);
    if (e.common_errors?.length) need.push("Common errors", ...e.common_errors);
    if (e.stop) need.push("Stop: " + e.stop);
    need.push("Coaching note: " + e.coaching_note, "Safety note: " + e.safety_note);
    for (const n of need) if (!text.includes(norm(n))) throw new Error(`${e.id}: missing "${n}"`);
    const unitLine = e.unit ? `Log unit: ${unitsOf(e)}${e.per_side ? " " + SIDE[e.per_side] : ""}` : null;
    if (unitLine) { units++; if (Array.isArray(e.unit) && e.unit.length > 1) several++; if (e.per_side) sides++; if (!text.includes(unitLine)) throw new Error(`${e.id}: missing "${unitLine}"`); }
    else { none++; if (text.includes("Log unit")) throw new Error(`${e.id}: unit line without a unit`); }
    if (e.suggested_dose) { doses++; if (!text.includes("Suggested dose: " + e.suggested_dose)) throw new Error(`${e.id}: dose`); }
    else if (text.includes("Suggested dose")) throw new Error(`${e.id}: dose line without a dose`);
    // Order: type, Suggested dose, Log unit, then How (C7).
    const at = (s) => text.indexOf(s);
    const order = [at(TYPE_LABEL[e.type]), e.suggested_dose ? at("Suggested dose:") : null, unitLine ? at("Log unit:") : null, e.how ? at("How:") : null].filter((v) => v !== null);
    if (order.some((v, i) => i && v <= order[i - 1])) throw new Error(`${e.id}: line order (type, dose, Log unit, How): ${order}`);
  }
  if (!units || !none || !sides || !doses || !several) throw new Error(`data does not cover every case: ${units} ${none} ${sides} ${doses}`);
});

await check("C7", "an exercise with several units and a side shows them joined with commas, then the side (fixture)", async () => {
  const p = await bundlePage();
  const out = await p.evaluate(() => {
    const ex = (id, unit, per_side) => ({ id, title: id, type: "strength", how: "x", coaching_note: "c", safety_note: "s", unit, per_side });
    document.getElementById("m").append(...window.CatalogView.renderFitness({ hero: { title: "t", tagline: "g" }, how_to_use: ["h"], footer: "f", exercises: [ex("a", ["seconds", "mm-edge", "kg"], "hand"), ex("b", "seconds", "hand"), ex("c")], side_quest_sets: [] }));
    const chip = [...document.querySelectorAll(".chips.types button")].find((b) => b.textContent === "Strength");
    chip.click();
    return [...document.querySelectorAll("article.ex")].map((a) => a.innerText.replace(/\s+/g, " "));
  });
  if (!out[0].includes("Log unit: Seconds, Edge mm, Kg per hand")) throw new Error(out[0]);
  if (!out[1].includes("Log unit: Seconds per hand")) throw new Error(out[1]);
  if (out[2].includes("Log unit")) throw new Error(out[2]);
  await p.close();
});

await check("C7", "a card of an exercise without Look at, Common errors and Stop shows none of them and no empty label (fixture)", async () => {
  const p = await bundlePage();
  const out = await p.evaluate(() => {
    const ex = { id: "w", title: "W", type: "warmup", how: "Do it.", suggested_dose: "1", coaching_note: "c", safety_note: "s" };
    document.getElementById("m").append(...window.CatalogView.renderFitness({ hero: { title: "t", tagline: "g" }, how_to_use: ["h"], footer: "f", exercises: [ex], side_quest_sets: [] }));
    return document.querySelector("article.ex").innerText.replace(/\s+/g, " ");
  });
  for (const k of ["Look at", "Common errors", "Stop"]) if (out.includes(k)) throw new Error(`label shown without data: ${k}: ${out}`);
  for (const k of ["How: Do it.", "Coaching note: c", "Safety note: s", "Suggested dose: 1"]) if (!out.includes(k)) throw new Error(`missing ${k}: ${out}`);
  await p.close();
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

await check("C10", "a set card shows the set title and its exercises as a plain list in data order: no step numbers, arrows or points (fixture and data)", async () => {
  const p = await bundlePage();
  const fx = {
    hero: { title: "t", tagline: "g" }, how_to_use: ["h"], footer: "f",
    exercises: [
      { id: "a", title: "Alpha", type: "core", how: "x" },
      { id: "b", title: "Bravo", type: "core", how: "x" },
      { id: "c", title: "Charlie", type: "core", how: "x" },
    ],
    side_quest_sets: [{ id: "s", title: "Fixture set", form: "set", exercises: ["b", "a", "c"] }],
  };
  const res = await p.evaluate((f) => {
    document.getElementById("m").append(...window.CatalogView.renderFitness(f));
    const card = document.querySelector("li.lcard");
    return { title: card.querySelector("h3").textContent, items: [...card.querySelectorAll("ul > li")].map((n) => n.textContent), ol: card.querySelectorAll("ol").length, h4: card.querySelectorAll("h4").length, text: card.textContent };
  }, fx);
  if (res.title !== "Fixture set" || JSON.stringify(res.items) !== JSON.stringify(["Bravo", "Alpha", "Charlie"])) throw new Error(JSON.stringify(res));
  if (res.ol || res.h4 || /[0-9→>]/.test(res.text)) throw new Error(`a step number, group or arrow shows: ${JSON.stringify(res)}`);
  await p.close();
  // The same on the data: each set card of the data lists its exercises in order, with no ordered list.
  await open("#fitness");
  const sets = fitness.side_quest_sets.filter((s) => s.form === "set");
  if (!sets.length) throw new Error("no set in the data");
  const cards = await page.locator("li.lcard").evaluateAll((cs) => cs.map((c) => ({ title: c.querySelector("h3").textContent, items: [...c.querySelectorAll("ul > li")].map((l) => l.textContent), ol: c.querySelectorAll("ol").length })));
  for (const s of sets) {
    const c = cards.find((x) => x.title === s.title);
    if (!c || c.ol || JSON.stringify(c.items) !== JSON.stringify(s.exercises.map((id) => exById[id].title))) throw new Error(`${s.id}: ${JSON.stringify(c)}`);
  }
});

await check("C13", "the Fitness headings (Progression sets and ladders, Exercise entries) are 16 px, muted, uppercase, with no top border; the view title has no rule above it", async () => {
  await open("#fitness");
  const muted = await page.evaluate(() => { const p = document.createElement("div"); p.style.color = "var(--muted)"; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
  const st = await page.evaluate(() => [...document.querySelectorAll("#app > h2")].map((h) => { const c = getComputedStyle(h); return { t: h.textContent, fs: c.fontSize, tt: c.textTransform, color: c.color, bt: c.borderTopWidth }; }));
  if (JSON.stringify(st.map((h) => h.t)) !== JSON.stringify(["Progression sets and ladders", "Exercise entries"])) throw new Error(`headings: ${JSON.stringify(st)}`);
  for (const h of st) if (h.fs !== "16px" || h.tt !== "uppercase" || h.color !== muted || h.bt !== "0px") throw new Error(JSON.stringify(h));
  const t = await page.evaluate(() => { const c = getComputedStyle(document.querySelector("#app h1")); return [c.borderTopWidth, c.paddingTop]; });
  if (t.join() !== "0px,0px") throw new Error(`view title border and padding above: ${t}`);
});

// Draft tag (C24).
await check("C24", "each exercise with the property draft shows the muted tag Draft beside the type; no How text starts with Draft", async () => {
  const flagged = fitness.exercises.filter((e) => e.draft === true).map((e) => e.id).sort();
  if (!flagged.length) throw new Error("the data has no Draft exercise");
  for (const e of fitness.exercises) if (e.how?.startsWith("Draft")) throw new Error(`${e.id}: How starts with Draft`);
  await open("#fitness");
  const tagged = [];
  const mutedTag = await page.evaluate(() => { const p = document.createElement("div"); p.style.color = "var(--muted)"; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
  for (const t of TYPE_ORDER) {
    await pressChip(TYPE_LABEL[t]);
    const cards = await page.locator("article.ex").evaluateAll((as) => as.map((a) => ({ id: a.id, meta: a.querySelector(".meta").textContent, tag: [...a.querySelectorAll(".meta .draft")].map((x) => x.textContent), tagColor: [...a.querySelectorAll(".meta .draft")].map((x) => getComputedStyle(x).color) })));
    for (const c of cards) {
      const e = exById[c.id.replace("ex-", "")];
      if (e.draft) { tagged.push(e.id); if (c.meta !== TYPE_LABEL[e.type] + " · Draft" || c.tag[0] !== "Draft") throw new Error(`${c.id}: meta "${c.meta}"`); if (c.tagColor[0] !== mutedTag) throw new Error(`${c.id}: the Draft tag is ${c.tagColor[0]}, not the muted colour ${mutedTag}`); }
      else if (c.meta !== TYPE_LABEL[e.type] || c.tag.length) throw new Error(`${c.id}: meta "${c.meta}"`);
    }
  }
  if (JSON.stringify(tagged.sort()) !== JSON.stringify(flagged)) throw new Error(`tagged cards: ${tagged}`);
});

// Order of the cards (C25): the literal order of today's data, from the side quest ladders.
await check("C25", "cards follow the side quest cards (ladders and sets), then the exercises in no set in data order; Warm-up keeps the data order", async () => {
  // The expected order follows the rule of C25 and is computed from the data: the sets in data order, each set in the order of its steps, then the rest in data order.
  const ladderIds = fitness.side_quest_sets.flatMap((q) => q.steps ?? q.exercises ?? []);
  const ordered = [...new Set(ladderIds), ...fitness.exercises.map((e) => e.id)];
  const rank = [...new Set(ordered)];
  const WANT = {};
  for (const t of TYPE_ORDER.slice(1)) WANT[TYPE_LABEL[t]] = rank.filter((id) => exById[id].type === t);
  await open("#fitness");
  if (!ladderIds.length) throw new Error("no ladder in the data");
  for (const [k, want] of Object.entries(WANT)) { await pressChip(k); const got = await shownIds(); if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${k}: ${got}`); }
  const warm = fitness.exercises.filter((e) => e.type === "warmup").map((e) => e.id);
  await pressChip("Warm-up");
  const got = await shownIds();
  if (!warm.length || JSON.stringify(got) !== JSON.stringify(warm)) throw new Error(`Warm-up: ${got}`);
  // A set lists its exercises in list order, after the sets before it; an exercise in no set comes last.
  const p = await bundlePage();
  const ids = await p.evaluate(() => {
    const ex = (id) => ({ id, title: id, type: "core" });
    const out = window.CatalogView.renderFitness({ hero: { title: "t", tagline: "g" }, how_to_use: ["h"], footer: "f", exercises: [ex("a"), ex("b"), ex("c"), ex("d"), ex("e")], side_quest_sets: [{ id: "l", title: "L", form: "set", exercises: ["b", "d"] }, { id: "s", title: "S", form: "ladder", steps: ["c", "a"] }] });
    document.getElementById("m").append(...out);
    [...document.querySelectorAll(".chips.types button")].find((b) => b.textContent === "Core").click();
    return [...document.querySelectorAll("article.ex")].map((a) => a.id);
  });
  if (JSON.stringify(ids) !== JSON.stringify(["ex-b", "ex-d", "ex-c", "ex-a", "ex-e"])) throw new Error(`fixture order: ${ids}`);
  await p.close();
});

// The parts of Fitness C27 to C33.
await check("C27", "the intro shows no eyebrow, the title as the visible heading of the view, the tagline and one list item per how-to-use point; no tracking notes, no items to resolve; the tab title stays Fitness", async () => {
  await open("#fitness");
  const r = await page.evaluate(() => {
    const i = document.querySelector("#app > header.intro");
    const h = i.querySelector("h1"); const b = h.getBoundingClientRect();
    return { kids: [...i.children].map((e) => e.tagName + ":" + e.className), eyebrow: i.querySelectorAll(".eyebrow").length, h1: h.textContent, w: b.width, hh: b.height, h1s: document.querySelectorAll("#app h1").length, tag: i.querySelector(".tagline").textContent, items: [...i.querySelectorAll("ul.howto > li")].map((l) => l.textContent), tab: document.title };
  });
  if (JSON.stringify(r.kids) !== JSON.stringify(["H1:hero-title", "P:tagline", "UL:howto"])) throw new Error(`intro: ${r.kids}`);
  if (r.eyebrow !== 0 || r.h1 !== fitness.hero.title || r.tag !== fitness.hero.tagline) throw new Error(JSON.stringify(r));
  if (r.w < 100 || r.hh < 20 || r.h1s !== 1) throw new Error(`title not visible or not alone: ${r.w}x${r.hh}, ${r.h1s} h1`);
  if (JSON.stringify(r.items) !== JSON.stringify(fitness.how_to_use)) throw new Error(`how-to-use: ${r.items}`);
  if (!r.tab.startsWith("Fitness")) throw new Error(`tab title: ${r.tab}`);
  const body = norm(await page.locator("#app").innerText());
  const intro = norm(await page.locator("#app > header.intro").innerText());
  if (/\bdraft\b|missing source/i.test(intro)) throw new Error(`work note in the intro: ${intro}`);
  if (/tracking notes|items to resolve/i.test(body)) throw new Error("the view names tracking notes or items to resolve");
});

await check("C28", "the footer text of the catalog is the last part of the view, after the cards (the fixed dock apart)", async () => {
  await open("#fitness");
  const r = await page.evaluate(() => { const a = document.getElementById("app"); const last = [...a.children].filter((c) => !c.classList.contains("dock")).pop(); const card = [...document.querySelectorAll("article.ex")].pop(); return { text: last.textContent, cls: last.className, after: !!(card.compareDocumentPosition(last) & Node.DOCUMENT_POSITION_FOLLOWING) }; });
  if (r.text !== fitness.footer || r.cls !== "foot" || !r.after) throw new Error(JSON.stringify(r));
});

await check("C29", "a warm-up card lists its content gaps in the amber warn style under the label Content gaps; no other card has a list; the intro has none (fixture)", async () => {
  const fx = JSON.parse(readFileSync(new URL("./fixtures/catalog/fitness-catalog.json", import.meta.url).pathname, "utf8"));
  const gapped = fx.exercises.filter((x) => x.content_gaps);
  if (!gapped.length || gapped.some((x) => x.type !== "warmup")) throw new Error("the fixture needs warm-up gaps only");
  const pf = await bundlePage();
  await pf.addStyleTag({ path: new URL("../src/style.css", import.meta.url).pathname });
  await pf.evaluate((f) => { document.getElementById("m").append(...window.CatalogView.renderFitness(f)); }, fx);
  const warnColor = await pf.evaluate(() => { const p = document.createElement("div"); p.style.color = "var(--warn)"; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
  if (await pf.locator("header.intro .gaps").count()) throw new Error("gaps in the intro");
  for (const t of TYPE_ORDER) {
    await pf.locator(`button.chip[data-type="${t}"]`).click();
    const cards = await pf.evaluate(() => [...document.querySelectorAll("article.ex")].map((a) => { const g = a.querySelector(".gaps"); return { id: a.id.replace("ex-", ""), gaps: !!g, label: g?.querySelector(".label")?.textContent, items: g ? [...g.querySelectorAll("li")].map((l) => l.textContent) : [], color: g ? getComputedStyle(g.querySelector("li")).color : "", shadow: g ? getComputedStyle(g).boxShadow : "" }; }));
    for (const c of cards) {
      const e = fx.exercises.find((x) => x.id === c.id);
      if (!e.content_gaps) { if (c.gaps) throw new Error(`${c.id}: list without gaps`); continue; }
      if (!c.gaps) throw new Error(`${c.id}: no gap block`);
      if (c.label !== "Content gaps:" && c.label !== "Content gaps") throw new Error(`${c.id}: label ${c.label}`);
      if (JSON.stringify(c.items) !== JSON.stringify(e.content_gaps)) throw new Error(`${c.id}: items ${c.items}`);
      if (c.color !== warnColor || !c.shadow.includes(warnColor)) throw new Error(`${c.id}: not amber: ${c.color} ${c.shadow}`);
    }
  }
  await pf.close();
  const p = await bundlePage();
  const n = await p.evaluate(() => {
    const ex = { id: "w", title: "W", type: "warmup", suggested_dose: "1" };
    document.getElementById("m").append(...window.CatalogView.renderFitness({ hero: { title: "t", tagline: "g" }, how_to_use: ["h"], footer: "f", exercises: [ex], side_quest_sets: [] }));
    return document.querySelectorAll(".gaps").length;
  });
  if (n !== 0) throw new Error("a card without gaps shows a list");
  await p.close();
});

await check("C30", "the exercise filter sits in the bottom dock, has one chip per type, Warm-up is pressed first, one chip stays pressed, no all-types chip, the state is not saved", async () => {
  await open("#fitness");
  const chips = () => page.locator("#app .chips.types button.chip").evaluateAll((bs) => bs.map((b) => [b.textContent, b.getAttribute("aria-pressed")]));
  const want = (on) => TYPE_ORDER.map((t) => [TYPE_LABEL[t], TYPE_LABEL[t] === on ? "true" : "false"]);
  if (JSON.stringify(await chips()) !== JSON.stringify(want("Warm-up"))) throw new Error(`chips: ${JSON.stringify(await chips())}`);
  const types = async () => [...new Set(await page.locator("article.ex .meta").evaluateAll((ms) => ms.map((m) => m.textContent.split(" · ")[0])))];
  if (JSON.stringify(await types()) !== JSON.stringify(["Warm-up"])) throw new Error(`cards: ${await types()}`);
  if (await page.locator("#app > details, article.ex details").count()) throw new Error("a card is folded");
  await pressChip("Mobility");
  if (JSON.stringify(await chips()) !== JSON.stringify(want("Mobility"))) throw new Error(`after press: ${JSON.stringify(await chips())}`);
  if (JSON.stringify(await types()) !== JSON.stringify(["Mobility"])) throw new Error(`cards after press: ${await types()}`);
  await chipOf("Mobility").click();
  if (JSON.stringify(await chips()) !== JSON.stringify(want("Mobility"))) throw new Error("a second press on the pressed chip unpressed it");
  await chipOf("Core").focus();
  await page.keyboard.press("Enter");
  await page.locator('#app .chips.types button.chip[aria-pressed="true"]').filter({ hasText: "Core" }).waitFor(T);
  await page.reload();
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
  if (JSON.stringify(await chips()) !== JSON.stringify(want("Warm-up"))) throw new Error("the state was kept after a reload");
});

await check("C37", "the exercise filter sits in the bottom dock at 320, 375 and 1280 px: fixed at the bottom, no sticky filter, the last card is not hidden, a press changes the type and jumps to the heading Exercise entries", async () => {
  for (const width of [320, 375, 1280]) {
    const ctx = await browser.newContext({ viewport: { width, height: 740 } });
    const pg = await ctx.newPage();
    await pg.goto(URL_ + "#fitness"); await pg.reload();
    await pg.getByRole("heading", { level: 1 }).first().waitFor(T);
    const geo = () => pg.evaluate(() => {
      const dock = document.querySelector("#app > .dock"); const chips = dock.querySelector(".chips.types");
      const d = dock.getBoundingClientRect(); const last = [...document.querySelectorAll("article.ex")].pop().getBoundingClientRect();
      const foot = document.querySelector("p.foot").getBoundingClientRect();
      return { pos: getComputedStyle(dock).position, dockTop: d.top, dockBottom: d.bottom, h: innerHeight, chipsPos: getComputedStyle(chips).position, hasDock: document.body.classList.contains("has-dock"),
        cb: [...chips.children].map((b) => { const r = b.getBoundingClientRect(); return { l: r.left, r: r.right, h: r.height, t: r.top, b: r.bottom, over: b.scrollWidth > b.clientWidth + 1 }; }), footBottom: foot.bottom, sw: document.documentElement.scrollWidth - innerWidth, y: scrollY, max: document.documentElement.scrollHeight - innerHeight, n: chips.children.length };
    });
    await pg.evaluate(() => { const l = document.querySelector(".ex-list"); for (let i = 0; i < 12; i++) l.append(l.firstElementChild.cloneNode(true)); });
    const top = await geo();
    if (top.pos !== "fixed") throw new Error(`${width}: dock position ${top.pos}`);
    if (Math.abs(top.dockBottom - top.h) > 1) throw new Error(`${width}: dock not at the bottom ${JSON.stringify(top)}`);
    if (top.chipsPos === "sticky") throw new Error(`${width}: the chips are sticky`);
    if (top.n !== 5) throw new Error(`${width}: ${top.n} chips`);
    for (const c of top.cb) {
      if (c.h < 44 - 0.5) throw new Error(`${width}: chip ${c.h}px high`);
      if (c.l < 0 || c.r > width || c.t < top.dockTop || c.b > top.dockBottom + 1) throw new Error(`${width}: chip outside the dock ${JSON.stringify(c)}`);
      if (c.over) throw new Error(`${width}: chip text cut off`);
    }
    await pg.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    await pg.waitForTimeout(300);
    const end = await geo();
    if (end.y < 500) throw new Error(`${width}: page did not scroll (${end.y})`);
    if (Math.abs(end.dockBottom - end.h) > 1) throw new Error(`${width}: dock moved when scrolled ${JSON.stringify(end)}`);
    if (end.footBottom > end.dockTop + 0.5) throw new Error(`${width}: the end of the page hides behind the dock (${end.footBottom} > ${end.dockTop})`);
    if (end.sw > 0) throw new Error(`${width}: horizontal scroll ${end.sw}`);
    if (process.env.SHOT_DIR) await pg.screenshot({ path: `${process.env.SHOT_DIR}/fitness-dock-w${width}-end.png` });
    await pg.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" })); await pg.waitForTimeout(100);
    if (process.env.SHOT_DIR) await pg.screenshot({ path: `${process.env.SHOT_DIR}/fitness-dock-w${width}-top.png` });
    await pg.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" })); await pg.waitForTimeout(100);
    await pg.locator("#app .chips.types button.chip", { hasText: /^Core$/ }).click();
    await pg.locator('#app .chips.types button.chip[aria-pressed="true"]').filter({ hasText: "Core" }).waitFor(T);
    // The jump scrolls smoothly: wait until the position holds for 300 ms (a longer page takes longer than a fixed wait).
    await pg.evaluate(() => new Promise((res) => { let last = -1, since = performance.now(); const tick = () => { if (scrollY !== last) { last = scrollY; since = performance.now(); } if (performance.now() - since > 300) res(); else requestAnimationFrame(tick); }; tick(); }));
    const jump = await pg.evaluate(() => {
      const h = [...document.querySelectorAll("#app h2")].find((x) => x.textContent === "Exercise entries").getBoundingClientRect();
      const bar = document.querySelector("nav.top, header.top").getBoundingClientRect();
      const a = document.activeElement;
      return { hTop: h.top, barBottom: bar.bottom, focus: a && a.matches("button.chip") ? a.textContent : String(a && a.tagName), y: scrollY, max: document.documentElement.scrollHeight - innerHeight };
    });
    if (jump.hTop < jump.barBottom - 1) throw new Error(`${width}: the heading hides behind the top bar ${JSON.stringify(jump)}`);
    if (jump.hTop > jump.barBottom + 12 && jump.y < jump.max - 1) throw new Error(`${width}: a press did not jump to the heading ${JSON.stringify(jump)}`);
    if (jump.focus !== "Core") throw new Error(`${width}: the focus left the chip ${JSON.stringify(jump)}`);
    if (process.env.SHOT_DIR && width === 375) await pg.screenshot({ path: `${process.env.SHOT_DIR}/catalog-chip-jump-375.png` });
    if (await pg.evaluate(() => [...new Set([...document.querySelectorAll("article.ex .meta")].map((m) => m.textContent.split(" · ")[0]))].join()) !== "Core") throw new Error(`${width}: a press did not change the type`);
    await ctx.close();
  }
});

await check("C37", "Fitness has the single-choice chips in its dock; Training and Location have a dock of toggle chips, never single-choice chips", async () => {
  await open("#fitness");
  if (await page.locator("#app .dock .chips.types").count() !== 1 || await page.locator("#app .dock .chips.toggles, #app .dock .chip.toggle").count()) throw new Error("Fitness dock is not single-choice");
  for (const h of ["#training", "#location"]) {
    await open(h);
    if (await page.locator("#app > .dock").count() !== 1) throw new Error(`${h}: no dock`);
    if (await page.locator("#app .dock .chips.types").count() || !(await page.locator("#app .dock .chips.toggles .chip.toggle").count())) throw new Error(`${h}: the dock holds no toggle chips`);
  }
});

await check("C31", "every card shows the coaching note under Coaching note and the safety note under Safety note, in a red-marked box", async () => {
  await open("#fitness");
  for (const t of TYPE_ORDER) {
    await pressChip(TYPE_LABEL[t]);
    const cards = await page.locator("article.ex").evaluateAll((as) => as.map((a) => {
      const lab = (txt) => [...a.querySelectorAll("p")].find((p) => p.querySelector(":scope > .label")?.textContent === txt + ":");
      const st = lab("Stop"), sf = lab("Safety note"), co = lab("Coaching note");
      const css = (p) => p ? { cls: p.className, color: getComputedStyle(p).color, fs: getComputedStyle(p).fontSize, bar: getComputedStyle(p).borderLeftWidth, bg: getComputedStyle(p).backgroundColor, lab: getComputedStyle(p.querySelector(".label")).color } : null;
      return { id: a.id.replace("ex-", ""), co: co?.textContent, sf: sf?.textContent, st: css(st), sfc: css(sf) };
    }));
    for (const c of cards) {
      const e = exById[c.id];
      if (c.co !== "Coaching note: " + e.coaching_note) throw new Error(`${c.id}: coaching note "${c.co}"`);
      if (c.sf !== "Safety note: " + e.safety_note) throw new Error(`${c.id}: safety note "${c.sf}"`);
      if (c.sfc.cls !== "safety" || c.sfc.bar === "0px" || c.sfc.bg === "rgba(0, 0, 0, 0)") throw new Error(`${c.id}: safety note is no red box ${JSON.stringify(c.sfc)}`);
      if (c.st && c.st.cls === "safety") throw new Error(`${c.id}: Stop shows in the red box`);
    }
  }
});

await check("C32", "a card with a picture loads the file with the card, gives it the alt text and the caption; a click opens it full size; a click on it or Escape closes it; no picture on other cards", async () => {
  await open("#fitness");
  const withPic = fitness.exercises.filter((e) => e.picture);
  let seen = 0;
  for (const t of TYPE_ORDER) {
    await pressChip(TYPE_LABEL[t]);
    for (const id of await shownIds()) {
      const e = exById[id];
      const imgs = page.locator(`#ex-${id} img`);
      if (!e.picture) { if (await imgs.count()) throw new Error(`${id}: picture without data`); continue; }
      seen++;
      await imgs.evaluate((i) => i.complete ? null : new Promise((res) => { i.addEventListener("load", res); i.addEventListener("error", res); }));
      const r = await imgs.evaluate((i) => ({ alt: i.alt, src: i.getAttribute("src"), loaded: i.complete && i.naturalWidth > 0, w: i.getBoundingClientRect().width, cw: i.closest("article").getBoundingClientRect().width, lazy: i.loading, nat: i.naturalWidth }));
      if (r.alt !== e.picture.alt) throw new Error(`${id}: alt "${r.alt}"`);
      if (!/\.webp(\?|$)/.test(r.src) || r.lazy === "lazy") throw new Error(`${id}: src ${r.src}, loading ${r.lazy}`);
      if (!r.loaded) throw new Error(`${id}: picture not loaded`);
      if (r.w > r.cw + 0.5) throw new Error(`${id}: picture wider than the card`);
      const cap = await page.locator(`#ex-${id} figcaption`).allTextContents();
      if (JSON.stringify(cap) !== JSON.stringify(e.picture.caption ? [e.picture.caption] : [])) throw new Error(`${id}: caption ${cap}`);
    }
  }
  if (seen !== withPic.length) throw new Error(`cards with a picture: ${seen}`);
  if (await page.locator("dialog[open]").count()) throw new Error("a full size picture is open at the start");
  // The picture sits under the text: below the Stop line of the card.
  const pic = withPic[0];
  await pressChip(TYPE_LABEL[pic.type]);
  const sel = "#ex-" + pic.id;
  const under = await page.evaluate((sel) => { const a = document.querySelector(sel); const last = [...a.querySelectorAll("p")].pop(); return a.querySelector("img").getBoundingClientRect().top >= last.getBoundingClientRect().bottom - 1; }, sel);
  if (!under) throw new Error("the picture is not under the text");
  const open1 = async () => { await page.locator(sel + " img").first().click(); await page.locator("dialog[open] img").waitFor({ state: "visible", ...T }); };
  await open1();
  const full = await page.evaluate((sel) => { const i = document.querySelector("dialog[open] img"); const t = document.querySelector(sel + " img"); return { alt: i.alt, w: i.getBoundingClientRect().width, tw: t.getBoundingClientRect().width }; }, sel);
  if (!full.alt || full.w <= full.tw) throw new Error(`full size picture: ${JSON.stringify(full)}`);
  await page.locator("dialog[open] img").click();
  // Wait for the dialog element itself: it leaves the DOM in its close event, which comes after the open attribute goes. A wait on dialog[open] let the next open run before that event removed the dialog again.
  await page.locator("dialog").waitFor({ state: "detached", ...T });
  await open1();
  await page.keyboard.press("Escape");
  await page.locator("dialog").waitFor({ state: "detached", ...T });
  // Keyboard access: the picture is a button; Enter opens it.
  await page.locator(sel + " button.pic").focus();
  await page.keyboard.press("Enter");
  await page.locator("dialog[open] img").waitFor({ state: "visible", ...T });
  await page.keyboard.press("Escape");
  await page.locator("dialog").waitFor({ state: "detached", ...T });
  const focus = await page.evaluate(() => document.activeElement?.className);
  if (focus !== "pic") throw new Error(`focus after closing: ${focus}`);
});

await check("C34", "the build precaches the WebP file of every picture, so the pictures show offline", async () => {
  const sw = await (await page.request.get(new URL("sw.js", URL_).href)).text();
  for (const e of fitness.exercises.filter((x) => x.picture)) {
    if (!new RegExp(`assets/${e.id}-[\\w-]+\\.webp`).test(sw)) throw new Error(`${e.id}: not in the precache list of sw.js`);
  }
});

await check("C33", "Fitness shows no tracking notes and no items to resolve, and the data holds neither", async () => {
  for (const k of ["tracking_notes", "editorial_items"]) if (k in fitness) throw new Error(`data holds ${k}`);
  await open("#fitness");
  const t = norm(await page.locator("#app").innerText());
  if (/tracking notes|items to resolve/i.test(t)) throw new Error("the view names them");
});

// Gyms (C14-C21). The expected order uses the same name rule as the view: case-insensitive.
const coll = new Intl.Collator("en", { sensitivity: "base" });
const byName = (a, b) => coll.compare(a.name, b.name);
const byCountry = (a, b) => coll.compare(a.country, b.country) || byName(a, b);
const discOrder = [...new Set(gyms.flatMap((g) => g.discipline ?? []))];
const gymRows = () => page.locator("table.gyms tbody tr").evaluateAll((rs) => rs.map((r) => [...r.cells].map((c) => c.textContent)));
const rowOf = (g) => [g.name, g.city ? `${g.country}, ${g.city}` : g.country, (g.discipline ?? []).join(", ")];
const sameRows = async (list, what) => {
  const got = await gymRows();
  const want = list.map(rowOf);
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    const i = got.findIndex((r, k) => JSON.stringify(r) !== JSON.stringify(want[k]));
    throw new Error(`${what}: ${got.length} rows, want ${want.length}; first difference at ${i}: ${JSON.stringify(got[i])} / ${JSON.stringify(want[i])}`);
  }
};
const sortMarks = () => page.evaluate(() => [...document.querySelectorAll("table.gyms thead th")].map((th) => [th.textContent.trim(), th.getAttribute("aria-sort"), th.querySelector("button")?.textContent.includes("▴") ?? false]));

await check("C14", "Gyms (in Location) is a table with the columns Name, Place, Disciplines and one row per gym; empty cells for a missing city or disciplines", async () => {
  await open("#location");
  const heads = await page.locator("table.gyms thead th").evaluateAll((ths) => ths.map((t) => t.textContent.replace("▴", "").trim()));
  if (JSON.stringify(heads) !== JSON.stringify(["Name", "Place", "Disciplines"])) throw new Error(`columns: ${heads}`);
  await sameRows([...gyms].sort(byName), "rows");
  if (!gyms.some((g) => !g.city) || !gyms.some((g) => !g.discipline)) throw new Error("the data has no gym without city or disciplines");
  const empty = await page.locator("table.gyms tbody tr").evaluateAll((rs) => rs.filter((r) => !r.cells[1].textContent.includes(",") && r.cells[2].textContent === "").length);
  if (empty !== gyms.filter((g) => !g.city && !g.discipline).length) throw new Error(`rows with empty city and disciplines: ${empty}`);
  const w = await page.evaluate(() => document.querySelector("table.gyms").textContent.includes("http"));
  if (w) throw new Error("a website address shows as text");
});

await check("C15", "a gym with a website has its name as a link that opens in a new tab with rel noopener; a gym without one has no link", async () => {
  await open("#location");
  const links = await page.locator("table.gyms tbody a").evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("target"), a.getAttribute("rel"), a.parentElement.cellIndex]));
  const withSite = gyms.filter((g) => g.website);
  if (links.length !== withSite.length) throw new Error(`${links.length} links, want ${withSite.length}`);
  for (const [text, href, target, rel, col] of links) {
    const g = withSite.find((x) => x.name === text);
    if (!g || g.website !== href) throw new Error(`${text}: href ${href}`);
    if (target !== "_blank" || !rel.split(" ").includes("noopener") || col !== 0) throw new Error(`${text}: target ${target}, rel ${rel}, column ${col}`);
  }
});

await check("C16", "the default sort is by name, ascending, case-insensitive; the Name header has the mark and aria-sort", async () => {
  await open("#location");
  await sameRows([...gyms].sort(byName), "default order");
  const m = await sortMarks();
  if (JSON.stringify(m) !== JSON.stringify([["Name ▴", "ascending", true], ["Place", null, false], ["Disciplines", null, false]])) throw new Error(JSON.stringify(m));
  const names = await page.locator("table.gyms thead th button").allInnerTexts();
  if (names.length !== 2) throw new Error(`header buttons: ${names}`);
});

await check("C16", "the name sort ignores case (fixture)", async () => {
  const p = await gymPage();
  const rows = await p.evaluate(() => {
    const g = (name) => ({ slug: "nl-" + name, name, country: "NL" });
    document.getElementById("m").append(...window.GymView.renderGyms([g("beta"), g("Alpha"), g("charlie"), g("Bravo")]));
    return [...document.querySelectorAll("tbody tr")].map((r) => r.cells[0].textContent);
  });
  if (JSON.stringify(rows) !== JSON.stringify(["Alpha", "beta", "Bravo", "charlie"])) throw new Error(JSON.stringify(rows));
  await p.close();
});

await check("C17", "Place sorts by country, then by name within a country; Name sorts by name again; the mark and aria-sort follow", async () => {
  await open("#location");
  await page.getByRole("button", { name: "Place" }).click();
  await sameRows([...gyms].sort(byCountry), "country order");
  let m = await sortMarks();
  if (JSON.stringify(m.map((x) => x.slice(1))) !== JSON.stringify([[null, false], ["ascending", true], [null, false]])) throw new Error(JSON.stringify(m));
  await page.getByRole("button", { name: "Name" }).click();
  await sameRows([...gyms].sort(byName), "name order");
  m = await sortMarks();
  if (m[0][1] !== "ascending" || m[1][1] !== null) throw new Error(JSON.stringify(m));
});

const discChip = (d) => page.locator("#app .dock .chips.toggles button.chip.toggle", { hasText: new RegExp("^" + d + "$") });
const pressDisc = async (d, on) => { await discChip(d).click(); await page.locator(`#app .dock button.chip.toggle[aria-pressed="${on}"]`).filter({ hasText: new RegExp("^" + d + "$") }).waitFor(T); };
await check("C18", "at the start no discipline is on and every gym shows; the toggle chips in the dock are the disciplines of the data", async () => {
  await open("#location");
  const boxes = await page.locator("#app > .dock .chips.toggles button.chip.toggle").evaluateAll((bs) => bs.map((b) => [b.textContent.trim(), b.getAttribute("aria-pressed") === "true"]));
  if (JSON.stringify(boxes) !== JSON.stringify(discOrder.map((d) => [d, false]))) throw new Error(JSON.stringify(boxes));
  if (await page.locator("#app input[type=checkbox]").count()) throw new Error("a check box shows");
  if (!discOrder.length) throw new Error("the data holds no discipline");
  if (await page.locator("table.gyms tbody tr").count() !== gyms.length) throw new Error("not every gym shows");
});

// Two disciplines of the data for C19 and C20: the first has gyms; the second has a gym without the first.
const [dA, dB] = (() => {
  for (const a of discOrder) for (const b of discOrder) if (a !== b && gyms.some((g) => g.discipline?.includes(a)) && gyms.some((g) => g.discipline?.includes(b) && !g.discipline.includes(a))) return [a, b];
  return [undefined, undefined];
})();
await check("C38", "signed out, Location shows no Visited gyms filter; with a reader of the visited gyms the filter waits, filters with the disciplines, keeps the sort, and a failed read keeps it off", async () => {
  await open("#location");
  if (await page.getByText("Visited gyms").count()) throw new Error("the chip shows signed out");
  const p = await gymPage();
  const state = await p.evaluate(async () => {
    const g = (name, discipline) => ({ slug: "nl-" + name.toLowerCase(), name, country: "NL", discipline });
    const gyms = [g("Delta", ["boulder"]), g("Alpha", ["boulder", "lead"]), g("Charlie", ["lead"]), g("Bravo", ["boulder"])];
    let release;
    const gate = new Promise((r) => { release = r; });
    document.getElementById("m").append(...window.GymView.renderGyms(gyms, () => gate.then(() => ["nl-delta", "nl-alpha", "nl-delta", "nl-zzz"])));
    const rows = () => [...document.querySelectorAll("tbody tr")].map((r) => r.cells[0].textContent);
    const box = () => document.querySelector(".dock .chip.toggle[data-filter=visited]");
    const out = { before: { disabled: box().disabled, checked: box().getAttribute("aria-pressed") === "true", rows: rows() } };
    release(); await new Promise((r) => setTimeout(r, 50));
    out.ready = box().disabled;
    box().click(); out.visited = rows();
    document.querySelector('.dock .chip.toggle[data-discipline="lead"]').click(); out.visitedLead = rows();
    document.querySelector('.dock .chip.toggle[data-discipline="lead"]').click();
    [...document.querySelectorAll("button.sortbtn")].find((b) => b.textContent.startsWith("Place")).click(); out.byCountry = rows();
    box().click(); out.off = rows();
    document.getElementById("m").replaceChildren(...window.GymView.renderGyms(gyms, () => Promise.reject(new Error("x"))));
    await new Promise((r) => setTimeout(r, 50));
    out.failed = { disabled: box().disabled, text: document.querySelector("[role=status]").textContent, underHeading: !!document.querySelector("h2 + [role=status]"), rows: rows() };
    return out;
  });
  const want = JSON.stringify({
    before: { disabled: true, checked: false, rows: ["Alpha", "Bravo", "Charlie", "Delta"] }, ready: false,
    visited: ["Alpha", "Delta"], visitedLead: ["Alpha"], byCountry: ["Alpha", "Delta"], off: ["Alpha", "Bravo", "Charlie", "Delta"],
    failed: { disabled: true, text: "Your visited gyms could not be read.", underHeading: true, rows: ["Alpha", "Bravo", "Charlie", "Delta"] },
  });
  if (JSON.stringify(state) !== want) throw new Error(JSON.stringify(state));
  await p.close();
});

await check("C19", "with one or more disciplines checked, a gym shows when it has at least one of them; the sort holds", async () => {
  await open("#location");
  if (!dA) throw new Error("the data has no two disciplines where one has a gym without the other");
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.evaluate(() => window.scrollTo({ top: 300, behavior: "instant" }));
  const y0 = await page.evaluate(() => scrollY);
  if (y0 < 100) throw new Error(`the page does not scroll (${y0})`);
  await pressDisc(dA, "true");
  await page.waitForTimeout(400);
  if (await page.evaluate(() => scrollY) !== y0) throw new Error("a chip press scrolled the page");
  const one = gyms.filter((g) => g.discipline?.includes(dA));
  await sameRows([...one].sort(byName), dA);
  await pressDisc(dB, "true");
  const both = gyms.filter((g) => g.discipline?.some((d) => d === dA || d === dB));
  if (both.length <= one.length) throw new Error("the second discipline adds no gym");
  await sameRows([...both].sort(byName), `${dA} or ${dB}`);
  await page.getByRole("button", { name: "Place" }).click();
  await sameRows([...both].sort(byCountry), `${dA} or ${dB}, by country`);
  await pressDisc(dA, "false");
  await pressDisc(dB, "false");
  await sameRows([...gyms].sort(byCountry), "all again, by country");
});

await check("C20", "a gym without disciplines does not show while a filter is on, and shows again when the filter is off", async () => {
  await open("#location");
  const none = gyms.filter((g) => !g.discipline);
  if (!none.length) throw new Error("no gym without disciplines in the data");
  await pressDisc(discOrder[0], "true");
  const shown = await page.locator("table.gyms tbody tr").evaluateAll((rs) => rs.map((r) => r.cells[0].textContent));
  for (const g of none) if (shown.includes(g.name)) throw new Error(`${g.name} shows`);
  await pressDisc(discOrder[0], "false");
  if (await page.locator("table.gyms tbody tr").count() !== gyms.length) throw new Error("not every gym shows again");
});

await check("C40", "Training has a dock with the toggle chips Move, Body and Feet: none on at the start, several may be on, a press filters, keeps the level sort and jumps to the top of the skill list", async () => {
  await page.setViewportSize({ width: 390, height: 700 });
  await open("#training");
  const chips = () => page.locator("#app > .dock .chips.toggles button.chip.toggle").evaluateAll((bs) => bs.map((b) => [b.textContent.trim(), b.getAttribute("aria-pressed")]));
  if (JSON.stringify(await chips()) !== JSON.stringify([["Move", "false"], ["Body", "false"], ["Feet", "false"]])) throw new Error(`chips: ${JSON.stringify(await chips())}`);
  const shown = () => page.locator("#app article.skill:visible").evaluateAll((as) => as.map((a) => a.id.replace("skill-", "")));
  const want = (types) => sortedSkills.filter((s) => !types.length || types.includes(s.type)).map((s) => s.id);
  if (JSON.stringify(await shown()) !== JSON.stringify(want([]))) throw new Error("not every skill shows at the start");
  const press = async (label) => { await page.locator("#app .dock button.chip.toggle", { hasText: new RegExp("^" + label + "$") }).click(); await page.evaluate(() => new Promise((res) => { let last = -1, since = performance.now(); const tick = () => { if (scrollY !== last) { last = scrollY; since = performance.now(); } if (performance.now() - since > 300) res(); else requestAnimationFrame(tick); }; tick(); })); };
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await press("Move");
  if (JSON.stringify(await shown()) !== JSON.stringify(want(["move"]))) throw new Error(`Move: ${await shown()}`);
  await press("Feet");
  if (JSON.stringify(await chips()) !== JSON.stringify([["Move", "true"], ["Body", "false"], ["Feet", "true"]])) throw new Error(`two on: ${JSON.stringify(await chips())}`);
  if (JSON.stringify(await shown()) !== JSON.stringify(want(["move", "feet"]))) throw new Error(`Move and Feet: ${await shown()}`);
  const jump = await page.evaluate(() => { const c = [...document.querySelectorAll("#app article.skill")].find((a) => a.getBoundingClientRect().height > 0); const bar = document.querySelector("nav.top, header.top").getBoundingClientRect(); const a = document.activeElement; return { top: c.getBoundingClientRect().top, bar: bar.bottom, focus: a.textContent }; });
  if (jump.top < jump.bar - 1 || jump.top > jump.bar + 30) throw new Error(`no jump to the top of the list ${JSON.stringify(jump)}`);
  if (jump.focus !== "Feet") throw new Error(`the focus left the chip ${JSON.stringify(jump)}`);
  await press("Move");
  await press("Feet");
  if (JSON.stringify(await shown()) !== JSON.stringify(want([]))) throw new Error("not every skill shows with none on");
  if (await page.locator("#app .dock").count() !== 1) throw new Error("no dock");
  await page.reload();
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
  if (JSON.stringify(await chips()) !== JSON.stringify([["Move", "false"], ["Body", "false"], ["Feet", "false"]])) throw new Error("the choice was kept");
});

await check("C41", "the dock of Location and of Training sits at the bottom at 320, 375 and 1280 px, with 44 px chips, no sideways scroll and room under the end of the page", async () => {
  for (const h of ["#location", "#training"]) for (const width of [320, 375, 1280]) {
    const ctx = await browser.newContext({ viewport: { width, height: 740 } });
    const pg = await ctx.newPage();
    await pg.goto(URL_ + h); await pg.reload();
    await pg.getByRole("heading", { level: 1 }).first().waitFor(T);
    await pg.locator("#app > .dock").waitFor(T);
    await pg.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" })); await pg.waitForTimeout(300);
    const g = await pg.evaluate(() => {
      const dock = document.querySelector("#app > .dock"); const d = dock.getBoundingClientRect();
      const end = [...document.querySelectorAll("#app > *:not(.dock)")].pop().getBoundingClientRect();
      return { pos: getComputedStyle(dock).position, bottom: d.bottom, top: d.top, h: innerHeight, end: end.bottom, sw: document.documentElement.scrollWidth - innerWidth,
        cb: [...dock.querySelectorAll(".chip")].map((b) => { const r = b.getBoundingClientRect(); return { l: r.left, r: r.right, h: r.height, t: r.top, b: r.bottom, over: b.scrollWidth > b.clientWidth + 1 }; }) };
    });
    const at = `${h} ${width}`;
    if (g.pos !== "fixed" || Math.abs(g.bottom - g.h) > 1) throw new Error(`${at}: dock not fixed at the bottom ${JSON.stringify(g)}`);
    if (g.end > g.top + 0.5) throw new Error(`${at}: the end of the page hides behind the dock (${g.end} > ${g.top})`);
    if (g.sw > 0) throw new Error(`${at}: horizontal scroll ${g.sw}`);
    for (const c of g.cb) if (c.h < 43.5 || c.l < 0 || c.r > width || c.t < g.top || c.b > g.bottom + 1 || c.over) throw new Error(`${at}: chip ${JSON.stringify(c)}`);
    if (process.env.SHOT_DIR) await pg.screenshot({ path: `${process.env.SHOT_DIR}/${h.slice(1)}-dock-w${width}.png` });
    await ctx.close();
  }
});

await check("C21", "Location is public and has no horizontal page scroll at 375 px; the table fits its container with no scroll of its own", async () => {
  await page.setViewportSize({ width: 375, height: 740 });
  await open("#location");
  const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (o > 0) throw new Error(`overflows by ${o}px`);
  const tw = await page.evaluate(() => { const s = document.querySelector("table.gyms").parentElement; return s.scrollWidth - s.clientWidth; });
  if (tw > 0) throw new Error(`the gym table scrolls inside its container by ${tw}px`);
  const inside = await page.evaluate(() => document.querySelector("table.gyms").parentElement.matches(".scroll"));
  if (!inside) throw new Error("the table is not in a scroll container");
});

await check("C26", "#location and the alias #gyms show Location: the hidden title, the sub heading Gyms, then the table and the dock with the filter chips; Location is the current view", async () => {
  for (const h of ["#location", "#gyms"]) {
    await open(h);
    const r = await page.evaluate(() => {
      const kids = [...document.querySelector("#app").children];
      const cur = [...document.querySelectorAll("nav a[aria-current='page']")].map((a) => a.textContent.trim());
      return { h1: kids[0]?.tagName + ":" + kids[0]?.textContent, h2: kids[1]?.tagName + ":" + kids[1]?.textContent, table: !!kids[2]?.querySelector("table.gyms"), dock: kids[3]?.classList.contains("dock"), cur };
    });
    if (r.h1 !== "H1:Location" || r.h2 !== "H2:Gyms" || !r.dock || !r.table) throw new Error(`${h}: ${JSON.stringify(r)}`);
    if (!r.cur.includes("Location")) throw new Error(`${h}: current view ${r.cur}`);
  }
});

await check("V5", "Training and Fitness have no horizontal scroll at 375 px", async () => {
  await page.setViewportSize({ width: 375, height: 740 });
  for (const h of ["#training", "#fitness"]) {
    await open(h);
    const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (o > 0) throw new Error(`${h} overflows by ${o}px`);
  }
});

await check("V6", "with a dark system, Training, Fitness and Location use the dark tokens", async () => {
  const c = await browser.newContext({ colorScheme: "dark" });
  const p = await c.newPage();
  for (const h of ["#training", "#fitness"]) {
    await p.goto(URL_ + h);
    await p.reload();
    await p.getByRole("heading", { level: 1 }).first().waitFor(T);
    await p.locator("article").first().waitFor({ state: "attached", ...T });
    const r = await p.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      return { bg: getComputedStyle(document.body).backgroundColor, card: getComputedStyle(document.querySelector("article")).backgroundColor, tint: root.getPropertyValue("--tint").trim(), holiday: root.getPropertyValue("--holiday").trim() };
    });
    if (r.bg !== "rgb(26, 26, 26)" || r.card !== "rgb(36, 36, 36)") throw new Error(`${h}: ${JSON.stringify(r)}`);
    if (r.tint !== "#163030" || r.holiday !== "#2b2d31") throw new Error(`${h}: tokens ${JSON.stringify(r)}`);
  }
  await p.goto(URL_ + "#location");
  await p.reload();
  await p.locator("table.gyms").waitFor(T);
  const g = await p.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, sheet: getComputedStyle(document.querySelector(".scroll")).backgroundColor, th: getComputedStyle(document.querySelector("table.gyms th")).color, muted: getComputedStyle(document.documentElement).getPropertyValue("--muted").trim(), link: getComputedStyle(document.querySelector("table.gyms td a")).color }));
  if (g.bg !== "rgb(26, 26, 26)" || g.sheet !== "rgb(36, 36, 36)") throw new Error(`gyms: ${JSON.stringify(g)}`);
  if (g.th !== "rgb(141, 148, 162)" || g.link !== "rgb(65, 199, 199)") throw new Error(`gyms table colours: ${JSON.stringify(g)}`);
  await c.close();
});

await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
