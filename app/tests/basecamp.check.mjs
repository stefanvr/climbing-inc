// Drives B1-B12, B23 and B24 (scenarios/basecamp.md) and V5, V6 for Profile and Setup in Chromium against `vite preview`
// of the production build, the Auth emulator and the Firestore emulator (emulators:exec sets the hosts).
// A signed-in account without a record shows B8. The seed script then writes the real record (B12).
// The fixture record (tests/fixtures/basecamp/record.json, written by the Admin SDK) holds the generic items that the scenarios name (P1);
// the real record passes the structure checks only.
// The date is set with ?today=YYYY-MM-DD (the test hook of the age, B2).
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
const real = JSON.parse(readFileSync(new URL("../../data/maintained/basecamp.json", import.meta.url), "utf8"));
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("basecamp check refused: run it through npm test (it needs both emulators).");
  process.exit(1);
}

// The fixture: health items for B3-B6 (the start months differ, so the order is clear) and locations for B9-B11.
const fixture = JSON.parse(readFileSync(new URL("./fixtures/basecamp/record.json", import.meta.url), "utf8"));
fixture.profile.health.push(
  { id: "health-c", name: "Health item C", start: "2026-02", end: "2026-02", treatment: "Treatment C.", current_state: "State C.", next_step: "Step C." },
  { id: "health-d", name: "Health item D", start: "2026-11", treatment: "Treatment D.", current_state: "State D.", next_step: "Step D." },
);
fixture.setup.locations.push({ id: "location-c", name: "Location C", activities: ["climbing"], gym: "nl-gym-b-city-b" });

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
const show = async (page, hash, today = "2026-12-15") => {
  await page.goto(`${URL_}?today=${today}${hash}`);
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
};
const text = (page) => page.locator("#app").innerText();
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

// ---- account without a record (B8)
const none = await session("No Record", "norecord@example.com");
// ---- account with the real record, written by the seed script (B12)
const realUser = await session("Real Climber", "real@example.com");
const seeded = spawnSync("node", ["scripts/seed-basecamp.mjs", "real@example.com"], { cwd: ROOT, encoding: "utf8" });
if (seeded.status !== 0) { console.log(`seed failed: ${seeded.stderr}`); process.exit(1); }
// ---- account with the fixture record
const fix = await session("Health item Climber", "fixture@example.com");
await adminDb.doc(`climbers/${(await adminAuth.getUserByEmail("fixture@example.com")).uid}`).set(fixture);

// ---- account with a record without health items (B3)
const nohealth = await session("No Health", "nohealth@example.com");
await adminDb.doc(`climbers/${(await adminAuth.getUserByEmail("nohealth@example.com")).uid}`).set({ profile: { birth_date: fixture.profile.birth_date }, setup: fixture.setup });

await check("B1", "Basecamp shows Profile and Setup in the second row; Profile is first; the current view is marked", async () => {
  const p = realUser.page;
  await show(p, "#profile");
  const nav = p.getByRole("navigation");
  const links = await nav.locator(".row.sub a").allInnerTexts();
  if (JSON.stringify(links) !== JSON.stringify(["Profile", "Setup"])) throw new Error(`second row: ${links}`);
  if (await nav.locator('a[aria-current="page"]').innerText() !== "Profile") throw new Error("Profile not current");
  await nav.getByRole("link", { name: "Setup" }).click();
  await p.getByRole("heading", { name: "Setup", level: 1 }).waitFor(T);
  if (await nav.locator('a[aria-current="page"]').innerText() !== "Setup") throw new Error("Setup not current");
});

await check("B2", "Profile shows the age in whole years on the current date (fixture birth date 1990-06-15)", async () => {
  const p = fix.page;
  await show(p, "#profile", "2026-12-15");
  await p.locator("dl.facts").getByText("36", { exact: true }).waitFor(T);
  await show(p, "#profile", "2026-06-14");
  await p.locator("dl.facts").getByText("35", { exact: true }).waitFor(T);
  await show(p, "#profile", "2026-06-15");
  await p.locator("dl.facts").getByText("36", { exact: true }).waitFor(T);
  if (!(await p.locator("dl.facts dt").innerText()).includes("Age")) throw new Error("no label Age");
});

