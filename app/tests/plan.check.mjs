// Drives P1 to P6, P15 to P19, P23 to P25, P27 to P29, P33 to P38 (scenarios/plan.md; the rules P26, P35, P36, P45, P48 and P50 are proven in plan-data.check.mjs) and V5, V6 for Strategy, Program, Schedule and Planning in Chromium against `vite preview`
// of the production build, the Auth emulator and the Firestore emulator (emulators:exec sets the hosts).
// The seed script writes the real record (P6); a fixture record covers a quarter with two goals (P2 to P4).
// P1 (architecture.md): the app bundles the real Catalog, so the seeded records name real Catalog items. The checks name none:
// the items of the fixture record are picked from the Catalog by structure, and the expected rows are worked out from the data.
import { spawn, spawnSync } from "node:child_process";
import { previewPort } from "../scripts/ports.mjs";
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { signIn } from "./lib/signin.mjs";

const PORT = previewPort(4175);
const URL_ = `http://127.0.0.1:${PORT}/`;
const ROOT = new URL("../", import.meta.url).pathname;
const SHOTS = new URL("../../agent-work/runs/", import.meta.url).pathname;
const real = JSON.parse(readFileSync(new URL("../../data/maintained/plan.json", import.meta.url), "utf8"));
const cat = JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));
const training = JSON.parse(readFileSync(new URL("../../data/catalog/training-catalog.json", import.meta.url), "utf8"));
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("plan check refused: run it through npm test (it needs both emulators).");
  process.exit(1);
}

// The items of the fixture record come from the Catalog by structure: four sets with steps, a warm-up exercise pair, an exercise for a habit.
const SETS = cat.side_quest_sets.filter((x) => x.steps?.length);
const [SA, SB, SC, SD] = SETS;
const [W1, W2] = cat.exercises.filter((e) => e.type === "warmup");
const HABIT_EXERCISE = cat.exercises.find((e) => e.type !== "warmup").id;
const SET_TITLES = cat.side_quest_sets.map((x) => x.title);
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
    test_values: [{ id: "test-a", kind: "ladder", side_quest: SB.id }, { id: "test-b", kind: "own", side_quest: SD.id, unit: "kg", per_side: "hand" }, { id: "test-c", kind: "own", unit: "seconds", per_side: "leg" }, { id: "test-d", kind: "own", unit: "kg" }],
    side_quests: [
      { id: "quest-a", side_quest: SA.id, habits: [], micro_exercises: [SA.steps[0]] },
      { id: "quest-b", side_quest: SB.id, habits: [], set: SB.id },
      { id: "quest-c", side_quest: SC.id, habits: [], set: SC.id },
      { id: "quest-d", side_quest: SD.id, habits: [{ id: "habit-a", exercise: HABIT_EXERCISE }] },
    ],
    warmup_routines: [{ id: "fixture-warm-up", title: "Fixture warm-up", items: [{ id: "item-a", exercise: W1.id }, { id: "item-b", exercise: W2.id }] }],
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
      { id: "schedule-b", side_quest: SB.id, micro_exercise_days: ["monday", "tuesday", "wednesday", "friday"] },
      { id: "schedule-c", side_quest: SC.id, micro_exercise_days: ["sunday"] },
    ],
    cycle: { test_every_weeks: 6, test_day: "saturday", test_replaces: W2.id, review: "Fixture review." },
  },
};

// A record with Planning that holds warm-up dose changes (P17, P44): the second warm-up item changes on 2026-12-14 and again on 2027-01-04; the first has none.
// A separate account holds it, because the fixture record has no Planning data (P37).
const fixtureWarmup = {
  activations: [],
  entries: [],
  warmup_doses: [
    { date: "2026-12-14", item: "item-b", dose: { reps: 3 } },
    { date: "2027-01-04", item: "item-b", dose: { reps: 5 } },
  ],
};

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

