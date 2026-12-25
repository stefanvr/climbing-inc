// Drives T54, T56 and T57 (scenarios/track/today.md) and M24 (scenarios/track/measure.md) in Chromium against `vite preview` of the production
// build, the Auth emulator and the Firestore emulator (emulators:exec sets the hosts): the dock button opens the dialog on Today and on Measure,
// the page behind is inert, Close and Esc copy the seconds to the clipboard and show the line in the dock, a failed copy and a browser without a
// wake lock are handled, and nothing is written to the database. The timing rules are proved in stopwatch-data.check.mjs. The ?today= hook
// fixes the current date. The lead-in of the stopwatch is a real wait of five seconds (the page clock stays real).
import { spawn, spawnSync } from "node:child_process";
import { previewPort } from "../scripts/ports.mjs";
import { createRequire } from "node:module";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { signIn } from "./lib/signin.mjs";

const PORT = previewPort(4176);
const URL_ = `http://127.0.0.1:${PORT}/`;
const ROOT = new URL("../", import.meta.url).pathname;
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("stopwatch check refused: run it through npm test (it needs both emulators).");
  process.exit(1);
}

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { timeout: 8000 };
const LONG = { timeout: 15000 };
const DAY = "2026-12-17";
const MINUS = "\u22121 s";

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

// Every write of the web SDK goes through the Write channel: a request of the stopwatch flows to it would show here.
const writes = [];
const watch = (page) => page.on("request", (r) => { if (/Write\/channel/.test(r.url())) writes.push(r.url()); });
const pageErrors = [];
const session = async (name, email, init) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 740 } });
  context.setDefaultTimeout(8000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: `http://127.0.0.1:${PORT}` });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  watch(page);
  await page.goto(URL_);
  await signIn(page, name, email);
  await page.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
  const seeded = spawnSync("node", ["scripts/seed-plan.mjs", email], { cwd: ROOT, encoding: "utf8" });
  if (seeded.status !== 0) { console.log(`seed failed: ${seeded.stderr}`); process.exit(1); }
  return { context, page };
};
let loads = 0;
const open = async (page, hash, dated = true) => {
  await page.goto(`${URL_}?today=${DAY}&load=${++loads}#${hash}`);
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
  if (dated) await page.waitForFunction(() => ["ready", "none", "failed"].includes(document.querySelector(".daynav")?.dataset.log ?? ""), null, T);
};

const me = await session("Stopwatch Climber", "stopwatch@example.com");
const uid = (await adminAuth.getUserByEmail("stopwatch@example.com")).uid;
const everything = async () => {
  const out = {};
  for (const c of ["days", "measures", "sessions", "routes", "notes"]) out[c] = (await adminDb.collection(`climbers/${uid}/${c}`).get()).docs.map((d) => d.id + JSON.stringify(d.data())).sort();
  return out;
};
const dbBefore = await everything();
writes.length = 0;
const p = me.page;
const dock = (page) => page.locator(".dock");
const dlg = (page) => page.locator("dialog#sw");
const digits = (page) => dlg(page).locator(".sw-digits");
const secs = (page) => dlg(page).locator(".sw-secs");
const copied = (page) => page.locator("#sw-copied");
const clip = (page) => page.evaluate(() => navigator.clipboard.readText());
const waitDigits = (page, text) => page.waitForFunction((t) => document.querySelector("dialog#sw .sw-digits")?.textContent === t, text, LONG);
const readSecs = async (page) => Number((await secs(page).innerText()).replace(" s", ""));

for (const [id, hash, name] of [["T54", "today", "Today"], ["M24", "measure", "Measure"]]) {
  await check(id, `${name}: the dock holds the button Stopwatch, and it opens the modal dialog Stopwatch with the page behind inert`, async () => {
    await open(p, hash);
    await dock(p).waitFor(T);
    eq(await dock(p).getByRole("button", { name: "Stopwatch", exact: true }).count(), 1, "the button");
    eq(await p.evaluate(() => document.body.classList.contains("has-dock")), true, "body has-dock");
    eq(await dlg(p).isVisible(), false, "the dialog is closed at first");
    await dock(p).getByRole("button", { name: "Stopwatch", exact: true }).click();
    await dlg(p).waitFor(T);
    eq(await dlg(p).getByRole("heading", { name: "Stopwatch" }).count(), 1, "the heading");
    eq([await digits(p).innerText(), await secs(p).innerText()], ["0:00", "0 s"], "digits and seconds");
    eq(await dlg(p).locator(".sw-hint").innerText(), "Starts after 5 seconds. Close copies the seconds.", "hint");
    eq(await dlg(p).getByRole("button").allInnerTexts(), ["Start", "Close"], "buttons");
    eq(await dlg(p).evaluate((d) => d.matches(":modal")), true, "modal");
    const behind = await p.evaluate(() => { const b = document.querySelector(".daynav button"); b.focus(); return [document.activeElement === b, document.querySelector("nav.top a")?.matches(":focus")]; });
    eq(behind[0], false, "a button behind takes no focus");
    await dlg(p).getByRole("button", { name: "Close" }).click();
    await dlg(p).waitFor({ state: "hidden", ...T });
    eq(await copied(p).innerText(), "", "Close of an unused stopwatch shows and copies nothing");
  });
}