await check("B3", "the health timeline lists the items newest first, each with its header and three lines", async () => {
  const p = fix.page;
  await show(p, "#profile");
  const items = p.locator("ol.timeline > li");
  await items.first().waitFor(T);
  const heads = await items.locator(".event").allInnerTexts();
  const want = ["Since Nov 2026 · active · Health item D", "Apr – Sep 2026 · Health item B", "Feb 2026 · Health item C", "Nov 2025 – Feb 2026 · Health item A"];
  if (JSON.stringify(heads) !== JSON.stringify(want)) throw new Error(`headers: ${JSON.stringify(heads)}`);
  const first = await items.nth(1).innerText();
  for (const l of ["Treatment: Treatment B.", "Current state: State B.", "Next step: Step B."]) if (!first.includes(l)) throw new Error(`missing "${l}" in "${first}"`);
  const labelColor = await items.nth(1).locator(".label").first().evaluate((e) => getComputedStyle(e).color);
  const bodyColor = await items.nth(1).locator(".event").evaluate((e) => getComputedStyle(e).color);
  if (labelColor === bodyColor) throw new Error("labels are not muted");
});

await check("B3", "the real record: the timeline lists each health item of the record, newest first by start month, with its three lines", async () => {
  const p = realUser.page;
  await show(p, "#profile");
  const want = [...real.profile.health].sort((x, y) => y.start.localeCompare(x.start));
  const items = p.locator("ol.timeline > li");
  await items.first().waitFor(T);
  if (await items.count() !== want.length) throw new Error(`${await items.count()} items, want ${want.length}`);
  for (const [i, h] of want.entries()) {
    const t = await items.nth(i).innerText();
    for (const s of [h.name, `Treatment: ${h.treatment}`, `Current state: ${h.current_state}`, `Next step: ${h.next_step}`]) {
      if (!t.includes(s)) throw new Error(`item ${i}: missing "${s}"`);
    }
  }
});

await check("B3", 'the timeline sits under the heading "Health", styled as the Fitness section headings (C13); without health items neither shows', async () => {
  const p = fix.page;
  await show(p, "#profile");
  await p.locator("ol.timeline").waitFor(T);
  const heads = await p.locator("#app > h2").allTextContents();
  if (JSON.stringify(heads) !== JSON.stringify(["User", "Details", "Health"])) throw new Error(`headings: ${JSON.stringify(heads)}`);
  const st = await p.evaluate(() => {
    const h = [...document.querySelectorAll("#app > h2")].find((e) => e.textContent === "Health"), t = document.querySelector("ol.timeline").parentElement;
    const m = document.createElement("div"); m.style.color = "var(--muted)"; document.body.append(m); const muted = getComputedStyle(m).color; m.remove();
    const c = getComputedStyle(h);
    return { fs: c.fontSize, tt: c.textTransform, color: c.color, muted, bt: c.borderTopWidth, above: h.getBoundingClientRect().bottom <= t.getBoundingClientRect().top, next: h.nextElementSibling === t };
  });
  if (st.fs !== "16px" || st.tt !== "uppercase" || st.color !== st.muted || st.bt !== "0px") throw new Error(JSON.stringify(st));
  if (!st.above || !st.next) throw new Error(`heading not directly above the card of the timeline: ${JSON.stringify(st)}`);
  if (!(await p.locator("#app > h2 + div.ex > ol.timeline").count())) throw new Error("the timeline is not inside a card");
  const q = nohealth.page;
  await show(q, "#profile");
  await q.locator("dl.facts").waitFor(T);
  if (await q.locator("ol.timeline").count() || JSON.stringify(await q.locator("#app > h2").allTextContents()) !== JSON.stringify(["User", "Details"])) throw new Error("heading Health or timeline shows without health items");
});

await check("B4", 'a period in one year reads "Apr – Sep 2026"; one across years reads "Nov 2025 – Feb 2026"', async () => {
  const p = fix.page;
  await show(p, "#profile");
  const heads = await p.locator("ol.timeline .event").allInnerTexts();
  if (!heads.includes("Apr – Sep 2026 · Health item B")) throw new Error(JSON.stringify(heads));
  if (!heads.includes("Nov 2025 – Feb 2026 · Health item A")) throw new Error(JSON.stringify(heads));
});

