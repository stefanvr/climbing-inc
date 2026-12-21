// Drives C1-C7, C9, C10, C13, C14-C21, C23-C26 (scenarios/catalog.md) and V5, V6 in Chromium against `vite preview` of the production build.
// Catalog is public, so the check runs signed out.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";

const URL_ = "http://127.0.0.1:4174/";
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

const preview = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", "4174", "--strictPort"], { stdio: "ignore" });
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
// Sections of Fitness (C6, C23): they start closed; the check opens them all to read the cards.
const SECTIONS = ["Side quests", ...TYPE_ORDER.filter((t) => fitness.exercises.some((e) => e.type === t)).map((t) => TYPE_LABEL[t])];
const openAll = () => page.evaluate(() => document.querySelectorAll("#app details.fold").forEach((d) => { d.open = true; }));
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

await check("C6", "Fitness shows the sections Side quests, Warm-up, Core, Mobility, Strength, Balance in order, with one card per set or exercise", async () => {
  await open("#fitness");
  await openAll();
  const secs = await page.locator("#app > details.fold").evaluateAll((ds) => ds.map((d) => ({ title: d.querySelector(":scope > summary > h2").textContent, ids: [...d.querySelectorAll("article.ex")].map((a) => a.id), sets: d.querySelectorAll("li.lcard").length })));
  if (JSON.stringify(secs.map((x) => x.title)) !== JSON.stringify(SECTIONS)) throw new Error(`sections: ${secs.map((x) => x.title)}`);
  // C6 compares the card sets; the order is C25.
  const wantIds = (label) => fitness.exercises.filter((e) => TYPE_LABEL[e.type] === label).map((e) => "ex-" + e.id).sort();
  for (const x of secs.slice(1)) if (JSON.stringify([...x.ids].sort()) !== JSON.stringify(wantIds(x.title))) throw new Error(`${x.title}: ${x.ids.length} cards`);
  if (secs[0].sets !== fitness.side_quest_sets.length || secs[0].ids.length) throw new Error(`Side quests: ${secs[0].sets} sets, ${secs[0].ids.length} exercise cards`);
  if (await page.locator("article.ex").count() !== fitness.exercises.length) throw new Error("exercise cards do not match the data");
});

await check("C7", "an exercise card shows title, type, How, Look at, Common errors, Stop, the Log unit line and, for warm-up, the dose", async () => {
  await open("#fitness");
  await openAll();
  let units = 0, none = 0, sides = 0, doses = 0, several = 0;
  for (const e of fitness.exercises) {
    const card = page.locator("#ex-" + e.id);
    const text = norm(await card.innerText());
    const need = [e.title, TYPE_LABEL[e.type]];
    if (e.how) need.push("How: " + e.how);
    if (e.look_at?.length) need.push("Look at", ...e.look_at);
    if (e.common_errors?.length) need.push("Common errors", ...e.common_errors);
    if (e.stop) need.push("Stop: " + e.stop);
    for (const n of need) if (!text.includes(norm(n))) throw new Error(`${e.id}: missing "${n}"`);
    const unitLine = e.unit ? `Log unit: ${unitsOf(e)}${e.per_side ? " " + SIDE[e.per_side] : ""}` : null;
    if (unitLine) { units++; if (Array.isArray(e.unit) && e.unit.length > 1) several++; if (e.per_side) sides++; if (!text.includes(unitLine)) throw new Error(`${e.id}: missing "${unitLine}"`); }
    else { none++; if (text.includes("Log unit")) throw new Error(`${e.id}: unit line without a unit`); }
    if (e.suggested_dose) { doses++; if (!text.includes("Suggested dose: " + e.suggested_dose)) throw new Error(`${e.id}: dose`); }
    else if (text.includes("Suggested dose")) throw new Error(`${e.id}: dose line without a dose`);
    if (e.id === "fingerboard" && !text.includes("Log unit: Seconds, Edge mm, Kg per hand")) throw new Error("fingerboard unit line");
  }
  if (!units || !none || !sides || !doses || !several) throw new Error(`data does not cover every case: ${units} ${none} ${sides} ${doses}`);
});