await check("T54", "the button Stopwatch shows on Today and Measure only", async () => {
  for (const hash of ["session", "training-log", "profile"]) {
    await open(p, hash, false);
    eq([hash, await p.getByRole("button", { name: "Stopwatch", exact: true }).count()], [hash, 0], "Stopwatch buttons");
    // Session and Training show the dock of helpers (H1); the other views show no dock.
    const helpers = hash === "profile" ? 0 : 1;
    eq([hash, await p.locator(".dock").evaluateAll((l) => l.filter((d) => !d.hidden && getComputedStyle(d).display !== "none").length)], [hash, helpers], "visible docks");
    eq([hash, await p.evaluate(() => document.body.classList.contains("has-dock"))], [hash, helpers === 1], "has-dock");
  }
});

await check("T56", "Today: Start, Stop and Close copy the seconds to the clipboard and the dock says Copied <n> s", async () => {
  await open(p, "today");
  await dock(p).getByRole("button", { name: "Stopwatch", exact: true }).click();
  await dlg(p).getByRole("button", { name: "Start", exact: true }).click();
  eq([await digits(p).innerText(), await secs(p).innerText(), await dlg(p).getByRole("button", { name: "Stop", exact: true }).isDisabled()], ["5", "Get ready", true], "the lead-in");
  await waitDigits(p, "0:01");
  await dlg(p).getByRole("button", { name: "Stop", exact: true }).click();
  const n = await readSecs(p);
  eq(n >= 1, true, `stopped at ${n} s`);
  eq(await dlg(p).getByRole("button").allInnerTexts(), ["Restart", MINUS, "Close"], "buttons after Stop");
  await dlg(p).getByRole("button", { name: "Close" }).click();
  await dlg(p).waitFor({ state: "hidden", ...T });
  await p.locator("#sw-copied", { hasText: `Copied ${n} s` }).waitFor(T);
  eq(await clip(p), String(n), "clipboard");
  eq(await p.locator(".daynav button:disabled").count(), 0, "the date bar is not locked");
  await p.getByRole("button", { name: "Next day" }).click();
  eq(await p.locator(".daynav .datetext").innerText(), "Fri 18 Dec 2026", "the date bar still steps");
  await p.waitForFunction(() => document.getElementById("sw-copied").textContent === "", null, { timeout: 12000 });
});

await check("M24", "Measure: Esc after Stop closes the dialog the same way as Close", async () => {
  await open(p, "measure");
  await dock(p).getByRole("button", { name: "Stopwatch", exact: true }).click();
  await dlg(p).getByRole("button", { name: "Start", exact: true }).click();
  await waitDigits(p, "0:01");
  await dlg(p).getByRole("button", { name: "Stop", exact: true }).click();
  await dlg(p).getByRole("button", { name: MINUS }).click();
  const n = await readSecs(p);
  await p.keyboard.press("Escape");
  await dlg(p).waitFor({ state: "hidden", ...T });
  await p.locator("#sw-copied", { hasText: `Copied ${n} s` }).waitFor(T);
  eq(await clip(p), String(n), "clipboard");
});

await check("T56", "Esc and Close without a stopped time (in the lead-in, or running) copy nothing and the dock stays empty", async () => {
  await open(p, "today");
  await p.evaluate(() => navigator.clipboard.writeText("keep"));
  await dock(p).getByRole("button", { name: "Stopwatch", exact: true }).click();
  await dlg(p).getByRole("button", { name: "Start", exact: true }).click();
  await p.keyboard.press("Escape");
  await dlg(p).waitFor({ state: "hidden", ...T });
  eq([await copied(p).innerText(), await clip(p)], ["", "keep"], "nothing copied in the lead-in");
  await dock(p).getByRole("button", { name: "Stopwatch", exact: true }).click();
  await dlg(p).getByRole("button", { name: "Start", exact: true }).click();
  await waitDigits(p, "0:00");
  await dlg(p).getByRole("button", { name: "Close" }).click();
  await dlg(p).waitFor({ state: "hidden", ...T });
  eq([await copied(p).innerText(), await clip(p)], ["", "keep"], "nothing copied while running");
});

