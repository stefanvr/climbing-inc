// Drives S1 to S3, S5 to S14, S16 and S21 (scenarios/track/session.md) on a fixture page: the Session view function of
// src/session-view.ts with a fake store that the check controls, rendered with the stylesheet of the app, without
// sign-in and without the emulators. Every date is fixed: NOW is the current date of the page, and no check reads the
// real clock. Set SESSION_VIEW_SHOTS to a folder to write screenshots (375 px).
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { fixtureBasecamp, fixturePlan, trackGyms } from "./lib/track-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const real = fixturePlan();
const basecamp = fixtureBasecamp();
const gyms = trackGyms();
const SHOTS = process.env.SESSION_VIEW_SHOTS;
const NOW = "2026-12-22"; // a Tuesday of week B: the climbing rhythm gives technique
const T = { timeout: 5000 };

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "session-view-"));
const bundle = async (entry, name, file) => {
  await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, file), emptyOutDir: true, minify: false, lib: { entry: SRC + entry, name, formats: ["iife"], fileName: file } } });
  return join(out, file, `${file}.iife.js`);
};
const viewJs = await bundle("session-view.ts", "SessionView", "sv");
const keepJs = await bundle("keep-focus.ts", "KeepFocus", "kf");
const routesJs = await bundle("routes.ts", "Routes", "rt");
const sessionJs = await bundle("session.ts", "Session", "se");
const routeJs = await bundle("route-log.ts", "RouteLog", "rl");

const browser = await launchOffline(chromium);
// A page as the app has it. The fake store keeps the sessions in `__db`, records every call in `__calls`, and settles a
// call at once unless the check holds it (`__hold`) or makes it fail (`__fail`, an error code).
const view = async ({ plan = real, bc = basecamp, db = {}, now = NOW, date = null, visited = [], opts = {}, width = Number(process.env.SHOT_WIDTH) || 375, auto = true } = {}) => {
  const context = await browser.newContext({ viewport: { width, height: 740 }, ...opts });
  const p = await context.newPage();
  p.errors = [];
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="bar"></div><main class="wrap"><section id="app"></section></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  for (const f of [viewJs, keepJs, routesJs, sessionJs, routeJs]) await p.addScriptTag({ path: f });
  // Sections start closed on an earlier date and the Add route form always (S22, R24); the checks of the fields open each one once, as it appears.
  if (auto) await p.evaluate(() => { const seen = new WeakSet(); const open = () => document.querySelectorAll("details.fold-card").forEach((d) => { if (!seen.has(d)) { seen.add(d); d.open = true; } }); const t = document.getElementById("r-tab-add"); if (t && t.getAttribute("aria-pressed") !== "true") t.click(); new MutationObserver(open).observe(document, { childList: true, subtree: true }); });
  await p.evaluate(([pl, b, g, n, d, v, dt]) => {
    const mk = (t, a) => Object.assign(document.createElement(t), a);
    const track = window.Routes.GROUPS.find((x) => x.id === "track");
    const main = mk("div", { className: "row main" });
    for (const x of window.Routes.GROUPS) main.append(mk("a", { href: "#" + x.id, textContent: x.label, className: x === track ? "in-group" : "" }));
    const sub = mk("div", { className: "row sub" });
    for (const v of track.views) { const a = mk("a", { href: "#" + v.id, textContent: v.label }); if (v.id === "session") a.setAttribute("aria-current", "page"); sub.append(a); }
    const nav = mk("nav", { className: "top" });
    nav.append(main, sub);
    document.getElementById("bar").append(nav);
    window.__db = structuredClone(d);
    window.__visited = v;
    window.__calls = [];
    window.__hold = { read: false, save: false };
    window.__fail = { read: null, save: null };
    const settle = (c) => {
      const code = window.__fail[c.type];
      if (code) { c.rej(Object.assign(new Error(c.type + " failed"), { code })); return; }
      if (c.type === "read") c.res(structuredClone(window.__db[c.date] ?? null));
      else { window.__db[c.date] = structuredClone(c.session); c.res(undefined); }
    };
    window.__settle = (type) => { for (const c of window.__calls.filter((x) => x.type === type && !x.done)) { c.done = true; settle(c); } };
    const call = (type, date, session) => new Promise((res, rej) => {
      const c = { type, date, session, res, rej, done: false };
      window.__calls.push(c);
      if (!window.__hold[type]) { c.done = true; settle(c); }
    });
    window.__store = window.Session.orderedSessionStore({ read: (date) => call("read", date), save: (date, s) => call("save", date, s), visited: () => Promise.resolve(window.__visited) });
    // The routes have their own check (route-log-view.check.mjs): here the store holds no route.
    window.__routes = window.RouteLog.orderedRouteStore({ read: () => Promise.resolve([]), add: () => Promise.reject(new Error("no")), change: () => Promise.reject(new Error("no")), remove: () => Promise.reject(new Error("no")), walls: () => Promise.resolve([]), gyms: () => Promise.resolve([]) });
    window.__routeDrafts = new Map();
    window.__now = n;
    window.__state = { date: dt };
    window.__drafts = new Map();
    window.__inst = null;
    window.__show = () => {
      const h = mk("h1", { className: "view-title", textContent: "Session" });
      window.__inst = window.SessionView.showSession(window.__inst, { plan: pl, basecamp: b, gyms: g, date: window.__state.date ?? window.__now, now: window.__now, store: window.__store, drafts: window.__drafts, routes: window.__routes, routeDrafts: window.__routeDrafts, onDate: (x) => { window.__state.date = x; } });
      window.KeepFocus.replaceKeepingFocus(document.getElementById("app"), [h, ...window.__inst.kids]);
    };
    window.__leave = () => { window.__inst = null; document.getElementById("app").replaceChildren(); };
    window.__show();
  }, [plan, bc, gyms, now, db, visited, date]);
  return { p, context };
};
const fold = (p) => p.locator("#app details.s-fold");
const foldSummary = (p) => p.locator("#app details.s-fold > summary");
const sumText = (p) => p.locator("#app details.s-fold .fold-sum").evaluate((e) => ({ text: e.textContent, shown: getComputedStyle(e).display !== "none" }));
const isOpen = (p) => fold(p).evaluate((d) => d.open);
const ready = (p) => p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "ready", null, T);
const dateText = (p) => p.locator(".daynav .datetext").innerText();
const calls = (p, type) => p.evaluate((t) => window.__calls.filter((c) => c.type === t).map((c) => [c.date, c.session ?? null]), type);
const stored = (p, date = NOW) => p.evaluate((d) => window.__db[d] ?? null, date);
const group = (p, name) => p.getByRole("group", { name, exact: true });
const chip = (p, g, name) => group(p, g).getByRole("button", { name, exact: true });
const pressed = (p, g) => group(p, g).locator('button[aria-pressed="true"]').allInnerTexts();
const scale = (p, name) => group(p, name).getByRole("radio");
const checked = (p, name) => group(p, name).locator("input:checked").evaluateAll((l) => l.map((i) => i.value));
const save = (p) => p.getByRole("button", { name: "Save", exact: true });
const note = (p) => p.getByLabel("Note (optional)");
const alertText = (p) => p.locator("#app .s-alert").innerText();
const status = (p) => p.locator("#app #s-status").innerText();
const unsaved = (p) => p.getByText("Not saved yet.", { exact: true }).count();
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shot = async (p, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `session-view-${name}${process.env.SHOT_WIDTH ? "-w" + process.env.SHOT_WIDTH : ""}.png`) }); } };
const SYM = { fingers: "none", ankle: "none", knee: "none", fatigue: "none" };
const rec = (date, over = {}) => ({ date, location: "location-a", gym_slug: "nl-gym-a-city-a", focus: "projecting", intensity: "hard", additions: ["bouldering"], feel: 3, lead_confidence: null, symptoms: { ...SYM, knee: "mild" }, note: "Stored note.", ...over });

