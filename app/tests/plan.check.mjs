// Drives P1 to P6, P15 to P19, P23 to P29, P33 to P38 (scenarios/plan.md) and V5, V6 for Strategy, Program, Schedule and Planning in Chromium against `vite preview`
// of the production build, the Auth emulator and the Firestore emulator (emulators:exec sets the hosts).
// The seed script writes the real record (P6); a fixture record covers a quarter with two goals (P2 to P4).
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { REAL } from "./fixtures/planning-real.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";

const URL_ = "http://127.0.0.1:4175/";
const ROOT = new URL("../", import.meta.url).pathname;
const SHOTS = new URL("../../agent-work/runs/", import.meta.url).pathname;
const real = JSON.parse(readFileSync(new URL("../../data/plan/plan.json", import.meta.url), "utf8"));
const cat = JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("plan check refused: run it through npm test (it needs both emulators).");
  process.exit(1);
}

// The fixture: a plan record that differs from the real data (a quarter with two goals, another year), for P2 to P4.
const fixture = {
  strategy: {
    theme: "Fixture theme.",
    year_plan: {
      year: 2031,
      year_goal: "Fixture year goal.",
      quarter_goals: [
        { id: "2031-q1", quarter: "2031-Q1", goals: [{ id: "a", text: "First goal." }, { id: "b", text: "Second goal." }] },
        { id: "2031-q2", quarter: "2031-Q2", goals: [{ id: "c", text: "Third goal." }] },
      ],
    },
    how_it_works: [{ id: "r1", text: "Rule one." }, { id: "r2", text: "Rule two." }],
  },
  // A program that differs from the real data: a side quest not in use (it holds micro_exercises, which the
  // view ignores), one with a set and no habit, one with a habit and no set.
  program: {
    test_values: [{ id: "push-ups", kind: "ladder", side_quest: "push-up" }, { id: "grip-strength", kind: "own", side_quest: "grip-strength", unit: "kg", per_side: "hand" }, { id: "slackline-stand", kind: "own", unit: "seconds", per_side: "leg" }, { id: "weight", kind: "own", unit: "kg" }],
    side_quests: [
      { id: "core-side-quest", side_quest: "core", habits: [], micro_exercises: ["plank"] },
      { id: "grip-strength-side-quest", side_quest: "grip-strength", habits: [], set: "grip-strength" },
      { id: "push-up-side-quest", side_quest: "push-up", habits: [], set: "push-up" },
      { id: "mobility-side-quest", side_quest: "mobility", habits: [{ id: "mobility-deep-squat", exercise: "deep-squat" }] },
    ],
    warmup_routines: [{ id: "fixture-warm-up", title: "Fixture warm-up", items: [{ id: "hip-circles", exercise: "hip-circles" }, { id: "ankle-circles", exercise: "ankle-circles" }] }],
  },
  // A schedule that differs from the real data: other kinds, one week, a range with a gap, a day alone, another cycle.
  schedule: {
    weekly_routine: { monday: "fitness", tuesday: null, wednesday: "climbing", thursday: null, friday: "climbing", saturday: "test", sunday: null },
    rhythms: [
      { id: "climbing-rhythm", activity_type: "climbing", from: "2031-01-06", weeks: [
        { id: "week-a", week: "A", sessions: { wednesday: { focus: "strength" }, friday: { focus: "projecting" } } },
      ] },
      { id: "fitness-rhythm", activity_type: "fitness", from: "2031-01-06", weeks: [
        { id: "week-a", week: "A", sessions: { monday: { focus: "Fixture swim" } } },
        { id: "week-b", week: "B", sessions: { monday: { focus: "Fixture row" } } },
      ] },
    ],
    side_quests: [
      { id: "push-up-side-quest", side_quest: "push-up", micro_exercise_days: ["monday", "tuesday", "wednesday", "friday"] },
      { id: "grip-strength-side-quest", side_quest: "grip-strength", micro_exercise_days: ["sunday"] },
    ],
    cycle: { retest_every_weeks: 6, retest_day: "saturday", retest_replaces: "finger-warm-up", review: "Fixture review." },
  },
};

// A record with Planning that holds warm-up dose changes (P17, P44): ankle circles change on 2026-12-14 and again on 2027-01-04; hip circles have none.
// A separate account holds it, because the fixture record has no Planning data (P37).
const fixtureWarmup = {
  activations: [],
  entries: [],
  warmup_doses: [
    { date: "2026-12-14", item: "ankle-circles", dose: { reps: 3 } },
    { date: "2027-01-04", item: "ankle-circles", dose: { reps: 5 } },
  ],
};

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { timeout: 8000 };

const preview = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", "4175", "--strictPort"], { stdio: "ignore" });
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

