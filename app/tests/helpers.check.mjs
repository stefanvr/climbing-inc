// Drives H1 to H7, H11 and H12 (scenarios/track/helpers.md) in Chromium against `vite preview` of the production build, the Auth emulator and the
// Firestore emulator (emulators:exec sets the hosts): the dock of helpers on Session and Training, the dialog Warm-up with the dose of the
// Track date, and the start of the dialog Available routes (the chip Not sent only pressed, the wall chosen last kept on the device).
// The gym routes themselves are proved in gym-routes-view.check.mjs and gym-routes.check.mjs. Set HELPERS_SHOTS to a folder to write
// screenshots of the dock and the dialogs at 390 px and 1280 px. The plan record is the real plan data with its own warm-up doses; the
// check names no item: titles and items come from the data at run time.
import { spawn, spawnSync } from "node:child_process";
import { previewPort } from "../scripts/ports.mjs";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { signIn } from "./lib/signin.mjs";

const PORT = previewPort(4175);
const URL_ = `http://127.0.0.1:${PORT}/`;
const ROOT = new URL("../", import.meta.url).pathname;
const SHOTS = process.env.HELPERS_SHOTS;
const real = JSON.parse(readFileSync(new URL("../../data/maintained/plan.json", import.meta.url), "utf8"));
const cat = JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));
const REAL_GYM = JSON.parse(readFileSync(new URL("../../data/catalog/gyms.json", import.meta.url), "utf8")).find((g) => g.slug8a);
const fixture = { ...JSON.parse(readFileSync(new URL("./fixtures/gym-routes-fixture.json", import.meta.url), "utf8")), gym: REAL_GYM.slug8a };
const fixtureText = JSON.stringify(fixture);
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("helpers check refused: run it through npm test (it needs both emulators).");
  process.exit(1);
}

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { timeout: 8000 };
const TODAY = "2026-12-20";