await check("S1", "the page has the heading, the date bar and the form with the legend, the fields in order and the button Save; no import", async () => {
  const { p, context } = await view();
  await ready(p);
  eq(await p.locator("h1").innerText(), "Session", "heading");
  eq(await dateText(p), "Tue 22 Dec 2026", "date");
  eq(await p.locator("#app .s-form legend").innerText(), "Climbing session", "legend");
  const labels = await p.locator("#app .s-form .field > .lab, #app .s-form .field > label").allInnerTexts();
  eq(labels, ["Location", "Focus", "Intensity", "Additions", "Feel", "Lead confidence", "Symptoms", "Note (optional)"], "field order");
  await save(p).waitFor(T);
  eq(await p.locator("nav .row.sub a[aria-current=page]").innerText(), "Session", "nav");
  const text = await p.locator("#app").innerText();
  for (const w of ["Import"]) if (text.includes(w)) throw new Error(`"${w}" shows`);
  await shot(p, "empty-fixture");
  await context.close();
});
await check("S2", "Location shows the Basecamp locations with climbing, the base location pressed; none without a record; one location still a group", async () => {
  const { p, context } = await view();
  await ready(p);
  eq(await group(p, "Location").getByRole("button").allInnerTexts(), ["Location A"], "chips");
  eq(await pressed(p, "Location"), ["Location A"], "pressed");
  await context.close();
  const two = structuredClone(basecamp);
  two.setup.locations.push({ id: "location-c", name: "Location C", activities: ["climbing"] });
  const t = await view({ bc: two });
  await ready(t.p);
  eq(await group(t.p, "Location").getByRole("button").allInnerTexts(), ["Location A", "Location C"], "two");
  await chip(t.p, "Location", "Location C").click();
  eq(await pressed(t.p, "Location"), ["Location C"], "one pressed at most");
  await t.context.close();
  const n = await view({ bc: null });
  await ready(n.p);
  eq(await group(n.p, "Location").getByRole("button").count(), 0, "no chip");
  await n.p.getByLabel("Other gym").selectOption("nl-gym-b-city-b");
  await save(n.p).click();
  await n.p.waitForFunction(() => window.__calls.some((c) => c.type === "save"), null, T);
  const s = await stored(n.p);
  eq([s.location, s.gym_slug], [null, "nl-gym-b-city-b"], "select only");
  await n.context.close();
});
await check("S3", "the select has the visited gyms first and the others after; chips and select exclude each other; a mapped gym is the chip", async () => {
  const { p, context } = await view({ visited: ["nl-gym-b-city-b", "be-gym-c-city-c"] });
  await ready(p);
  const sel = p.getByLabel("Other gym");
  const groups = await sel.evaluate((s) => [...s.children].map((c) => [c.tagName, c.label ?? c.textContent, c.tagName === "OPTGROUP" ? [...c.children].map((o) => o.textContent) : null]));
  eq(groups[0], ["OPTION", "", null], "empty choice first");
  eq(groups[1][1], "Visited gyms", "first group");
  eq(groups[1][2], ["Gym B", "Gym C"], "visited gyms in name order");
  eq(groups[2][1], "More gyms", "second group");
  eq(groups[2][2].length, gyms.length - 2, "all other gyms");
  const names = groups[2][2].map((x) => x.toLowerCase());
  eq(names, [...names].sort((a, b) => a.localeCompare(b, "en")), "name order");
  await sel.selectOption("nl-gym-b-city-b");
  eq(await pressed(p, "Location"), [], "no chip pressed after a gym");
  await chip(p, "Location", "Location A").click();
  eq(await sel.inputValue(), "", "select empty after a chip");
  await sel.selectOption("nl-gym-b-city-b");
  await sel.selectOption("");
  eq(await pressed(p, "Location"), ["Location A"], "the empty choice presses the base location");
  await sel.selectOption("nl-gym-a-city-a");
  eq([await pressed(p, "Location"), await sel.inputValue()], [["Location A"], ""], "the gym of the base location is the chip");
  await context.close();
  const none = await view();
  await ready(none.p);
  eq(await none.p.getByLabel("Other gym").locator("optgroup").evaluateAll((l) => l.map((o) => o.label)), ["More gyms"], "no visited group without a session");
  await none.context.close();
});
await check("S3", "at 375 px the select stands below the chips and does not overflow", async () => {
  const { p, context } = await view({ visited: ["nl-gym-b-city-b"] });
  await ready(p);
  const chips = await group(p, "Location").boundingBox(), sel = await p.getByLabel("Other gym").boundingBox();
  if (!(sel.y >= chips.y + chips.height - 1)) throw new Error(`select ${sel.y} is not below the chips ${chips.y + chips.height}`);
  eq(await overflow(p), 0, "overflow");
  await context.close();
});
await check("S4", "the focus of the plan is pressed; intensity, additions, feel and lead confidence are empty; symptoms none", async () => {
  for (const [d, f] of [["2026-12-22", ["Technique"]]]) {
    const { p, context } = await view({ now: d });
    await ready(p);
    eq((await pressed(p, "Focus")).map((x) => x.toLowerCase()), f.map((x) => x.toLowerCase()), d);
    eq([await pressed(p, "Intensity"), await pressed(p, "Additions"), await checked(p, "Feel"), await checked(p, "Lead confidence")], [[], [], [], []], `${d} empty`);
    for (const s of ["Fingers", "Ankle", "Knee", "Fatigue"]) eq(await pressed(p, s), ["none"], `${d} ${s}`);
    eq(await note(p).inputValue(), "", `${d} note`);
    await context.close();
  }
});
await check("S5", "the chip groups offer their lists; one chip of Focus and Intensity at most, a second press clears; Additions press one by one; the focus stays on the chip", async () => {
  const { p, context } = await view();
  await ready(p);
  eq(await group(p, "Focus").getByRole("button").allInnerTexts(), ["endurance", "projecting", "strength", "technique"], "focus");
  eq(await group(p, "Intensity").getByRole("button").allInnerTexts(), ["easy", "moderate", "hard"], "intensity");
  eq(await group(p, "Additions").getByRole("button").allInnerTexts(), ["lead", "bouldering"], "additions");
  await chip(p, "Focus", "strength").click();
  eq(await pressed(p, "Focus"), ["strength"], "moved");
  eq(await p.evaluate(() => document.activeElement?.textContent), "strength", "focus stays");
  await chip(p, "Focus", "strength").click();
  eq(await pressed(p, "Focus"), [], "cleared");
  await chip(p, "Intensity", "easy").click();
  await chip(p, "Intensity", "hard").click();
  eq(await pressed(p, "Intensity"), ["hard"], "intensity");
  await chip(p, "Additions", "bouldering").click();
  await chip(p, "Additions", "lead").click();
  eq(await pressed(p, "Additions"), ["lead", "bouldering"], "both, in list order");
  await chip(p, "Additions", "lead").click();
  eq(await pressed(p, "Additions"), ["bouldering"], "one cleared");
  await chip(p, "Additions").first().focus();
  await p.keyboard.press("Space");
  eq(await pressed(p, "Additions"), ["lead", "bouldering"], "the keyboard presses a chip");
  await context.close();
});
await check("S6", "the scales have 1 to 5, none checked; a second press clears, also by Space and Enter; arrows move; bad and great show; symptoms are rows of chips", async () => {
  const { p, context } = await view();
  await ready(p);
  eq(await scale(p, "Feel").evaluateAll((l) => l.map((i) => i.value)), ["1", "2", "3", "4", "5"], "feel values");
  eq(await scale(p, "Lead confidence").count(), 5, "lead values");
  eq(await p.locator("#app .scale-ends").innerText().then((t) => t.replace(/\s+/g, " ")), "bad great", "ends");
  await group(p, "Feel").getByText("4", { exact: true }).click();
  eq(await checked(p, "Feel"), ["4"], "checked");
  await group(p, "Feel").getByText("4", { exact: true }).click();
  eq(await checked(p, "Feel"), [], "cleared by a second press");
  await group(p, "Feel").getByText("2", { exact: true }).click();
  await scale(p, "Feel").nth(1).focus();
  await p.keyboard.press("Space");
  eq(await checked(p, "Feel"), [], "cleared by Space");
  await group(p, "Feel").getByText("2", { exact: true }).click();
  await p.keyboard.press("Enter");
  eq(await checked(p, "Feel"), [], "cleared by Enter");
  await group(p, "Lead confidence").getByText("3", { exact: true }).click();
  await p.keyboard.press("ArrowRight");
  eq(await checked(p, "Lead confidence"), ["4"], "arrow");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("value")), "4", "focus on the used control");
  await chip(p, "Fingers", "strong").click();
  eq(await pressed(p, "Fingers"), ["strong"], "symptom");
  eq(await group(p, "Knee").getByRole("button").allInnerTexts(), ["none", "mild", "strong"], "levels");
  eq(await note(p).evaluate((n) => n.tagName), "TEXTAREA", "note");
  await context.close();
});
await check("S7", "Save stores the session of the date and says Saved.; a form with only the defaults saves; after a reload the stored values show", async () => {
  const { p, context } = await view();
  await ready(p);
  await save(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq(await stored(p).then((s) => [s.date, s.location, s.gym_slug, s.focus]), [NOW, "location-a", "nl-gym-a-city-a", "technique"], "defaults only");
  await foldSummary(p).click(); // the save closed the section
  await chip(p, "Intensity", "easy").click();
  await chip(p, "Additions", "lead").click();
  await group(p, "Feel").getByText("4", { exact: true }).click();
  await group(p, "Lead confidence").getByText("2", { exact: true }).click();
  await chip(p, "Ankle", "mild").click();
  await note(p).fill("  Felt light.  ");
  await save(p).click();
  await p.waitForFunction(() => window.__calls.filter((c) => c.type === "save").length === 2, null, T);
  eq(await stored(p).then((s) => [s.intensity, s.additions, s.feel, s.lead_confidence, s.symptoms.ankle, s.note]), ["easy", ["lead"], 4, 2, "mild", "Felt light."], "the fields of the form");
  await p.evaluate(() => { window.__leave(); window.__show(); });
  await ready(p);
  eq([await pressed(p, "Intensity"), await checked(p, "Feel"), await note(p).inputValue(), await pressed(p, "Ankle")], [["easy"], ["4"], "Felt light.", ["mild"]], "after a reload");
  await context.close();
});
await check("S8", "a stored session shows its own values, not the defaults; a new save replaces it as a whole; a cleared value stays empty", async () => {
  const { p, context } = await view({ db: { [NOW]: rec(NOW) } });
  await ready(p);
  eq([await pressed(p, "Focus"), await pressed(p, "Intensity"), await pressed(p, "Additions"), await checked(p, "Feel"), await pressed(p, "Knee"), await note(p).inputValue()], [["projecting"], ["hard"], ["bouldering"], ["3"], ["mild"], "Stored note."], "stored values");
  await chip(p, "Focus", "projecting").click();
  await group(p, "Feel").getByText("3", { exact: true }).click();
  await note(p).fill("");
  await save(p).click();
  await p.waitForFunction(() => window.__calls.some((c) => c.type === "save"), null, T);
  eq(await stored(p), rec(NOW, { focus: null, feel: null, note: null }), "replaced as a whole");
  await p.evaluate(() => { window.__leave(); window.__show(); });
  await ready(p);
  eq([await pressed(p, "Focus"), await checked(p, "Feel"), await note(p).inputValue()], [[], [], ""], "cleared values stay empty");
  await context.close();
});
await check("S9", "two fast presses on Save store one session; the button keeps the focus; a note typed directly before the press is saved", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.evaluate(() => { window.__hold.save = true; });
  await note(p).fill("typed just before");
  await save(p).click();
  await save(p).click({ force: true }); // the button is aria-disabled while the save runs: Playwright would wait for it
  await save(p).press("Enter");
  eq((await calls(p, "save")).length, 1, "one save");
  eq(await p.evaluate(() => document.activeElement?.textContent), "Save", "focus on Save");
  await p.evaluate(() => { window.__hold.save = false; window.__settle("save"); });
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await stored(p)).note, "typed just before", "the note");
  eq((await calls(p, "save")).length, 1, "still one save");
  await foldSummary(p).click(); // the save closed the section
  await save(p).click();
  await p.waitForFunction(() => window.__calls.filter((c) => c.type === "save").length === 2, null, T);
  await context.close();
});
await check("S10", "a failed save shows the alert for a lost connection or another cause, keeps the input, lets Save work again and writes nothing later", async () => {
  const { p, context } = await view();
  await ready(p);
  await chip(p, "Intensity", "hard").click();
  await note(p).fill("keep me");
  await p.evaluate(() => { window.__fail.save = "unavailable"; });
  await save(p).click();
  await p.getByText("Not saved. Check the connection and try again.", { exact: true }).waitFor(T);
  eq(await status(p), "Not saved. Check the connection and try again.", "the message stands in the status line at the button");
  eq(await p.locator("#s-status").evaluate((s) => s.className), "err", "error style");
  eq(await alertText(p), "", "the top alert stays empty while the form is on the page");
  const sb = await save(p).boundingBox(), st = await p.locator("#s-status").boundingBox();
  if (Math.abs(st.y - sb.y) > 80) throw new Error(`the message is not at the button: ${st.y} and ${sb.y}`);
  eq(await stored(p), null, "nothing written");
  eq([await pressed(p, "Intensity"), await note(p).inputValue()], [["hard"], "keep me"], "input stays");
  await p.evaluate(() => { window.__fail.save = "internal"; });
  await save(p).click();
  await p.getByText("Not saved. Try again later.", { exact: true }).waitFor(T);
  eq(await status(p), "Not saved. Try again later.", "the other cause");
  await note(p).fill("keep me!");
  eq(await status(p), "", "the next change clears the message");
  await note(p).fill("keep me");
  await p.evaluate(() => { window.__fail.save = null; });
  eq(await stored(p), null, "nothing written when the network is back");
  eq((await calls(p, "save")).length, 2, "no retry by itself");
  await save(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await stored(p)).note, "keep me", "saved at last");
  eq(await alertText(p), "", "the alert is gone");
  await context.close();
});
await check("S10", "a save that fails after the climber left shows the alert with the date in the next view; the unsaved input is still there", async () => {
  const { p, context } = await view();
  await ready(p);
  await note(p).fill("slow one");
  await p.evaluate(() => { window.__hold.save = true; });
  await save(p).click();
  await p.getByRole("button", { name: "Previous day" }).click(); // a step during the save
  await ready(p);
  eq(await alertText(p), "", "no alert on another date");
  await p.evaluate(() => { window.__hold.save = false; window.__fail.save = "unavailable"; window.__settle("save"); });
  await p.getByText("Tue 22 Dec 2026: Not saved. Check the connection and try again.", { exact: true }).waitFor(T);
  await p.evaluate(() => { window.__fail.save = null; });
  await p.getByRole("button", { name: "Next day" }).click();
  await ready(p);
  eq(await note(p).inputValue(), "slow one", "the input is still there");
  eq(await unsaved(p), 1, "Not saved yet.");
  eq(await stored(p), null, "nothing written");
  // a failure after leaving the view shows in the next view
  await p.evaluate(() => { window.__hold.save = true; });
  await save(p).click();
  await p.evaluate(() => window.__leave());
  await p.evaluate(() => { window.__hold.save = false; window.__fail.save = "internal"; window.__settle("save"); });
  await p.evaluate(() => window.__show());
  await p.getByText("Tue 22 Dec 2026: Not saved. Try again later.", { exact: true }).waitFor(T);
  await context.close();
});
await check("S11", "the form is disabled while the session loads; a failed read shows the alert and no form; the read waits for a save of its date", async () => {
  const { p, context } = await view({ db: { [NOW]: rec(NOW) } });
  await ready(p);
  await p.evaluate(() => { window.__hold.read = true; });
  await p.getByRole("button", { name: "Next day" }).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  eq(await p.locator("#app .s-form").evaluate((f) => f.disabled), true, "disabled while loading");
  eq(await p.getByRole("button", { name: "Save", exact: true }).isDisabled(), true, "the controls are disabled");
  await p.evaluate(() => { window.__hold.read = false; window.__settle("read"); });
  await ready(p);
  eq(await p.locator("#app .s-form").evaluate((f) => f.disabled), false, "enabled");
  await p.evaluate(() => { window.__fail.read = "unavailable"; });
  await p.getByRole("button", { name: "Next day" }).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.getByText("The session of this day did not load. Try again later.", { exact: true }).waitFor(T);
  eq(await p.locator("#app .s-form, #app button#s-save").count(), 0, "no form after a failed read");
  await p.evaluate(() => { window.__fail.read = null; });
  await context.close();
  // a read waits for a save of the same date
  const w = await view();
  await ready(w.p);
  await w.p.evaluate(() => { window.__hold.save = true; });
  await note(w.p).fill("waits");
  await save(w.p).click();
  await w.p.getByRole("button", { name: "Next day" }).click();
  await w.p.getByRole("button", { name: "Previous day" }).click();
  await w.p.waitForTimeout(200);
  eq((await calls(w.p, "read")).filter((c) => c[0] === NOW).length, 1, "the read of the date waits");
  eq(await w.p.locator("#app .s-form").evaluate((f) => f.disabled), true, "disabled while it waits");
  await w.p.evaluate(() => { window.__hold.save = false; window.__settle("save"); });
  await ready(w.p);
  eq(await note(w.p).inputValue(), "waits", "the saved value shows");
  await w.context.close();
});
await check("S11", "a quick step over several dates never shows the form of another date; a late read never lands in the wrong date", async () => {
  const { p, context } = await view({ db: { "2026-12-22": rec("2026-12-22", { note: "A" }), "2026-12-21": rec("2026-12-21", { note: "B" }) } });
  await ready(p);
  await p.evaluate(() => { window.__hold.read = true; });
  await p.getByRole("button", { name: "Previous day" }).click(); // 21, held
  await p.getByRole("button", { name: "Previous day" }).click(); // 20, held
  await p.getByRole("button", { name: "Today" }).click(); // 22 again, held
  await p.getByRole("button", { name: "Previous day" }).click(); // 21, held
  await p.evaluate(() => { window.__hold.read = false; window.__settle("read"); });
  await ready(p);
  eq(await dateText(p), "Mon 21 Dec 2026", "date");
  eq(await note(p).inputValue(), "B", "the form of the shown date");
  await context.close();
});
await check("S12", "a later date has no form, no save and no read, and one line; the current date and earlier dates show the form", async () => {
  const { p, context } = await view({ db: { "2026-12-23": rec("2026-12-23") } });
  await ready(p);
  const before = (await calls(p, "read")).length;
  await p.getByRole("button", { name: "Next day" }).click();
  await p.getByText("A session can be logged on its date or later.", { exact: true }).waitFor(T);
  eq(await p.locator("#app #s-save, #app .s-form").count(), 0, "no form");
  eq((await calls(p, "read")).length, before, "no read");
  await shot(p, "later-fixture");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  await save(p).waitFor(T);
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  await save(p).waitFor(T);
  await context.close();
});
await check("S13", "input stays and says Not saved yet. across a date step, a leave and a render; a good save clears it; an unchanged form does not say it", async () => {
  const { p, context } = await view();
  await ready(p);
  eq(await unsaved(p), 0, "a fresh form");
  await chip(p, "Intensity", "hard").click();
  await group(p, "Feel").getByText("5", { exact: true }).click();
  await note(p).fill("my input");
  eq(await unsaved(p), 1, "after input");
  await p.evaluate(() => window.__show()); // a render from another read
  eq(await note(p).inputValue(), "my input", "after a render");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq([await unsaved(p), await note(p).inputValue()], [0, ""], "another date is clean");
  await chip(p, "Fingers", "mild").click();
  await p.getByRole("button", { name: "Next day" }).click();
  await ready(p);
  eq([await pressed(p, "Intensity"), await checked(p, "Feel"), await note(p).inputValue(), await unsaved(p)], [["hard"], ["5"], "my input", 1], "back on the date");
  await p.evaluate(() => { window.__leave(); window.__show(); });
  await ready(p);
  eq([await note(p).inputValue(), await unsaved(p)], ["my input", 1], "after a leave");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq(await pressed(p, "Fingers"), ["mild"], "the draft of the other date");
  await save(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq(await unsaved(p), 0, "after a save");
  await p.getByRole("button", { name: "Next day" }).click();
  await ready(p);
  await note(p).fill("");
  await chip(p, "Intensity", "hard").click();
  await group(p, "Feel").getByText("5", { exact: true }).click();
  eq(await unsaved(p), 0, "back to the defaults");
  await context.close();
});
await check("S13", "a session that another device saved does not replace the input of the climber", async () => {
  const { p, context } = await view();
  await ready(p);
  await note(p).fill("mine");
  await p.evaluate((n) => { window.__db[n] = { date: n, location: "location-a", gym_slug: null, focus: null, intensity: null, additions: [], feel: null, lead_confidence: null, symptoms: { fingers: "none", ankle: "none", knee: "none", fatigue: "none" }, note: "theirs" }; }, NOW);
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.getByRole("button", { name: "Next day" }).click();
  await ready(p);
  eq(await note(p).inputValue(), "mine", "the input stays");
  await save(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await stored(p)).note, "mine", "the next save replaces");
  await context.close();
});
await check("S14", "a note over 5000 characters says so at the field and at the button, and Save stores nothing; the message goes with the excess", async () => {
  const { p, context } = await view();
  await ready(p);
  await note(p).fill("a".repeat(5001));
  await p.getByText("The note is too long: 5001 of 5000 characters.", { exact: true }).waitFor(T);
  await save(p).click();
  eq((await calls(p, "save")).length, 0, "no save");
  eq(await status(p), "The note is too long: 5001 of 5000 characters.", "the message stands at the button too");
  await note(p).fill("a".repeat(5000));
  eq(await p.getByText(/too long/).count(), 0, "message gone");
  await context.close();
});
await check("S16", "a malformed stored record shows what can be read, writes a console error and never says undefined; a save replaces it", async () => {
  const bad = rec(NOW, { focus: "flying", feel: 9, symptoms: "none", additions: "lead", intensity: "easy" });
  const { p, context } = await view({ db: { [NOW]: bad } });
  await ready(p);
  eq([await pressed(p, "Focus"), await checked(p, "Feel"), await pressed(p, "Intensity"), await pressed(p, "Fingers")], [[], [], ["easy"], ["none"]], "readable parts");
  if ((await p.locator("#app").innerText()).includes("undefined")) throw new Error("undefined shows");
  await save(p).click();
  await p.waitForFunction(() => window.__calls.some((c) => c.type === "save"), null, T);
  eq((await stored(p)).symptoms, SYM, "replaced");
  await context.close();
  const o = await view({ db: { [NOW]: "garbage" } });
  await ready(o.p);
  eq(await pressed(o.p, "Focus"), ["technique"], "no object: the defaults");
  await o.context.close();
});
await check("S10", "a failed read keeps the alert at the top (there is no form)", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.evaluate(() => { window.__fail.read = "unavailable"; });
  await p.getByRole("button", { name: "Next day" }).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.getByText("The session of this day did not load. Try again later.", { exact: true }).waitFor(T);
  eq(await alertText(p), "The session of this day did not load. Try again later.", "top alert");
  await context.close();
});
await check("S15", "a stored location that Basecamp lacks, a Basecamp record that is missing, and a location without climbing: the select shows the stored gym and a save keeps location and gym", async () => {
  const gone = (over = {}) => rec(NOW, { location: "gone-loc", gym_slug: "nl-gym-b-city-b", ...over });
  for (const [what, bc] of [["a location Basecamp lacks", basecamp]]) {
    const { p, context } = await view({ db: { [NOW]: gone() }, bc });
    await ready(p);
    eq(await p.getByLabel("Other gym").inputValue(), "nl-gym-b-city-b", `${what}: the select shows the gym`);
    eq(await pressed(p, "Location"), [], `${what}: no chip`);
    await save(p).click();
    await p.waitForFunction(() => window.__calls.some((c) => c.type === "save"), null, T);
    const s = await stored(p);
    eq([s.location, s.gym_slug], ["gone-loc", "nl-gym-b-city-b"], `${what}: kept on a save`);
    await context.close();
  }
  const { p, context } = await view({ db: { [NOW]: gone() } });
  await ready(p);
  await chip(p, "Location", "Location A").click();
  await save(p).click();
  await p.waitForFunction(() => window.__calls.some((c) => c.type === "save"), null, T);
  eq([(await stored(p)).location, (await stored(p)).gym_slug], ["location-a", "nl-gym-a-city-a"], "a change of Location changes the pair");
  await context.close();
});
await check("S15", "a stored gym slug that the Catalog lacks shows as one extra option with the slug as text, selected", async () => {
  const { p, context } = await view({ db: { [NOW]: rec(NOW, { location: null, gym_slug: "nl-unknown-gym" }) } });
  await ready(p);
  const sel = p.getByLabel("Other gym");
  eq(await sel.inputValue(), "nl-unknown-gym", "selected");
  eq(await sel.locator("option:checked").innerText(), "nl-unknown-gym", "the slug is the text");
  eq(await sel.locator('option[value="nl-unknown-gym"]').count(), 1, "one extra option");
  await context.close();
});
await check("S22", "the form is a collapsible section titled Climbing session: open on the current date, closed on an earlier date; a press opens and closes it; the state of a date stays; Routes stay outside", async () => {
  const { p, context } = await view({ auto: false });
  await ready(p);
  eq(await foldSummary(p).evaluate((e) => e.firstChild.textContent), "Climbing session", "title");
  eq(await isOpen(p), true, "open on the current date");
  eq(await p.locator("#app .routes").evaluate((r) => !!r.closest("details.s-fold")), false, "Routes outside the section");
  await foldSummary(p).click();
  eq(await isOpen(p), false, "closed by a press");
  eq(await chip(p, "Focus", "technique").isVisible(), false, "fields hidden");
  await foldSummary(p).focus();
  await p.keyboard.press("Enter");
  eq(await isOpen(p), true, "opened by Enter");
  await foldSummary(p).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "ready" && document.querySelector(".daynav .datetext")?.textContent.includes("21 Dec"), null, T);
  eq(await isOpen(p), false, "closed on an earlier date");
  await p.getByRole("button", { name: "Next day" }).click();
  await p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "ready" && document.querySelector(".daynav .datetext")?.textContent.includes("22 Dec"), null, T);
  eq(await isOpen(p), false, "the closed state of the current date stays");
  await context.close();
});
await check("S22", "the section starts closed on the current date when its activity is Fitness, Test or No activity, and open on Climbing; a press opens it", async () => {
  // The fixture plan: Tuesday climbing, Wednesday fitness, Monday and a plain Friday no activity, Friday 2027-01-29 a test date.
  for (const [now, want, what] of [["2026-12-22", true, "climbing"], ["2026-12-23", false, "fitness"], ["2026-12-21", false, "no activity (Monday)"], ["2026-12-25", false, "no activity (Friday)"], ["2027-01-29", false, "test"]]) {
    const { p, context } = await view({ auto: false, now });
    await ready(p);
    eq([what, await isOpen(p)], [what, want], "start state");
    if (!want) {
      await foldSummary(p).click();
      eq(await isOpen(p), true, `${what}: opened by a press`);
    }
    await context.close();
  }
  const { p, context } = await view({ auto: false, plan: null });
  await ready(p);
  eq(await isOpen(p), true, "no plan: open");
  await context.close();
});
await check("S7", "after a successful Save the section closes, the summary line ends with Saved., the focus moves to the summary line, and Saved. goes at the next open or the next change; the closed state stays", async () => {
  const { p, context } = await view({ auto: false });
  await ready(p);
  await chip(p, "Intensity", "easy").click();
  await save(p).click();
  await p.waitForFunction(() => document.querySelector("#app details.s-fold > summary .fold-saved")?.textContent.trim() === "Saved.", null, T);
  eq(await isOpen(p), false, "closed after the save");
  eq(await p.evaluate(() => document.activeElement?.tagName), "SUMMARY", "focus on the summary line");
  const sum = await sumText(p);
  eq([sum.shown, sum.text.includes("easy"), sum.text.trim().endsWith("Saved.")], [true, true, true], "the summary line shows the summary and Saved.");
  eq(await p.locator("#app details.s-fold .fold-saved").getAttribute("role"), "status", "announced once, by the live region");
  eq(await p.locator("#app #s-status").textContent(), "", "no second Saved. in the status line");
  await foldSummary(p).click();
  await p.waitForFunction(() => document.querySelector("#app details.s-fold > summary .fold-saved")?.textContent === "", null, T);
  await save(p).click();
  await p.waitForFunction(() => document.querySelector("#app details.s-fold > summary .fold-saved")?.textContent.trim() === "Saved.", null, T);
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "ready" && document.querySelector(".daynav .datetext")?.textContent.includes("21 Dec"), null, T);
  await p.getByRole("button", { name: "Next day" }).click();
  await p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "ready" && document.querySelector(".daynav .datetext")?.textContent.includes("22 Dec"), null, T);
  eq(await isOpen(p), false, "the closed state of the date stays after a step away");
  await context.close();
});
await check("S23", "the closed section of the current date shows focus, intensity, feel and lead confidence, without the empty ones; an open section shows no summary", async () => {
  const { p, context } = await view({ auto: false, db: { [NOW]: rec(NOW, { focus: "technique", intensity: "easy", feel: 4, lead_confidence: 3 }) } });
  await ready(p);
  eq((await sumText(p)).shown, false, "hidden while open");
  await foldSummary(p).click();
  eq(await sumText(p), { text: "Focus technique \u00b7 Intensity easy \u00b7 Feel 4 \u00b7 Lead confidence 3", shown: true }, "summary");
  await shot(p, "closed-today-375");
  await context.close();
  const e = await view({ auto: false, db: { [NOW]: rec(NOW, { focus: "strength", intensity: null, feel: null, lead_confidence: null, note: "Stored note.", additions: [] }) } });
  await ready(e.p);
  await foldSummary(e.p).click();
  eq((await sumText(e.p)).text, "Focus strength", "empty fields left out");
  await e.context.close();
  const n = await view({ auto: false, now: "2026-12-21" });
  await ready(n.p);
  await foldSummary(n.p).click();
  eq((await sumText(n.p)).shown, false, "no summary text when nothing is set");
  await n.context.close();
});
await check("S24", "an earlier date starts closed and shows every field that is not empty as its summary", async () => {
  const d = "2026-12-21";
  const { p, context } = await view({ auto: false, date: d, db: { [d]: rec(d, { focus: "technique", intensity: "easy", additions: ["lead"], feel: 4, lead_confidence: 3, symptoms: { ...SYM, fingers: "mild" }, note: "Felt light on the slab." }) } });
  await ready(p);
  eq(await isOpen(p), false, "starts closed");
  eq(await sumText(p), { text: "Location A \u00b7 Focus technique \u00b7 Intensity easy \u00b7 Additions lead \u00b7 Feel 4 \u00b7 Lead confidence 3 \u00b7 Fingers mild \u00b7 Note: Felt light on the slab.", shown: true }, "summary");
  eq(await p.locator("#app .routes h2").isVisible(), true, "Routes stay visible");
  await shot(p, "closed-past-375");
  await foldSummary(p).click();
  eq((await sumText(p)).shown, false, "no summary when open");
  eq(await chip(p, "Focus", "technique").isVisible(), true, "fields show");
  await shot(p, "open-past-375");
  await context.close();
  const n = await view({ auto: false, date: d });
  await ready(n.p);
  eq(await isOpen(n.p), false, "starts closed");
  eq(await sumText(n.p), { text: "(no session logged)", shown: true }, "no stored session");
  await shot(n.p, "closed-none-375");
  await foldSummary(n.p).click();
  await chip(n.p, "Intensity", "easy").click();
  await save(n.p).click();
  await n.p.waitForFunction(() => document.querySelector("#app details.s-fold > summary .fold-saved")?.textContent.trim() === "Saved.", null, T);
  const after = await sumText(n.p);
  eq([after.text.includes("(no session logged)"), after.text.includes("Intensity easy"), after.text.trim().endsWith("Saved.")], [false, true, true], "after a good Save the summary shows the fields and Saved.");
  await n.context.close();
});
for (const width of [375, 360, 320]) for (const scheme of ["light", "dark"]) {
  await check("S21", `at ${width} px, ${scheme}: no horizontal scroll, controls at least 44 px high, input text at least 16 px, the dark tokens with a dark system`, async () => {
    const { p, context } = await view({ width, visited: ["nl-gym-b-city-b"], db: { [NOW]: rec(NOW, { note: "A longer note ".repeat(20) }) }, opts: { colorScheme: scheme } });
    await ready(p);
    eq(await overflow(p), 0, "overflow");
    const small = await p.evaluate(() => [...document.querySelectorAll("#app .s-form button, #app .s-form select, #app .s-form textarea, #app .s-form .feel label, .daynav button")].filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.tagName + ":" + e.textContent.slice(0, 12)));
    eq(small, [], "controls under 44 px");
    // S21: every control stays inside the content box of the card.
    const outside = await p.evaluate(() => {
      const card = document.querySelector("#app .s-form"), r = card.getBoundingClientRect(), cs = getComputedStyle(card);
      const left = r.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), right = r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
      return [...card.querySelectorAll("button, select, textarea, .feel label, .chips")].filter((e) => { const b = e.getBoundingClientRect(); return b.left < left - 0.5 || b.right > right + 0.5; }).map((e) => `${e.tagName}:${e.textContent.slice(0, 10)}`);
    });
    eq(outside, [], "controls outside the content box of the card");
    const fonts = await p.evaluate(() => [...document.querySelectorAll("#app .s-form select, #app .s-form textarea")].map((e) => parseFloat(getComputedStyle(e).fontSize)));
    if (fonts.some((f) => f < 16)) throw new Error(`input text under 16 px: ${fonts}`);
    const bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const dark = bg !== "rgb(255, 255, 255)" && bg !== "rgba(0, 0, 0, 0)" && (await p.evaluate(() => { const m = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number); return m[0] + m[1] + m[2] < 300; }));
    eq(dark, scheme === "dark", "dark tokens");
    if (width === 375) await shot(p, `filled-${scheme}-fixture`);
    await context.close();
  });
}
await browser.close();
process.exit(failed ? 1 : 0);