const signIn = async (p, name, email) => {
  await p.getByRole("button", { name: "Sign in with Google" }).click();
  await p.waitForURL(/127\.0\.0\.1:9099\/emulator\/auth\/handler/, T);
  await p.getByText("Add new account").click();
  await p.getByRole("button", { name: /auto-generate/i }).click().catch(() => {});
  await p.locator("#display-name-input").fill(name);
  await p.locator("#email-input").fill(email);
  await p.getByRole("button", { name: /sign in with/i }).click();
  await p.waitForURL(URL_ + "**", T);
};
// A signed-in page, on the given hash, with the date of the age set.
const session = async (name, email, opts = {}) => {
  const context = await browser.newContext(opts);
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  await page.goto(URL_);
  await signIn(page, name, email);
  await page.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
  return { context, page };
};
let loads = 0;
const show = async (page, hash) => {
  await page.goto(`${URL_}?load=${++loads}${hash}`); // a new query makes a full load, so the page reads the record again
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
};
const text = (page) => page.locator("#app").innerText();
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);


const none = await session("No Record", "plan-norecord@example.com");
const realUser = await session("Real Climber", "plan-real@example.com");
const seeded = spawnSync("node", ["scripts/seed-plan.mjs", "plan-real@example.com"], { cwd: ROOT, encoding: "utf8" });
if (seeded.status !== 0) { console.log(`seed failed: ${seeded.stderr}`); process.exit(1); }
const fix = await session("Fixture Climber", "plan-fixture@example.com");
await adminDb.doc(`plans/${(await adminAuth.getUserByEmail("plan-fixture@example.com")).uid}`).set(fixture);
const fixWarm = await session("Warm-up Climber", "plan-warmup@example.com");
await adminDb.doc(`plans/${(await adminAuth.getUserByEmail("plan-warmup@example.com")).uid}`).set({ ...fixture, planning: fixtureWarmup });

const s = real.strategy;
const waitStrategy = (p) => p.locator("#app h2").first().waitFor(T);
const waitProgram = (p) => p.locator("#app table").first().waitFor(T);

// What Program must show for a program, worked out here from the data and the Catalog (not from the view code).
const exTitle = (id) => cat.exercises.find((e) => e.id === id).title;
const setOf = (id) => cat.side_quest_sets.find((x) => x.id === id);
const label = (id) => { const t = id.replace(/-/g, " "); return t[0].toUpperCase() + t.slice(1); };
const expectProgram = (pg, planning, now) => ({
  tests: pg.test_values.map((t) => [label(t.id), t.side_quest ? setOf(t.side_quest).title : "–", t.kind === "ladder" ? "Per step" : t.unit + (t.per_side ? ` per ${t.per_side}` : "")]),
  quests: pg.side_quests.filter((q) => q.habits.length || q.set).map((q) => [
    setOf(q.side_quest).title,
    q.habits.map((h) => exTitle(h.exercise)).join("\n") || "–",
    q.set ? `${setOf(q.set).title} (${setOf(q.set).form})` : "–",
  ]),
  // The dose of an item: the latest Planning change on or before `now`, as "<n> reps"; else the suggested dose of the Catalog with " (suggested)".
  routines: pg.warmup_routines.map((r) => ({ title: r.title, rows: r.items.map((i) => {
    const ch = (planning?.warmup_doses ?? []).filter((c) => c.item === i.id && c.date <= now).sort((a, b) => (a.date < b.date ? -1 : 1)).pop();
    const dose = ch ? `${ch.dose.reps} ${ch.dose.reps === 1 ? "rep" : "reps"}` : `${cat.exercises.find((e) => e.id === i.exercise).suggested_dose} (suggested)`;
    return [exTitle(i.exercise), dose];
  }) })),
});
// The rows of the table that follows the sub-heading with the given text: each row is its cell texts.
const tableAfter = async (p, heading) => {
  const t = p.locator("#app > h2", { hasText: heading }).locator("xpath=following-sibling::div[1]/table");
  const head = await t.locator("thead th").evaluateAll((ths) => ths.map((h) => h.textContent));
  const rows = await t.locator("tbody tr").evaluateAll((trs) => trs.map((r) => [...r.children].map((c) => (c.querySelector("li") ? [...c.querySelectorAll("li")].map((l) => l.textContent).join("\n") : c.textContent.trim()))));
  return { head, rows };
};

const waitSchedule = (p) => p.locator("#app table").first().waitFor(T);

