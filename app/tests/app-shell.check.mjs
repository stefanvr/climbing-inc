// Drives A1-A16 (scenarios/app-shell.md) in Chromium against `vite preview` of the production build and the Auth emulator.
import { spawn } from "node:child_process";
import { previewPort } from "../scripts/ports.mjs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";

const PORT = previewPort(4173);
const URL_ = `http://127.0.0.1:${PORT}/`;
const AUTH_PORT = process.env.FIREBASE_AUTH_EMULATOR_HOST.split(":")[1]; // the check port of firebase.test.json
const AUTH_HANDLER = new RegExp(`${process.env.FIREBASE_AUTH_EMULATOR_HOST.replace(/\./g, "\\.")}/emulator/auth/handler`);
let failed = 0;
const ok = (id, msg) => console.log(`PASS ${id} ${msg}`);
const bad = (id, msg, e) => { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); };
const check = async (id, msg, fn) => { try { await fn(); ok(id, msg); } catch (e) { bad(id, msg, e); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const preview = spawn("npx", ["vite", "preview", "--bypass-lock", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
const stop = () => preview.kill();
process.on("exit", stop);
for (let i = 0; i < 50; i++) {
  try { if ((await fetch(URL_)).ok) break; } catch {}
  await sleep(200);
}

const browser = await launchOffline(chromium);
const T = { timeout: 8000 };
const APP_NAME = "climbing-inc";
const GROUPS = ["Basecamp", "Plan", "Track", "Analyse", "Catalog"];
// The request that the return from Google makes to the Auth backend (getRedirectResult).
const IDP = (u) => /accounts:signInWithIdp/.test(u.pathname);
const HANDLER = (u) => u.port === AUTH_PORT && /\/emulator\/auth\/handler/.test(u.pathname);

const signInBtn = (p) => p.getByRole("button", { name: "Sign in with Google" });
const signOutBtn = (p) => p.getByRole("button", { name: "Sign out" });
const menuLinks = (p) => p.getByRole("navigation").getByRole("link");

// The alert is a persistent live region: it is in the page when empty. Its text is what the user hears.
const alertText = async (p) => {
  const a = p.locator('[role="alert"]');
  return (await a.count()) ? (await a.first().innerText()).trim() : "";
};
const expectMenu = async (p) => {
  const main = await p.getByRole("navigation").locator(".row.main a").allInnerTexts();
  if (JSON.stringify(main) !== JSON.stringify(GROUPS)) throw new Error(`groups: ${main}`);
};
const activeInfo = (p) => p.evaluate(() => ({ tag: document.activeElement?.tagName, role: document.activeElement?.getAttribute("role"), text: document.activeElement?.textContent?.trim() }));

const expectNoMarks = async (p) => {
  const nav = p.getByRole("navigation");
  if (await nav.locator(".row.main a.in-group").count()) throw new Error("a group is marked on the start page");
  if (await nav.locator('a[aria-current="page"]').count()) throw new Error("a view is marked on the start page");
  if (await nav.locator(".row.sub a").count()) throw new Error("a sub-row shows on the start page");
};

const expectSignedOut = async (p) => {
  await signInBtn(p).waitFor(T);
  await expectMenu(p);
  if (await signOutBtn(p).count()) throw new Error('"Sign out" visible in signed-out state');
  if (await p.getByText(/Signed in as/).count()) throw new Error('"Signed in as" visible in signed-out state');
};

const openProfile = (p) => p.evaluate(() => { location.hash = "#profile"; }); // signed in with no hash opens Today (A10), so a check of Profile opens it
const signIn = async (p, name = "Test Climber", email = "test@example.com") => {
  await signInBtn(p).click();
  await p.waitForURL(AUTH_HANDLER, T);
  await p.getByText("Add new account").click();
  await p.getByRole("button", { name: /auto-generate/i }).click().catch(() => {});
  await p.locator("#display-name-input").fill(name);
  await p.locator("#email-input").fill(email);
  await p.getByRole("button", { name: /sign in with/i }).click();
  await p.waitForURL(URL_ + "**", T);
};

const fresh = async (opts = {}) => {
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  return { context, page };
};

// ---- signed-out screens (fresh context each)
// An init script records what the page shows at each change, so a short state is not missed.
const recordStates = () => {
  window.__seen = { loading: false, spinnerAnim: null, loadingWithMenu: false, loadingWithButton: false, snaps: [] };
  new MutationObserver(() => {
    const ob = [...document.querySelectorAll("button")].find((b) => b.textContent === "Opening Google…");
    if (ob && ob.disabled) window.__mark?.("opening");
    const st = document.querySelector('[role="status"]');
    if (st && st.isConnected) window.__seen.snaps.push(st.textContent);
    const t = document.body?.innerText ?? "";
    if (!t.includes("Signing in…")) return;
    const s = window.__seen;
    s.loading = true;
    const sp = document.querySelector(".spinner");
    if (sp && s.spinnerAnim === null) s.spinnerAnim = getComputedStyle(sp).animationName;
    if (document.querySelector("nav a")) s.loadingWithMenu = true;
    if (document.querySelector("button")) s.loadingWithButton = true;
  }).observe(document, { subtree: true, childList: true, characterData: true });
};

await check("A1", 'while the auth state is unknown the page shows "Signing in…" with a spinner, no menu and no sign-in button', async () => {
  const { context, page } = await fresh();
  await context.addInitScript(recordStates);
  await page.goto(URL_);
  await expectSignedOut(page);
  const seen = await page.evaluate(() => window.__seen);
  if (!seen.loading) throw new Error('"Signing in…" was never shown');
  if (seen.spinnerAnim === null) throw new Error("no spinner");
  if (seen.loadingWithMenu) throw new Error("menu visible while loading");
  if (seen.loadingWithButton) throw new Error("button visible while loading");
  if (await page.getByText("Signing in…").count()) throw new Error('"Signing in…" still visible after load');
  const i = seen.snaps.indexOf("Signing in…");
  if (i < 1 || seen.snaps[i - 1] !== "") throw new Error(`"Signing in…" did not reach the status region after it was in place: ${JSON.stringify(seen.snaps.slice(0, 4))}`);
  await context.close();
});

await check("A2", "signed-out page shows the app name, one line, the sign-in button and the five groups unmarked with no sub-row", async () => {
  const { context, page } = await fresh();
  await page.goto(URL_);
  await expectSignedOut(page);
  await page.getByRole("heading", { name: APP_NAME, level: 1 }).waitFor(T);
  if (await page.getByText(/Sign in to see/).count()) throw new Error('"Sign in to see" on the start page');
  const line = await page.locator("p.tagline").innerText();
  if (line.trim().length < 20) throw new Error(`description line missing: "${line}"`);
  if (await alertText(page)) throw new Error("alert has text");
  await expectNoMarks(page);
  if (await page.getByText("You are signed out.").count()) throw new Error("sign-out line visible on first load");
  await context.close();
});

await check("A3", 'after a tap the button is disabled and reads "Opening Google…"', async () => {
  const { context, page } = await fresh();
  let opening = false;
  await context.exposeFunction("__mark", (k) => { if (k === "opening") opening = true; });
  await context.addInitScript(recordStates);
  await page.goto(URL_);
  await signInBtn(page).click();
  await page.waitForURL(AUTH_HANDLER, T);
  if (!opening) throw new Error("no disabled \"Opening Google…\" button was shown");
  await context.close();
});

// Sign in through the emulator widget while the backend call of the return fails; the alert shows on return.
const failCase = async (handler, message, code) => {
  const { context, page } = await fresh();
  await context.route(IDP, handler);
  await page.goto(URL_);
  await signIn(page);
  const alert = page.getByRole("alert");
  await alert.waitFor(T);
  const text = await alert.innerText();
  if (!text.includes(message)) throw new Error(`alert says "${text}"`);
  if (!text.includes(code)) throw new Error(`alert lacks code ${code}: "${text}"`);
  if (await alert.locator("small").count() !== 1) throw new Error("code not in small text");
  const btn = signInBtn(page);
  await btn.waitFor(T);
  if (await btn.isDisabled()) throw new Error("button stays disabled");
  const f = await activeInfo(page);
  if (f.role !== "alert") throw new Error(`focus is on ${f.tag}, not the alert`);
  const above = await page.evaluate(() => {
    const a = document.querySelector('[role="alert"]'), b = document.querySelector("button");
    return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  if (!above) throw new Error("alert is not above the button");
  await context.close();
};
const idpError = (message) => (route) =>
  route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: { code: 400, message } }) });

await check("A4", "no network: network message and code", () =>
  failCase((route) => route.abort("connectionrefused"), "No internet connection. Check it and try again.", "auth/network-request-failed"));

// The emulator cannot produce a browser that blocks storage, so A5 and the codes of A7 check the code mapping
// that the alert uses (the alert itself is checked by A4 and A6).
const { describeSignInError } = await import("../src/signin-error.ts");

await check("A5", "storage blocked: every storage code maps to the storage message, with its code", async () => {
  const msg = "This browser blocks the storage that sign-in needs. Allow cookies for this site, or use another browser.";
  for (const code of ["auth/web-storage-unsupported", "auth/operation-not-supported-in-this-environment", "auth/missing-initial-state"]) {
    const r = describeSignInError({ code });
    if (r?.message !== msg || r.code !== code) throw new Error(`${code} maps to ${JSON.stringify(r)}`);
  }
});

await check("A6", "other error: generic message and code", () =>
  failCase(idpError("OPERATION_NOT_ALLOWED"), "Sign-in did not work. Try again later.", "auth/operation-not-allowed"));

await check("A7", "user cancelled: no alert, the signed-out page", async () => {
  const { context, page } = await fresh();
  await context.route(IDP, idpError("USER_CANCELLED"));
  await page.goto(URL_);
  await signIn(page);
  await sleep(1500);
  await expectSignedOut(page);
  if (await alertText(page)) throw new Error("alert has text after a cancel");
  if (await signInBtn(page).isDisabled()) throw new Error("button stays disabled");
  for (const code of ["auth/user-cancelled", "auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/redirect-cancelled-by-user"]) {
    if (describeSignInError({ code }) !== null) throw new Error(`${code} is not a cancel`);
  }
  await context.close();
});

// A39: the emulator cannot end a redirect with an empty result by itself. The check starts the sign-in in a tab (the
// press sets the marker), leaves the Google page with a plain load of the app (as Back does), and so gets the empty result.
// Cookies that block the result are not built; the code mapping is checked directly.
await check("A39", "an empty redirect result after a started sign-in shows the alert; a later reload shows none", async () => {
  const { describeEmptyResult, MSG_EMPTY } = await import("../src/signin-error.ts");
  const msg = "Sign-in did not finish. Try again, or allow cookies for this site.";
  if (MSG_EMPTY !== msg) throw new Error(`MSG_EMPTY is "${MSG_EMPTY}"`);
  const r = describeEmptyResult(true, false);
  if (r?.message !== msg || r.code !== null) throw new Error(`started and signed out maps to ${JSON.stringify(r)}`);
  if (describeEmptyResult(false, false) !== null) throw new Error("no started sign-in still gives a problem");
  if (describeEmptyResult(true, true) !== null) throw new Error("a signed-in user gets a problem");
  const { context, page } = await fresh();
  await page.goto(URL_);
  await signInBtn(page).click();
  await page.waitForURL(AUTH_HANDLER, T);
  await page.goto(URL_);
  const alert = page.getByRole("alert");
  await alert.getByText(msg).waitFor(T);
  if ((await alert.innerText()).trim() !== msg) throw new Error(`alert says "${await alert.innerText()}"`);
  if (await alert.locator("small").count()) throw new Error("the alert holds a code");
  const btn = signInBtn(page);
  if (await btn.isDisabled()) throw new Error("button is disabled");
  const f = await activeInfo(page);
  if (f.role !== "alert") throw new Error(`focus is on ${f.tag}, not the alert`);
  const above = await page.evaluate(() => {
    const a = document.querySelector('[role="alert"]'), b = document.querySelector("button");
    return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  if (!above) throw new Error("alert is not above the button");
  await page.reload();
  await expectSignedOut(page);
  await sleep(500);
  if (await alertText(page)) throw new Error(`alert after a plain reload: ${await alertText(page)}`);
  await context.close();
});

await check("A19", "after Back from Google the button is enabled and reads Sign in with Google", async () => {
  const { context, page } = await fresh();
  // The page stays where it is, as when Google is left with Back: a dismissed beforeunload dialog cancels the navigation.
  await context.addInitScript(() => window.addEventListener("beforeunload", (e) => { e.preventDefault(); e.returnValue = ""; }));
  page.on("dialog", (d) => d.dismiss());
  await page.goto(URL_);
  await signInBtn(page).click({ noWaitAfter: true });
  await page.getByRole("button", { name: "Opening Google…" }).waitFor(T);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await signInBtn(page).waitFor({ timeout: 2000 });
  if (!(await signInBtn(page).isEnabled())) throw new Error("button is disabled");
  await context.close();
});

// The race (a failed redirect result that arrives after the user) cannot be built with the emulator: the SDK
// reports no user until the redirect result is known. This check proves the visible outcome: a problem shown
// while signed out is gone when the user signs in (here from a second tab) and does not return after sign-out.
await check("A20", "a failed redirect result never shows after the user is signed in, nor after a later sign-out", async () => {
  const { context, page } = await fresh();
  let n = 0;
  await context.route(IDP, (route) => (++n === 1 ? route.abort("connectionrefused") : route.continue().catch(() => {})));
  await page.goto(URL_);
  await signIn(page);
  await page.getByRole("alert").getByText("No internet connection").waitFor(T);
  const tab2 = await context.newPage();
  await tab2.goto(URL_);
  await signIn(tab2);
  await openProfile(tab2);
  await openProfile(page);
  await tab2.getByText("Signed in as Test Climber").waitFor(T);
  await page.getByText("Signed in as Test Climber").waitFor(T);
  if (await alertText(page)) throw new Error("alert has text while signed in");
  await signOutBtn(page).click();
  await page.getByText("You are signed out.").waitFor(T);
  await expectSignedOut(page);
  if (await alertText(page)) throw new Error(`stale alert after sign-out: ${await alertText(page)}`);
  await context.close();
});

await check("A27", "a cancelled sign-in leaves no view behind for a later sign-in without a hash", async () => {
  const { context, page } = await fresh();
  await context.route(IDP, (route) => route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: { code: 400, message: "USER_CANCELLED" } }) }));
  await page.goto(URL_ + "#today");
  await signIn(page);
  await signInBtn(page).waitFor(T);
  await context.unroute(IDP);
  if (await page.evaluate(() => sessionStorage.getItem("climbing-inc.returnHash"))) throw new Error("the return key is still in the storage after the cancel");
  await page.goto("about:blank");
  await page.goto(URL_);
  await signIn(page);
  await page.getByRole("heading", { name: "Today", level: 1 }).waitFor(T);
  if (new URL(page.url()).hash) throw new Error(`landed on ${new URL(page.url()).hash}`);
  await context.close();
});