const admin = initializeApp({ projectId: "demo-climbing-inc" });
const adminAuth = getAuth(admin);
const adminDb = getFirestore(admin);
const browser = await launchOffline(chromium);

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
  cycle: [["Every", `${sc.cycle.test_every_weeks} weeks`], ["Day", sc.cycle.test_day[0].toUpperCase() + sc.cycle.test_day.slice(1)], ["Note", `Replaces ${exTitle(sc.cycle.test_replaces)}`], ["Review", sc.cycle.review]],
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
  const theme = p.locator("#app > h2").first().locator("xpath=following-sibling::div[1][contains(@class,'ex')]/p");
  if (await theme.innerText() !== s.theme) throw new Error("theme text");
  // Each of the three headers is followed by one card (L1) that holds the content of its section.
  const cards = await p.evaluate(() => [...document.querySelectorAll("#app > h2")].map((h) => { const c = h.nextElementSibling, st = getComputedStyle(c); return { card: c.tagName === "DIV" && /\bex\b/.test(c.className), radius: st.borderRadius, shadow: st.boxShadow.includes("0px 6px 20px"), hasContent: c.querySelector("p, ul") !== null }; }));
  if (cards.length !== 3 || cards.some((c) => !c.card || c.radius !== "18px" || !c.shadow || !c.hasContent)) throw new Error(`cards: ${JSON.stringify(cards)}`);
  if (await p.locator("#app > div.ex").count() !== 3) throw new Error("not three cards on Strategy");
  const f = fix.page;
  await show(f, "#strategy");
  await f.getByText("Year plan (2031)", { exact: true }).waitFor(T);
});

await check("P3", "the year plan has a bold Year line and one bold line per quarter, goals joined by a space", async () => {
  for (const [p, d] of [[realUser.page, s], [fix.page, fixture.strategy]]) {
    await show(p, "#strategy");
    await waitStrategy(p);
    const lines = await p.locator("#app > div.ex > p:has(strong)").evaluateAll((ps) => ps.map((x) => [x.querySelector("strong").textContent, x.textContent]));
    const yp = d.year_plan;
    const want = [["Year:", `Year: ${yp.year_goal}`], ...yp.quarter_goals.map((q) => {
      const label = q.quarter.split("-")[1] + ":";
      return [label, `${label} ${q.goals.map((g) => g.text).join(" ")}`];
    })];
    if (JSON.stringify(lines) !== JSON.stringify(want)) throw new Error(`lines: ${JSON.stringify(lines)}`);
    const bold = await p.locator("#app > div.ex > p > strong").first().evaluate((e) => getComputedStyle(e).fontWeight);
    if (Number(bold) < 600) throw new Error(`label is not bold: ${bold}`);
  }
});