await check("B5", 'a period in one month reads "Feb 2026"', async () => {
  const p = fix.page;
  await show(p, "#profile");
  const heads = await p.locator("ol.timeline .event").allInnerTexts();
  if (!heads.includes("Feb 2026 · Health item C")) throw new Error(JSON.stringify(heads));
});

await check("B6", "a period without an end shows as active", async () => {
  const p = fix.page;
  await show(p, "#profile");
  const heads = await p.locator("ol.timeline .event").allInnerTexts();
  if (!heads.includes("Since Nov 2026 · active · Health item D")) throw new Error(JSON.stringify(heads));
});

await check("B7", "the account block shows first on Profile, above the age and the health list", async () => {
  const p = realUser.page;
  await show(p, "#profile");
  await p.getByText("Signed in as Real Climber", { exact: true }).waitFor(T);
  await p.getByRole("button", { name: "Sign out" }).waitFor(T);
  const y = await p.evaluate(() => ({
    list: document.querySelector("ol.timeline").getBoundingClientRect().top,
    age: document.querySelector("dl.facts").getBoundingClientRect().top,
    acct: document.querySelector(".profile").getBoundingClientRect().bottom,
  }));
  if (y.acct > y.list || y.acct > y.age) throw new Error(`account block below the profile: ${JSON.stringify(y)}`);
});

await check("B23", "Profile: the account block is the first item and a card; the age and the health timeline each sit in a card", async () => {
  const p = fix.page;
  await show(p, "#profile");
  await p.locator("ol.timeline").waitFor(T);
  const first = await p.evaluate(() => {
    const kids = [...document.querySelector("#app").children].filter((e) => !e.classList.contains("view-title") && e.tagName !== "H2");
    const a = kids[0];
    const c = getComputedStyle(a);
    return { cls: a.className, text: a.innerText, radius: c.borderRadius, border: c.borderTopWidth, shadow: c.boxShadow };
  });
  if (!/\bprofile\b/.test(first.cls) || !/\bex\b/.test(first.cls)) throw new Error(`first item: ${JSON.stringify(first)}`);
  if (!first.text.includes("Signed in as Health item Climber") || !first.text.includes("Sign out")) throw new Error(`first item text: ${first.text}`);
  if (first.radius !== "18px" || first.border !== "0px" || !first.shadow.includes("0px 6px 20px")) throw new Error(`not a card: ${JSON.stringify(first)}`);
  for (const [sel, what] of [["dl.facts", "age"], ["ol.timeline", "health timeline"]]) {
    const host = await p.locator(sel).evaluate((e) => { const h = e.parentElement; const c = getComputedStyle(h); return { parent: h.parentElement.id, cls: h.className, radius: c.borderRadius, shadow: c.boxShadow }; });
    if (host.parent !== "app" || !/\bex\b/.test(host.cls) || host.radius !== "18px" || !host.shadow.includes("0px 6px 20px")) throw new Error(`${what} is not in a card: ${JSON.stringify(host)}`);
  }
  const order = await p.evaluate(() => ["div.profile", "dl.facts", "ol.timeline"].map((s) => document.querySelector(s).getBoundingClientRect().top));
  if (!(order[0] < order[1] && order[1] < order[2])) throw new Error(`order: ${order}`);
  // Each card has an h2 directly above it: User, Details, Health.
  const heads = await p.evaluate(() => [...document.querySelector("#app").children].filter((e) => !e.classList.contains("view-title")).map((e) => e.tagName === "H2" ? "h2:" + e.textContent : e.classList.contains("ex") ? "card" : e.tagName));
  if (heads.join(",") !== "h2:User,card,h2:Details,card,h2:Health,card") throw new Error(`headings: ${heads}`);
});

await check("B8", 'a signed-in user without a record sees "No Basecamp data yet." on Profile and on Setup', async () => {
  const p = none.page;
  for (const h of ["#profile", "#setup"]) {
    await show(p, h);
    await p.getByText("No Basecamp data yet.", { exact: true }).waitFor(T);
    if (await p.locator("dl.facts, ol.timeline, ul.setup").count()) throw new Error(`${h}: record parts show`);
  }
  await show(p, "#profile");
  await p.getByText("Signed in as No Record").waitFor(T);
});