await check("A24", "signed out, Catalog opens directly with its views and the bar shows all five groups", async () => {
  const { context, page } = await fresh();
  for (const v of ["Training", "Fitness"]) {
    await page.goto(URL_ + "#" + v.toLowerCase());
    await page.reload();
    await page.getByRole("heading", { name: v === "Fitness" ? "Fitness catalog" : v, level: 1 }).waitFor(T); // Fitness shows its hero title as the heading (C27)
    await page.locator("article").first().waitFor({ state: "attached", ...T }); // the catalog (catalog.md)
    await expectMenu(page);
    if (await signInBtn(page).count()) throw new Error("sign-in button on a public view");
    if (await page.getByRole("navigation").locator(".row.main a.in-group").innerText() !== "Catalog") throw new Error("group is not Catalog");
  }
  await context.close();
});

await check("A25", "signed out, a private view marks its group, shows an empty sub-row and the sign-in screen with the line for the group", async () => {
  const { context, page } = await fresh();
  const subHeight = () => page.evaluate(() => Math.round(document.querySelector("nav.top .row.sub")?.getBoundingClientRect().height ?? -1));
  await page.goto(URL_ + "#training");
  await page.reload();
  await page.getByRole("heading", { name: "Training", level: 1 }).waitFor(T);
  const withItems = await subHeight();
  for (const [hash, group] of [["#today", "Track"], ["#profile", "Basecamp"], ["#strategy", "Plan"], ["#plan", "Plan"], ["#stats", "Analyse"], ["#analyse", "Analyse"]]) {
    await page.goto(URL_ + hash);
    await page.reload();
    await signInBtn(page).waitFor(T);
    await page.getByText(`Sign in to see ${group}.`, { exact: true }).waitFor(T);
    await page.getByRole("heading", { name: APP_NAME, level: 1 }).waitFor(T);
    await expectMenu(page);
    const nav = page.getByRole("navigation");
    if (await nav.locator(".row.main a.in-group").innerText() !== group) throw new Error(`${hash}: group`);
    if (await nav.locator(".row.sub").count() !== 1) throw new Error(`${hash}: no sub-row`);
    if (await nav.locator(".row.sub a").count()) throw new Error(`${hash}: sub-row has items`);
    if (await subHeight() !== withItems) throw new Error(`${hash}: sub-row height ${await subHeight()}, with items ${withItems}`);
    if (await page.getByText(/comes in a later version/).count()) throw new Error(`${hash}: view content visible`);
  }
  await context.close();
});

