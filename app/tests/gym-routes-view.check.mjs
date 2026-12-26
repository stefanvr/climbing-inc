// Drives G1 to G3, G5 to G15, G19, G28 to G30, G33, G34, H6 and H7 (scenarios/track/helpers.md) on a fixture page: the view function of Available routes from
// src/gym-routes-view.ts, bundled and rendered with the stylesheet of the app, without sign-in and without the
// emulators. The fixture is a made-up list (tests/fixtures/gym-routes-fixture.json). The signed-in run is in
// gym-routes.check.mjs. Set GYM_SHOTS to a folder to write screenshots (375 px, light and dark).
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { darkTokens } from "./lib/layout.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const fixtureText = readFileSync(new URL("./fixtures/gym-routes-fixture.json", import.meta.url), "utf8");
const fixture = JSON.parse(fixtureText);
const gyms = JSON.parse(readFileSync(new URL("./fixtures/catalog/gyms.json", import.meta.url), "utf8")); // the gym fixture of the Catalog: Gym A has the slug8a of the fixture list
const SHOTS = process.env.GYM_SHOTS;

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "gym-view-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "v"), emptyOutDir: true, minify: false, lib: { entry: SRC + "gym-routes-view.ts", name: "GymView", formats: ["iife"], fileName: "gv" } } });
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "h"), emptyOutDir: true, minify: false, lib: { entry: SRC + "helpers-view.ts", name: "HelpersView", formats: ["iife"], fileName: "hv" } } });
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "p"), emptyOutDir: true, minify: false, lib: { entry: SRC + "gym-routes.ts", formats: ["es"], fileName: "gr" } } });
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "r"), emptyOutDir: true, minify: false, lib: { entry: SRC + "routes.ts", name: "Routes", formats: ["iife"], fileName: "rt" } } });
const bundle = join(out, "v", "gv.iife.js");
const P = await import(pathToFileURL(join(out, "p", "gr.js")).href);
const NOW = new Date("2026-12-20T12:00:00Z"); // the clock of the page and of the parser: set here, not by the real time
const listOf = (d, over = {}) => { const r = P.parseImport(JSON.stringify(d), gyms, [], NOW); if (!r.ok) throw new Error(r.reason); return { ...r.list, ...over }; };
const GYM_A = listOf(fixture);
// A second list, for another gym: the first four ropes of the fixture, under the gym B.
const stored = (n, over = {}, id = null) => ({ id: `2026-12-15-app-${n}`, data: { kind: "route", rope: "top_rope", result: "flash", extra: { project: false, zlaggable_id: id }, ...over } });
const LOGS = P.gymLogs([
  stored(1, { result: "flash" }, 900001), stored(2, { result: "go" }, 900001), stored(3, { rope: "lead", result: "go" }, 900001),
  stored(4, { result: "go" }, 900002), stored(5, { rope: "lead", result: "onsight" }, 900003), stored(6, { result: null }, 900004),
  stored(7, { kind: "boulder", rope: null, result: "redpoint" }, 900008), stored(8, { kind: "boulder", rope: null, result: "go" }, 900009),
]);
const OTHER = { ...GYM_A, gym: "nl-gym-b-city-b", extracted_at: "2026-12-10T10:00:00Z", gym_routes: GYM_A.gym_routes.slice(0, 4).map((g, i) => ({ ...g, id: 800 + i, name: `Other ${i + 1}` })) };

const browser = await launchOffline(chromium);
// A page with the view of Available routes. `lists` is the stored lists; `now` the date of today; `fail` makes the write fail.
// `extra.fresh` keeps the start of the dialog (the chip "Not sent only" pressed); without it the helper releases the chip, so that the older
// checks see all gym routes. `extra.lastWall` is the wall chosen last (H7); `window.__walls` collects the walls that the view reports.
const view = async (lists, now = "2026-12-20", opts = {}, logs = LOGS, extra = {}) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 740 }, ...opts });
  const p = await context.newPage();
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main id="app"></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  await p.addScriptTag({ path: bundle });
  await p.evaluate(([l, g, d, lg, last]) => {
    window.__saves = [];
    window.__walls = [];
    window.__fail = null; // null, or the fields of the error that the write throws (a code, for example)
    window.__delay = 0; // ms that a write takes
    const h = document.createElement("h1");
    h.className = "view-title";
    h.textContent = "Session";
    document.getElementById("app").replaceChildren(h, ...window.GymView.renderAvailableRoutes({
      lists: l, gyms: g, now: d, logs: lg, lastWall: last, onWall: (w) => window.__walls.push(w), clock: () => new Date("2026-12-20T12:00:00Z"),
      save: async (list) => { if (window.__delay) await new Promise((r) => setTimeout(r, window.__delay)); if (window.__fail) throw Object.assign(new Error("write failed"), window.__fail); window.__saves.push(list); },
    }));
  }, [lists, gyms, now, logs, extra.lastWall ?? null]);
  if (!extra.fresh && logs !== null && (await p.getByRole("button", { name: "Not sent only" }).count())) await p.getByRole("button", { name: "Not sent only" }).click();
  return { p, context };
};
const rows = (p) => p.locator(".gr-rows > details").evaluateAll((ds) => ds.map((d) => d.querySelector(".gr-name").textContent));
const wallChip = (p, name) => p.locator(".gr-wall button").filter({ hasText: new RegExp(`^${name}$`) });
const pressed = (p, sel) => p.locator(`${sel} button[aria-pressed="true"]`).allTextContents();
const text = (p) => p.locator("#app").innerText();
const paste = async (p, t) => { if (!(await p.locator("#gr-text").isVisible())) await p.locator("details.gr-import > summary").click(); await p.locator("#gr-text").fill(t); await p.getByRole("button", { name: "Import", exact: true }).click(); };