await check("B9", "Setup lists each location: bold name, Activities, Equipment over a bullet list, Walls; labels muted", async () => {
  const p = fix.page;
  await show(p, "#setup");
  const lis = p.locator("ul.setup > li");
  await lis.first().waitFor(T);
  if (await lis.count() !== fixture.setup.locations.length) throw new Error(`${await lis.count()} locations`);
  const first = lis.first();
  if (await first.locator("b").innerText() !== "Location A") throw new Error("name");
  const t = await first.innerText();
  if (!t.includes("Activities: Climbing, Fitness")) throw new Error(`activities: ${t}`);
  if (/Walls/.test(t)) throw new Error(`walls show for a location without walls: ${t}`);
  const eq = await first.locator("ul.equipment > li").allInnerTexts();
  if (JSON.stringify(eq) !== JSON.stringify(["Equipment 1", "Equipment 2"])) throw new Error(`equipment: ${eq}`);
  const y = await first.evaluate((e) => ({
    label: [...e.querySelectorAll(".label")].find((l) => l.textContent.startsWith("Equipment")).getBoundingClientRect().bottom,
    list: e.querySelector("ul.equipment").getBoundingClientRect().top,
    style: getComputedStyle(e.querySelector("ul.equipment")).listStyleType,
    labelColor: getComputedStyle(e.querySelector(".label")).color, nameColor: getComputedStyle(e.querySelector("b")).color,
  }));
  if (y.list < y.label - 1) throw new Error(`list above the label: ${JSON.stringify(y)}`);
  if (y.style !== "disc") throw new Error(`bullets: ${y.style}`);
  if (y.labelColor === y.nameColor) throw new Error("labels are not muted");
  // The location "Location B" holds walls: it proves the Walls line.
  const kit = p.locator("ul.setup > li", { hasText: "Location B" });
  await kit.waitFor(T);
  if (!(await kit.innerText()).includes("Walls: Wall 1")) throw new Error("fixture walls");
  const wl = await kit.evaluate((e) => {
    const l = [...e.querySelectorAll(".label")].find((x) => x.textContent.startsWith("Walls"));
    return l ? getComputedStyle(l).color : null;
  });
  if (!wl || wl === (await kit.evaluate((e) => getComputedStyle(e.querySelector("b")).color))) throw new Error(`walls label not muted: ${wl}`);
});

await check("B10", "a location without equipment or walls shows neither label", async () => {
  const p = fix.page;
  await show(p, "#setup");
  const bare = p.locator("ul.setup > li", { hasText: "Location C" });
  await bare.waitFor(T);
  const t = await bare.innerText();
  if (/Equipment|Walls/.test(t)) throw new Error(`labels show: ${t}`);
  if (await bare.locator("ul.equipment").count()) throw new Error("empty list shows");
  if (!t.includes("Activities: Climbing")) throw new Error(`activities: ${t}`);
  const kit = await p.locator("ul.setup > li", { hasText: "Location B" }).innerText();
  if (!kit.includes("Equipment") || !kit.includes("Walls: Wall 1")) throw new Error(`kit: ${kit}`);
});

await check("B11", "the base location carries a mark, and no other location does", async () => {
  const p = fix.page;
  await show(p, "#setup");
  const marks = p.locator("ul.setup .mark");
  await marks.first().waitFor(T);
  if (await marks.count() !== 1) throw new Error(`${await marks.count()} marks`);
  if (await marks.innerText() !== "Base location") throw new Error("mark text");
  if (!(await p.locator("ul.setup > li", { hasText: "Location A" }).locator(".mark").count())) throw new Error("mark is not on the base location");
  const rp = realUser.page;
  await show(rp, "#setup");
  const base = real.setup.locations.findIndex((l) => l.id === real.setup.base_location_id);
  if (!(await rp.locator("ul.setup > li").nth(base).locator(".mark").count())) throw new Error("the real record: mark is not on the base location");
});

