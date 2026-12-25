// Drives S4, S14 (the limit), S15 and S16 (scenarios/track/session.md): the pure model of the Session form (defaults,
// the stored shape, the reading of a malformed record, the groups of the gym select), without a browser. The module
// src/session.ts is bundled with vite. Every date is fixed: no check reads the clock.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { fixtureBasecamp, fixturePlan, trackGyms } from "./lib/track-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const real = fixturePlan();
const basecamp = fixtureBasecamp();
const gyms = trackGyms();

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "session-data-"));
const S = await (async () => {
  await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "s"), emptyOutDir: true, minify: false, lib: { entry: SRC + "session.ts", formats: ["es"], fileName: "s" } } });
  return import(pathToFileURL(join(out, "s", "s.js")).href);
})();

const errors = [];
const origError = console.error;
console.error = (...a) => { errors.push(a.join(" ")); };
const quiet = (fn) => { errors.length = 0; const r = fn(); return [r, errors.slice()]; };

test("S4", "the focus of the climbing rhythm is the only default: Tue 22 Dec (week B) technique, Thu 24 Dec strength, Tue 15 Dec (week A) endurance, Sat 19 Dec projecting", () => {
  for (const [d, f] of [["2026-12-22", "technique"], ["2026-12-24", "strength"], ["2026-12-15", "endurance"], ["2026-12-19", "projecting"]]) {
    const form = S.defaultForm(d, real, basecamp);
    eq(form.focus, f, d);
    eq([form.intensity, form.additions, form.feel, form.lead, form.note], [null, [], null, null, ""], `${d} empty fields`);
    eq(form.symptoms, { fingers: "none", ankle: "none", knee: "none", fatigue: "none" }, `${d} symptoms`);
    eq(form.location, "location-a", `${d} base location`);
  }
});
test("S4", "a date without planned climbing has no focus: Mon, Wed (fitness), Sun, a date before the rhythm, no plan", () => {
  for (const d of ["2026-12-21", "2026-12-23", "2026-12-20", "2026-12-08"]) eq(S.defaultForm(d, real, basecamp).focus, null, d);
  eq(S.defaultForm("2026-12-22", null, basecamp).focus, null, "no plan");
  eq(S.defaultForm("2026-12-22", { strategy: {} }, basecamp).focus, null, "a plan without Schedule");
});
test("S4", "a plan focus that the form does not offer is not a default", () => {
  const plan = structuredClone(real);
  plan.schedule.rhythms[0].weeks[1].sessions.tuesday.focus = "bouldering";
  eq(S.defaultForm("2026-12-22", plan, basecamp).focus, null, "unknown focus");
});
test("S2", "the Location chips are the Basecamp locations with climbing; without a record there are none and the default location is null", () => {
  eq(S.climbingLocations(basecamp).map((l) => l.id), ["location-a"], "ids");
  eq(S.climbingLocations(null), [], "no record");
  eq(S.defaultForm("2026-12-22", real, null).location, null, "no record");
  const two = { ...basecamp, setup: { ...basecamp.setup, locations: [...basecamp.setup.locations, { id: "location-c", name: "Location C", activities: ["climbing"] }] } };
  eq(S.climbingLocations(two).map((l) => l.id), ["location-a", "location-c"], "two in order");
});
test("S15", "the stored session has exactly ten keys; at a Basecamp location it holds the id and the gym of the location", () => {
  const form = { ...S.defaultForm("2026-12-22", real, basecamp), intensity: "easy", additions: ["lead"], feel: 4, lead: 3, note: "  Felt light.  ", symptoms: { fingers: "mild", ankle: "none", knee: "none", fatigue: "none" } };
  const s = S.toStored(form, "2026-12-22", basecamp);
  eq(Object.keys(s).sort(), ["additions", "date", "feel", "focus", "gym_slug", "intensity", "lead_confidence", "location", "note", "symptoms"], "keys");
  eq(s, { date: "2026-12-22", location: "location-a", gym_slug: "nl-gym-a-city-a", focus: "technique", intensity: "easy", additions: ["lead"], feel: 4, lead_confidence: 3, symptoms: { fingers: "mild", ankle: "none", knee: "none", fatigue: "none" }, note: "Felt light." }, "shape");
});
test("S15", "at another gym the location is null and the gym slug is the slug; an empty value is null or an empty list; white space is no note", () => {
  const form = { ...S.defaultForm("2026-12-20", real, basecamp), location: null, gym: "nl-gym-b-city-b", note: "   " };
  const s = S.toStored(form, "2026-12-20", basecamp);
  eq([s.location, s.gym_slug, s.focus, s.intensity, s.additions, s.feel, s.lead_confidence, s.note], [null, "nl-gym-b-city-b", null, null, [], null, null, null], "empty values");
  const home = S.toStored({ ...form, location: "location-a", gym: null }, "2026-12-20", { ...basecamp, setup: { ...basecamp.setup, locations: basecamp.setup.locations.map((l) => ({ ...l, gym: undefined })) } });
  eq([home.location, home.gym_slug], ["location-a", null], "a location without a gym field");
});
test("S15", "a stored session reads back into the same form (a round trip), with the gym of another gym in the select", () => {
  const form = { ...S.defaultForm("2026-12-22", real, basecamp), intensity: "hard", additions: ["lead", "bouldering"], feel: 5, lead: 1, note: "x" };
  eq(S.readSession(S.toStored(form, "2026-12-22", basecamp), "2026-12-22"), form, "round trip");
  const other = { ...form, location: null, gym: "nl-gym-b-city-b" };
  eq(S.readSession(S.toStored(other, "2026-12-22", basecamp), "2026-12-22"), other, "another gym");
});
test("S15", "a stored location that Basecamp lacks keeps its location and gym on a save; the same with no Basecamp record or a location without climbing", () => {
  const stored = { date: "2026-12-22", location: "gone-loc", gym_slug: "nl-gym-b-city-b", focus: null, intensity: null, additions: [], feel: null, lead_confidence: null, symptoms: { fingers: "none", ankle: "none", knee: "none", fatigue: "none" }, note: null };
  const form = S.readSession(stored, "2026-12-22");
  eq([form.location, form.gym], ["gone-loc", "nl-gym-b-city-b"], "read as a pair");
  for (const bc of [basecamp, null, { ...basecamp, setup: { ...basecamp.setup, locations: [{ id: "gone-loc", name: "Gone", activities: ["fitness"] }] } }]) eq(S.toStored(form, "2026-12-22", bc), stored, "kept");
  const base = S.defaultForm("2026-12-22", real, basecamp);
  eq([base.location, base.gym], ["location-a", "nl-gym-a-city-a"], "the default holds the gym of the base location");
});
test("S16", "a malformed stored record shows what can be read and the rest as empty, and writes a console error", () => {
  const good = { date: "2026-12-22", location: "location-a", gym_slug: null, focus: "technique", intensity: "easy", additions: ["lead"], feel: 4, lead_confidence: 3, symptoms: { fingers: "mild", ankle: "none", knee: "none", fatigue: "none" }, note: "n" };
  const bad = { ...good, focus: "flying", feel: 7, lead_confidence: 2.5, additions: "lead", symptoms: "none", intensity: 3, note: 5 };
  const [form, errs] = quiet(() => S.readSession(bad, "2026-12-22"));
  eq([form.focus, form.feel, form.lead, form.additions, form.intensity, form.note], [null, null, null, [], null, ""], "values");
  eq(form.symptoms, { fingers: "none", ankle: "none", knee: "none", fatigue: "none" }, "symptoms");
  eq(form.location, "location-a", "the valid location stays");
  if (!errs.length) throw new Error("no console error");
  const [part] = quiet(() => S.readSession({ ...good, symptoms: { fingers: "strong", ankle: "bogus" }, additions: ["lead", "rope", 4] }, "2026-12-22"));
  eq(part.symptoms, { fingers: "strong", ankle: "none", knee: "none", fatigue: "none" }, "partial symptoms");
  eq(part.additions, ["lead"], "known additions only");
  const json = JSON.stringify([form, part]);
  if (json.includes("undefined")) throw new Error("undefined in the form");
});
test("S16", "a stored value that is no object is read as no session, with a console error; null is no session without one", () => {
  for (const raw of ["x", 5, [], true]) { const [r, errs] = quiet(() => S.readSession(raw, "2026-12-22")); eq(r, null, JSON.stringify(raw)); if (!errs.length) throw new Error("no console error"); }
  const [r, errs] = quiet(() => S.readSession(null, "2026-12-22"));
  eq([r, errs.length], [null, 0], "null");
});
test("S14", "a note of 5000 characters fits; one more does not, with the count in the message", () => {
  eq(S.noteProblem("a".repeat(5000)), null, "5000");
  eq(S.noteProblem("a".repeat(5001)), "The note is too long: 5001 of 5000 characters.", "5001");
  eq(S.NOTE_LIMIT, 5000, "limit");
});
test("S3", "the gym select has the visited gyms first and the other gyms after, each group in name order, without a visited gym in the second", () => {
  const g = S.gymGroups(gyms, ["nl-gym-b-city-b", "be-gym-c-city-c", "x-unknown"]);
  eq(g.visited.map((x) => x.slug), ["nl-gym-b-city-b", "be-gym-c-city-c"], "visited");
  if (g.more.some((x) => g.visited.some((v) => v.slug === x.slug))) throw new Error("a visited gym is in the second group");
  eq(g.visited.length + g.more.length, gyms.length, "all gyms once");
  const names = g.more.map((x) => x.name.toLowerCase());
  eq(names, [...names].sort((a, b) => a.localeCompare(b, "en")), "name order");
  eq(S.gymGroups(gyms, []).visited, [], "no visited gym");
});
test("S3", "a gym that a Basecamp location has maps to that location", () => {
  eq(S.locationOfGym(basecamp, "nl-gym-a-city-a"), "location-a", "mapped");
  eq(S.locationOfGym(basecamp, "nl-gym-b-city-b"), null, "not mapped");
  eq(S.locationOfGym(null, "nl-gym-a-city-a"), null, "no record");
});
test("S13", "two forms are the same when their values are the same, and a note differs by its trimmed text", () => {
  const a = S.defaultForm("2026-12-22", real, basecamp);
  eq(S.sameForm(a, structuredClone(a)), true, "same");
  eq(S.sameForm(a, { ...a, feel: 3 }), false, "feel");
  eq(S.sameForm(a, { ...a, note: "  " }), true, "white space is no note");
  eq(S.sameForm(a, { ...a, additions: ["lead"] }), false, "additions");
});
const names = { location: (id) => (id === "location-a" ? "Location A" : null), gym: (slug) => gyms.find((g) => g.slug === slug)?.name ?? null };
test("S22", "the section starts open on the current date and on a later date when the activity is Climbing, and closed on an earlier date and when the activity is Fitness, Test or none; the summary kind follows the date line", () => {
  eq(S.sectionStartsOpen("2026-12-22", "2026-12-22", "climbing"), true, "current date, climbing");
  eq(S.sectionStartsOpen("2026-12-23", "2026-12-22", "climbing"), true, "later date, climbing");
  eq(S.sectionStartsOpen("2026-12-21", "2026-12-22", "climbing"), false, "earlier date");
  eq(["fitness", "test", "none"].map((a) => S.sectionStartsOpen("2026-12-22", "2026-12-22", a)), [false, false, false], "current date, not climbing");
  eq(["fitness", "test", "none"].map((a) => S.sectionStartsOpen("2026-12-23", "2026-12-22", a)), [false, false, false], "later date, not climbing");
  eq(S.sectionStartsOpen("2026-12-22", "2026-12-22", null), true, "no Schedule: open");
  eq(S.sectionStartsOpen("2026-12-22", "2026-12-22"), true, "no activity given: open");
  eq([S.summaryKind("2026-12-22", "2026-12-22", false), S.summaryKind("2026-12-23", "2026-12-22", false), S.summaryKind("2026-12-21", "2026-12-22", true)], ["today", "today", "past"], "kind");
  eq([S.summaryKind("2026-12-21", "2026-12-22", false), S.summaryKind("2026-12-22", "2026-12-22", false)], ["none", "today"], "an earlier date without a stored session");
});
test("S23", "the summary of the current date holds focus, intensity, feel and lead confidence, with labels, and leaves out the empty ones", () => {
  const f = { ...S.defaultForm("2026-12-22", real, basecamp), intensity: "easy", feel: 4, lead: 3, note: "Felt light", additions: ["lead"] };
  eq(S.sessionSummary(f, "today", names), "Focus technique \u00b7 Intensity easy \u00b7 Feel 4 \u00b7 Lead confidence 3", "four fields");
  eq(S.sessionSummary({ ...f, intensity: null, lead: null }, "today", names), "Focus technique \u00b7 Feel 4", "empty left out");
  eq(S.sessionSummary({ ...f, focus: null, intensity: null, feel: null, lead: null }, "today", names), "", "nothing to show");
});
test("S24", "the summary of an earlier date holds every field that is not empty, in the order of the form, and no symptom that is none", () => {
  const f = { ...S.defaultForm("2026-12-22", real, basecamp), intensity: "easy", feel: 4, lead: 3, additions: ["lead"], note: " Felt light on the slab. ", symptoms: { fingers: "mild", ankle: "none", knee: "none", fatigue: "strong" } };
  eq(S.sessionSummary(f, "past", names), "Location A \u00b7 Focus technique \u00b7 Intensity easy \u00b7 Additions lead \u00b7 Feel 4 \u00b7 Lead confidence 3 \u00b7 Fingers mild \u00b7 Fatigue strong \u00b7 Note: Felt light on the slab.", "all fields");
  const g = { ...S.defaultForm("2026-12-21", real, basecamp), location: null, gym: "nl-gym-b-city-b" };
  eq(S.sessionSummary(g, "past", names), "Gym B", "another gym shows its name");
  eq(S.sessionSummary({ ...g, gym: "nl-gym-zz" }, "past", names), "nl-gym-zz", "a gym that the list lacks shows its slug");
  eq(S.sessionSummary({ ...g, location: null, gym: null }, "past", names), "", "nothing to show");
  eq(S.sessionSummary(f, "none", names), "(no session logged)", "no stored session");
});
test("S15", "baseLocation is the base location when it has climbing, else none; no Basecamp gives none", () => {
  eq(S.baseLocation(basecamp)?.id, "location-a", "base");
  const noClimb = structuredClone(basecamp);
  noClimb.setup.base_location_id = "location-b";
  eq(S.baseLocation(noClimb), null, "the base location has no climbing");
  eq([S.baseLocation(null), S.baseLocation(undefined)], [null, null], "no record");
  eq(S.defaultForm("2026-12-22", real, noClimb).location, null, "the default form has no chip then");
});
test("S15", "pressLocation gives the location and its gym, or null when it has none; onLocationChip is true for a location with climbing only", () => {
  eq(S.pressLocation(basecamp, "location-a"), { location: "location-a", gym: "nl-gym-a-city-a" }, "location with a gym");
  const two = structuredClone(basecamp);
  two.setup.locations.push({ id: "location-c", name: "Location C", activities: ["climbing"], equipment: [] });
  eq(S.pressLocation(two, "location-c"), { location: "location-c", gym: null }, "location without a gym");
  eq([S.onLocationChip(basecamp, "location-a"), S.onLocationChip(basecamp, "location-b"), S.onLocationChip(basecamp, null), S.onLocationChip(null, "location-a")], [true, false, false, false], "chips");
});
test("S15", "chooseGym: the empty choice with no chip pressed selects the base location and its gym; with a chip pressed it changes nothing", () => {
  eq(S.chooseGym(basecamp, { location: null, gym: "be-gym-c-city-c" }, ""), { location: "location-a", gym: "nl-gym-a-city-a" }, "no chip: base");
  eq(S.chooseGym(basecamp, { location: null, gym: null }, ""), { location: "location-a", gym: "nl-gym-a-city-a" }, "nothing chosen: base");
  eq(S.chooseGym(basecamp, { location: "location-a", gym: "nl-gym-a-city-a" }, ""), { location: "location-a", gym: "nl-gym-a-city-a" }, "a chip: nothing changes");
  eq(S.chooseGym(basecamp, { location: "location-b", gym: "x" }, ""), { location: "location-a", gym: "nl-gym-a-city-a" }, "a stored location without climbing is no chip");
  eq(S.chooseGym(null, { location: null, gym: "x" }, ""), { location: null, gym: null }, "no Basecamp: none");
  const noBase = structuredClone(basecamp);
  noBase.setup.base_location_id = "location-b";
  eq(S.chooseGym(noBase, { location: null, gym: "x" }, ""), { location: null, gym: null }, "the base location has no climbing: none");
});
test("S15", "chooseGym: a gym of a Basecamp location selects that location; another gym selects no location", () => {
  eq(S.chooseGym(basecamp, { location: null, gym: null }, "nl-gym-a-city-a"), { location: "location-a", gym: "nl-gym-a-city-a" }, "the gym of a location");
  eq(S.chooseGym(basecamp, { location: "location-a", gym: "nl-gym-a-city-a" }, "be-gym-c-city-c"), { location: null, gym: "be-gym-c-city-c" }, "another gym");
  eq(S.chooseGym(null, { location: null, gym: null }, "be-gym-c-city-c"), { location: null, gym: "be-gym-c-city-c" }, "no Basecamp");
});
test("S15", "gymSelectValue is empty while a chip is pressed, else the gym; unknownGym gives the slug of a gym that the list lacks", () => {
  eq(S.gymSelectValue(basecamp, { location: "location-a", gym: "nl-gym-a-city-a" }), "", "a chip is pressed");
  eq(S.gymSelectValue(basecamp, { location: null, gym: "be-gym-c-city-c" }), "be-gym-c-city-c", "another gym");
  eq(S.gymSelectValue(basecamp, { location: null, gym: null }), "", "nothing");
  eq([S.unknownGym(gyms, "be-gym-c-city-c"), S.unknownGym(gyms, "nl-gym-zz"), S.unknownGym(gyms, null)], [null, "nl-gym-zz", null], "unknown gym");
});
test("S11", "sessionRecords waits for the plan and the Basecamp record; a failed record gives none and the form still works", () => {
  eq(S.sessionRecords(undefined, null), null, "plan loads");
  eq(S.sessionRecords(null, undefined), null, "Basecamp loads");
  eq(S.sessionRecords(undefined, undefined), null, "both load");
  eq(S.sessionRecords("failed", "failed"), { plan: null, basecamp: null }, "both failed");
  eq(S.sessionRecords(null, null), { plan: null, basecamp: null }, "both missing");
  const r = S.sessionRecords(real, basecamp);
  eq([r.plan === real, r.basecamp === basecamp], [true, true], "the records themselves");
});
console.error = origError;
process.exit(failed ? 1 : 0);