// What Schedule must show, worked out here from the data, Program and the Catalog (not from the view code).
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const short = (d) => d[0].toUpperCase() + d.slice(1, 3);
const KIND = { climbing: "Climbing", fitness: "Fitness", test: "Test" };
const dayText = (days) => {
  const idx = days.map((d) => DAYS.indexOf(d)).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
    if (j - i >= 2) out.push(`${short(DAYS[idx[i]])}–${short(DAYS[idx[j]])}`);
    else for (let k = i; k <= j; k++) out.push(short(DAYS[idx[k]]));
    i = j + 1;
  }
  return out.join(", ");
};
const expectSchedule = (sc, pg) => ({
  routine: DAYS.map((d) => [short(d), sc.weekly_routine[d] ? KIND[sc.weekly_routine[d]] : "No activity"]),
  rhythm: Object.fromEntries(sc.rhythms.map((r) => [r.activity_type, r.weeks.flatMap((w) => Object.keys(w.sessions).sort((a, b) => DAYS.indexOf(a) - DAYS.indexOf(b)).map((d, i) => {
    const x = w.sessions[d];
    const text = r.activity_type === "climbing" ? x.focus[0].toUpperCase() + x.focus.slice(1) : x.focus;
    return [...(i === 0 ? [`Week ${w.week}`] : []), short(d), text];
  }))])),
  quests: pg.side_quests.map((q) => [
    setOf(q.side_quest).title,
    q.habits.map((h) => exTitle(h.exercise)).join("\n") || "–",
    (() => { const e = sc.side_quests.find((x) => x.side_quest === q.side_quest); return e && e.micro_exercise_days.length ? dayText(e.micro_exercise_days) : "–"; })(),
  ]),
  cycle: [["Every", `${sc.cycle.retest_every_weeks} weeks`], ["Day", sc.cycle.retest_day[0].toUpperCase() + sc.cycle.retest_day.slice(1)], ["Note", `Replaces ${exTitle(sc.cycle.retest_replaces)}`], ["Review", sc.cycle.review]],
});
const cases = [[() => realUser.page, real.schedule, real.program], [() => fix.page, fixture.schedule, fixture.program]];

await check("P1", "Plan shows Strategy, Program, Schedule and Planning; Strategy is first and current; #plan opens Strategy", async () => {
  const p = realUser.page;
  await show(p, "#plan");
  await p.getByRole("heading", { name: "Strategy", level: 1 }).waitFor(T);
  const nav = p.getByRole("navigation");
  const links = await nav.locator(".row.sub a").allInnerTexts();
  if (JSON.stringify(links) !== JSON.stringify(["Strategy", "Program", "Schedule", "Planning"])) throw new Error(`second row: ${links}`);
  if (await nav.locator('a[aria-current="page"]').innerText() !== "Strategy") throw new Error("Strategy not current");
  await nav.getByRole("link", { name: "Plan", exact: true }).click();
  await p.waitForFunction(() => location.hash === "#strategy", null, T);
});

await check("P2", 'Strategy shows the heading, "Theme" with the theme, and "Year plan (<year>)"', async () => {
  const p = realUser.page;
  await show(p, "#strategy");
  await waitStrategy(p);
  const heads = await p.locator("#app > h2").allTextContents();
  if (JSON.stringify(heads) !== JSON.stringify(["Theme", `Year plan (${s.year_plan.year})`, "How it works"])) throw new Error(`headings: ${JSON.stringify(heads)}`);
  const theme = p.locator("#app > h2").first().locator("xpath=following-sibling::p[1]");
  if (await theme.innerText() !== s.theme) throw new Error("theme text");
  const f = fix.page;
  await show(f, "#strategy");
  await f.getByText("Year plan (2031)", { exact: true }).waitFor(T);
});

await check("P3", "the year plan has a bold Year line and one bold line per quarter, goals joined by a space", async () => {
  for (const [p, d] of [[realUser.page, s], [fix.page, fixture.strategy]]) {
    await show(p, "#strategy");
    await waitStrategy(p);
    const lines = await p.locator("#app > p:has(strong)").evaluateAll((ps) => ps.map((x) => [x.querySelector("strong").textContent, x.textContent]));
    const yp = d.year_plan;
    const want = [["Year:", `Year: ${yp.year_goal}`], ...yp.quarter_goals.map((q) => {
      const label = q.quarter.split("-")[1] + ":";
      return [label, `${label} ${q.goals.map((g) => g.text).join(" ")}`];
    })];
    if (JSON.stringify(lines) !== JSON.stringify(want)) throw new Error(`lines: ${JSON.stringify(lines)}`);
    const bold = await p.locator("#app > p > strong").first().evaluate((e) => getComputedStyle(e).fontWeight);
    if (Number(bold) < 600) throw new Error(`label is not bold: ${bold}`);
  }
});

await check("P4", "How it works lists the rules in data order", async () => {
  for (const [p, d] of [[realUser.page, s], [fix.page, fixture.strategy]]) {
    await show(p, "#strategy");
    await waitStrategy(p);
    const items = await p.locator("#app > h2", { hasText: "How it works" }).locator("xpath=following-sibling::ul[1]/li").allInnerTexts();
    if (JSON.stringify(items) !== JSON.stringify(d.how_it_works.map((r) => r.text))) throw new Error(`rules: ${JSON.stringify(items)}`);
  }
});