// The top bar of the app, built as renderNav in main.ts builds it, from GROUPS in routes.ts, with the stylesheet of the app.
// The signed-in run of the same bar is in gym-routes.check.mjs.
await check("G1", "the Track row shows Measure, Today, Session, Training; #menu shows no Track view; the group opens on Today; no label is cut off at 375 and 320 px", async () => {
  for (const width of [375, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 740 } });
    const p = await context.newPage();
    await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="bar"></div>');
    await p.addStyleTag({ path: SRC + "style.css" });
    await p.addScriptTag({ path: join(out, "r", "rt.iife.js") });
    const r = await p.evaluate(() => {
      const { GROUPS, firstRoute, routeFromHash } = window.Routes;
      const track = GROUPS.find((g) => g.id === "track");
      const mk = (t, a) => Object.assign(document.createElement(t), a);
      const main = mk("div", { className: "row main" });
      for (const g of GROUPS) main.append(mk("a", { href: "#" + firstRoute(g), textContent: g.label, className: g === track ? "in-group" : "" }));
      const sub = mk("div", { className: "row sub" });
      for (const v of track.views) { const a = mk("a", { href: "#" + v.id, textContent: v.label }); if (v.id === "training-log") a.setAttribute("aria-current", "page"); sub.append(a); }
      const nav = mk("nav", { className: "top" }); nav.append(main, sub);
      document.getElementById("bar").append(nav);
      const cut = [...nav.querySelectorAll(".row a")].filter((a) => a.scrollWidth > a.clientWidth).map((a) => a.textContent);
      return {
        labels: track.views.map((v) => v.label), hrefs: track.views.map((v) => "#" + v.id), first: firstRoute(track), menu: routeFromHash("#menu"),
        cut, rowOver: sub.scrollWidth - sub.clientWidth, over: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    eq(r.labels, ["Measure", "Today", "Session", "Training"], "labels");
    eq(r.hrefs, ["#measure", "#today", "#session", "#training-log"], "hrefs");
    eq([r.first, r.menu], ["today", "profile"], "first view and #menu");
    if (r.cut.length || r.rowOver > 0 || r.over > 0) throw new Error(`at ${width}px: cut ${r.cut}, row overflow ${r.rowOver}, page overflow ${r.over}`);
    if (SHOTS && width === 375) await p.screenshot({ path: join(SHOTS, "gym-routes-nav-375.png") });
    if (SHOTS && width === 320) await p.screenshot({ path: join(SHOTS, "gym-routes-nav-320.png") });
    await context.close();
  }
});

await check("G2", "Available routes holds one section of gym routes with no heading of its own and no fold; no placeholder for other sections", async () => {
  const { p, context } = await view([GYM_A]);
  eq(await p.locator("#app > h2").count(), 0, "the dialog holds the heading, not the section");
  eq(await p.locator("#app > .gr").count(), 1, "one section");
  eq(await p.locator("#app details.fold").count(), 0, "no fold");
  const t = await text(p);
  for (const w of ["Warm-up", "Skills and drills", "later version"]) if (t.includes(w)) throw new Error(`shows "${w}"`);
  await context.close();
});

await check("G3", "without a list: \"No gym route list yet.\", the help text, a text area and the button Import", async () => {
  const { p, context } = await view([]);
  const t = await text(p);
  if (!t.includes("No gym route list yet.")) throw new Error(t);
  if (!t.includes("Run the bookmarklet on 8a.nu, then paste its text here.")) throw new Error("no help text");
  if (!(await p.getByLabel("Pasted gym route list").isVisible())) throw new Error("no text area");
  if (!(await p.getByRole("button", { name: "Import", exact: true }).isVisible())) throw new Error("no Import button");
  if (await p.locator(".gr-rows").count()) throw new Error("rows without a list");
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "gym-routes-empty-light.png"), fullPage: true }); }
  await context.close();
});

await check("G9", "the section shows the gym name, the date of the list and the shown ropes and boulders; ropes first, in the order of the import", async () => {
  const { p, context } = await view([GYM_A]);
  eq(await p.locator(".gr-sum").textContent(), "Gym A · list of 19 Dec 2026 · 6 ropes · 4 boulders", "summary line");
  eq(await pressed(p, ".gr-kind"), ["Ropes"], "kind");
  eq(await rows(p), ["Test Alpha", "Test Bravo", "Test Charlie", "Test Delta", "Test Foxtrot", "Test Golf"], "ropes in import order");
  const one = await view([{ ...GYM_A, gym_routes: GYM_A.gym_routes.slice(0, 1) }]);
  eq(await one.p.locator(".gr-sum").textContent(), "Gym A · list of 19 Dec 2026 · 1 rope · 0 boulders", "singular");
  await one.context.close();
  await context.close();
});

// The rule by date is gym-routes-data G10; here the view shows what shownRoutes gives (wiring).
await check("G10", "the view hides a gym route from the day after its end date, shows it on its end date, and the stored list keeps it", async () => {
  for (const [now, ropes, boulders, first] of [["2026-12-20", 6, 4, null]]) {
    const { p, context } = await view([GYM_A], now);
    const s = await p.locator(".gr-sum").textContent();
    if (!s.endsWith(`${ropes} ropes · ${boulders} boulders`)) throw new Error(`${now}: ${s}`);
    const names = await rows(p);
    if (first && !names.includes(first)) throw new Error(`${now}: ${first} missing`);
    if (!first && names.includes("Test Echo")) throw new Error(`${now}: Test Echo shows`);
    if (names.includes("Test Foxtrot") !== (now <= "2026-12-20")) throw new Error(`${now}: Foxtrot`);
    await context.close();
  }
  eq(GYM_A.gym_routes.length, 12, "the stored list holds the hidden ones");
});

await check("G11", "filters: kind, wall and maximum grade, in grade order; a switch of the kind resets the others", async () => {
  const { p, context } = await view([GYM_A]);
  eq(await p.locator("#gr-grade option").allTextContents(), ["Any", "3", "4c", "5a", "5a+", "6a", "6b+"], "rope grades");
  eq(await p.locator(".gr-wall button").allTextContents(), ["Wall 1", "Wall 2", "Wall 3"], "rope walls");
  eq(await pressed(p, ".gr-wall"), [], "no wall chip pressed at the start");
  await wallChip(p, "Wall 2").click();
  eq(await rows(p), ["Test Charlie", "Test Delta"], "wall");
  await p.locator("#gr-grade").selectOption({ label: "5a" });
  eq(await rows(p), ["Test Delta"], "wall and grade");
  eq(await pressed(p, ".gr-wall"), ["Wall 2"], "wall chosen");
  await wallChip(p, "Wall 3").click();
  eq(await pressed(p, ".gr-wall"), ["Wall 3"], "one wall at a time");
  await wallChip(p, "Wall 2").click();
  await wallChip(p, "Wall 2").click();
  eq(await pressed(p, ".gr-wall"), [], "a tap on the pressed chip releases it");
  eq(await rows(p), ["Test Alpha", "Test Delta", "Test Golf"], "grade only, up to 5a");
  eq(await p.locator("#gr-grade").inputValue(), "5a", "grade stays on a wall switch");
  await p.locator(".gr-kind button", { hasText: "Boulders" }).click();
  eq(await pressed(p, ".gr-kind"), ["Boulders"], "kind");
  eq(await pressed(p, ".gr-wall"), [], "wall reset");
  eq(await p.locator("#gr-grade").inputValue(), "", "grade reset");
  eq(await p.locator("#gr-grade option").allTextContents(), ["Any", "5", "5+", "6A", "6B"], "boulder grades");
  eq(await rows(p), ["Test Hotel", "Test India", "Test Juliet", "<b>Test</b> & <img src=x onerror=alert(1)>"], "boulders in import order");
  await p.locator("#gr-grade").selectOption({ label: "5+" });
  eq(await rows(p), ["Test Hotel", "Test Juliet"], "boulders up to 5+");
  await context.close();
});

