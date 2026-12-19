// Drives P1 to P7 (scenarios/plan.md) and V5, V6 for Strategy in Chromium against `vite preview`
// of the production build, the Auth emulator and the Firestore emulator (emulators:exec sets the hosts).
// The seed script writes the real record (P6); a fixture record covers a quarter with two goals (P2 to P4).
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
const { chromium } = createRequire(import.meta.url)("playwright");

const URL_ = "http://127.0.0.1:4175/";
const ROOT = new URL("../", import.meta.url).pathname;
const SHOTS = new URL("../../agent-work/runs/", import.meta.url).pathname;
const real = JSON.parse(readFileSync(new URL("../../data/plan/plan.json", import.meta.url), "utf8"));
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
const browser = await chromium.launch();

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

const s = real.strategy;
const waitStrategy = (p) => p.locator("#app h2").first().waitFor(T);

await check("P1", "Plan shows Strategy, Schedule, Program and Planning; Strategy is first and current; #plan opens Strategy", async () => {
  const p = realUser.page;
  await show(p, "#plan");
  await p.getByRole("heading", { name: "Strategy", level: 1 }).waitFor(T);
  const nav = p.getByRole("navigation");
  const links = await nav.locator(".row.sub a").allInnerTexts();
  if (JSON.stringify(links) !== JSON.stringify(["Strategy", "Schedule", "Program", "Planning"])) throw new Error(`second row: ${links}`);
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

await check("P7", "Schedule, Program and Planning keep the placeholder", async () => {
  const p = realUser.page;
  for (const [hash, label] of [["#schedule", "Schedule"], ["#program", "Program"], ["#planning", "Planning"]]) {
    await show(p, hash);
    await p.getByText(`${label} comes in a later version.`, { exact: true }).waitFor(T);
  }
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