await check("P5", 'a signed-in user without a record sees "No Strategy data yet."', async () => {
  const p = none.page;
  await show(p, "#strategy");
  await p.getByText("No Strategy data yet.", { exact: true }).waitFor(T);
  if (await p.locator("#app h2, #app strong, #app ul").count()) throw new Error("record parts show");
});

await check("P6", "Strategy shows the seeded record read-only: no control that changes it", async () => {
  const p = realUser.page;
  await show(p, "#strategy");
  await waitStrategy(p);
  if (!(await text(p)).includes(s.how_it_works[3].text)) throw new Error("rule text missing");
  if (await p.locator("#app button, #app input, #app textarea, #app select, #app [contenteditable]").count()) throw new Error("a control on Strategy");
});

// Planning: the date of the check is set with ?today= (the test hook of the Basecamp view).
const TODAY = "&today=2026-12-20";
const waitPlanning = (p) => p.locator("#app div.week").first().waitFor(T);
const planningCards = (p) => p.locator("#app > div.week").evaluateAll((cs) => cs.map((c) => [c.querySelector("h3").firstChild.textContent.trim(), [...c.querySelectorAll("tbody tr")].map((r) => [...r.children].map((x) => x.textContent)), [...c.querySelectorAll(".drills li, .drills p")].map((x) => x.textContent)]));

await check("P33", 'Planning shows the heading "Planning" and one card per week with an item (seeded record, 2026-12-20): heading, Day and Change rows; P35 and P36: the lines and the doses', async () => {
  const p = realUser.page;
  await show(p, `${TODAY}#planning`);
  await waitPlanning(p);
  await p.getByRole("heading", { name: "Planning", level: 1 }).waitFor(T);
  if (JSON.stringify(await planningCards(p)) !== JSON.stringify(REAL)) throw new Error(`cards: ${JSON.stringify(await planningCards(p))}`);
  const head = await p.locator("#app > div.week").nth(1).locator("thead th").allTextContents();
  if (JSON.stringify(head) !== JSON.stringify(["Day", "Change"])) throw new Error(`head: ${head}`);
  if (await p.getByText("Planning comes in a later version.").count()) throw new Error("the placeholder shows");
});

await check("P34", 'the card of this week (the week of Mon 14 Dec on 2026-12-20) has aria-current="date" and the tag "this week"; no other card has it', async () => {
  const p = realUser.page;
  await show(p, `${TODAY}#planning`);
  await waitPlanning(p);
  const cs = await p.locator("#app > div.week").evaluateAll((c) => c.map((x) => [x.getAttribute("aria-current"), x.querySelector("h3 .mark")?.textContent ?? null]));
  if (JSON.stringify(cs[1]) !== JSON.stringify(["date", "this week"])) throw new Error(JSON.stringify(cs[1]));
  if (cs.some((x, i) => i !== 1 && (x[0] !== null || x[1] !== null))) throw new Error(JSON.stringify(cs));
  await show(p, "&today=2027-01-26#planning");
  await waitPlanning(p);
  const heading = await p.locator('#app > div.week[aria-current="date"] h3').innerText();
  if (!heading.startsWith("Week of Mon 25 Jan (B)") || !heading.includes("this week")) throw new Error(heading);
});

await check("P37", 'a signed-in user without a record, or with a record without Planning data, sees "No Planning data yet."', async () => {
  for (const p of [none.page, fix.page]) {
    await show(p, "#planning");
    await p.getByText("No Planning data yet.", { exact: true }).waitFor(T);
    if (await p.locator("#app h2, #app table, #app .week").count()) throw new Error("record parts show");
    if (await p.getByText("Planning comes in a later version.").count()) throw new Error("the placeholder shows");
  }
});

await check("P38", "Planning shows the seeded record read-only: no control that changes it", async () => {
  const p = realUser.page;
  await show(p, `${TODAY}#planning`);
  await waitPlanning(p);
  if (await p.locator("#app button, #app input, #app textarea, #app select, #app [contenteditable]").count()) throw new Error("a control on Planning");
});

await check("V5", "Planning has no horizontal scroll at 375 px", async () => {
  const p = realUser.page;
  await p.setViewportSize({ width: 375, height: 740 });
  await show(p, `${TODAY}#planning`);
  await waitPlanning(p);
  const o = await overflow(p);
  if (o > 0) throw new Error(`overflows by ${o}px`);
  mkdirSync(SHOTS, { recursive: true });
  await p.screenshot({ path: SHOTS + "planning-light.png", fullPage: true });
  await p.setViewportSize({ width: 1280, height: 800 });
});