await check("P4", "How it works lists the rules in data order", async () => {
  for (const [p, d] of [[realUser.page, s], [fix.page, fixture.strategy]]) {
    await show(p, "#strategy");
    await waitStrategy(p);
    const items = await p.locator("#app > h2", { hasText: "How it works" }).locator("xpath=following-sibling::div[1]/ul/li").allInnerTexts();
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
  if (!(await text(p)).includes(s.how_it_works.at(-1).text)) throw new Error("rule text missing");
  if (await p.locator("#app button, #app input, #app textarea, #app select, #app [contenteditable]").count()) throw new Error("a control on Strategy");
});

// Planning: the date of the check is set with ?today= (the test hook of the Basecamp view).
const TODAY = "&today=2026-12-20";
// What Planning must show for the real record, worked out here from the data, the Catalog and the Training catalog (not from the view code):
// the weeks with an item, in date order, the weekday of each item and its text or title, and the Drills group.
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const mondayOf = (d) => addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));
const isoWeek = (d) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7); };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const headingOf = (mon) => { const t = new Date(`${mon}T00:00:00Z`); return `Week of Mon ${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]} (${isoWeek(mon) % 2 ? "A" : "B"})`; };
const weekdayOf = (d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(`${d}T00:00:00Z`).getUTCDay()];
const titleOf = (id) => [...training.skills, ...training.drills].find((x) => x.id === id).title;
const expectCards = (pl, pg) => {
  const weeks = new Map();
  const at = (mon) => { if (!weeks.has(mon)) weeks.set(mon, { rows: [], drills: [] }); return weeks.get(mon); };
  for (const a of pl.activations) {
    const q = pg.side_quests.find((x) => x.side_quest === a.side_quest);
    const ex = a.habit ? q.habits.find((h) => h.id === a.habit).exercise : a.exercise;
    at(mondayOf(a.date)).rows.push({ date: a.date, rank: 0, day: weekdayOf(a.date), has: [exTitle(ex), a.change === "start" ? "Start " : a.change === "stop" ? "Stop " : ": "] });
  }
  for (const e of pl.entries) {
    if (e.kind === "drills") { const w = at(e.week); w.drills.push(...(e.items ?? []).map((i) => `${titleOf(i.id)} (${i.id})`)); continue; }
    at(mondayOf(e.from)).rows.push({ date: e.from, rank: e.kind === "note" ? -1 : 2, day: weekdayOf(e.from), has: [e.text ?? "Test"], note: e.kind === "note" });
  }
  for (const e of pl.entries.filter((x) => x.kind === "drills" && x.text)) at(e.week).drills.push(e.text.endsWith(".") ? e.text : `${e.text}.`);
  return [...weeks.keys()].sort().map((mon) => ({ heading: headingOf(mon), mon, rows: weeks.get(mon).rows.filter((r) => !r.note).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.rank - y.rank)), notes: weeks.get(mon).rows.filter((r) => r.note).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0)).map((r) => r.has[0]), drills: weeks.get(mon).drills }));
};
const waitPlanning = (p) => p.locator("#app div.week").first().waitFor(T);
const planningCards = (p) => p.locator("#app > div.week").evaluateAll((cs) => cs.map((c) => [c.querySelector("h3").firstChild.textContent.trim(), [...c.querySelectorAll("tbody tr")].map((r) => [...r.children].map((x) => x.textContent)), [...c.querySelectorAll(".drills li, .drills p")].map((x) => x.textContent), [...c.querySelectorAll(".week-notes li, .week-notes > p")].map((x) => x.textContent)]));

await check("P33", 'Planning shows the heading "Planning" and one card per week with an item (seeded record, 2026-12-20): heading, Day and Change rows; P35 and P36: the lines and the doses', async () => {
  const p = realUser.page;
  await show(p, `${TODAY}#planning`);
  await waitPlanning(p);
  await p.getByRole("heading", { name: "Planning", level: 1 }).waitFor(T);
  const got = await planningCards(p), want = expectCards(real.planning, real.program);
  if (JSON.stringify(got.map((c) => c[0])) !== JSON.stringify(want.map((c) => c.heading))) throw new Error(`cards: ${JSON.stringify(got.map((c) => c[0]))}`);
  want.forEach((w, i) => {
    if (JSON.stringify(got[i][1].map((r) => r[0])) !== JSON.stringify(w.rows.map((r) => r.day))) throw new Error(`${w.heading}: days ${JSON.stringify(got[i][1])}`);
    w.rows.forEach((r, j) => { for (const t of r.has) if (!got[i][1][j][1].includes(t)) throw new Error(`${w.heading}: row ${j + 1} "${got[i][1][j][1]}" lacks "${t}"`); });
    if (JSON.stringify(got[i][2]) !== JSON.stringify(w.drills)) throw new Error(`${w.heading}: drills ${JSON.stringify(got[i][2])}`);
    if (got[i][3].length !== w.notes.length || w.notes.some((t, j) => !got[i][3][j].includes(t))) throw new Error(`${w.heading}: notes ${JSON.stringify(got[i][3])} want ${JSON.stringify(w.notes)}`);
  });
  const head = await p.locator("#app > div.week").nth(1).locator("thead th").allTextContents();
  if (JSON.stringify(head) !== JSON.stringify(["Day", "Change"])) throw new Error(`head: ${head}`);
  if (await p.getByText("Planning comes in a later version.").count()) throw new Error("the placeholder shows");
});