await check("C9", "a ladder card shows the set title and its exercises in order, on a line of points, with no done or current step", async () => {
  await open("#fitness");
  await openAll();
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

await check("C13", "Fitness fold headings are 16 px, muted, uppercase, with no top border; the view title has no rule above it", async () => {
  await open("#fitness");
  const muted = await page.evaluate(() => { const p = document.createElement("div"); p.style.color = "var(--muted)"; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
  const st = await page.evaluate(() => [...document.querySelectorAll("#app > details.fold > summary > h2")].map((h) => { const c = getComputedStyle(h); return { t: h.textContent, fs: c.fontSize, tt: c.textTransform, color: c.color, bt: c.borderTopWidth }; }));
  if (st.length !== SECTIONS.length) throw new Error(`headings: ${st.length}`);
  for (const h of st) if (h.fs !== "16px" || h.tt !== "uppercase" || h.color !== muted || h.bt !== "0px") throw new Error(JSON.stringify(h));
  const t = await page.evaluate(() => { const c = getComputedStyle(document.querySelector("h1.view-title")); return [c.borderTopWidth, c.paddingTop]; });
  if (t.join() !== "0px,0px") throw new Error(`view title border and padding above: ${t}`);
});

await check("C23", "every Fitness section starts closed; a tap on its heading opens it and shows its cards, another tap closes it; several may be open; the state is not saved", async () => {
  await open("#fitness");
  const sums = page.locator("#app > details.fold > summary");
  const n = await sums.count();
  if (n !== SECTIONS.length) throw new Error(`sections: ${n}`);
  const states = () => page.locator("#app > details.fold").evaluateAll((ds) => ds.map((d) => d.open));
  if ((await states()).some(Boolean)) throw new Error("a section is open at the start");
  const body = (i) => page.locator("#app > details.fold").nth(i).locator("article.ex, li.lcard").first();
  for (let i = 0; i < n; i++) if (await body(i).isVisible()) throw new Error(`${SECTIONS[i]}: cards visible while closed`);
  await sums.nth(0).click();
  await body(0).waitFor({ state: "visible", ...T });
  await sums.nth(2).click();
  await body(2).waitFor({ state: "visible", ...T });
  if (JSON.stringify(await states()) !== JSON.stringify(SECTIONS.map((_, i) => i === 0 || i === 2))) throw new Error(`two sections open: ${await states()}`);
  await sums.nth(0).click();
  await body(0).waitFor({ state: "hidden", ...T });
  if (JSON.stringify(await states()) !== JSON.stringify(SECTIONS.map((_, i) => i === 2))) throw new Error(`after close: ${await states()}`);
  await page.reload();
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
  if ((await states()).some(Boolean)) throw new Error("the open state was kept after a reload");
});

// Draft tag (C24).
await check("C24", "exactly the three slackline exercises show the muted tag Draft beside the type; no How text starts with Draft", async () => {
  const DRAFTS = ["slackline-board-standing", "slackline-board-weight-transfer", "slackline-board-stepping"];
  const flagged = fitness.exercises.filter((e) => e.draft === true).map((e) => e.id);
  if (JSON.stringify(flagged) !== JSON.stringify(DRAFTS)) throw new Error(`data draft flags: ${flagged}`);
  for (const e of fitness.exercises) if (e.how?.startsWith("Draft")) throw new Error(`${e.id}: How starts with Draft`);
  await open("#fitness");
  await openAll();
  const cards = await page.locator("article.ex").evaluateAll((as) => as.map((a) => ({ id: a.id, meta: a.querySelector(".meta").textContent, tag: [...a.querySelectorAll(".meta .draft")].map((t) => t.textContent), color: a.querySelector(".meta .draft") ? getComputedStyle(a.querySelector(".meta .draft")).color : null, base: getComputedStyle(a.querySelector(".meta")).color })));
  const tagged = cards.filter((c) => c.tag.length).map((c) => c.id.replace("ex-", ""));
  if (JSON.stringify(tagged) !== JSON.stringify(DRAFTS)) throw new Error(`tagged cards: ${tagged}`);
  for (const c of cards) {
    const e = exById[c.id.replace("ex-", "")];
    if (e.draft) { if (c.meta !== TYPE_LABEL[e.type] + " · Draft" || c.tag[0] !== "Draft") throw new Error(`${c.id}: meta "${c.meta}"`); }
    else if (c.meta !== TYPE_LABEL[e.type]) throw new Error(`${c.id}: meta "${c.meta}"`);
  }
});

// Order of the cards (C25): the literal order of today's data, from the side quest ladders.
await check("C25", "cards follow the side quest ladders, then the exercises on no ladder in data order; Warm-up keeps the data order", async () => {
  const WANT = {
    Core: ["dead-bug", "hollow-hold", "plank"],
    Mobility: ["deep-squat"],
    Strength: ["knee-push-ups", "incline-push-ups", "lower-incline-push-ups", "floor-push-ups", "dead-hang", "scapular-pulls", "band-assisted-pull-up", "slow-lowering", "one-pull-up", "fingerboard"],
    Balance: ["balance-board", "balance-board-squat", "slackline-board-standing", "slackline-board-weight-transfer", "slackline-board-stepping", "one-leg-while-brushing-teeth"],
  };
  await open("#fitness");
  await openAll();
  const secs = await page.locator("#app > details.fold").evaluateAll((ds) => Object.fromEntries(ds.map((d) => [d.querySelector(":scope > summary > h2").textContent, [...d.querySelectorAll("article.ex")].map((a) => a.id.replace("ex-", ""))])));
  for (const [k, want] of Object.entries(WANT)) if (JSON.stringify(secs[k]) !== JSON.stringify(want)) throw new Error(`${k}: ${secs[k]}`);
  const warm = fitness.exercises.filter((e) => e.type === "warmup").map((e) => e.id);
  if (!warm.length || JSON.stringify(secs["Warm-up"]) !== JSON.stringify(warm)) throw new Error(`Warm-up: ${secs["Warm-up"]}`);
  // A set with form levels has no steps: it must not crash; its exercises count as on no ladder.
  const p = await bundlePage();
  const ids = await p.evaluate(() => {
    const ex = (id) => ({ id, title: id, type: "core" });
    const out = window.CatalogView.renderFitness({ exercises: [ex("a"), ex("b"), ex("c")], side_quest_sets: [{ id: "l", title: "L", form: "levels", levels: { beginner: ["b"], intermediate: [], advanced: [] } }, { id: "s", title: "S", form: "ladder", steps: ["c", "a"] }] });
    return [...out[1].querySelectorAll("article.ex")].map((a) => a.id);
  });
  if (JSON.stringify(ids) !== JSON.stringify(["ex-c", "ex-a", "ex-b"])) throw new Error(`fixture order: ${ids}`);
  await p.close();
});

// Gyms (C14-C21). The expected order uses the same name rule as the view: case-insensitive.
const coll = new Intl.Collator("en", { sensitivity: "base" });
const byName = (a, b) => coll.compare(a.name, b.name);
const byCountry = (a, b) => coll.compare(a.country, b.country) || byName(a, b);
const discOrder = [...new Set(gyms.flatMap((g) => g.discipline ?? []))];
const gymRows = () => page.locator("table.gyms tbody tr").evaluateAll((rs) => rs.map((r) => [...r.cells].map((c) => c.textContent)));
const rowOf = (g) => [g.name, g.city ?? "", g.country, (g.discipline ?? []).join(", ")];
const sameRows = async (list, what) => {
  const got = await gymRows();
  const want = list.map(rowOf);
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    const i = got.findIndex((r, k) => JSON.stringify(r) !== JSON.stringify(want[k]));
    throw new Error(`${what}: ${got.length} rows, want ${want.length}; first difference at ${i}: ${JSON.stringify(got[i])} / ${JSON.stringify(want[i])}`);
  }
};
const sortMarks = () => page.evaluate(() => [...document.querySelectorAll("table.gyms thead th")].map((th) => [th.textContent.trim(), th.getAttribute("aria-sort"), th.querySelector("button")?.textContent.includes("▴") ?? false]));

await check("C14", "Gyms (in Location) is a table with the columns Name, City, Country, Disciplines and one row per gym; empty cells for a missing city or disciplines", async () => {
  await open("#location");
  const heads = await page.locator("table.gyms thead th").evaluateAll((ths) => ths.map((t) => t.textContent.replace("▴", "").trim()));
  if (JSON.stringify(heads) !== JSON.stringify(["Name", "City", "Country", "Disciplines"])) throw new Error(`columns: ${heads}`);
  await sameRows([...gyms].sort(byName), "rows");
  if (!gyms.some((g) => !g.city) || !gyms.some((g) => !g.discipline)) throw new Error("the data has no gym without city or disciplines");
  const empty = await page.locator("table.gyms tbody tr").evaluateAll((rs) => rs.filter((r) => r.cells[1].textContent === "" && r.cells[3].textContent === "").length);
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
  if (JSON.stringify(m) !== JSON.stringify([["Name ▴", "ascending", true], ["City", null, false], ["Country", null, false], ["Disciplines", null, false]])) throw new Error(JSON.stringify(m));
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

await check("C17", "Country sorts by country, then by name within a country; Name sorts by name again; the mark and aria-sort follow", async () => {
  await open("#location");
  await page.getByRole("button", { name: "Country" }).click();
  await sameRows([...gyms].sort(byCountry), "country order");
  let m = await sortMarks();
  if (JSON.stringify(m.map((x) => x.slice(1))) !== JSON.stringify([[null, false], [null, false], ["ascending", true], [null, false]])) throw new Error(JSON.stringify(m));
  await page.getByRole("button", { name: "Name" }).click();
  await sameRows([...gyms].sort(byName), "name order");
  m = await sortMarks();
  if (m[0][1] !== "ascending" || m[2][1] !== null) throw new Error(JSON.stringify(m));
});

await check("C18", "at the start no discipline is checked and every gym shows; the check boxes are the disciplines of the data", async () => {
  await open("#location");
  const boxes = await page.locator(".gymfilter input[type=checkbox]").evaluateAll((bs) => bs.map((b) => [b.parentElement.textContent.trim(), b.checked]));
  if (JSON.stringify(boxes) !== JSON.stringify(discOrder.map((d) => [d, false]))) throw new Error(JSON.stringify(boxes));
  if (JSON.stringify(discOrder) !== JSON.stringify(["boulder", "toprope", "lead", "speed"])) throw new Error(`disciplines: ${discOrder}`);
  if (await page.locator("table.gyms tbody tr").count() !== gyms.length) throw new Error("not every gym shows");
});

await check("C19", "with one or more disciplines checked, a gym shows when it has at least one of them; the sort holds", async () => {
  await open("#location");
  await page.getByLabel("speed").check();
  const speed = gyms.filter((g) => g.discipline?.includes("speed"));
  if (!speed.length) throw new Error("no speed gym in the data");
  await sameRows([...speed].sort(byName), "speed");
  await page.getByLabel("lead").check();
  const both = gyms.filter((g) => g.discipline?.some((d) => d === "speed" || d === "lead"));
  if (both.length <= speed.length) throw new Error("the data has no lead gym without speed");
  await sameRows([...both].sort(byName), "speed or lead");
  await page.getByRole("button", { name: "Country" }).click();
  await sameRows([...both].sort(byCountry), "speed or lead, by country");
  await page.getByLabel("speed").uncheck();
  await page.getByLabel("lead").uncheck();
  await sameRows([...gyms].sort(byCountry), "all again, by country");
});

await check("C20", "a gym without disciplines does not show while a filter is on, and shows again when the filter is off", async () => {
  await open("#location");
  const none = gyms.filter((g) => !g.discipline);
  if (!none.length) throw new Error("no gym without disciplines in the data");
  await page.getByLabel("boulder").check();
  const shown = await page.locator("table.gyms tbody tr").evaluateAll((rs) => rs.map((r) => r.cells[0].textContent));
  for (const g of none) if (shown.includes(g.name)) throw new Error(`${g.name} shows`);
  await page.getByLabel("boulder").uncheck();
  if (await page.locator("table.gyms tbody tr").count() !== gyms.length) throw new Error("not every gym shows again");
});

await check("C21", "Location is public and has no horizontal page scroll at 375 px; the table scrolls inside its own container", async () => {
  await page.setViewportSize({ width: 375, height: 740 });
  await open("#location");
  const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (o > 0) throw new Error(`overflows by ${o}px`);
  const inside = await page.evaluate(() => document.querySelector("table.gyms").parentElement.matches(".scroll"));
  if (!inside) throw new Error("the table is not in a scroll container");
});

await check("C26", "#location and the alias #gyms show Location: the hidden title, the sub heading Gyms, then the filter and the table; Location is the current view", async () => {
  for (const h of ["#location", "#gyms"]) {
    await open(h);
    const r = await page.evaluate(() => {
      const kids = [...document.querySelector("#app").children];
      const cur = [...document.querySelectorAll("nav a[aria-current='page']")].map((a) => a.textContent.trim());
      return { h1: kids[0]?.tagName + ":" + kids[0]?.textContent, h2: kids[1]?.tagName + ":" + kids[1]?.textContent, filter: kids[2]?.classList.contains("gymfilter"), table: !!kids[3]?.querySelector("table.gyms"), cur };
    });
    if (r.h1 !== "H1:Location" || r.h2 !== "H2:Gyms" || !r.filter || !r.table) throw new Error(`${h}: ${JSON.stringify(r)}`);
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