await check("V6", "with a dark system, Planning uses the dark tokens", async () => {
  const c = await browser.newContext({ colorScheme: "dark", viewport: { width: 375, height: 740 } });
  const p = await c.newPage();
  c.setDefaultTimeout(8000);
  await p.goto(URL_);
  await signIn(p, "Dark Planning Climber", "plan-darkplanning@example.com");
  await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
  await adminDb.doc(`plans/${(await adminAuth.getUserByEmail("plan-darkplanning@example.com")).uid}`).set(real);
  await show(p, `${TODAY}#planning`);
  await waitPlanning(p);
  const r = await p.evaluate(() => ({
    bg: getComputedStyle(document.body).backgroundColor,
    card: getComputedStyle(document.querySelector("#app .week")).backgroundColor,
  }));
  if (r.bg !== "rgb(26, 26, 26)") throw new Error(JSON.stringify(r));
  if (r.card === "rgb(255, 255, 255)") throw new Error(`light surface in dark: ${JSON.stringify(r)}`);
  mkdirSync(SHOTS, { recursive: true });
  await p.screenshot({ path: SHOTS + "planning-dark.png", fullPage: true });
  await c.close();
});

await check("P15", 'Program shows the heading "Program" and the "Test values" table: Test value, Side quest, Unit', async () => {
  for (const [p, d] of [[realUser.page, real.program], [fix.page, fixture.program]]) {
    await show(p, "#program");
    await waitProgram(p);
    await p.getByRole("heading", { name: "Program", level: 1 }).waitFor(T);
    const t = await tableAfter(p, "Test values");
    if (JSON.stringify(t.head) !== JSON.stringify(["Test value", "Side quest", "Unit"])) throw new Error(`head: ${t.head}`);
    if (JSON.stringify(t.rows) !== JSON.stringify(expectProgram(d).tests)) throw new Error(`rows: ${JSON.stringify(t.rows)}`);
    if (await p.locator("#app > div.scroll > table").count() < 2) throw new Error("tables not in the scroll box");
  }
});

await check("P16", "Side quests in use: one row per side quest in use, habits by exercise title, the set with its form under Micro exercises, dashes, no dose", async () => {
  for (const [p, d] of [[realUser.page, real.program], [fix.page, fixture.program]]) {
    await show(p, "#program");
    await waitProgram(p);
    const t = await tableAfter(p, "Side quests in use");
    if (JSON.stringify(t.head) !== JSON.stringify(["Side quest", "Habits", "Micro exercises"])) throw new Error(`head: ${t.head}`);
    const want = expectProgram(d).quests;
    if (JSON.stringify(t.rows) !== JSON.stringify(want)) throw new Error(`rows: ${JSON.stringify(t.rows)}`);
    if (d === fixture.program && t.rows.some((r) => r[0] === "Core")) throw new Error("a side quest not in use shows");
    if (/\d/.test(t.rows.flat().join(" ").replace(/Push-up|Pull-up/g, ""))) throw new Error("a digit (day, date or dose) shows");
  }
  const r = (await tableAfter(realUser.page, "Side quests in use")).rows;
  if (r.length !== 6) throw new Error(`real data: ${r.length} rows, want 6`);
  const bal = r.find((x) => x[0] === "Balance");
  if (bal[2] !== "Balance (ladder)" || bal[1] !== "One leg while brushing teeth") throw new Error(`balance row: ${JSON.stringify(bal)}`);
  if (r.find((x) => x[0] === "Core")[2] !== "–") throw new Error("core has no set: a dash is expected");
  if (r.some((x) => x.length !== 3)) throw new Error("a row has not three cells");
});

await check("P17", "the warm-up routine has the title from the data and the columns Exercise and Dose (the Planning dose, else the suggested dose marked as suggested)", async () => {
  for (const [p, d, pl] of [[realUser.page, real.program, real.planning], [fixWarm.page, fixture.program, fixtureWarmup]]) {
    for (const now of ["2026-12-13", "2026-12-20", "2027-01-04"]) {
      await show(p, `&today=${now}#program`);
      await waitProgram(p);
      for (const r of expectProgram(d, pl, now).routines) {
        const t = await tableAfter(p, r.title);
        if (JSON.stringify(t.head) !== JSON.stringify(["Exercise", "Dose"])) throw new Error(`head: ${t.head}`);
        if (JSON.stringify(t.rows) !== JSON.stringify(r.rows)) throw new Error(`${now}: rows: ${JSON.stringify(t.rows)}`);
      }
    }
  }
  const t = await tableAfter(fixWarm.page, "Fixture warm-up");
  if (JSON.stringify(t.rows.map((r) => r[1])) !== JSON.stringify(["slow (suggested)", "5 reps"])) throw new Error(`fixture 2027-01-04: ${JSON.stringify(t.rows)}`);
  if ((await tableAfter(realUser.page, "Warm-up routine")).rows.length !== 13) throw new Error("real routine has not 13 rows");
});