await check("A29", "the main row sizes each button by its text up to 600 px and has equal buttons at 1024 px", async () => {
  for (const width of [360, 412, 600, 1024]) {
    const { context, page } = await fresh({ viewport: { width, height: 800 } });
    await page.goto(URL_);
    await signInBtn(page).waitFor(T);
    const m = await page.evaluate(() => [...document.querySelectorAll("nav.top .row.main a")].map((a) => {
      const r = document.createRange();
      r.selectNodeContents(a);
      return { button: a.getBoundingClientRect().width, text: r.getBoundingClientRect().width };
    }));
    if (m.length !== 5) throw new Error(`${width}: ${m.length} buttons`);
    if (width === 1024) {
      if (Math.max(...m.map((x) => x.button)) - Math.min(...m.map((x) => x.button)) > 1) throw new Error(`${width}: unequal buttons ${m.map((x) => x.button.toFixed(1))}`);
    } else {
      const spare = m.map((x) => x.button - x.text);
      if (m.some((x) => x.text > x.button + 0.01)) throw new Error(`${width}: label wider than button ${JSON.stringify(m)}`);
      if (Math.max(...spare) - Math.min(...spare) > 1) throw new Error(`${width}: spare ${spare.map((x) => x.toFixed(1))}`);
    }
    await context.close();
  }
});