const preview = spawn("npx", ["vite", "preview", "--bypass-lock", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
const stop = () => preview.kill();
process.on("exit", stop);
for (let i = 0; i < 50; i++) {
  try { if ((await fetch(URL_)).ok) break; } catch {}
  await sleep(200);
}

const admin = initializeApp({ projectId: "demo-climbing-inc" });
const adminAuth = getAuth(admin);
const adminDb = getFirestore(admin);
const browser = await launchOffline(chromium);

const session = async (name, email, viewport = { width: 375, height: 740 }) => {
  const context = await browser.newContext({ viewport });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  await page.goto(URL_);
  await signIn(page, name, email);
  await page.getByRole("heading", { name: "Today", level: 1 }).waitFor(T);
  return { context, page, uid: (await adminAuth.getUserByEmail(email)).uid };
};
let loads = 0;
const show = async (page, hash, today = TODAY) => {
  await page.goto(`${URL_}?today=${today}&load=${++loads}${hash}`); // a new query makes a full load, so the page reads the records again
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
};
const dock = (page) => page.locator(".dock:not([hidden])");
const helperButtons = (page) => dock(page).getByRole("button").allInnerTexts();
const warmup = (page) => page.locator("dialog#helper-warmup");
const routes = (page) => page.locator("dialog#helper-routes");
const cheat = (page) => page.locator("dialog#helper-cheat");
// The dialog shows "Loading…" until the plan record has loaded: wait for it to go, so the rows (or the empty text) are there.
const openWarmup = async (page) => {
  await dock(page).getByRole("button", { name: "Warm-up", exact: true }).click();
  await warmup(page).waitFor(T);
  await warmup(page).getByText("Loading…", { exact: true }).waitFor({ ...T, state: "detached" });
};
const openRoutes = async (page) => { await dock(page).getByRole("button", { name: "Available routes", exact: true }).click(); await routes(page).waitFor(T); };
const openCheat = async (page) => { await dock(page).getByRole("button", { name: "Cheat sheet", exact: true }).click(); await cheat(page).waitFor(T); };
// The dialog shows "Loading…" until the lists and the logs have loaded: wait for the list.
const openLoaded = async (page) => { await openRoutes(page); await routes(page).locator(".gr-sum").waitFor({ ...T, state: "attached" }); };
const closeDialog = async (page, dlg) => { await dlg.getByRole("button", { name: "Close", exact: true }).click(); await dlg.waitFor({ state: "hidden", ...T }); };
const pressed = (loc) => loc.locator('button[aria-pressed="true"]').allTextContents();

// The warm-up routines of the plan data, with the tables as rows [exercise, dose] (the same shape in Program and in the dialog).
const routineRows = (root, heading) => root.evaluate((r, h) => [...r.querySelectorAll(h)].filter((h) => h.nextElementSibling?.querySelector("table")).map((h) => [h.textContent, [...h.nextElementSibling.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent))]), heading);

// A climber with the real plan data, and the warm-up doses of the fixture below. A climber without a plan record is the second user.
const withPlan = await session("Helpers Climber", "helpers@example.com");
const none = await session("Helpers No Plan", "helpers-noplan@example.com");
const first = real.program.warmup_routines[0].items[0];
const exTitle = Object.fromEntries(cat.exercises.map((e) => [e.id, e.title]));
const suggested = (item) => cat.exercises.find((e) => e.id === item.exercise).suggested_dose || "–";
const planning = { activations: [], entries: [], warmup_doses: [{ date: "2026-12-14", item: first.id, dose: { reps: 3 } }, { date: "2027-01-04", item: first.id, dose: { reps: 5 } }] };
{
  const seeded = spawnSync("node", ["scripts/seed-plan.mjs", "helpers@example.com"], { cwd: ROOT, encoding: "utf8" });
  if (seeded.status !== 0) { console.log(`seed failed: ${seeded.stderr}`); process.exit(1); }
  await adminDb.doc(`plans/${withPlan.uid}`).set({ ...real, planning });
}
const p = withPlan.page;

await check("H1", "Session and Training show the dock .dock with the buttons Warm-up, Available routes and Cheat sheet, on every date and in each state; no Stopwatch button", async () => {
  for (const hash of ["#session", "#training-log"]) {
    await show(p, hash);
    await dock(p).waitFor(T);
    eq([hash, await helperButtons(p)], [hash, ["Warm-up", "Available routes", "Cheat sheet"]], "buttons in order");
    eq(await p.evaluate(() => document.body.classList.contains("has-dock") && getComputedStyle(document.querySelector(".dock")).position), "fixed", "fixed dock, has-dock");
    eq(await p.getByRole("button", { name: "Stopwatch", exact: true }).count(), 0, "no Stopwatch");
    await p.getByRole("button", { name: "Previous day" }).click();
    eq([hash, "earlier date", await helperButtons(p)], [hash, "earlier date", ["Warm-up", "Available routes", "Cheat sheet"]], "buttons on an earlier date");
    await p.getByRole("button", { name: "Today", exact: true }).click();
    await p.getByRole("button", { name: "Next day" }).click();
    eq([hash, "later date", await helperButtons(p)], [hash, "later date", ["Warm-up", "Available routes", "Cheat sheet"]], "buttons on a later date");
  }
  await show(none.page, "#session");
  await dock(none.page).waitFor(T);
  eq(await helperButtons(none.page), ["Warm-up", "Available routes", "Cheat sheet"], "a climber without a plan record");
  // Three buttons fit at 320, 375 and 1280 px: each at least 40 px high, no label cut off, no sideways scroll.
  for (const width of [320, 375, 1280]) {
    await p.setViewportSize({ width, height: 740 });
    for (const hash of ["#session", "#training-log"]) {
      await show(p, hash);
      await dock(p).waitFor(T);
      const g = await dock(p).evaluate((d) => ({ boxes: [...d.querySelectorAll("button")].map((b) => ({ h: b.getBoundingClientRect().height, cut: b.scrollWidth > b.clientWidth || b.scrollHeight > b.clientHeight })), over: document.documentElement.scrollWidth - innerWidth }));
      eq([width, hash, g.boxes.length, g.boxes.every((b) => b.h >= 40), g.boxes.some((b) => b.cut), g.over], [width, hash, 3, true, false, 0], "the dock fits");
    }
  }
  await p.setViewportSize({ width: 375, height: 740 });
});

await check("H2", "Today and Measure show the Stopwatch alone; a move from Session to Today swaps the buttons", async () => {
  await show(p, "#session");
  await dock(p).waitFor(T);
  await p.evaluate(() => { location.hash = "#today"; });
  await p.getByRole("button", { name: "Stopwatch", exact: true }).waitFor(T);
  eq(await helperButtons(p), ["Stopwatch"], "Today");
  await p.evaluate(() => { location.hash = "#measure"; });
  await p.getByRole("heading", { name: "Measure", level: 1 }).waitFor(T);
  eq(await helperButtons(p), ["Stopwatch"], "Measure");
  await p.evaluate(() => { location.hash = "#training-log"; });
  await p.getByRole("button", { name: "Warm-up", exact: true }).waitFor(T);
  eq(await p.getByRole("button", { name: "Stopwatch", exact: true }).count(), 0, "no Stopwatch on Training");
  await p.evaluate(() => { location.hash = "#menu"; });
  await p.getByRole("heading", { name: "Today", level: 1 }).waitFor(T);
  eq(await helperButtons(p), ["Stopwatch"], "the view of an unknown hash is Today");
});

await check("H3", "a button opens a modal dialog with its label as heading; Close and Esc close it; a change of view drops it", async () => {
  await show(p, "#session");
  await dock(p).waitFor(T);
  for (const [label, dlg, open] of [["Warm-up", warmup(p), openWarmup], ["Available routes", routes(p), openRoutes], ["Cheat sheet", cheat(p), openCheat]]) {
    await open(p);
    eq(await dlg.getByRole("heading", { level: 2 }).allTextContents(), [label], "the heading");
    eq(await dlg.evaluate((d) => d.matches(":modal")), true, "modal");
    eq(await p.evaluate(() => { const b = document.querySelector(".daynav button"); b.focus(); return document.activeElement === b; }), false, "a button behind takes no focus");
    await closeDialog(p, dlg);
    eq(await p.evaluate(() => document.activeElement?.textContent), label, "the focus returns to the button");
    await open(p);
    await p.keyboard.press("Escape");
    await dlg.waitFor({ state: "hidden", ...T });
    await open(p);
    await p.evaluate(() => { location.hash = "#training-log"; }); // another view of the dock: the dialog stays dropped
    await dlg.waitFor({ state: "hidden", ...T });
    await p.evaluate(() => { location.hash = "#session"; });
    await p.getByRole("heading", { name: "Session", level: 1 }).waitFor(T);
  }
});

await check("H4", "Warm-up shows each routine of Program, with the dose of the Track date: the Program rows on today, the planned and the suggested dose on other dates", async () => {
  await show(p, "#program"); // Program, with the current date of the page
  await p.locator("#app table").first().waitFor(T);
  const program = (await routineRows(p.locator("#app"), "h2")).filter(([title]) => real.program.warmup_routines.some((r) => r.title === title));
  eq(program.length, real.program.warmup_routines.length, "routines in Program");
  await show(p, "#session");
  await openWarmup(p);
  eq(await routineRows(warmup(p), "h3"), program, "the dialog equals Program on today");
  eq(program[0][1][0], [exTitle[first.exercise], "3 reps"], "the dose of the change on 14 Dec");
  await closeDialog(p, warmup(p));
  await p.getByLabel("Choose a date", { exact: true }).fill("2026-12-10");
  await p.waitForFunction(() => document.querySelector(".daynav")?.textContent?.includes("10 Dec"), null, T);
  await openWarmup(p);
  eq((await routineRows(warmup(p), "h3"))[0][1][0], [exTitle[first.exercise], suggested(first)], "before the first change: the suggested dose of the Catalog");
  await closeDialog(p, warmup(p));
  await p.getByLabel("Choose a date", { exact: true }).fill("2027-01-05");
  await p.waitForFunction(() => document.querySelector(".daynav")?.textContent?.includes("5 Jan"), null, T);
  await openWarmup(p);
  eq((await routineRows(warmup(p), "h3"))[0][1][0], [exTitle[first.exercise], "5 reps"], "after the second change: the newer dose");
  await closeDialog(p, warmup(p));
  await show(p, "#training-log");
  await openWarmup(p);
  eq(await routineRows(warmup(p), "h3"), program, "the same on Training");
  await closeDialog(p, warmup(p));
});

await check("H5", "a climber without a plan record sees \"No Program data yet.\" in Warm-up", async () => {
  await show(none.page, "#session");
  await openWarmup(none.page);
  await warmup(none.page).getByText("No Program data yet.", { exact: true }).waitFor(T);
  eq(await warmup(none.page).locator("table").count(), 0, "no table");
  await closeDialog(none.page, warmup(none.page));
});

// A gym route list for the climber with the plan, and logs for two of its gym routes, as gym-routes.check.mjs does it.
const col = adminDb.collection(`climbers/${withPlan.uid}/routes`);
const log = (date, n, id, result) => col.doc(`${date}-app-${n}`).set({ id: `${date}-app-${n}`, date, kind: "route", rope: "top_rope", result, extra: { project: false, zlaggable_id: id } });
await log("2026-12-01", 1, 900001, "flash"); // the gym route 900001 is sent
const listDoc = () => adminDb.doc(`climbers/${withPlan.uid}/gymRouteLists/${REAL_GYM.slug}`);
const names = (page) => routes(page).locator(".gr-rows > details .gr-name").allTextContents();

await check("H6", "Available routes opens with the chip Not sent only pressed and the sent gym routes hidden; the import stands below the list", async () => {
  await show(p, "#training-log");
  await openRoutes(p);
  await routes(p).getByText("No gym route list yet.", { exact: true }).waitFor(T);
  await routes(p).locator("#gr-text").fill(fixtureText);
  await routes(p).getByRole("button", { name: "Import", exact: true }).click();
  await routes(p).locator(".gr-status", { hasText: "Imported" }).waitFor(T);
  await closeDialog(p, routes(p));
  await show(p, "#session");
  await openLoaded(p);
  await routes(p).locator(".gr-rows > details").first().waitFor(T);
  eq(await pressed(routes(p).locator(".gr-sent")), ["Not sent only"], "the chip starts pressed");
  eq(await pressed(routes(p).locator(".gr-wall")), [], "no wall chip with no choice yet");
  eq((await names(p)).includes("Test Alpha"), false, "the sent gym route is hidden");
  eq((await names(p)).includes("Test Bravo"), true, "a gym route without a result shows");
  const order = await routes(p).evaluate((d) => [!!(d.querySelector(".gr-rows").compareDocumentPosition(d.querySelector("details.gr-import")) & Node.DOCUMENT_POSITION_FOLLOWING), d.querySelector("details.gr-import").open]);
  eq(order, [true, false], "the import control stands below the list, closed");
  await routes(p).getByRole("button", { name: "Not sent only", exact: true }).click();
  eq((await names(p)).includes("Test Alpha"), true, "a tap on the pressed chip shows the sent gym routes");
  await closeDialog(p, routes(p));
  await openLoaded(p);
  eq(await pressed(routes(p).locator(".gr-sent")), ["Not sent only"], "a new opening starts again with the chip pressed");
  await closeDialog(p, routes(p));
});

await check("H7", "the wall chosen last starts pressed on the next opening, also after a reload; a release starts with no wall; the database stays as it is", async () => {
  await show(p, "#session");
  await openLoaded(p);
  await routes(p).locator(".gr-wall button").first().waitFor(T);
  const walls = await routes(p).locator(".gr-wall button").allTextContents();
  const before = (await listDoc().get()).updateTime.toMillis();
  const dbBefore = JSON.stringify((await adminDb.collection(`climbers/${withPlan.uid}/gymRouteLists`).get()).docs.map((d) => [d.id, d.updateTime.toMillis()]));
  await routes(p).locator(".gr-wall button", { hasText: new RegExp(`^${walls[1]}$`) }).click();
  eq(await pressed(routes(p).locator(".gr-wall")), [walls[1]], "the wall is pressed");
  await closeDialog(p, routes(p));
  await openLoaded(p);
  eq(await pressed(routes(p).locator(".gr-wall")), [walls[1]], "the next opening starts with that wall");
  await closeDialog(p, routes(p));
  await show(p, "#training-log");
  await openLoaded(p);
  await routes(p).locator(".gr-wall button").first().waitFor(T);
  eq(await pressed(routes(p).locator(".gr-wall")), [walls[1]], "after a reload, on Training");
  const shown = await routes(p).locator(".gr-rows > details .dr-short").allTextContents();
  eq(shown.every((w) => w === walls[1]), true, "the list shows that wall only");
  eq(await p.evaluate((w) => Object.values(localStorage).includes(w), walls[1]), true, "the wall is in the browser storage of the device");
  await routes(p).locator(".gr-wall button", { hasText: new RegExp(`^${walls[1]}$`) }).click();
  await closeDialog(p, routes(p));
  await openLoaded(p);
  await routes(p).locator(".gr-wall button").first().waitFor(T);
  eq(await pressed(routes(p).locator(".gr-wall")), [], "after a release the next opening starts with no wall chip");
  await closeDialog(p, routes(p));
  eq(JSON.stringify((await adminDb.collection(`climbers/${withPlan.uid}/gymRouteLists`).get()).docs.map((d) => [d.id, d.updateTime.toMillis()])), dbBefore, "no database change");
  eq((await listDoc().get()).updateTime.toMillis(), before, "the list is as it was");
});

await check("H9", "in Available routes at 390 px and 320 px a route name breaks only between words, and nothing scrolls sideways", async () => {
  for (const width of [390, 320]) {
    await p.setViewportSize({ width, height: 740 });
    await show(p, "#session");
    await openLoaded(p);
    const chip = routes(p).getByRole("button", { name: "Not sent only", exact: true });
    if ((await chip.getAttribute("aria-pressed")) === "true") await chip.click(); // all gym routes, the sent ones too
    const split = await routes(p).evaluate((d) => {
      const bad = [];
      for (const n of d.querySelectorAll(".gr-rows .gr-name")) {
        for (const m of n.textContent.matchAll(/\S+/g)) {
          const r = document.createRange();
          r.setStart(n.firstChild, m.index); r.setEnd(n.firstChild, m.index + m[0].length);
          if (new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size > 1) bad.push(m[0]);
        }
      }
      return { bad, rows: d.querySelectorAll(".gr-rows .gr-name").length, over: document.documentElement.scrollWidth - innerWidth, inner: d.scrollWidth - d.clientWidth };
    });
    eq([width, split.rows > 0], [width, true], "rows");
    eq([width, split.bad], [width, []], "split words");
    eq([width, split.over, split.inner], [width, 0, 0], "sideways scroll");
    await closeDialog(p, routes(p));
  }
  await p.setViewportSize({ width: 375, height: 740 });
});

await check("H10", "the update bar stands above the dock of helpers on Session and Training, and the last element in the flow ends above the bar", async () => {
  for (const hash of ["#session", "#training-log"]) {
    await show(p, hash);
    await dock(p).waitFor(T);
    // 2026-12-20 is a Fitness day, so the Session form starts closed (S22): open it, so that the page is taller than the window.
    if (hash === "#session") { await p.locator("details.s-fold").waitFor({ ...T, state: "attached" }); await p.evaluate(() => { document.querySelector("details.s-fold").open = true; }); }
    await p.evaluate(() => {
      const bar = document.querySelector("[data-update-bar]");
      const text = document.createElement("p"); text.textContent = "A new version is ready.";
      const button = document.createElement("button"); button.textContent = "Reload";
      bar.replaceChildren(text, button); // what onNeedRefresh of update.ts puts in the bar
    });
    await p.waitForFunction(() => document.body.classList.contains("has-update-bar"), null, T);
    await p.waitForTimeout(300);
    const g = await p.evaluate(() => {
      scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
      const dock = document.querySelector(".dock:not([hidden])").getBoundingClientRect();
      const bar = document.querySelector("[data-update-bar]").getBoundingClientRect();
      const last = [...document.querySelectorAll("#app > *")].pop().getBoundingClientRect();
      return { scrollable: document.documentElement.scrollHeight > innerHeight, aboveDock: dock.top - bar.bottom, clear: bar.top - last.bottom };
    });
    if (hash === "#session") eq([hash, g.scrollable], [hash, true], "the page is taller than the window"); // Training with no notes is short
    eq([hash, g.aboveDock >= 0], [hash, true], `the bar covers the dock by ${-g.aboveDock}px`);
    eq([hash, g.clear >= 0], [hash, true], `the last element hides under the bar by ${-g.clear}px`);
  }
});

// The cheat sheet reads the same files as the import. The check reads them too and names no item: every word, drill title and heading of the page
// must come from the data, and every word with a drill must stand in a row.
const MAP = JSON.parse(readFileSync(new URL("../../data/import/mapping/exercises.json", import.meta.url), "utf8"));
const TAGS = JSON.parse(readFileSync(new URL("../../data/import/mapping/comment-tags.json", import.meta.url), "utf8"));
const TRAINING = JSON.parse(readFileSync(new URL("../../data/catalog/training-catalog.json", import.meta.url), "utf8"));
// The tables of the dialog as { heading, rows: [[cell, cell]] }, and the lines of text outside the tables.
const cheatTables = (dlg) => dlg.evaluate((d) => [...d.querySelectorAll(".helper-body h3")].map((h) => ({ heading: h.textContent, head: [...h.nextElementSibling.querySelectorAll("thead th")].map((c) => c.textContent), rows: [...h.nextElementSibling.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent)) })));