await check("P18", 'a signed-in user without a record, or with a record without a program, sees "No Program data yet."', async () => {
  const noProgram = await session("Strategy Only", "plan-noprogram@example.com");
  await adminDb.doc(`plans/${(await adminAuth.getUserByEmail("plan-noprogram@example.com")).uid}`).set({ strategy: fixture.strategy });
  for (const p of [none.page, noProgram.page]) {
    await show(p, "#program");
    await p.getByText("No Program data yet.", { exact: true }).waitFor(T);
    if (await p.locator("#app h2, #app table").count()) throw new Error("record parts show");
  }
  await noProgram.context.close();
});

await check("P19", "Program shows the seeded record read-only: no control that changes it", async () => {
  const p = realUser.page;
  await show(p, "#program");
  await waitProgram(p);
  if (!(await text(p)).includes("Balance (ladder)")) throw new Error("set text missing");
  if (await p.locator("#app button, #app input, #app textarea, #app select, #app [contenteditable]").count()) throw new Error("a control on Program");
});

await check("V5", "Program has no horizontal scroll at 375 px", async () => {
  const p = realUser.page;
  await p.setViewportSize({ width: 375, height: 740 });
  await show(p, "#program");
  await waitProgram(p);
  const o = await overflow(p);
  if (o > 0) throw new Error(`overflows by ${o}px`);
  mkdirSync(SHOTS, { recursive: true });
  await p.screenshot({ path: SHOTS + "program-light.png", fullPage: true });
  await p.setViewportSize({ width: 1280, height: 800 });
});

await check("V6", "with a dark system, Program uses the dark tokens", async () => {
  const c = await browser.newContext({ colorScheme: "dark", viewport: { width: 375, height: 740 } });
  const p = await c.newPage();
  c.setDefaultTimeout(8000);
  await p.goto(URL_);
  await signIn(p, "Dark Program Climber", "plan-darkprogram@example.com");
  await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
  await adminDb.doc(`plans/${(await adminAuth.getUserByEmail("plan-darkprogram@example.com")).uid}`).set(real);
  await show(p, "#program");
  await waitProgram(p);
  const r = await p.evaluate(() => ({
    bg: getComputedStyle(document.body).backgroundColor,
    sbg: getComputedStyle(document.querySelector("#app .scroll")).backgroundColor,
  }));
  if (r.bg !== "rgb(26, 26, 26)") throw new Error(JSON.stringify(r));
  if (r.sbg === "rgb(255, 255, 255)") throw new Error(`light surface in dark: ${JSON.stringify(r)}`);
  mkdirSync(SHOTS, { recursive: true });
  await p.screenshot({ path: SHOTS + "program-dark.png", fullPage: true });
  await c.close();
});

await check("P23", 'Schedule shows the heading "Schedule" and the "Weekly routine" table (Day, Activity): Mon to Sun with the activity kind or "No activity"', async () => {
  for (const [page, sc, pg] of cases) {
    const p = page();
    await show(p, "#schedule");
    await waitSchedule(p);
    await p.getByRole("heading", { name: "Schedule", level: 1 }).waitFor(T);
    const t = await tableAfter(p, "Weekly routine");
    if (JSON.stringify(t.head) !== JSON.stringify(["Day", "Activity"])) throw new Error(`head: ${t.head}`);
    if (JSON.stringify(t.rows) !== JSON.stringify(expectSchedule(sc, pg).routine)) throw new Error(`rows: ${JSON.stringify(t.rows)}`);
    if (await p.locator("#app > div.scroll > table").count() < 4) throw new Error("tables not in the scroll box");
  }
  const t = await tableAfter(realUser.page, "Weekly routine");
  const want = [["Mon", "No activity"], ["Tue", "Climbing"], ["Wed", "Fitness"], ["Thu", "Climbing"], ["Fri", "Test"], ["Sat", "Climbing"], ["Sun", "Fitness"]];
  if (JSON.stringify(t.rows) !== JSON.stringify(want)) throw new Error(`real rows: ${JSON.stringify(t.rows)}`);
  if (/Recovery|rope|PT program|Spinning/i.test(t.rows.flat().join(" "))) throw new Error("a v1 label shows");
});