await check("A26", "after sign-in the user lands on the view picked while signed out", async () => {
  const { context, page } = await fresh();
  await page.goto(URL_ + "#strategy");
  await page.getByText("Sign in to see Plan.").waitFor(T);
  await signIn(page);
  await page.getByRole("heading", { name: "Strategy", level: 1 }).waitFor(T);
  if (new URL(page.url()).hash !== "#strategy") throw new Error(`hash is ${new URL(page.url()).hash}`);
  await context.close();
});

// ---- signed-in screens (one context)
const { context, page } = await fresh();
await page.goto(URL_);

await check("A8", "sign in by redirect shows the menu with five groups, no sign-in button, no popup", async () => {
  let popups = 0;
  context.on("page", (p) => { if (p !== page) popups++; });
  await expectSignedOut(page);
  await signIn(page);
  await page.getByRole("heading", { name: "Today", level: 1 }).waitFor(T);
  const nav = page.getByRole("navigation");
  const main = await nav.locator(".row.main a").allInnerTexts();
  if (JSON.stringify(main) !== JSON.stringify(GROUPS)) throw new Error(`groups: ${main}`);
  if (await signInBtn(page).count()) throw new Error("sign-in button still visible");
  if (popups) throw new Error(`${popups} popup window(s) opened`);
  const cur = await nav.locator('a[aria-current="page"]').innerText();
  if (cur !== "Today") throw new Error(`opens on ${cur}`);
});

