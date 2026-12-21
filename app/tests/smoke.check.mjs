// Signed-out smoke check of the live site (W1 to W7, scenarios/live.md). Read-only.
// Run from app/: npm run smoke  (runs in the current shell when it resolves playwright, else in a nested browser devshell)
// SMOKE_URL overrides the site, for a deliberate fail-first run.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");

const SITE = (process.env.SMOKE_URL ?? "https://climbing-inc.web.app").replace(/\/$/, "");
const SHOTS = new URL("../../agent-work/runs/smoke/", import.meta.url).pathname; // git-ignored
mkdirSync(SHOTS, { recursive: true });
const T = { timeout: 15000 };

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 375, height: 740 }, serviceWorkers: "block" });
context.setDefaultTimeout(15000);
const page = await context.newPage();
const open = async (hash) => {
  await page.goto(`${SITE}/${hash}`);
  await page.reload();
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
};

await check("W1", "the page loads and the live index.html references a built asset", async () => {
  const res = await fetch(SITE + "/");
  if (res.status !== 200) throw new Error(`index.html status ${res.status}`);
  const html = await res.text();
  const m = html.match(/(?:src|href)="(\/assets\/[^"]+\.js)"/);
  if (!m) throw new Error("index.html references no /assets/ file");
  const asset = await fetch(SITE + m[1]);
  if (asset.status !== 200) throw new Error(`${m[1]} status ${asset.status}`);
  // Hosting rewrites every path to index.html, so a missing asset also answers 200: check the type.
  const type = asset.headers.get("content-type") ?? "";
  if (!/javascript/.test(type)) throw new Error(`${m[1]} content type ${type}, want javascript`);
  await open("");
});

await check("W2", "the top bar shows the five groups", async () => {
  await open("#training");
  const nav = page.getByRole("navigation");
  const groups = await nav.locator(".row").first().getByRole("link").allInnerTexts();
  const want = ["Basecamp", "Plan", "Track", "Analyse", "Catalog"];
  if (groups.length !== 5 || !want.every((g) => groups.some((t) => t.trim() === g))) throw new Error(`groups: ${groups}`);
});

await check("W3", "Catalog Training, Fitness and Location show content", async () => {
  await open("#training");
  if (!(await page.locator("article.skill").count())) throw new Error("Training shows no skill card");
  await page.screenshot({ path: SHOTS + "catalog-signed-out.png", fullPage: true });
  await open("#fitness");
  if (!(await page.locator("article").count())) throw new Error("Fitness shows no card");
  await open("#location");
  if (!(await page.locator("table tbody tr").count())) throw new Error("Location shows no row");
});

for (const [id, hash] of [["W4", "#profile"], ["W5", "#setup"]]) {
  await check(id, `${hash} shows the sign-in screen for Basecamp (app-shell A25)`, async () => {
    await page.goto(`${SITE}/${hash}`);
    await page.reload();
    await page.getByRole("button", { name: "Sign in with Google" }).waitFor(T);
    await page.getByText("Sign in to see Basecamp.", { exact: true }).waitFor(T);
    if (id === "W4") await page.screenshot({ path: SHOTS + "basecamp-sign-in.png", fullPage: true });
  });
}

await check("W6", "no horizontal scroll at 375 px", async () => {
  for (const hash of ["#training", "#fitness", "#location", "#profile"]) {
    await open(hash);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 0) throw new Error(`${hash} overflows by ${over} px`);
  }
});

await check("W7", "a signed-out Firestore REST read of climbers is refused by the rules (403 PERMISSION_DENIED)", async () => {
  const res = await fetch("https://firestore.googleapis.com/v1/projects/climbing-inc/databases/(default)/documents/climbers");
  if (res.status !== 403) throw new Error(`status ${res.status}`);
  // A wrong project id also answers 403, with "Permission denied on the service." Only the rules say this:
  const err = (await res.json()).error ?? {};
  if (err.status !== "PERMISSION_DENIED" || err.message !== "Missing or insufficient permissions.") throw new Error(`not the rules denial: ${JSON.stringify(err)}`);
});

await browser.close();
console.log(failed ? `${failed} check(s) failed` : "all smoke checks passed");
process.exit(failed ? 1 : 0);