const active = (p) => p.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName}${a.id ? "#" + a.id : ""}:${a.textContent.slice(0, 20)}` : null; });

await check("G11", "the focus stays on the control that the climber used: kind, wall, maximum grade and gym", async () => {
  const { p, context } = await view([GYM_A, OTHER]);
  await wallChip(p, "Wall 3").focus();
  await p.keyboard.press("Enter");
  eq(await active(p), "BUTTON:Wall 3", "wall chip");
  await p.locator("#gr-grade").focus();
  await p.locator("#gr-grade").selectOption({ label: "6a" });
  eq((await active(p)).split(":")[0], "SELECT#gr-grade", "grade select");
  await p.locator(".gr-kind button", { hasText: "Boulders" }).focus();
  await p.keyboard.press("Enter");
  eq(await active(p), "BUTTON:Boulders", "kind chip");
  await p.locator("#gr-gym").focus();
  await p.locator("#gr-gym").selectOption({ label: "Gym B" });
  eq((await active(p)).split(":")[0], "SELECT#gr-gym", "gym select");
  await context.close();
});

await check("G11", "a filter that matches nothing shows \"No gym routes match the filters.\" and no rows", async () => {
  const { p, context } = await view([GYM_A]);
  await wallChip(p, "Wall 1").click();
  await p.locator("#gr-grade").selectOption({ label: "3" });
  eq(await rows(p), [], "rows");
  if (!(await text(p)).includes("No gym routes match the filters.")) throw new Error(await text(p));
  await p.locator("#gr-grade").selectOption({ label: "Any" });
  if ((await text(p)).includes("No gym routes match")) throw new Error("the message stays");
  await context.close();
});

await check("G4", "after a good import the import panel closes, the status stays visible, and the focus is on the summary line of the list", async () => {
  const { p, context } = await view([GYM_A]);
  await p.locator("details.gr-import > summary").click();
  await p.locator("#gr-text").fill(fixtureText);
  await p.getByRole("button", { name: "Import", exact: true }).focus();
  await p.keyboard.press("Enter");
  await p.locator(".gr-status", { hasText: "Imported" }).waitFor({ timeout: 5000 });
  eq(await p.locator("details.gr-import").evaluate((d) => d.open), false, "panel open");
  if (!(await p.locator(".gr-status").isVisible())) throw new Error("status hidden");
  eq((await active(p)).split(":")[0], "BUTTON", "focus");
  eq(await p.evaluate(() => document.activeElement.classList.contains("gr-info")), true, "focus is on the (i) button");
  await context.close();
});

await check("G12", "a closed row: swatch with a text alternative, card label, name, grade and wall; the row is a details element", async () => {
  const { p, context } = await view([GYM_A]);
  const r = await p.locator(".gr-rows > details").first().evaluate((d) => ({
    open: d.open,
    swatch: d.querySelector("summary .swatch").getAttribute("aria-label"),
    role: d.querySelector("summary .swatch").getAttribute("role"),
    card: d.querySelector(".gr-card").textContent, name: d.querySelector(".gr-name").textContent, grade: d.querySelector(".gr-grade").textContent,
    wall: d.querySelector("summary .dr-short").textContent,
    desc: getComputedStyle(d.querySelector(".dr-desc")).display, tag: d.tagName,
    visible: d.querySelector(".dr-desc").checkVisibility?.() ?? null,
  }));
  eq([r.tag, r.open, r.role], ["DETAILS", false, "img"], "details");
  eq([r.swatch, r.card, r.name, r.grade, r.wall], ["Colour: white", "1.1", "Test Alpha", "4c", "Wall 1"], "closed row");
  if (r.visible) throw new Error("the details show on a closed row");
  const t = await p.locator(".gr-rows > details").first().evaluate((d) => d.querySelector("summary").textContent);
  for (const w of ["Aug", "Main Area", "15 m"]) if (t.includes(w)) throw new Error(`closed row shows "${w}"`);
  // the swatch colour is the colour of the data
  const bg = await p.locator(".gr-rows > details").first().locator("summary .swatch").evaluate((e) => getComputedStyle(e).backgroundColor);
  eq(bg, "rgb(255, 255, 255)", "swatch colour");
  await context.close();
});

await check("G13", "an open row: set date, end date, height, sector and second colour; a null value shows no line; no link, no setter", async () => {
  const { p, context } = await view([GYM_A]);
  const open = async (name) => {
    const d = p.locator(".gr-rows > details", { hasText: name }).first();
    await d.locator("summary").click();
    return d.locator(".dr-desc").innerText();
  };
  const a = await open("Test Alpha");
  for (const w of ["Set", "21 Aug 2026", "Ends", "24 Feb 2027", "Height", "15 m", "Sector", "Main Area"]) if (!a.includes(w)) throw new Error(`Alpha lacks "${w}": ${a}`);
  if (a.includes("Second colour")) throw new Error("Alpha has a second colour line");
  const d = await open("Test Delta");
  if (!/Second colour\s*white/.test(d)) throw new Error(`Delta: ${d}`);
  const g = await open("Test Golf");
  for (const w of ["Sector", "Height", "Set", "Ends"]) if (g.includes(w)) throw new Error(`Golf shows "${w}": ${g}`);
  if (await p.locator("#app a").count()) throw new Error("a link in Available routes");
  if ((await text(p)).includes("Test Setter")) throw new Error("setter shown");
  if (SHOTS) {
    const el = p.locator(".gr-rows > details", { hasText: "Test Delta" }).first();
    await el.scrollIntoViewIfNeeded();
    await p.screenshot({ path: join(SHOTS, "gym-routes-open-row-light.png"), fullPage: false });
  }
  await context.close();
});

await check("G7", "text from the list shows as text: no element comes from a name or a sector", async () => {
  const { p, context } = await view([GYM_A]);
  await p.locator(".gr-kind button", { hasText: "Boulders" }).click();
  const html = await p.locator(".gr-rows > details", { hasText: "Test</b>" }).first().evaluate((d) => ({ name: d.querySelector(".gr-name").innerHTML, imgs: d.querySelectorAll(".gr-name *, .dr-desc *:not(dl):not(dt):not(dd)").length }));
  eq(html.imgs, 0, "elements from text");
  if (!html.name.includes("&lt;b&gt;")) throw new Error(html.name);
  await p.locator(".gr-rows > details", { hasText: "Test</b>" }).first().locator("summary").click();
  if (!(await p.locator("#app").innerText()).includes("<i>Hall</i>")) throw new Error("sector not shown as text");
  eq(await p.locator("#app img, #app i").count(), 0, "img or i in the page");
  await context.close();
});

await check("G12", "the columns Grade, Logs and Best under a header row; Logs counts the logs; Best shows a result pill for each rope (full for lead, open for top-rope), a dash without a pill", async () => {
  const { p, context } = await view([GYM_A]);
  eq(await p.locator(".gr-head").evaluate((h) => [...h.children].map((c) => c.textContent).filter(Boolean)), ["Grade", "Logs", "Best"], "header");
  const cols = (name) => p.locator(".gr-rows > details", { hasText: name }).first().evaluate((d) => ({
    grade: d.querySelector(".gr-grade").textContent, logs: d.querySelector(".gr-logs").textContent,
    pills: [...d.querySelectorAll(".gr-best .res:not(.none)")].map((x) => x.textContent), labels: [...d.querySelectorAll(".gr-best .res:not(.none)")].map((x) => x.getAttribute("aria-label")),
    fills: [...d.querySelectorAll(".gr-best .res:not(.none)")].map((x) => x.classList.contains("full") ? "full" : x.classList.contains("open") ? "open" : "?"),
  }));
  eq(await cols("Test Alpha"), { grade: "4c", logs: "3", pills: ["FL", "Go"], labels: ["Best result top-rope flash", "Best result lead go"], fills: ["open", "full"] }, "Alpha");
  eq((await cols("Test Charlie")).pills, ["OS"], "Charlie");
  eq(await cols("Test Delta"), { grade: "5a", logs: "1", pills: [], labels: [], fills: [] }, "log without result");
  eq((await cols("Test Delta").then(() => p.locator(".gr-rows > details", { hasText: "Test Delta" }).first().locator(".gr-best").textContent())), "–", "dash");
  eq((await cols("Test Bravo")).logs, "1", "Bravo");
  eq((await cols("Test Golf")).logs, "0", "no logs");
  await p.locator("details.gr-import").waitFor({ state: "attached" });
  await p.locator(".gr-kind button", { hasText: "Boulders" }).click();
  eq(await cols("Test Hotel").then((c) => [c.pills, c.fills]), [["RP"], ["open"]], "boulder pill");
  await context.close();
});

await check("G14", "the logs of a gym route are the logs with its 8a.nu id: a gym route without a log shows 0 and a dash", async () => {
  const { p, context } = await view([GYM_A], "2026-12-20", {}, []);
  eq(await p.locator(".gr-rows > details .gr-logs").allTextContents().then((a) => [...new Set(a)]), ["0"], "all zero");
  eq(await p.locator(".gr-rows > details .gr-best").allTextContents().then((a) => [...new Set(a)]), ["–"], "all dash");
  await context.close();
});

await check("G29", "the chip Not sent only hides the sent gym routes, works with the other filters, keeps the focus", async () => {
  const { p, context } = await view([GYM_A], "2026-12-20", {}, LOGS, { fresh: true });
  const chip = p.getByRole("button", { name: "Not sent only" });
  eq(await chip.getAttribute("aria-pressed"), "true", "starts pressed (H6)");
  const after = await rows(p);
  await chip.click();
  eq(await p.evaluate(() => document.activeElement.textContent), "Not sent only", "focus");
  const before = await rows(p);
  await chip.click();
  for (const n of ["Test Alpha", "Test Charlie"]) if (after.includes(n)) throw new Error(`${n} stays`);
  for (const n of ["Test Bravo", "Test Delta", "Test Golf"]) if (!after.includes(n)) throw new Error(`${n} is gone`);
  await wallChip(p, "Wall 1").click();
  eq(await rows(p), ["Test Bravo"], "with a wall");
  await wallChip(p, "Wall 1").click();
  await p.locator(".gr-kind button", { hasText: "Boulders" }).click();
  eq(await chip.getAttribute("aria-pressed"), "true", "a switch of the kind keeps the chip");
  const b = await rows(p);
  if (b.includes("Test Hotel") || !b.includes("Test India")) throw new Error(b.join());
  await chip.click();
  eq((await rows(p)).includes("Test Hotel"), true, "released");
  eq(before.length > after.length, true, "count");
  for (const width of [375, 320]) {
    await p.setViewportSize({ width, height: 740 });
    eq(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `no overflow at ${width}`);
  }
  await context.close();
});

await check("G30", "logs that did not load: no columns, no chip, and the message", async () => {
  const { p, context } = await view([GYM_A], "2026-12-20", {}, null);
  eq(await p.locator(".gr-head, .gr-logs, .gr-best").count(), 0, "no columns");
  eq(await p.getByRole("button", { name: "Not sent only" }).count(), 0, "no chip");
  if (!(await text(p)).includes("The logs did not load. Try again later.")) throw new Error("no message");
  eq((await rows(p)).length > 0, true, "the list shows");
  await context.close();
});

await check("G15", "with two lists a choice \"Gym\" comes first; with one list there is none", async () => {
  const one = await view([GYM_A]);
  eq(await one.p.locator("#gr-gym").count(), 0, "no choice with one list");
  await one.context.close();
  const { p, context } = await view([GYM_A, OTHER]);
  eq(await p.locator("#gr-gym option").allTextContents(), ["Gym A", "Gym B"], "gym choice");
  eq(await p.locator(".gr-sum").textContent(), "Gym A · list of 19 Dec 2026 · 6 ropes · 4 boulders", "first list");
  await p.locator("#gr-gym").selectOption({ label: "Gym B" });
  eq(await p.locator(".gr-sum").textContent(), "Gym B · list of 10 Dec 2026 · 4 ropes · 0 boulders", "second list");
  eq(await rows(p), ["Other 1", "Other 2", "Other 3", "Other 4"], "rows of the second list");
  await context.close();
});

await check("G4", "an import: the list is saved under the Catalog gym, the status shows the counts, the list shows, the text area is empty", async () => {
  const { p, context } = await view([]);
  await paste(p, fixtureText);
  await p.locator(".gr-status").filter({ hasText: "Imported Gym A: 6 ropes and 4 boulders (2 hidden after their end date)." }).waitFor({ timeout: 5000 });
  const saves = await p.evaluate(() => window.__saves);
  eq(saves.length, 1, "saves");
  eq([saves[0].gym, saves[0].gym_routes.length], ["nl-gym-a-city-a", 12], "saved list");
  if (JSON.stringify(saves[0]).includes("Test Setter")) throw new Error("setter saved");
  eq(await p.locator(".gr-sum").textContent(), "Gym A · list of 19 Dec 2026 · 6 ropes · 4 boulders", "list shows");
  eq(await p.locator("#gr-text").inputValue(), "", "text area");
  if (await p.locator(".gr-empty").isVisible()) throw new Error("the empty message stays");
  await context.close();
});

await check("G5", "an import replaces the whole list of that gym and leaves the list of another gym", async () => {
  const { p, context } = await view([GYM_A, OTHER]);
  const d = structuredClone(fixture);
  d.extracted_at = "2026-12-20T10:00:00Z";
  d.routes = d.routes.slice(0, 3);
  d.routes[0].name = "New Alpha";
  await paste(p, JSON.stringify(d));
  await p.locator(".gr-status", { hasText: "Imported Gym A: 3 ropes and 0 boulders." }).waitFor({ timeout: 5000 });
  eq(await rows(p), ["New Alpha", "Test Bravo", "Test Charlie"], "replaced");
  eq(await p.locator("#gr-gym option").allTextContents(), ["Gym A", "Gym B"], "other list stays");
  await p.locator("#gr-gym").selectOption({ label: "Gym B" });
  eq(await rows(p), ["Other 1", "Other 2", "Other 3", "Other 4"], "other list unchanged");
  await context.close();
});

await check("G6", "a refused import shows its reason in the alert, saves nothing and keeps the list", async () => {
  const { p, context } = await view([GYM_A]);
  const before = await rows(p);
  const cases = [
    ["not json {", "not JSON"],
    [JSON.stringify({ ...fixture, extracted_at: "2026-12-01T00:00:00Z" }), "older than the stored list"],
  ];
  for (const [t, word] of cases) {
    await paste(p, t);
    await p.locator(".gr-alert", { hasText: word }).waitFor({ timeout: 5000 });
    eq(await p.locator(".gr-alert").getAttribute("role"), "alert", "role");
  }
  eq(await p.evaluate(() => window.__saves.length), 0, "no save");
  eq(await rows(p), before, "list stays");
  await paste(p, fixtureText);
  await p.locator(".gr-status", { hasText: "Imported" }).waitFor({ timeout: 5000 });
  eq((await p.locator(".gr-alert").innerText()).trim(), "", "the alert clears on a good import");
  await context.close();
});

await check("G8", "a failed write shows the message and keeps the list; a failed read shows the message and no import control", async () => {
  const { p, context } = await view([]);
  await p.evaluate(() => { window.__fail = { code: "unavailable" }; });
  await paste(p, fixtureText);
  await p.locator(".gr-alert", { hasText: "The list was not saved. Check the connection and try again." }).waitFor({ timeout: 5000 });
  if (!(await p.locator(".gr-empty").isVisible())) throw new Error("the list shows after a failed write");
  if (!(await p.getByRole("button", { name: "Import", exact: true }).isEnabled())) throw new Error("Import stays disabled");
  await context.close();
  const c = await browser.newContext();
  const q = await c.newPage();
  await q.setContent('<main id="app"></main>');
  await q.addScriptTag({ path: bundle });
  await q.evaluate(() => document.getElementById("app").replaceChildren(...window.GymView.renderAvailableRoutesFailed()));
  const t = await q.locator("#app").innerText();
  if (!t.includes("The gym route lists did not load. Try again later.")) throw new Error(t);
  if (await q.locator("textarea, button").count()) throw new Error("an import control after a failed read");
  await c.close();
});

await check("G19", "Available routes has no horizontal scroll at 375 px and 320 px, with the list, an open row and the import panel", async () => {
  for (const width of [375, 320]) {
    const { p, context } = await view([GYM_A, OTHER], "2026-12-20", { viewport: { width, height: 740 } });
    await p.locator(".gr-rows > details").first().locator("summary").click();
    await p.locator("details.gr-import > summary").click();
    await p.locator("#gr-text").fill(fixtureText);
    const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (o > 0) throw new Error(`overflows by ${o}px at ${width}`);
    await context.close();
  }
});

// ---- The top of the Gym routes section (point 2: only two gym routes showed on a phone), the import card, and what must stay in view.
const WALLS = ["Wall 1", "Wall 2", "Wall 4", "Wall 3", "Wall 5 with a long name"]; // generic wall names, some long
const BOULDER_WALL = "Boulder Wall 1";
// A made-up list with the shape of the real one: n ropes on the five real walls and 10 boulders on one wall.
const bigData = (n) => {
  const d = structuredClone(fixture);
  d.routes = [
    ...Array.from({ length: n }, (_, i) => ({ ...fixture.routes[0], id: 5000 + i, name: `Rope ${i + 1}`, wall: WALLS[i % 5], expires_at: "2027-02-24T09:37:12Z", grade: ["4a", "5a", "6a", "6b+"][i % 4] })),
    ...Array.from({ length: 10 }, (_, i) => ({ ...fixture.routes[7], id: 6000 + i, name: `Boulder ${i + 1}`, wall: BOULDER_WALL, expires_at: "2027-02-24T09:37:12Z" })),
  ];
  return d;
};
const BIG = listOf(bigData(113));
const BAR = 125; // the height of the sticky bar of the app at 375 px (measured on the real bar); the fixture page has none
const spacer = (p) => p.evaluate((h) => { const d = document.createElement("div"); d.style.height = h + "px"; document.body.prepend(d); }, BAR);
const box = (p, sel) => p.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });
// The page scrolls smoothly: wait until the scroll position stays the same for a few frames.
const settle = (p) => p.evaluate(() => new Promise((done) => { let last = -1, n = 0; const tick = () => { if (scrollY === last) { if (++n >= 6) return done(); } else { n = 0; last = scrollY; } requestAnimationFrame(tick); }; tick(); }));
const inView = async (p, sel) => { const r = await box(p, sel); const h = await p.evaluate(() => window.innerHeight); return r.top >= 0 && r.bottom <= h; };

await check("G11", "the kind and the wall are chip groups, the maximum grade is a select field; the real wall names fit and wrap, at 375 and 320 px", async () => {
  for (const width of [375, 320]) {
    const { p, context } = await view([BIG], "2026-12-20", { viewport: { width, height: 740 } });
    eq(await p.locator(".gr-kind button").allTextContents(), ["Ropes", "Boulders"], "kind chips");
    for (const w of WALLS) if ((await wallChip(p, w).count()) !== 1) throw new Error(`no wall chip ${w}`);
    eq(await p.locator("#gr-wall").count(), 0, "no wall select");
    eq(await p.locator(".gr-wall").getAttribute("role"), "group", "wall group role");
    eq(await p.locator(".gr-wall").getAttribute("aria-label"), "Wall", "wall group label");
    eq(await p.locator(".gr-wall-label").textContent(), "Wall", "visible label");
    eq(await p.locator("#gr-grade").evaluate((e) => e.tagName), "SELECT", "grade control");
    eq(await p.getByLabel("Max grade", { exact: true }).count(), 1, "grade label");
    const g = await box(p, "#gr-grade");
    if (Math.abs(g.bottom - g.top - 32) > 0.5) throw new Error(`the select is ${g.bottom - g.top} px high, not 32`);
    const tops = new Set();
    for (const c of await p.locator(".gr-wall button").all()) { const r = await c.evaluate((e) => { const b = e.getBoundingClientRect(); return { top: Math.round(b.top), left: b.left, right: b.right }; }); tops.add(r.top); if (r.left < 0 || r.right > width) throw new Error(`a wall chip leaves the screen at ${width}`); }
    if (tops.size < 2) throw new Error(`the wall chips do not wrap at ${width}`);
    await p.locator(".gr-kind button", { hasText: "Boulders" }).click();
    eq(await p.locator(".gr-wall button").allTextContents(), [BOULDER_WALL], "boulder wall chip");
    eq(await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, `overflow at ${width}`);
    await context.close();
  }
});

await check("G11", "with the real shape of the list at 375 x 740 and the bar above, the first row starts above the fold and at least two rows show", async () => {
  const { p, context } = await view([BIG]);
  await spacer(p);
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "gym-routes-filters-375.png") }); }
  const r = await p.evaluate(() => { const h = window.innerHeight; const rs = [...document.querySelectorAll(".gr-rows > details")].map((d) => d.getBoundingClientRect()); return { first: Math.round(rs[0].top), full: rs.filter((x) => x.bottom <= h).length }; });
  if (r.first >= 740 - 70 || r.full < 2) throw new Error(`first row at ${r.first}px, ${r.full} rows show`);
  await context.close();
});

await check("G3", "without a list the import card stands on top and open; with a list it stands below the list and closed", async () => {
  const none = await view([]);
  eq(await none.p.locator("details.gr-import").evaluate((d) => d.open), true, "open without list");
  eq(await none.p.evaluate(() => { const a = document.querySelector("details.gr-import"), b = document.querySelector(".gr-empty"); return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) || !!(b.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING); }), true, "both in the page");
  await none.context.close();
  const { p, context } = await view([GYM_A]);
  eq(await p.locator("details.gr-import").evaluate((d) => d.open), false, "closed with a list");
  const order = await p.evaluate(() => { const card = document.querySelector("details.gr-import"); const rows = document.querySelector(".gr-rows"); const sum = document.querySelector(".gr-sum"); return { afterRows: !!(rows.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING), afterSum: !!(sum.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING) }; });
  eq(order, { afterRows: true, afterSum: true }, "the card follows the list");
  await context.close();
  // A first import moves the card from the top to below the list.
  const first = await view([]);
  await paste(first.p, fixtureText);
  await first.p.locator(".gr-status", { hasText: "Imported" }).waitFor({ timeout: 5000 });
  eq(await first.p.evaluate(() => { const card = document.querySelector("details.gr-import"); return !!(document.querySelector(".gr-rows").compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING); }), true, "below after the first import");
  await first.context.close();
});

await check("G4", "pressed at the bottom of a long list, a good import leaves the status, the summary line and the first rows in view, with the focus on the summary line", async () => {
  const { p, context } = await view([BIG]);
  await spacer(p);
  const d = structuredClone(fixture);
  d.extracted_at = "2026-12-20T09:00:00Z";
  await p.locator("details.gr-import > summary").click();
  await p.locator("#gr-text").fill(JSON.stringify(d));
  await p.locator("details.gr-import").scrollIntoViewIfNeeded();
  await p.getByRole("button", { name: "Import", exact: true }).scrollIntoViewIfNeeded();
  if ((await p.evaluate(() => window.scrollY)) < 1000) throw new Error("the page did not scroll down to the card");
  await p.getByRole("button", { name: "Import", exact: true }).click();
  await p.locator(".gr-status", { hasText: "Imported" }).waitFor({ timeout: 5000 });
  await p.waitForFunction(() => document.activeElement?.classList.contains("gr-info"));
  await settle(p);
  for (const sel of [".gr-status", ".gr-info"]) {
    const r = await box(p, sel);
    if (r.top < BAR || r.bottom > 740) throw new Error(`${sel} is out of view or under the bar: ${JSON.stringify(r)}`);
  }
  const first = await box(p, ".gr-rows > details");
  if (first.top > 740) throw new Error("the list is not in view");
  await context.close();
});

await check("G6", "pressed at the bottom of a long list, a refused import shows its alert at the card, in view", async () => {
  const { p, context } = await view([BIG]);
  await spacer(p);
  await p.locator("details.gr-import > summary").click();
  await p.locator("#gr-text").fill("not json");
  await p.getByRole("button", { name: "Import", exact: true }).scrollIntoViewIfNeeded();
  await p.getByRole("button", { name: "Import", exact: true }).click();
  await p.locator(".gr-alert", { hasText: "not JSON" }).waitFor({ timeout: 5000 });
  await settle(p);
  const r = await box(p, ".gr-alert");
  if (r.top < BAR || r.bottom > 741) throw new Error(`the alert is out of view: ${JSON.stringify(r)}`);
  eq(await p.locator("details.gr-import .gr-alert").count(), 1, "the alert is in the import card");
  await context.close();
});

await check("G6", "an import date more than a day after the clock is refused with a plain message; the clock is the one the page gets", async () => {
  const { p, context } = await view([]);
  await paste(p, JSON.stringify({ ...fixture, extracted_at: "2026-12-22T00:00:00Z" }));
  await p.locator(".gr-alert", { hasText: "clock" }).waitFor({ timeout: 5000 });
  eq(await p.evaluate(() => window.__saves.length), 0, "no save");
  await context.close();
});

await check("G8", "a failed write names its cause: the connection, a newer stored list, or no cause", async () => {
  const { p, context } = await view([]);
  const text = async (fail) => {
    await p.evaluate((f) => { window.__fail = f; document.querySelector(".gr-alert").replaceChildren(); }, fail);
    await paste(p, fixtureText);
    await p.waitForFunction(() => document.querySelector(".gr-alert")?.textContent && !document.querySelector(".gr-saving")?.textContent);
    return (await p.locator(".gr-alert").innerText()).trim();
  };
  const conn = await text({ code: "unavailable" });
  if (!conn.includes("Check the connection and try again.")) throw new Error(conn);
  const newer = await text({ code: "stored-newer" });
  if (!/newer list/.test(newer) || /connection/i.test(newer)) throw new Error(newer);
  for (const other of [{ code: "permission-denied" }, { code: "invalid-argument" }, {}]) {
    const m = await text(other);
    if (/connection|newer/i.test(m) || !m.startsWith("The list was not saved.")) throw new Error(`${JSON.stringify(other)}: ${m}`);
  }
  if (!(await p.getByRole("button", { name: "Import", exact: true }).isEnabled())) throw new Error("Import stays disabled");
  await context.close();
});

// F3: another read ends and main.ts renders the page again. The view of Available routes called again with the same lists keeps its state.
await check("G4", "a render that comes from another read keeps the pasted text, the filters, the open card and the result of an import", async () => {
  const { p, context } = await view([BIG]);
  const again = (fresh) => p.evaluate((f) => { window.__o.lists = f ? [...window.__o.lists] : window.__o.lists; document.getElementById("app").replaceChildren(window.__h, ...window.GymView.renderAvailableRoutes(window.__o)); return null; }, fresh);
  await p.evaluate(() => { const a = document.getElementById("app"); window.__h = a.firstChild; });
  // The helper `view` does not keep its options: rebuild them as main.ts would, with the same array every time.
  await p.evaluate(([l, g]) => { window.__o = { lists: l, gyms: g, now: "2026-12-20", clock: () => new Date("2026-12-20T12:00:00Z"), save: async (x) => { await new Promise((r) => setTimeout(r, window.__delay)); window.__saves.push(x); } }; document.getElementById("app").replaceChildren(window.__h, ...window.GymView.renderAvailableRoutes(window.__o)); }, [[BIG], gyms]);
  await wallChip(p, "Wall 3").click();
  await p.locator("details.gr-import > summary").click();
  await p.locator("#gr-text").fill("half pasted text");
  await again(false);
  eq(await p.locator("#gr-text").inputValue(), "half pasted text", "pasted text after a render");
  eq(await pressed(p, ".gr-wall"), ["Wall 3"], "wall after a render");
  eq(await p.locator("details.gr-import").evaluate((d) => d.open), true, "card stays open");
  // A render while a save runs, and after it ends: the result is in the page that shows.
  await p.evaluate(() => { window.__delay = 400; });
  await p.locator("#gr-text").fill(fixtureText);
  await p.getByRole("button", { name: "Import", exact: true }).click();
  await again(false);
  await p.locator(".gr-status", { hasText: "Imported" }).waitFor({ timeout: 5000 });
  eq(await p.locator(".gr-sum").textContent(), "Gym A · list of 19 Dec 2026 · 6 ropes · 4 boulders", "the new list shows");
  await again(false);
  if (!(await p.locator(".gr-status").innerText()).includes("Imported")) throw new Error("the result of the import is gone after a render");
  // Lists that come from a new read are new data: the view starts again.
  await again(true);
  eq(await p.locator("#gr-text").inputValue(), "", "a new read starts a new view");
  await context.close();
});

await check("G4", "a double click on Import saves once", async () => {
  const { p, context } = await view([]);
  await p.evaluate(() => { window.__delay = 400; });
  await p.locator("#gr-text").fill(fixtureText);
  await p.getByRole("button", { name: "Import", exact: true }).dblclick();
  await p.locator(".gr-status", { hasText: "Imported" }).waitFor({ timeout: 5000 });
  eq(await p.evaluate(() => window.__saves.length), 1, "saves");
  await context.close();
});

await check("H6", "the view starts with the chip Not sent only pressed and the sent gym routes hidden; without logs there is no chip", async () => {
  const { p, context } = await view([GYM_A], "2026-12-20", {}, LOGS, { fresh: true });
  eq(await pressed(p, ".gr-sent"), ["Not sent only"], "chip pressed");
  eq(await pressed(p, ".gr-wall"), [], "no wall chip pressed with no wall chosen before");
  const shown = await rows(p);
  for (const n of ["Test Alpha", "Test Charlie"]) if (shown.includes(n)) throw new Error(`${n} (sent) shows`);
  await p.getByRole("button", { name: "Not sent only" }).click();
  eq((await rows(p)).includes("Test Alpha"), true, "a tap on the pressed chip shows the sent gym routes");
  await context.close();
  const failedLogs = await view([GYM_A], "2026-12-20", {}, null, { fresh: true });
  eq(await failedLogs.p.getByRole("button", { name: "Not sent only" }).count(), 0, "no chip without logs");
  eq((await rows(failedLogs.p)).length, 6, "all ropes show without logs");
  await failedLogs.context.close();
});

await check("H7", "the wall chosen last starts pressed; a wall that the list lacks does not apply; a tap on a wall chip reports the wall, a release reports none", async () => {
  const first = await view([GYM_A], "2026-12-20", {}, LOGS, { fresh: true });
  const walls = await first.p.locator(".gr-wall button").allTextContents();
  eq(walls.length > 1, true, "the fixture has walls");
  await first.context.close();
  const { p, context } = await view([GYM_A], "2026-12-20", {}, LOGS, { fresh: true, lastWall: walls[1] });
  eq(await pressed(p, ".gr-wall"), [walls[1]], "the last wall starts pressed");
  const shown = await p.locator(".gr-rows > details .dr-short").allTextContents();
  eq([...new Set(shown)].every((w) => w === walls[1]), true, "the list shows that wall only");
  await wallChip(p, walls[1]).click();
  await wallChip(p, walls[0]).click();
  eq(await p.evaluate(() => window.__walls), [null, walls[0]], "reported walls: a release, then a choice");
  await context.close();
  const lacking = await view([GYM_A], "2026-12-20", {}, LOGS, { fresh: true, lastWall: "No such wall" });
  eq(await pressed(lacking.p, ".gr-wall"), [], "a wall that the list lacks does not apply");
  await lacking.context.close();
});


await check("G33", "Not sent only is a toggle chip with the check mark when pressed, the kind and wall chips are single-choice chips (L5) with no check mark; kind and Not sent only share a row; the label Wall is in the row of the wall chips; chips and select are 32 px high; the (i) button \"List details\" shows and hides the summary line; the kind stays one choice", async () => {
  for (const width of [375, 320]) {
    const { p, context } = await view([BIG], "2026-12-20", { viewport: { width, height: 812 } }, LOGS, { fresh: true });
    const all = p.locator(".gr-kind button, .gr-wall button, .gr-sent button");
    const n = await all.count();
    if (n < 4) throw new Error(`only ${n} chips`);
    for (let i = 0; i < n; i++) {
      const r = await all.nth(i).evaluate((e) => ({ toggle: e.classList.contains("chip") && e.classList.contains("toggle"), pressed: e.getAttribute("aria-pressed"), mark: getComputedStyle(e, "::before").content, h: e.getBoundingClientRect().height }));
      const isSent = await all.nth(i).evaluate((e) => !!e.closest(".gr-sent"));
      if (isSent !== r.toggle) throw new Error(`chip ${i}: toggle is ${r.toggle}, only Not sent only is a toggle chip`);
      if (Math.abs(r.h - 32) > 0.5) throw new Error(`chip ${i} is ${r.h}px high, not 32`);
      if (r.mark.includes("\u2713") !== (isSent && r.pressed === "true")) throw new Error(`chip ${i} check mark ${r.mark}, pressed ${r.pressed}`);
    }
    eq(await pressed(p, ".gr-kind"), ["Ropes"], "kind pressed");
    eq(await pressed(p, ".gr-sent"), ["Not sent only"], "sent pressed");
    const top = (sel) => p.locator(sel).first().evaluate((e) => Math.round(e.getBoundingClientRect().top));
    eq(await top(".gr-kind button"), await top(".gr-sent button"), "kind and Not sent only in one row");
    eq(await top(".gr-wall-label"), await top(".gr-wall button"), "label Wall in the row of the first wall chip");
    const sel = await p.locator("#gr-grade").evaluate((e) => ({ f: parseFloat(getComputedStyle(e).fontSize), h: e.getBoundingClientRect().height, l: document.querySelector('label[for="gr-grade"]').getBoundingClientRect().top - e.getBoundingClientRect().top }));
    if (sel.f < 16 || Math.abs(sel.h - 32) > 0.5) throw new Error(`select ${sel.f}px text, ${sel.h}px high`);
    // The (i) button: round, 32 px, at the right end of the kind row; the summary line is hidden at the start.
    const info = p.getByRole("button", { name: "List details", exact: true });
    const ib = await info.evaluate((e) => { const b = e.getBoundingClientRect(), k = e.closest(".gr-kind-row").getBoundingClientRect(); return { w: b.width, h: b.height, r: getComputedStyle(e).borderRadius, right: Math.round(k.right - b.right) }; });
    if (Math.abs(ib.w - 32) > 0.5 || Math.abs(ib.h - 32) > 0.5 || ib.right > 1) throw new Error(`the (i) button: ${JSON.stringify(ib)}`);
    eq(await info.getAttribute("aria-expanded"), "false", "(i) closed at the start");
    eq(await p.locator(".gr-sum").isVisible(), false, "the summary line is hidden at the start");
    await info.click();
    eq(await info.getAttribute("aria-expanded"), "true", "(i) open");
    eq(await p.locator(".gr-sum").isVisible(), true, "the line shows after a press");
    await p.locator(".gr-kind button", { hasText: "Boulders" }).click(); // a render keeps the state
    eq(await p.locator(".gr-sum").isVisible(), true, "the line stays after a render");
    await p.locator(".gr-kind button", { hasText: "Ropes" }).click();
    await p.getByRole("button", { name: "List details", exact: true }).click();
    eq(await p.locator(".gr-sum").isVisible(), false, "a second press hides the line");
    await p.locator(".gr-kind button", { hasText: "Ropes" }).click(); // a tap on the pressed kind keeps it pressed
    eq(await pressed(p, ".gr-kind"), ["Ropes"], "kind stays pressed");
    await p.locator(".gr-kind button", { hasText: "Boulders" }).click();
    eq(await pressed(p, ".gr-kind"), ["Boulders"], "kind switched");
    eq(await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, `overflow at ${width}`);
    await context.close();
  }
});

// G34: the first screen at 812 px high, in the real dialog of the dock (helpers-view.ts: the title and the Close footer take room).
// Before the compact layout: 2 rows at 375 px and 1 at 320 px (the layout of main, measured with this check).
await check("G34", "in the dialog at 375 x 812 at least 4 gym routes show fully above the footer, at 320 x 812 at least 3; a closed row is at least 44 px high; each row keeps swatch, card label, name, wall, grade, logs and best", async () => {
  for (const [width, min] of [[375, 4], [320, 3]]) {
    const context = await browser.newContext({ viewport: { width, height: 812 } });
    const p = await context.newPage();
    await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main id="app"></main>');
    await p.addStyleTag({ path: SRC + "style.css" });
    await p.addScriptTag({ path: join(out, "v", "gv.iife.js") });
    await p.addScriptTag({ path: join(out, "h", "hv.iife.js") });
    await p.evaluate(([l, g, lg]) => {
      const dock = window.HelpersView.mountHelpers({ build: (id) => id === "routes" ? window.GymView.renderAvailableRoutes({ lists: l, gyms: g, now: "2026-12-20", logs: lg, save: async () => {}, clock: () => new Date("2026-12-20T12:00:00Z") }) : [] });
      dock.show("training");
    }, [[BIG], gyms, LOGS]);
    await p.getByRole("button", { name: "Available routes", exact: true }).click();
    await p.locator("dialog#helper-routes .gr-rows > details").first().waitFor();
    const r = await p.evaluate(() => {
      const d = document.querySelector("dialog#helper-routes");
      const limit = Math.min(window.innerHeight, d.querySelector(".helper-foot").getBoundingClientRect().top);
      const ds = [...d.querySelectorAll(".gr-rows > details")];
      const parts = [".swatch", ".gr-card", ".gr-name", ".dr-short", ".gr-grade", ".gr-logs", ".gr-best"];
      return { full: ds.filter((x) => x.getBoundingClientRect().bottom <= limit).length, minH: Math.min(...ds.map((x) => x.querySelector("summary").getBoundingClientRect().height)), lacking: ds.filter((x) => parts.some((q) => !x.querySelector(q))).length };
    });
    console.log(`G34 count at ${width} px: ${r.full}`);
    if (r.full < min) throw new Error(`${r.full} gym routes on the first screen at ${width} px, need ${min}`);
    if (r.minH < 43.5) throw new Error(`a closed row is ${r.minH}px high`);
    eq(r.lacking, 0, "rows with a missing part");
    await context.close();
  }
});

// Screenshots: 375 px, light and dark: the empty state, the import, the list and an open row.
if (SHOTS) {
  mkdirSync(SHOTS, { recursive: true });
  for (const scheme of ["light", "dark"]) {
    const shot = async (name, lists, act) => {
      const { p, context } = await view(lists, "2026-12-20", { colorScheme: scheme });
      if (act) await act(p);
      await p.screenshot({ path: join(SHOTS, `gym-routes-${name}-${scheme}.png`), fullPage: true });
      await context.close();
    };
    for (const w of [375, 320]) { // the dialog with a real-sized list, 812 px high
      const { p, context } = await view([BIG], "2026-12-20", { colorScheme: scheme, viewport: { width: w, height: 812 } });
      await p.screenshot({ path: join(SHOTS, `big-${w}-${scheme}.png`) });
      await context.close();
    }
    await shot("empty", []);
    await shot("import", [GYM_A], async (p) => { await p.locator("details.gr-import > summary").click(); await p.locator("#gr-text").fill(fixtureText.slice(0, 400)); await p.getByRole("button", { name: "Import", exact: true }).click(); await p.locator(".gr-alert", { hasText: "not" }).waitFor(); });
    await shot("list", [GYM_A, OTHER]);
    await shot("best-rows", [GYM_A]);
    await shot("best-chip", [GYM_A], async (p) => { await p.getByRole("button", { name: "Not sent only" }).click(); });
    await shot("open-row", [GYM_A], async (p) => { await p.locator(".gr-rows > details", { hasText: "Test Delta" }).first().locator("summary").click(); });
  }
}

await check("V6", "with a dark system, Available routes uses the dark tokens", async () => {
  const { p, context } = await view([GYM_A], "2026-12-20", { colorScheme: "dark" });
  await darkTokens(p, "Available routes", [{ selector: ".gr-rows > details", prop: "backgroundColor", isNot: "rgb(255, 255, 255)" }]);
  await context.close();
});

await browser.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
