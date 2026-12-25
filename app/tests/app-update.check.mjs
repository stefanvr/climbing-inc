// Drives A30-A35 (scenarios/app-shell.md): a deployed new version reaches an open app.
// It builds version A and version B, serves them with the headers of firebase.json, and swaps B in under an open page.
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, extname, resolve } from "node:path";
import { createRequire } from "node:module";
import { previewPort } from "../scripts/ports.mjs";
import { demoBuildEnv } from "../scripts/demo-env.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";

const PORT = previewPort(4174);
const URL_ = `http://127.0.0.1:${PORT}/`;
const T = { timeout: 8000 };
let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};

// ---- build A and B
const work = mkdtempSync(join(tmpdir(), "app-update-"));
const build = (mark) => {
  const out = join(work, mark);
  const r = spawnSync("npx", ["vite", "build", "--config", "tests/fixtures/marked-build.vite.config.ts", "--outDir", out, "--emptyOutDir"], {
    stdio: "inherit",
    env: { ...process.env, ...demoBuildEnv, APP_BUILD_MARK: mark },
  });
  if (r.status !== 0) throw new Error(`build ${mark} failed`);
  return out;
};
const dirs = { A: build("A"), B: build("B") };
let live = "A";

// ---- the hosting headers: read from firebase.json, as Firebase Hosting applies them
const hosting = JSON.parse(readFileSync("firebase.json", "utf8")).hosting;
const globToRe = (g) => {
  let re = "";
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === "*" && g[i + 1] === "*") { re += ".*"; i++; if (g[i + 1] === "/") i++; }
    else if (c === "*") re += "[^/]*";
    else if (c === "{") re += "(?:";
    else if (c === "}") re += ")";
    else if (c === ",") re += "|";
    else re += c.replace(/[.+?^$()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
};
const headersFor = (path) => {
  const h = { "cache-control": "public, max-age=3600" }; // the Firebase Hosting default
  for (const rule of hosting.headers ?? []) {
    if (!globToRe(rule.source.replace(/^\//, "/")).test(path)) continue;
    for (const { key, value } of rule.headers) h[key.toLowerCase()] = value;
  }
  return h;
};
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml" };
const server = createServer((req, res) => {
  const path = new URL(req.url, URL_).pathname;
  const root = dirs[live];
  let file = resolve(join(root, path === "/" ? "index.html" : path));
  if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = join(root, "index.html"); // the SPA rewrite
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", ...headersFor(path) });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));

const browser = await launchOffline(chromium);
const bar = (p) => p.locator("[data-update-bar]");
const mark = (p) => p.evaluate(() => document.documentElement.dataset.build);
const returnToFront = (p) => p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

// A hour interval is recorded, so the check does not wait an hour.
const context = await browser.newContext({ viewport: { width: 375, height: 700 } });
await context.addInitScript(() => {
  window.__intervals = [];
  const si = window.setInterval.bind(window);
  window.setInterval = (fn, ms, ...a) => { window.__intervals.push({ fn, ms }); return si(fn, ms, ...a); };
  window.__updates = 0;
  const upd = ServiceWorkerRegistration.prototype.update;
  ServiceWorkerRegistration.prototype.update = function () { window.__updates++; return upd.call(this); };
});
const page = await context.newPage();
await page.goto(URL_);
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, T);

await check("A30", "build A shows no bar; with B deployed, returning to the front shows the bar", async () => {
  if ((await mark(page)) !== "A") throw new Error("the page does not show build A");
  if (await bar(page).isVisible()) throw new Error("the bar shows before a new version");
  live = "B";
  await returnToFront(page);
  await bar(page).waitFor({ state: "visible", ...T }); // a missing bar after the check is the old behaviour: nothing looks for a new version
  const text = (await bar(page).innerText()).replace(/\s+/g, " ").trim();
  if (text !== "A new version is ready. Reload") throw new Error(`bar text: ${text}`);
  if ((await bar(page).getAttribute("role")) !== "status") throw new Error("the bar is no status region");
  if (await bar(page).getByRole("button", { name: "Reload" }).count() !== 1) throw new Error("no Reload button");
});

await check("A31", "nothing reloads without the button: the page shows A and the bar stays", async () => {
  await page.waitForTimeout(1500);
  await returnToFront(page);
  await page.waitForTimeout(500);
  if ((await mark(page)) !== "A") throw new Error("the page changed to another build");
  if (!(await bar(page).isVisible())) throw new Error("the bar left");
  await page.evaluate(() => { location.hash = "#training"; });
  if (!(await bar(page).isVisible())) throw new Error("the bar left on a view change");
});

await check("A35", "the bar sits at the bottom of the window with no horizontal scroll at 375 px", async () => {
  const r = await page.evaluate(() => {
    const b = document.querySelector("[data-update-bar]").getBoundingClientRect();
    const dock = document.querySelector("#app > .dock"); return { position: getComputedStyle(document.querySelector("[data-update-bar]")).position, bottom: b.bottom, h: dock ? dock.getBoundingClientRect().top : innerHeight, over: document.documentElement.scrollWidth > innerWidth };
  });
  if (r.position !== "fixed") throw new Error(`position ${r.position}`);
  if (r.h - r.bottom > 40 || r.h - r.bottom < 0) throw new Error(`bar bottom ${r.bottom} of ${r.h}`);
  if (r.over) throw new Error("horizontal overflow");
  // The last row of a long page ends above the bar.
  await page.evaluate(() => { location.hash = "#location"; });
  await page.waitForFunction(() => document.querySelector("h1")?.textContent === "Location", null, T);
  // On a page with a bottom dock (Location, Fitness) the bar stands above the dock, and the last in-flow element ends above the bar.
  for (const h of ["#location", "#fitness"]) {
    await page.evaluate((x) => { location.hash = x; }, h);
    await page.waitForFunction((x) => document.querySelector("#app > .dock") && document.querySelector("h1")?.textContent === (x === "#fitness" ? "Fitness catalog" : "Location"), h, T);
    await page.waitForTimeout(300);
    const gap = await page.evaluate(() => {
      scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
      const dock = document.querySelector("#app > .dock").getBoundingClientRect();
      const bar = document.querySelector("[data-update-bar]").getBoundingClientRect();
      const last = [...document.querySelectorAll("#app > *:not(.dock)")].pop().getBoundingClientRect();
      return { scrollable: document.documentElement.scrollHeight > innerHeight, aboveDock: dock.top - bar.bottom, clear: bar.top - last.bottom };
    });
    if (!gap.scrollable) throw new Error(`${h}: the page is not taller than the window`);
    if (gap.aboveDock < 0) throw new Error(`${h}: the bar covers the dock by ${-gap.aboveDock}px`);
    if (gap.clear < 0) throw new Error(`${h}: the last element hides under the bar by ${-gap.clear}px`);
  }
  const dark = await context.newPage();
  await dark.emulateMedia({ colorScheme: "dark" });
  await dark.goto(URL_);
  const c = await dark.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await dark.close();
  if (c === (await page.evaluate(() => getComputedStyle(document.body).backgroundColor))) throw new Error("dark tokens do not apply");
});

await check("A32", "Reload shows build B and removes the bar", async () => {
  await Promise.all([
    page.waitForEvent("load", T),
    bar(page).getByRole("button", { name: "Reload" }).click(),
  ]);
  await page.waitForFunction(() => document.documentElement.dataset.build === "B", null, T);
  if (await bar(page).isVisible()) throw new Error("the bar stays after the reload");
});

await check("A33", "the app checks for a new version every hour while it stays open", async () => {
  // A fake hour: the check runs the timer callback of the hourly interval and counts the update() calls.
  const r = await page.evaluate(() => {
    const hourly = window.__intervals.filter((i) => i.ms === 3600000);
    const before = window.__updates;
    hourly.forEach((i) => i.fn());
    return { n: hourly.length, calls: window.__updates - before };
  });
  if (r.n < 1) throw new Error("no hourly interval");
  if (r.calls < 1) throw new Error("the hourly timer does not call registration.update()");
});

await check("A34", "hosting headers: no-cache for the entry files, immutable for /assets", async () => {
  const get = async (path) => (await page.request.get(new URL(path, URL_).href)).headers()["cache-control"];
  const files = readdirSync(join(dirs.B, "assets"));
  const workbox = readdirSync(dirs.B).find((f) => /^workbox-.*\.js$/.test(f));
  if (!workbox) throw new Error("no workbox file in the build");
  const want = { "/": "no-cache", "/index.html": "no-cache", "/sw.js": "no-cache", "/manifest.webmanifest": "no-cache", [`/${workbox}`]: "no-cache", [`/assets/${files[0]}`]: "public, max-age=31536000, immutable" };
  for (const [path, value] of Object.entries(want)) {
    const got = await get(path);
    if (got !== value) throw new Error(`${path} sends "${got}", not "${value}"`);
  }
  const rewrites = JSON.stringify(hosting.rewrites);
  if (rewrites !== JSON.stringify([{ source: "**", destination: "/index.html" }])) throw new Error(`rewrites changed: ${rewrites}`);
});

await browser.close();
server.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