await check("A9", "Profile shows the name, the email on its own line and Sign out; the bar holds no account part", async () => {
  await openProfile(page);
  await page.getByText("Signed in as Test Climber", { exact: true }).waitFor(T);
  await page.getByText("test@example.com", { exact: true }).waitFor(T);
  await signOutBtn(page).waitFor(T);
  const tops = await page.evaluate(() => {
    const find = (t) => [...document.querySelectorAll("#app p")].find((e) => e.textContent === t);
    const n = find("Signed in as Test Climber"), m = find("test@example.com");
    return n && m && { nTop: n.getBoundingClientRect().top, mTop: m.getBoundingClientRect().top, nd: getComputedStyle(n).display, md: getComputedStyle(m).display, same: n === m || n.contains(m) };
  });
  if (!tops) throw new Error("name and email are not separate paragraphs");
  if (tops.nd !== "block" || tops.md !== "block" || tops.mTop <= tops.nTop + 10) throw new Error(`email not on its own line: ${JSON.stringify(tops)}`);
  if (await page.getByRole("navigation").getByText(/test@example.com|Test Climber|Sign out/).count()) throw new Error("account part in the bar");
});

await check("A10", "hash routes open their views, none with a placeholder", async () => {
  const nav = page.getByRole("navigation");
  const go = async (hash, view, group) => {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await page.getByRole("heading", { name: view, level: 1 }).waitFor(T);
    if (group !== "Catalog" && hash !== "#profile" && hash !== "#nonsense" && hash !== "#session" && hash !== "#training-log" && await page.getByRole("heading", { level: 2 }).count()) throw new Error("an h2 is on the page");
    if (group === "Catalog") await page.locator("article:not([hidden])").first().waitFor(T); // the catalog (catalog.md)
    else if (hash === "#strategy" || hash === "#plan") await page.getByText("No Strategy data yet.", { exact: true }).waitFor(T); // Strategy shows the plan record (plan.md)
    else if (hash === "#planning") await page.getByText("No Planning data yet.", { exact: true }).waitFor(T); // Planning shows the plan record (plan.md)
    else if (hash === "#today") await page.getByText("No Plan data yet.", { exact: true }).waitFor(T); // Today shows the plan record; this user has none (track/today.md, T11)
    else if (hash === "#session") await page.getByRole("button", { name: "Save", exact: true }).waitFor(T); // Session shows the form (track/session.md, S1)
    else if (hash === "#training-log") await page.getByText("No training notes on this date.", { exact: true }).waitFor(T); // Training shows the notes of the date (track/training.md, N1)
    else if (hash === "#analyse") await page.getByText("No stats yet. They appear here once routes are logged.", { exact: true }).waitFor(T); // Stats shows the logged routes (analyse.md, AN1)
    const cur = await nav.locator('.row.sub a[aria-current="page"]').innerText();
    if (cur !== view) throw new Error(`${hash}: current is ${cur}`);
    if (await nav.locator(".row.main a.in-group").innerText() !== group) throw new Error(`${hash}: group`);
  };
  await go("#strategy", "Strategy", "Plan");
  await go("#plan", "Strategy", "Plan");
  await go("#planning", "Planning", "Plan");
  if (await page.getByText("Strategy comes in a later version.").count()) throw new Error("Strategy shows the placeholder");
  await go("#analyse", "Stats", "Analyse");
  await go("#today", "Today", "Track");
  if (await page.getByText("Today comes in a later version.").count()) throw new Error("Today shows the placeholder");
  await go("#session", "Session", "Track");
  await go("#training-log", "Training", "Track");
  await go("#training", "Training", "Catalog");
  await go("#nonsense", "Today", "Track");
  await nav.getByRole("link", { name: "Track" }).click();
  await page.waitForFunction(() => location.hash === "#today", null, T);
  await nav.getByRole("link", { name: "Basecamp" }).click();
  await page.waitForFunction(() => location.hash === "#profile", null, T);
});