await check("H11", "Cheat sheet shows the line, one table of Write and Drill for each skill type with a word, Scores and notes and the words without a drill, all from the data", async () => {
  for (const hash of ["#session", "#training-log"]) {
    await show(p, hash);
    await dock(p).waitFor(T);
    await openCheat(p);
    const d = cheat(p);
    eq(await d.getByRole("heading", { level: 2 }).allTextContents(), ["Cheat sheet"], `${hash} heading`);
    const first = await d.locator(".helper-body > p").first().innerText();
    eq(first.startsWith("Start the comment of a route with Warmup: or Ex: and then the words"), true, `${hash} first line: ${first}`);
    const tables = await cheatTables(d);
    const types = tables.map((t) => t.heading);
    eq(types.at(-1), "Scores and notes", "the last table");
    const typeTables = tables.slice(0, -1);
    const order = ["Move", "Body", "Feet", "Tactics", "Other"];
    eq(typeTables.map((t) => order.indexOf(t.heading)), typeTables.map((t) => order.indexOf(t.heading)).slice().sort((a, b) => a - b), "the order of the chips");
    const wordsShown = [];
    const drillTitles = new Set(TRAINING.drills.map((x) => x.title));
    for (const t of typeTables) {
      eq(t.head, ["Write", "Drill"], `${t.heading} head`);
      eq(t.rows.length > 0, true, `${t.heading} has a row`);
      for (const [write, drill] of t.rows) {
        for (const w of write.split(", ")) { eq(w in MAP, true, `the word ${w} is in the mapping`); wordsShown.push(w); }
        eq(drillTitles.has(drill) || drill.endsWith("(not in Catalog)"), true, `the drill ${drill} is in the Training catalog`);
      }
    }
    const withDrill = Object.keys(MAP).filter((w) => MAP[w].drills.length);
    eq(withDrill.every((w) => wordsShown.includes(w)), true, "every word with a drill stands in a row");
    const noDrill = Object.keys(MAP).filter((w) => !MAP[w].drills.length);
    const last = tables.at(-1);
    eq(last.head, ["Write", "Meaning"], "the head of Scores and notes");
    eq(last.rows.map((r) => r[0].split(":")[0]), [...Object.keys(TAGS), "Note"], "the tags of the mapping and Note");
    eq(last.rows.slice(0, -1).every(([w, m], i) => m.endsWith(`from ${Object.values(TAGS)[i].min} to ${Object.values(TAGS)[i].max}`)), true, "the ranges of the mapping");
    const line = await d.locator(".helper-body > p").last().innerText();
    eq(noDrill.length ? line : null, noDrill.length ? `Without a drill: ${noDrill.join(", ")}` : null, "the words without a drill");
    const ex = /such as "Ex: ([^"]*)"/.exec(first)?.[1].split(", ") ?? [];
    eq(ex.every((w) => w in MAP), true, "the example words are in the mapping");
    eq(ex[0], typeTables[0].rows[0][0].split(", ")[0], "the example starts with the first row");
    await closeDialog(p, d);
  }
  // The words are the main content: in the first column they have the colour of the drill titles and at least their weight, light and dark.
  for (const scheme of ["light", "dark"]) {
    await p.emulateMedia({ colorScheme: scheme });
    await show(p, "#session");
    await dock(p).waitFor(T);
    await openCheat(p);
    const st = await cheat(p).evaluate((d) => [...d.querySelectorAll(".cheat tbody tr")].map((tr) => { const a = getComputedStyle(tr.firstElementChild), b = getComputedStyle(tr.lastElementChild); return { word: [a.color, Number(a.fontWeight), a.textTransform], title: [b.color, Number(b.fontWeight)] }; }));
    eq(st.length > 0, true, `${scheme} rows`);
    eq(st.every((r) => r.word[0] === r.title[0] && r.word[1] >= r.title[1] && r.word[2] === "none"), true, `${scheme}: words as strong as the titles: ${JSON.stringify(st[0])}`);
    await closeDialog(p, cheat(p));
  }
  await p.emulateMedia({ colorScheme: "light" });
});

