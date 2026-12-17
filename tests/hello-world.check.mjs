// Drives H1-H5 in Chromium against `vite preview` of the production build and the Auth emulator.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const URL_ = "http://127.0.0.1:4173/";
let failed = 0;
const ok = (id, msg) => console.log(`PASS ${id} ${msg}`);
const bad = (id, msg, e) => { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); };
const check = async (id, msg, fn) => { try { await fn(); ok(id, msg); } catch (e) { bad(id, msg, e); } };

const preview = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", "4173", "--strictPort"], { stdio: "ignore" });
const stop = () => preview.kill();
process.on("exit", stop);
for (let i = 0; i < 50; i++) {
  try { if ((await fetch(URL_)).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 200));
}

const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
const T = { timeout: 8000 };

const heading = () => page.getByRole("heading", { name: "Hello world" }).waitFor(T);
const signInBtn = () => page.getByRole("button", { name: "Sign in with Google" });
const signOutBtn = () => page.getByRole("button", { name: "Sign out" });

// The signed-out state of H1: heading and sign-in button present; no "Sign out", no "Signed in as".
const expectSignedOut = async () => {
  await heading();
  await signInBtn().waitFor(T);
  if (await signOutBtn().count()) throw new Error('"Sign out" button visible in signed-out state');
  if (await page.getByText(/Signed in as/).count()) throw new Error('"Signed in as" visible in signed-out state');
};

await check("H1", 'signed-out page shows "Hello world" and "Sign in with Google"', async () => {
  await page.goto(URL_);
  await expectSignedOut();
});

await check("H2", 'sign in through the emulator widget shows "Signed in as Test Climber" and "Sign out", no sign-in button', async () => {
  const popupP = page.waitForEvent("popup", T);
  await signInBtn().click();
  const popup = await popupP;
  await popup.getByText("Add new account").click();
  await popup.getByRole("button", { name: /auto-generate/i }).click().catch(() => {});
  await popup.locator("#display-name-input").fill("Test Climber");
  await popup.locator("#email-input").fill("test@example.com");
  await popup.getByRole("button", { name: /sign in with/i }).click();
  await page.getByText("Signed in as Test Climber").waitFor(T);
  await signOutBtn().waitFor(T);
  if (await signInBtn().count()) throw new Error("sign-in button still visible");
});

await check("H3", "reload keeps the user signed in", async () => {
  await page.reload();
  await page.getByText("Signed in as Test Climber").waitFor(T);
});

await check("H4", "Sign out returns to the signed-out state", async () => {
  await signOutBtn().click();
  await expectSignedOut();
});

await check("H5", 'manifest named "climbing-inc" is linked; a service worker controls the page after reload', async () => {
  await page.goto(URL_);
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  if (!href) throw new Error("no manifest link");
  const manifest = await (await page.request.get(new URL(href, URL_).href)).json();
  if (manifest.name !== "climbing-inc") throw new Error(`manifest name is ${manifest.name}`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, T);
});

await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