await check("T57", "a failed copy shows <n> s (copy failed); a screen wake lock is requested while it runs and released after", async () => {
  const stubs = () => {
    window.__wake = { requests: 0, releases: 0 };
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: () => { window.__wake.requests++; return Promise.resolve({ release: () => { window.__wake.releases++; return Promise.resolve(); } }); } } });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("denied")), readText: () => Promise.resolve("") } });
    document.execCommand = () => false;
  };
  const b = await session("Stopwatch Failing", "stopwatch-fail@example.com", stubs);
  try {
    await open(b.page, "measure");
    await dock(b.page).getByRole("button", { name: "Stopwatch", exact: true }).click();
    await dlg(b.page).getByRole("button", { name: "Start", exact: true }).click();
    await waitDigits(b.page, "0:00");
    eq(await b.page.evaluate(() => window.__wake), { requests: 1, releases: 0 }, "wake lock requested");
    await dlg(b.page).getByRole("button", { name: "Stop", exact: true }).click();
    await b.page.waitForFunction(() => window.__wake.releases === 1, null, T);
    await dlg(b.page).getByRole("button", { name: "Close" }).click();
    await b.page.locator("#sw-copied", { hasText: "0 s (copy failed)" }).waitFor(T);
  } finally { await b.context.close(); }
});

await check("T57", "a browser without a wake lock runs the stopwatch without an error", async () => {
  const before = pageErrors.length;
  const c = await session("Stopwatch Plain", "stopwatch-plain@example.com", () => { Object.defineProperty(navigator, "wakeLock", { configurable: true, value: undefined }); });
  try {
    await open(c.page, "today");
    await dock(c.page).getByRole("button", { name: "Stopwatch", exact: true }).click();
    await dlg(c.page).getByRole("button", { name: "Start", exact: true }).click();
    await sleep(600);
    await dlg(c.page).getByRole("button", { name: "Close" }).click();
    await dlg(c.page).waitFor({ state: "hidden", ...T });
    eq(pageErrors.slice(before), [], "page errors");
  } finally { await c.context.close(); }
});

await check("T60", "a dock hide drops the pending Copied line: after a return to Today within 6 s the line is empty", async () => {
  await open(p, "today");
  await dock(p).getByRole("button", { name: "Stopwatch", exact: true }).click();
  await dlg(p).getByRole("button", { name: "Start", exact: true }).click();
  await waitDigits(p, "0:01");
  await dlg(p).getByRole("button", { name: "Stop", exact: true }).click();
  const n = await readSecs(p);
  await dlg(p).getByRole("button", { name: "Close" }).click();
  await p.locator("#sw-copied", { hasText: `Copied ${n} s` }).waitFor(T);
  await p.evaluate(() => { location.hash = "#profile"; });
  await p.waitForFunction(() => !document.body.classList.contains("has-dock"), null, T);
  await p.evaluate(() => { location.hash = "#today"; });
  await p.waitForFunction(() => document.body.classList.contains("has-dock"), null, T);
  eq(await copied(p).innerText(), "", "the line after the return to Today");
});

await check("T61", "the wake lock is requested again when the tab shows again while the stopwatch runs, and not after Stop", async () => {
  const stubs = () => {
    window.__wake = { requests: 0, releases: 0 };
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: () => { window.__wake.requests++; return Promise.resolve({ release: () => { window.__wake.releases++; return Promise.resolve(); } }); } } });
    window.__setVisibility = (state) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
      document.dispatchEvent(new Event("visibilitychange"));
    };
  };
  const b = await session("Stopwatch Visibility", "stopwatch-visibility@example.com", stubs);
  try {
    await open(b.page, "today");
    await dock(b.page).getByRole("button", { name: "Stopwatch", exact: true }).click();
    await dlg(b.page).getByRole("button", { name: "Start", exact: true }).click();
    await waitDigits(b.page, "0:00");
    eq(await b.page.evaluate(() => window.__wake.requests), 1, "requests after Start");
    await b.page.evaluate(() => window.__setVisibility("hidden"));
    eq(await b.page.evaluate(() => window.__wake.requests), 1, "requests while the tab is hidden");
    await b.page.evaluate(() => window.__setVisibility("visible"));
    await b.page.waitForFunction(() => window.__wake.requests === 2, null, T);
    await dlg(b.page).getByRole("button", { name: "Stop", exact: true }).click();
    await b.page.waitForFunction(() => window.__wake.releases >= 1, null, T);
    await b.page.evaluate(() => { window.__setVisibility("hidden"); window.__setVisibility("visible"); });
    await sleep(300);
    eq(await b.page.evaluate(() => window.__wake.requests), 2, "requests after Stop and a new show");
  } finally { await b.context.close(); }
});

await check("T57", "the stopwatch writes nothing to the database", async () => {
  eq(writes, [], "requests of the Write channel");
  eq(await everything(), dbBefore, "the records of the climber");
});

await me.context.close();
await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