await check("H12", "Cheat sheet opens at once for a climber without a plan record, shows no Loading line, and writes nothing", async () => {
  const q = none.page;
  await show(q, "#session");
  await dock(q).waitFor(T);
  const before = JSON.stringify((await adminDb.collection(`climbers/${none.uid}/routes`).get()).size);
  await openCheat(q);
  eq(await cheat(q).getByText("Loading…").count(), 0, "no loading line");
  eq(await cheat(q).locator("table").count() >= 2, true, "tables show without a plan");
  eq(await cheat(q).getByText("No Plan data yet.").count(), 0, "the plan line stays outside");
  await closeDialog(q, cheat(q));
  eq(JSON.stringify((await adminDb.collection(`climbers/${none.uid}/routes`).get()).size), before, "no write");
});

if (SHOTS) {
  mkdirSync(SHOTS, { recursive: true });
  for (const scheme of ["light", "dark"]) {
    for (const [width, height] of [[320, 700], [375, 800], [1280, 800]]) {
      const q = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
      const page = await q.newPage();
      await page.goto(URL_);
      await signIn(page, "Helpers Climber", "helpers@example.com");
      await page.getByRole("heading", { name: "Today", level: 1 }).waitFor(T);
      for (const [hash, name] of [["#session", "session"], ["#training-log", "training"]]) {
        await show(page, hash);
        await dock(page).waitFor(T);
        await page.waitForTimeout(500);
        const tag = `${name}-${scheme}-${width}`;
        // The size of each dock button, the text that a button cuts off and the sideways scroll of the page.
        const boxes = await dock(page).evaluate((d) => ({ buttons: [...d.querySelectorAll("button")].map((b) => ({ text: b.textContent, w: Math.round(b.getBoundingClientRect().width * 10) / 10, h: Math.round(b.getBoundingClientRect().height * 10) / 10, cut: b.scrollWidth > b.clientWidth || b.scrollHeight > b.clientHeight })), dockH: Math.round(d.getBoundingClientRect().height), over: document.documentElement.scrollWidth - innerWidth }));
        console.log(`DOCK ${tag} ${JSON.stringify(boxes)}`);
        await page.screenshot({ path: `${SHOTS}/${tag}-dock.png` });
        await openCheat(page);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/${tag}-cheat.png` });
        if (process.env.R2_SHOTS && width !== 1280) {
          await page.screenshot({ path: `${SHOTS}/r2-${tag}-cheat-top.png` });
          await cheat(page).evaluate((d) => { d.scrollTop = d.scrollHeight; });
          await page.waitForTimeout(200);
          await page.screenshot({ path: `${SHOTS}/r2-${tag}-cheat-end.png` });
        }
        await closeDialog(page, cheat(page));
        if (scheme === "light" && width !== 320) {
          await openWarmup(page);
          await page.waitForTimeout(300);
          await page.screenshot({ path: `${SHOTS}/${tag}-warmup.png` });
          await closeDialog(page, warmup(page));
          await openRoutes(page);
          await routes(page).locator(".gr-sum").waitFor({ ...T, state: "attached" });
          await page.waitForTimeout(300);
          await page.screenshot({ path: `${SHOTS}/${tag}-routes.png` });
          await closeDialog(page, routes(page));
        }
      }
      await q.close();
    }
  }
}

await withPlan.context.close();
await none.context.close();
await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