await check("P34", 'the card of this week (the week of the ?today= date) has aria-current="date" and the tag "this week"; no other card has it', async () => {
  const p = realUser.page;
  await show(p, `${TODAY}#planning`);
  await waitPlanning(p);
  const want = expectCards(real.planning, real.program);
  const now = want.findIndex((c) => c.mon === mondayOf("2026-12-20"));
  if (now < 0) throw new Error("the real plan has no card for the week of 2026-12-20");
  const cs = await p.locator("#app > div.week").evaluateAll((c) => c.map((x) => [x.getAttribute("aria-current"), x.querySelector("h3 .mark")?.textContent ?? null]));
  if (JSON.stringify(cs[now]) !== JSON.stringify(["date", "this week"])) throw new Error(JSON.stringify(cs[now]));
  if (cs.some((x, i) => i !== now && (x[0] !== null || x[1] !== null))) throw new Error(JSON.stringify(cs));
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
    if (/\d/.test(SET_TITLES.reduce((x, title) => x.split(title).join(""), t.rows.flat().join(" ")))) throw new Error("a digit (day, date or dose) shows");
  }
  const r = (await tableAfter(realUser.page, "Side quests in use")).rows;
  if (r.length !== real.program.side_quests.filter((q) => q.habits.length || q.set).length) throw new Error(`real data: ${r.length} rows`);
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
  if (JSON.stringify(t.rows.map((r) => r[1])) !== JSON.stringify([`${W1.suggested_dose} (suggested)`, "5 reps"])) throw new Error(`fixture 2027-01-04: ${JSON.stringify(t.rows)}`);
  const routine = real.program.warmup_routines[0];
  if ((await tableAfter(realUser.page, routine.title)).rows.length !== routine.items.length) throw new Error("the real routine shows not all its items");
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
  const withSet = cat.side_quest_sets.find((x) => x.id === real.program.side_quests.find((q) => q.set).set);
  if (!(await text(p)).includes(`${withSet.title} (${withSet.form})`)) throw new Error("set text missing");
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
  if (/Recovery|rope/i.test(t.rows.flat().join(" "))) throw new Error("a rope or a title shows");
});

await check("P24", "Rhythm: two tables, Climbing (Week, Day, Focus) and Fitness (Week, Day, Focus), one row per session, the week label on the first row of each week", async () => {
  const sub = (p, name) => p.locator("#app > h3", { hasText: name }).locator("xpath=following-sibling::div[1]/table");
  for (const [page, sc, pg] of cases) {
    const p = page();
    await show(p, "#schedule");
    await waitSchedule(p);
    const heads = await p.locator("#app > h2, #app > h3").allTextContents();
    if (JSON.stringify(heads) !== JSON.stringify(["Weekly routine", "Rhythm", "Climbing", "Fitness", "Side quests", "Cycle test"])) throw new Error(`headings: ${JSON.stringify(heads)}`);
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
  if (JSON.stringify(r.map((x) => x[0])) !== JSON.stringify(real.program.side_quests.map((q) => cat.side_quest_sets.find((x) => x.id === q.side_quest).title))) throw new Error("order");
  if (/reps|sets|×|\bx\b/.test(r.flat().join(" "))) throw new Error("a dose shows");
});

await check("P27", "Cycle: four rows, Every, Day, Note and Review, no column heads", async () => {
  for (const [page, sc, pg] of cases) {
    const p = page();
    await show(p, "#schedule");
    await waitSchedule(p);
    const t = await tableAfter(p, "Cycle test");
    if (t.head.length) throw new Error(`column heads: ${t.head}`);
    if (JSON.stringify(t.rows) !== JSON.stringify(expectSchedule(sc, pg).cycle)) throw new Error(`rows: ${JSON.stringify(t.rows)}`);
  }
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
  if (JSON.stringify(heads) !== JSON.stringify(["Weekly routine", "Rhythm", "Side quests", "Cycle test"])) throw new Error(`headings: ${JSON.stringify(heads)}`);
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
    fg: getComputedStyle(document.querySelector("#app > div.ex > p")).color,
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