await check("B24", 'Setup shows one header "Locations" above the list of locations; no header per location', async () => {
  const p = fix.page;
  await show(p, "#setup");
  await p.locator("ul.setup").waitFor(T);
  const heads = await p.locator("#app > h2").allTextContents();
  if (JSON.stringify(heads) !== JSON.stringify(["Locations"])) throw new Error(`headings: ${JSON.stringify(heads)}`);
  if (!(await p.locator("#app > h2 + div.ex > ul.setup").count())) throw new Error("the header is not directly above one card that holds the list");
  if (await p.locator("div.ex").count() !== 1) throw new Error("not one card on Setup");
  if (await p.locator("ul.setup h1, ul.setup h2, ul.setup h3, ul.setup h4").count()) throw new Error("a heading inside a location");
  const st = await p.locator("#app > h2").evaluate((h) => { const c = getComputedStyle(h); return { fs: c.fontSize, tt: c.textTransform }; });
  if (st.fs !== "16px" || st.tt !== "uppercase") throw new Error(`style: ${JSON.stringify(st)}`);
  const n = none.page;
  await show(n, "#setup");
  await n.getByText("No Basecamp data yet.", { exact: true }).waitFor(T);
  if (await n.locator("#app > h2").count()) throw new Error("the header shows without a record");
});

await check("B12", "the views show the seeded record read-only: no control that changes it", async () => {
  const p = realUser.page;
  await show(p, "#setup");
  await p.locator("ul.setup > li").first().waitFor(T);
  for (const l of real.setup.locations) if (!(await text(p)).includes(l.name)) throw new Error(`no ${l.name}`);
  if (await p.locator("#app button, #app input, #app textarea, #app select, #app [contenteditable]").count()) throw new Error("a control on Setup");
  await show(p, "#profile");
  await p.locator("ol.timeline").waitFor(T);
  if (await p.locator("#app input, #app textarea, #app select, #app [contenteditable]").count()) throw new Error("a field on Profile");
  const buttons = await p.locator("#app button").allInnerTexts();
  if (JSON.stringify(buttons) !== JSON.stringify(["Sign out"])) throw new Error(`buttons: ${buttons}`);
});

await check("V5", "Profile and Setup have no horizontal scroll at 375 px", async () => {
  const p = realUser.page;
  await p.setViewportSize({ width: 375, height: 740 });
  for (const h of ["#profile", "#setup"]) {
    await show(p, h);
    await p.locator("ol.timeline, ul.setup").first().waitFor(T);
    const o = await overflow(p);
    if (o > 0) throw new Error(`${h} overflows by ${o}px`);
  }
  mkdirSync(SHOTS, { recursive: true });
  await show(p, "#profile");
  await p.locator("ol.timeline").waitFor(T);
  await p.screenshot({ path: SHOTS + "basecamp-profile.png", fullPage: true });
  await show(p, "#setup");
  await p.locator("ul.setup").waitFor(T);
  await p.screenshot({ path: SHOTS + "basecamp-setup.png", fullPage: true });
  await p.setViewportSize({ width: 1280, height: 800 });
});

await check("V6", "with a dark system, Profile and Setup use the dark tokens", async () => {
  const c = await browser.newContext({ colorScheme: "dark" });
  const p = await c.newPage();
  c.setDefaultTimeout(8000);
  await p.goto(URL_);
  await signIn(p, "Dark Climber", "dark@example.com");
  await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
  await adminDb.doc(`climbers/${(await adminAuth.getUserByEmail("dark@example.com")).uid}`).set(real);
  for (const h of ["#profile", "#setup"]) {
    await show(p, h);
    await p.locator("ol.timeline, ul.setup").first().waitFor(T);
    const r = await p.evaluate(() => ({
      bg: getComputedStyle(document.body).backgroundColor,
      muted: getComputedStyle(document.querySelector(".label")).color,
      fg: getComputedStyle(document.querySelector("ol.timeline .event, ul.setup b")).color,
    }));
    if (r.bg !== "rgb(26, 26, 26)" || r.muted !== "rgb(141, 148, 162)" || r.fg !== "rgb(245, 247, 250)") throw new Error(`${h}: ${JSON.stringify(r)}`);
  }
  await c.close();
});

for (const s of [none, realUser, fix]) await s.context.close();
await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