await check("A11", "reload keeps the user signed in", async () => {
  await openProfile(page);
  await page.reload();
  await page.getByText("Signed in as Test Climber").waitFor(T);
});

await check("A12", "no horizontal overflow at 360 px", async () => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const h of ["#profile", "#today", "#strategy", "#training"]) {
    await page.evaluate((x) => { location.hash = x; }, h);
    await sleep(100);
    const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (o > 0) throw new Error(`${h} overflows by ${o}px`);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
});

await check("A17", "a failed sign-out shows the alert above Sign out on Profile, the user stays signed in, the note does not linger", async () => {
  await page.evaluate(() => { location.hash = "#profile"; });
  await signOutBtn(page).waitFor(T);
  const before = await page.evaluate(() => { window.__a = document.querySelector('[role="alert"]'); return window.__a ? window.__a.textContent : null; });
  if (before === null) throw new Error("no live region for the alert in the page before the failure");
  if (before.trim()) throw new Error("alert has text before the failure");
  await page.evaluate(() => { window.__del = IDBObjectStore.prototype.delete; IDBObjectStore.prototype.delete = function () { throw new DOMException("x", "DataError"); }; });
  await signOutBtn(page).click();
  const alert = page.getByRole("alert");
  await alert.getByText("Sign-out did not work. Try again.").waitFor(T);
  await page.getByText("Signed in as Test Climber").waitFor(T);
  if (!(await signOutBtn(page).isEnabled())) throw new Error("Sign out is not usable again");
  const same = await page.evaluate(() => document.querySelector('[role="alert"]') === window.__a);
  if (!same) throw new Error("the alert is not the persistent live region (A22)");
  const above = await page.evaluate(() => !!(document.querySelector('[role="alert"]').compareDocumentPosition([...document.querySelectorAll("button")].find((b) => b.textContent === "Sign out")) & Node.DOCUMENT_POSITION_FOLLOWING));
  if (!above) throw new Error("alert is not above Sign out");
  const f = await activeInfo(page);
  if (f.role !== "alert") throw new Error(`focus is on ${f.tag}, not the alert`);
  await page.evaluate(() => { location.hash = "#setup"; });
  await page.getByRole("heading", { name: "Setup", level: 1 }).waitFor(T);
  await page.evaluate(() => { location.hash = "#profile"; });
  await signOutBtn(page).waitFor(T);
  if (await alertText(page)) throw new Error("the failure note lingers after a view change");
  await page.evaluate(() => { IDBObjectStore.prototype.delete = window.__del; });
});

