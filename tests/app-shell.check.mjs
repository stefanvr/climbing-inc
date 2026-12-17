// Drives A1-A16 (scenarios/app-shell.md) in Chromium against `vite preview` of the production build and the Auth emulator.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const URL_ = "http://127.0.0.1:4173/";
let failed = 0;
const ok = (id, msg) => console.log(`PASS ${id} ${msg}`);
const bad = (id, msg, e) => { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); };
const check = async (id, msg, fn) => { try { await fn(); ok(id, msg); } catch (e) { bad(id, msg, e); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const preview = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", "4173", "--strictPort"], { stdio: "ignore" });
const stop = () => preview.kill();
process.on("exit", stop);
for (let i = 0; i < 50; i++) {
  try { if ((await fetch(URL_)).ok) break; } catch {}
  await sleep(200);
}

const browser = await chromium.launch();
const T = { timeout: 8000 };
const APP_NAME = "climbing-inc";
const GROUPS = ["Basecamp", "Plan", "Track", "Analyse", "Catalog"];
// The request that the return from Google makes to the Auth backend (getRedirectResult).
const IDP = (u) => /accounts:signInWithIdp/.test(u.pathname);
const HANDLER = (u) => u.port === "9099" && /\/emulator\/auth\/handler/.test(u.pathname);

const signInBtn = (p) => p.getByRole("button", { name: "Sign in with Google" });
const signOutBtn = (p) => p.getByRole("button", { name: "Sign out" });
const menuLinks = (p) => p.getByRole("navigation").getByRole("link");

const expectSignedOut = async (p) => {
  await signInBtn(p).waitFor(T);
  if (await menuLinks(p).count()) throw new Error("menu visible in signed-out state");
  if (await signOutBtn(p).count()) throw new Error('"Sign out" visible in signed-out state');
  if (await p.getByText(/Signed in as/).count()) throw new Error('"Signed in as" visible in signed-out state');
};

const signIn = async (p, name = "Test Climber", email = "test@example.com") => {
  await signInBtn(p).click();
  await p.waitForURL(/127\.0\.0\.1:9099\/emulator\/auth\/handler/, T);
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
  window.__seen = { loading: false, spinnerAnim: null, loadingWithMenu: false, loadingWithButton: false };
  new MutationObserver(() => {
    const ob = [...document.querySelectorAll("button")].find((b) => b.textContent === "Opening Google…");
    if (ob && ob.disabled) window.__mark?.("opening");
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
  await context.close();
});

await check("A2", "signed-out page shows the app name, one line and the sign-in button, no menu", async () => {
  const { context, page } = await fresh();
  await page.goto(URL_);
  await expectSignedOut(page);
  await page.getByRole("heading", { name: APP_NAME }).waitFor(T);
  const line = await page.locator("p.tagline").innerText();
  if (line.trim().length < 20) throw new Error(`description line missing: "${line}"`);
  if (await page.getByRole("alert").count()) throw new Error("alert visible");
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
  await page.waitForURL(/127\.0\.0\.1:9099\/emulator\/auth\/handler/, T);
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
  if (await menuLinks(page).count()) throw new Error("menu visible");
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
  if (await page.getByRole("alert").count()) throw new Error("alert visible after a cancel");
  if (await signInBtn(page).isDisabled()) throw new Error("button stays disabled");
  for (const code of ["auth/user-cancelled", "auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/redirect-cancelled-by-user"]) {
    if (describeSignInError({ code }) !== null) throw new Error(`${code} is not a cancel`);
  }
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
  await page.getByText("Signed in as Test Climber").waitFor(T);
  const nav = page.getByRole("navigation");
  const main = await nav.locator(".row.main a").allInnerTexts();
  if (JSON.stringify(main) !== JSON.stringify(GROUPS)) throw new Error(`groups: ${main}`);
  if (await signInBtn(page).count()) throw new Error("sign-in button still visible");
  if (popups) throw new Error(`${popups} popup window(s) opened`);
  const cur = await nav.locator('a[aria-current="page"]').innerText();
  if (cur !== "Profile") throw new Error(`opens on ${cur}`);
});

await check("A9", "Profile shows the name, the email on its own line and Sign out; the bar holds no account part", async () => {
  await page.getByText("Signed in as Test Climber", { exact: true }).waitFor(T);
  await page.getByText("test@example.com", { exact: true }).waitFor(T);
  await signOutBtn(page).waitFor(T);
  if (await page.getByRole("navigation").getByText(/test@example.com|Test Climber|Sign out/).count()) throw new Error("account part in the bar");
});

await check("A10", "hash routes open their views", async () => {
  const nav = page.getByRole("navigation");
  const go = async (hash, view, group, label = view) => {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await page.getByRole("heading", { name: view, level: 2 }).waitFor(T);
    if (hash !== "#profile" && hash !== "#nonsense") {
      await page.getByText(`${label} comes in a later version.`).waitFor(T);
    }
    const cur = await nav.locator('.row.sub a[aria-current="page"]').innerText();
    if (cur !== view) throw new Error(`${hash}: current is ${cur}`);
    if (await nav.locator(".row.main a.in-group").innerText() !== group) throw new Error(`${hash}: group`);
  };
  await go("#strategy", "Strategy", "Plan");
  await go("#plan", "Strategy", "Plan");
  await go("#analyse", "Stats", "Analyse");
  await go("#today", "Today", "Track");
  await go("#training-log", "Training", "Track");
  await go("#training", "Training", "Catalog");
  await go("#nonsense", "Profile", "Basecamp");
  await page.getByText("Signed in as Test Climber").waitFor(T);
  await nav.getByRole("link", { name: "Track" }).click();
  await page.waitForFunction(() => location.hash === "#today", null, T);
  await nav.getByRole("link", { name: "Basecamp" }).click();
  await page.waitForFunction(() => location.hash === "#profile", null, T);
});

await check("A11", "reload keeps the user signed in", async () => {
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

await check("A13", 'Sign out returns to the signed-out page with "You are signed out."', async () => {
  await page.evaluate(() => { location.hash = "#profile"; });
  await signOutBtn(page).click();
  await expectSignedOut(page);
  await page.getByText("You are signed out.").waitFor(T);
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