await check("P24", "Rhythm: two tables, Climbing (Week, Day, Focus) and Fitness (Week, Day, Focus), one row per session, the week label on the first row of each week", async () => {
  const sub = (p, name) => p.locator("#app > h3", { hasText: name }).locator("xpath=following-sibling::div[1]/table");
  for (const [page, sc, pg] of cases) {
    const p = page();
    await show(p, "#schedule");
    await waitSchedule(p);
    const heads = await p.locator("#app > h2, #app > h3").allTextContents();
    if (JSON.stringify(heads) !== JSON.stringify(["Weekly routine", "Rhythm", "Climbing", "Fitness", "Side quests", "Cycle"])) throw new Error(`headings: ${JSON.stringify(heads)}`);
    for (const [name, type, last] of [["Climbing", "climbing", "Focus"], ["Fitness", "fitness", "Focus"]]) {
      const t = sub(p, name);
      const head = await t.locator("thead th").allTextContents();
      if (JSON.stringify(head) !== JSON.stringify(["Week", "Day", last])) throw new Error(`${name} head: ${head}`);
      const rows = await t.locator("tbody tr").evaluateAll((trs) => trs.map((r) => [...r.children].map((c) => c.textContent.trim())));
      const want = expectSchedule(sc, pg).rhythm[type];
      if (JSON.stringify(rows) !== JSON.stringify(want)) throw new Error(`${name} rows: ${JSON.stringify(rows)}`);
      const spans = await t.locator("tbody tr th[rowspan]").evaluateAll((ths) => ths.map((h) => h.getAttribute("rowspan")));
      const rh = sc.rhythms.find((r) => r.activity_type === type);
      if (JSON.stringify(spans) !== JSON.stringify(rh.weeks.map((w) => String(Object.keys(w.sessions).length)))) throw new Error(`${name} rowspans: ${spans}`);
    }
  }
  const rowsOf = async (name) => sub(realUser.page, name).locator("tbody tr").evaluateAll((trs) => trs.map((r) => [...r.children].map((c) => c.textContent.trim())));
  const c = await rowsOf("Climbing");
  const wantC = [["Week A", "Tue", "Endurance"], ["Thu", "Technique"], ["Sat", "Projecting"], ["Week B", "Tue", "Technique"], ["Thu", "Strength"], ["Sat", "Projecting"]];
  if (JSON.stringify(c) !== JSON.stringify(wantC)) throw new Error(`real climbing rows: ${JSON.stringify(c)}`);
  const f = await rowsOf("Fitness");
  if (JSON.stringify(f) !== JSON.stringify([["Week A", "Wed", "PT program"], ["Sun", "Spinning"]])) throw new Error(`real fitness rows: ${JSON.stringify(f)}`);
  if (/lead|bouldering|easy|hard|moderate/i.test(c.flat().join(" "))) throw new Error("an addition or an intensity shows");
});

await check("P25", "Side quests: one row per side quest of Program in Program order, habits by exercise title, days, dashes, no dose", async () => {
  for (const [page, sc, pg] of cases) {
    const p = page();
    await show(p, "#schedule");
    await waitSchedule(p);
    const t = await tableAfter(p, "Side quests");
    if (JSON.stringify(t.head) !== JSON.stringify(["Side quest", "Habits", "Micro exercise days"])) throw new Error(`head: ${t.head}`);
    if (JSON.stringify(t.rows) !== JSON.stringify(expectSchedule(sc, pg).quests)) throw new Error(`rows: ${JSON.stringify(t.rows)}`);
  }
  const r = (await tableAfter(realUser.page, "Side quests")).rows;
  if (r.length !== 6) throw new Error(`real data: ${r.length} rows, want 6`);
  if (JSON.stringify(r.map((x) => x[0])) !== JSON.stringify(["Balance", "Core", "Push-up", "Pull-up", "Mobility", "Grip strength"])) throw new Error("order");
  if (r.find((x) => x[0] === "Core")[2] !== "–" || r.find((x) => x[0] === "Mobility")[2] !== "–") throw new Error("core and mobility have no days: dashes expected");
  if (r.find((x) => x[0] === "Balance")[1] !== "One leg while brushing teeth") throw new Error("balance habit");
  if (/reps|sets|×|\bx\b/.test(r.flat().join(" "))) throw new Error("a dose shows");
});

await check("P26", 'a run of 3 or more consecutive days shows as a range ("Tue–Fri"), other days as a comma list', async () => {
  const r = (await tableAfter(realUser.page, "Side quests")).rows;
  const days = Object.fromEntries(r.map((x) => [x[0], x[2]]));
  if (days["Balance"] !== "Tue–Fri" || days["Push-up"] !== "Wed, Fri, Sun" || days["Pull-up"] !== "Wed, Sun" || days["Grip strength"] !== "Fri") throw new Error(JSON.stringify(days));
  const f = (await tableAfter(fix.page, "Side quests")).rows;
  if (f.find((x) => x[0] === "Push-up")[2] !== "Mon–Wed, Fri") throw new Error(`fixture: ${JSON.stringify(f)}`);
});

await check("P27", "Cycle: four rows, Every, Day, Note and Review, no column heads", async () => {
  for (const [page, sc, pg] of cases) {
    const p = page();
    await show(p, "#schedule");
    await waitSchedule(p);
    const t = await tableAfter(p, "Cycle");
    if (t.head.length) throw new Error(`column heads: ${t.head}`);
    if (JSON.stringify(t.rows) !== JSON.stringify(expectSchedule(sc, pg).cycle)) throw new Error(`rows: ${JSON.stringify(t.rows)}`);
  }
  const t = await tableAfter(realUser.page, "Cycle");
  const want = [["Every", "4 weeks"], ["Day", "Friday"], ["Note", "Replaces Weighted fingerboard"], ["Review", "The weekend after the re-test"]];
  if (JSON.stringify(t.rows) !== JSON.stringify(want)) throw new Error(`real rows: ${JSON.stringify(t.rows)}`);
});