await check("A18", "the bar stays flush with the top when a tall page scrolls", async () => {
  await page.setViewportSize({ width: 360, height: 500 });
  await page.evaluate(() => { document.getElementById("app").style.minHeight = "3000px"; window.scrollTo(0, 1200); });
  await sleep(300);
  const top = await page.evaluate(() => Math.round(document.querySelector("nav.top").getBoundingClientRect().top));
  await page.evaluate(() => { document.getElementById("app").style.minHeight = ""; window.scrollTo(0, 0); });
  await page.setViewportSize({ width: 1280, height: 800 });
  if (top !== 0) throw new Error(`the bar is at ${top}px after scrolling`);
});

await check("A21", "after a menu link, focus is on the new view's h1", async () => {
  await page.getByRole("navigation").getByRole("link", { name: "Track" }).click();
  await page.getByRole("heading", { name: "Today", level: 1 }).waitFor(T);
  const f = await activeInfo(page);
  if (f.tag !== "H1" || f.text !== "Today") throw new Error(`focus is on ${f.tag} "${f.text}"`);
  await page.getByRole("navigation").getByRole("link", { name: "Basecamp" }).click();
  await signOutBtn(page).waitFor(T);
});

await check("A13", 'Sign out returns to the signed-out page with "You are signed out."', async () => {
  await page.evaluate(() => { location.hash = "#profile"; });
  await signOutBtn(page).waitFor(T);
  await page.evaluate(() => {
    window.__s = document.querySelector('[role="status"]');
    window.__flash = false;
    new MutationObserver(() => { if (document.body.innerText.includes("Sign in to see")) window.__flash = true; }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  if (!(await page.evaluate(() => !!window.__s))) throw new Error("no live region for the status in the page");
  await signOutBtn(page).click();
  await expectSignedOut(page);
  await page.getByText("You are signed out.").waitFor(T);
  if (!(await page.evaluate(() => document.querySelector('[role="status"]') === window.__s))) throw new Error("the status is not the persistent live region (A22)");
  if (await alertText(page)) throw new Error("alert has text after a sign-out");
  if (await page.getByText(/Sign in to see/).count()) throw new Error('"Sign in to see" after a sign-out');
  if (await page.evaluate(() => window.__flash)) throw new Error('"Sign in to see" flashed during the sign-out');
  await expectNoMarks(page);
  // The note shows once: the first view change removes it.
  await page.getByRole("navigation").getByRole("link", { name: "Catalog" }).click();
  await page.getByRole("heading", { name: "Training", level: 1 }).waitFor(T);
  if (await page.getByText("You are signed out.").count() && (await page.getByText("You are signed out.").innerText())) throw new Error("note still shows on a Catalog view");
  await page.getByRole("navigation").getByRole("link", { name: "Basecamp" }).click();
  await page.getByText("Sign in to see Basecamp.").waitFor(T);
  if ((await page.locator('[role="status"]').first().innerText()).trim()) throw new Error("note came back on the next sign-in screen");
});

await check("A21", "after Sign out, focus is on the h1 of the sign-in screen", async () => {
  await signIn(page);
  await openProfile(page);
  await signOutBtn(page).waitFor(T);
  await signOutBtn(page).click();
  await page.getByText("You are signed out.").waitFor(T);
  const f = await activeInfo(page);
  if (f.tag !== "H1" || f.text !== APP_NAME) throw new Error(`focus is on ${f.tag} "${f.text}"`);
});

await check("A14", "the spinner has no animation under reduced motion", async () => {
  const { context: c, page: p } = await fresh({ reducedMotion: "reduce" });
  await c.addInitScript(recordStates);
  await p.goto(URL_);
  await signInBtn(p).waitFor(T);
  const seen = await p.evaluate(() => window.__seen);
  if (seen.spinnerAnim === null) throw new Error("no spinner seen");
  if (seen.spinnerAnim !== "none") throw new Error(`animation-name is ${seen.spinnerAnim}`);
  await c.close();
});

await check("A15", 'manifest named "climbing-inc" is linked; a service worker controls the page after reload', async () => {
  await page.goto(URL_);
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  if (!href) throw new Error("no manifest link");
  const manifest = await (await page.request.get(new URL(href, URL_).href)).json();
  if (manifest.name !== "climbing-inc") throw new Error(`manifest name is ${manifest.name}`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, T);
});

await check("A16", "the service worker does not answer /__/auth/handler navigations with index.html", async () => {
  const sw = await (await page.request.get(new URL("sw.js", URL_).href)).text();
  const m = sw.match(/denylist:\s*\[([^\]]*)\]/);
  if (!m) throw new Error("sw.js has no navigation denylist");
  const re = new RegExp(m[1].trim().replace(/^\/|\/[a-z]*$/g, ""));
  if (!re.test("/__/auth/handler")) throw new Error("denylist does not match /__/auth/handler");
  if (re.test("/")) throw new Error("denylist matches the app root");
});

await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