await check("P28", 'a signed-in user without a record, or with a record without a schedule, sees "No Schedule data yet."', async () => {
  const noSchedule = await session("Strategy Only Two", "plan-noschedule@example.com");
  await adminDb.doc(`plans/${(await adminAuth.getUserByEmail("plan-noschedule@example.com")).uid}`).set({ strategy: fixture.strategy });
  for (const p of [none.page, noSchedule.page]) {
    await show(p, "#schedule");
    await p.getByText("No Schedule data yet.", { exact: true }).waitFor(T);
    if (await p.locator("#app h2, #app table").count()) throw new Error("record parts show");
  }
  await noSchedule.context.close();
});

await check("P29", "Schedule shows the seeded record read-only: four headings in order, no control that changes it", async () => {
  const p = realUser.page;
  await show(p, "#schedule");
  await waitSchedule(p);
  const heads = await p.locator("#app > h2").allTextContents();
  if (JSON.stringify(heads) !== JSON.stringify(["Weekly routine", "Rhythm", "Side quests", "Cycle"])) throw new Error(`headings: ${JSON.stringify(heads)}`);
  if (await p.locator("#app button, #app input, #app textarea, #app select, #app [contenteditable]").count()) throw new Error("a control on Schedule");
});

await check("V5", "Schedule has no horizontal scroll at 375 px", async () => {
  const p = realUser.page;
  await p.setViewportSize({ width: 375, height: 740 });
  await show(p, "#schedule");
  await waitSchedule(p);
  const o = await overflow(p);
  if (o > 0) throw new Error(`overflows by ${o}px`);
  mkdirSync(SHOTS, { recursive: true });
  await p.screenshot({ path: SHOTS + "schedule-light.png", fullPage: true });
  await p.setViewportSize({ width: 1280, height: 800 });
});

await check("V6", "with a dark system, Schedule uses the dark tokens", async () => {
  const c = await browser.newContext({ colorScheme: "dark", viewport: { width: 375, height: 740 } });
  const p = await c.newPage();
  c.setDefaultTimeout(8000);
  await p.goto(URL_);
  await signIn(p, "Dark Schedule Climber", "plan-darkschedule@example.com");
  await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
  await adminDb.doc(`plans/${(await adminAuth.getUserByEmail("plan-darkschedule@example.com")).uid}`).set(real);
  await show(p, "#schedule");
  await waitSchedule(p);
  const r = await p.evaluate(() => ({
    bg: getComputedStyle(document.body).backgroundColor,
    sbg: getComputedStyle(document.querySelector("#app .scroll")).backgroundColor,
  }));
  if (r.bg !== "rgb(26, 26, 26)") throw new Error(JSON.stringify(r));
  if (r.sbg === "rgb(255, 255, 255)") throw new Error(`light surface in dark: ${JSON.stringify(r)}`);
  mkdirSync(SHOTS, { recursive: true });
  await p.screenshot({ path: SHOTS + "schedule-dark.png", fullPage: true });
  await c.close();
});

await check("V5", "Strategy has no horizontal scroll at 375 px", async () => {
  const p = realUser.page;
  await p.setViewportSize({ width: 375, height: 740 });
  await show(p, "#strategy");
  await waitStrategy(p);
  const o = await overflow(p);
  if (o > 0) throw new Error(`overflows by ${o}px`);
  mkdirSync(SHOTS, { recursive: true });
  await p.screenshot({ path: SHOTS + "strategy-light.png", fullPage: true });
  await p.setViewportSize({ width: 1280, height: 800 });
});

await check("V6", "with a dark system, Strategy uses the dark tokens", async () => {
  const c = await browser.newContext({ colorScheme: "dark", viewport: { width: 375, height: 740 } });
  const p = await c.newPage();
  c.setDefaultTimeout(8000);
  await p.goto(URL_);
  await signIn(p, "Dark Climber", "plan-dark@example.com");
  await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
  await adminDb.doc(`plans/${(await adminAuth.getUserByEmail("plan-dark@example.com")).uid}`).set(real);
  await show(p, "#strategy");
  await waitStrategy(p);
  const r = await p.evaluate(() => ({
    bg: getComputedStyle(document.body).backgroundColor,
    fg: getComputedStyle(document.querySelector("#app > p")).color,
  }));
  if (r.bg !== "rgb(26, 26, 26)" || r.fg !== "rgb(245, 247, 250)") throw new Error(JSON.stringify(r));
  await p.screenshot({ path: SHOTS + "strategy-dark.png", fullPage: true });
  await c.close();
});

for (const x of [none, realUser, fix]) await x.context.close();
await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
