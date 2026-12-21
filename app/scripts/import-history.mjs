// Import (concept/05-import.md): turns the inputs of data/import into the seed data of data/seed/track.
// Reads   <in>/v1/{8a.json, toplogger.json, 8a-classify.csv, mapping/*.json}   the v1 history
//         <in>/logged/*                                                          day files of the bookmarklets (one day document each)
//         <in>/oldapp/{days,routes,sessions,tests,training}/*.json               the old-app export
//         <in>/given-results.json                                                results that the climber gives
//         the Basecamp record (the base location of the sessions), the plan (the old-app day keys) and the catalogs.
// Writes  <out>/{routes,sessions,track_daily,measures,notes}.json. All five or none: a failing step writes nothing.
// Usage:  node scripts/import-history.mjs [--in DIR] [--out DIR] [--basecamp FILE] [--plan FILE] [--catalog DIR]
// Defaults: data/import, data/seed/track, data/basecamp/basecamp.json, data/plan/plan.json, data/catalog. Same input gives the same bytes.
// The row rules are those of the v1 tools import_routes.py and import_oldapp.py (ported, not run).
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = new URL("../../", import.meta.url).pathname;
const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? resolve(args[i + 1] ?? "") : dflt; };
const importDir = opt("--in", join(root, "data/import"));
const inDir = join(importDir, "v1");
const outDir = opt("--out", join(root, "data/seed/track"));
const basecampFile = opt("--basecamp", join(root, "data/basecamp/basecamp.json"));
const planFile = opt("--plan", join(root, "data/plan/plan.json"));
const catalogDir = opt("--catalog", join(root, "data/catalog"));

class Stop extends Error {}
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const dump = (doc) => `${JSON.stringify(doc, null, 1)}\n`;

const PREFIX = { "8a.nu": "8a", toplogger: "tl" };
const CLASSES = { os: "onsight", fl: "flash", rp: "redpoint", att: "attempt" };
const COPY = ["date", "source", "source_id", "kind", "grade", "rope", "result", "repeat"];
const COPY_AFTER = ["name", "wall", "colour", "colour2", "comment", "gym"];
const RESULT_CODES = { os: "onsight", fl: "flash", rp: "redpoint", attempt: "attempt" }; // the result codes of an old-app route, compared without case
const SYMPTOMS = ["fingers", "ankle", "knee", "fatigue"];
const missing = { wall: new Set(), colour: new Set(), exercise: new Set(), "comment tag": new Set() };

// The classify file: { source_id: { result, repeat } }. Stops on an unknown value.
function readClassify(file) {
  const text = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const head = ["date", "grade", "name", "colour", "source_id", "classification", "repeat"];
  if (lines[0].split(";").map((c) => c.trim()).join(";") !== head.join(";")) throw new Stop("8a-classify.csv: unexpected header");
  const table = {};
  lines.slice(1).forEach((line, n) => {
    const cells = line.split(";");
    if (cells.length !== head.length) throw new Stop(`8a-classify.csv line ${n + 2}: ${cells.length} cells, expected ${head.length}`);
    const [, , , , id, cls, rep] = cells.map((c) => c.trim());
    if (cls && !(cls.toLowerCase() in CLASSES)) throw new Stop(`8a-classify.csv line ${n + 2}: unknown classification "${cls}" (use os, fl, rp or att)`);
    table[id] = { result: CLASSES[cls.toLowerCase()] ?? null, repeat: Boolean(rep) };
  });
  return table;
}

// A top-rope 8a.nu row of a log takes its result and repeat mark from the classify file (v1: classify). The pick wins; the repeat rule fills only a
// row without a pick: a top-rope row without a pick and a result, after an earlier send of its route (same zlaggable_id), is a redpoint.
// A send is a pick os, fl or rp (top rope) or a result onsight, flash or redpoint (lead). An attempt is never a send.
// A day file row has no pick: its own result is final here (see dayResults), and only the repeat rule fills a top-rope row without a result.
const SEND_RESULTS = ["onsight", "flash", "redpoint"];
function classify(rows, table, isDay) {
  const order = (r) => [r.date, Number(r.source_id)];
  const before = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const isSend = (r) => (r.rope === "top_rope" && !isDay(r) ? SEND_RESULTS.includes(table[r.source_id]?.result) : SEND_RESULTS.includes(r.result));
  const sends = new Map();
  for (const r of rows) {
    const z = r.source === "8a.nu" ? r.extra?.zlaggable_id : null;
    if (z != null && isSend(r)) sends.set(z, [...(sends.get(z) ?? []), order(r)]);
  }
  const earlierSend = (r) => (sends.get(r.extra?.zlaggable_id) ?? []).some((k) => before(k, order(r)));
  return rows.map((r) => {
    if (isDay(r)) return r.rope === "top_rope" && r.result === null && r.extra?.zlaggable_id != null && earlierSend(r) ? { ...r, result: "redpoint" } : r;
    const pick = r.source === "8a.nu" && r.rope === "top_rope" ? table[r.source_id] : undefined;
    if (!pick) return r;
    let result = pick.result ?? r.result;
    if (!pick.result && result === null && r.extra?.zlaggable_id != null && earlierSend(r)) result = "redpoint";
    return { ...r, result, repeat: r.repeat || pick.repeat };
  });
}

// The rows to import by date: on a date in both sources TopLogger wins (v1: pick). Dates newest first, rows by source_id descending.
function pickRows(pool) {
  const byDate = new Map();
  for (const r of pool) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
  const key = (r) => (/^\d+$/.test(r.source_id) ? [0, Number(r.source_id), ""] : [1, 0, r.source_id]);
  const cmp = (a, b) => { const [x, y] = [key(a), key(b)]; return x[0] - y[0] || x[1] - y[1] || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0); };
  return [...byDate.keys()].sort().reverse().flatMap((d) => {
    const rows = byDate.get(d);
    const tl = rows.filter((r) => r.source === "toplogger");
    return (tl.length ? tl : rows).sort((a, b) => cmp(b, a));
  });
}

function makeMapper() {
  const m8 = read(join(inDir, "mapping/8a.json"));
  const mTl = read(join(inDir, "mapping/toplogger.json"));
  const exercises = read(join(inDir, "mapping/exercises.json"));
  const commentTags = Object.fromEntries(Object.entries(read(join(inDir, "mapping/comment-tags.json"))).map(([k, v]) => [k.toUpperCase(), v]));
  const colours = { "8a.nu": m8.colours, toplogger: mTl.colours };
  const gyms = { "8a.nu": m8.crag_slugs, toplogger: mTl.gyms };
  const chip = (table, source, hex) => {
    if (!hex) return null;
    const entry = table[hex];
    if (!entry) { missing.colour.add(`${source}:${hex}`); return null; }
    return entry.chip;
  };
  // The comment without its tags, and the tags {field: value} (v1 parse_comment). An unknown code, a value outside the range or a value that is no
  // whole number adds no tag and a report line. The last value of a code counts. "Ex:" and "Warmup:" are drill codes, not tags.
  const parseComment = (row) => {
    const tags = {};
    const text = (row.comment ?? "").replace(/(?<![\w-])([A-Za-z]+):([^\s,;]+)/g, (whole, code, value) => {
      const entry = commentTags[code.toUpperCase()];
      if (!/^[0-9]+$/.test(value)) {
        if (["ex", "warmup"].includes(code.toLowerCase())) return whole;
        missing["comment tag"].add(`${code}:${value} (not a whole number)`);
      } else if (!entry) missing["comment tag"].add(`${code}:${value} (unknown code)`);
      else if (!(entry.min <= Number(value) && Number(value) <= entry.max)) missing["comment tag"].add(`${code}:${value} (outside ${entry.min} to ${entry.max})`);
      else tags[entry.field] = Number(value);
      return " ";
    });
    return { text: text.replace(/^[\s,;]+/, "").trim(), tags };
  };
  return {
    // The drill comment starts with Warmup:, Warm-up: or Ex:; its parts map alone, and the drills join in first-seen order (v1 drills).
    drills(row) {
      const m = /^(?:warm-?up|ex)\s*:\s*(.*)$/is.exec(parseComment(row).text);
      if (!m) return [];
      const out = [];
      for (const part of m[1].split(",")) {
        const text = part.toLowerCase().split(/\s+/).filter(Boolean).join(" ");
        if (!text) continue;
        const entry = exercises[text];
        if (!entry) { missing.exercise.add(text); continue; }
        for (const d of entry.drills) if (!out.includes(d)) out.push(d);
      }
      return out;
    },
    tags: (row) => parseComment(row).tags,
    gymSlug(row) {
      const entry = typeof row.gym_id === "string" && row.gym_id ? gyms[row.source]?.[row.gym_id] : undefined;
      if (!entry) {
        const where = row.source === "8a.nu" ? "8a.json > crag_slugs" : "toplogger.json > gyms";
        throw new Stop(`Import stopped, nothing written. No gym slug for ${row.source}, gym id ${row.gym_id || "none"} (gym "${row.gym}"), row ${row.source_id} of ${row.date}. Add the gym id to the mapping (mapping/${where}).`);
      }
      return entry.slug;
    },
    wallChip(row) {
      if (row.source !== "8a.nu") return null;
      const id = row.extra?.wall_id;
      const entry = m8.walls[String(id)];
      if (!entry) { missing.wall.add(`${id} (${row.wall})`); return null; }
      return entry.chip;
    },
    colourChips(row) {
      const table = colours[row.source];
      if (row.colour && row.colour2) {
        const both = table[`${row.colour}+${row.colour2}`];
        if (both) return [both.chip, null];
      }
      return [chip(table, row.source, row.colour), chip(table, row.source, row.colour2)];
    },
  };
}

function route(row, mapper) {
  const out = { id: `${row.date}-${PREFIX[row.source]}${row.source_id}` };
  for (const k of COPY.slice(0, 8)) out[k] = row[k];
  out.tries = row.tries || 1; // 0 or null becomes 1
  for (const k of COPY_AFTER) out[k] = row[k] ?? null;
  out.gym_slug = mapper.gymSlug(row);
  out.extra = { project: Boolean(row.extra?.project), zlaggable_id: row.extra?.zlaggable_id ?? null };
  out.wall_chip = mapper.wallChip(row);
  [out.colour_chip, out.colour2_chip] = mapper.colourChips(row);
  out.drills = mapper.drills(row);
  out.tags = mapper.tags(row);
  return out;
}

// The limits of the security rules of routes (concept/04-track/routes.md, Route record).
function checkRoute(r) {
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.id.startsWith(`${r.date}-`) && ["route", "boulder"].includes(r.kind)
    && (r.rope === null || ["top_rope", "lead"].includes(r.rope)) && (r.kind !== "boulder" || r.rope === null)
    && (r.result === null || Object.values(CLASSES).includes(r.result)) && /^[2-7]([abc]\+?)?$/.test(r.grade)
    && typeof r.repeat === "boolean" && Number.isInteger(r.tries) && r.tries >= 1 && r.tries <= 999
    && (r.name ?? "").length <= 200 && (r.wall ?? "").length <= 200 && (r.comment ?? "").length <= 1000;
  if (!ok) throw new Stop(`Import stopped, nothing written. The route ${r.id} breaks a rule of the security rules: ${JSON.stringify(r)}`);
}

// The JSON files of a folder of the old-app export, in file name order. A missing folder stops the script.
function readFolder(sub) {
  const folder = join(importDir, sub);
  let names;
  try { names = readdirSync(folder); } catch { throw new Stop(`Import stopped, nothing written. The folder ${folder} is missing.`); }
  return names.filter((f) => f.endsWith(".json")).sort().map((f) => ({ file: f, doc: read(join(folder, f)) }));
}

function buildSessions() {
  const basecamp = read(basecampFile);
  const loc = basecamp.setup.locations.find((l) => l.id === basecamp.setup.base_location_id);
  if (!loc?.gym) throw new Stop(`The base location of ${basecampFile} has no gym.`);
  return readFolder("oldapp/sessions").map(({ file: f, doc: s }) => {
    const sym = s.symptoms ?? {};
    for (const k of Object.keys(sym)) if (!SYMPTOMS.includes(k)) throw new Stop(`${f}: symptom "${k}" is unknown`);
    return {
      date: s.date, location: loc.id, gym_slug: loc.gym,
      focus: typeof s.focus === "string" ? s.focus.toLowerCase() : (s.focus ?? null),
      intensity: s.intensity ?? null, additions: [...(s.additions ?? [])], feel: s.feel ?? null, lead_confidence: s.lead_confidence ?? null,
      symptoms: Object.fromEntries(SYMPTOMS.filter((k) => k in sym).map((k) => [k, sym[k]])), note: s.note ?? null,
    };
  }).sort((a, b) => (a.date < b.date ? -1 : 1));
}

// The day files of <in>/logged: one day document {source, date, rows} in each file. The script takes source and date from the content, not from the name.
function readDayFiles() {
  const folder = join(importDir, "logged");
  let names;
  try { names = readdirSync(folder); } catch { throw new Stop(`Import stopped, nothing written. The folder ${folder} is missing.`); }
  const seen = new Map();
  return names.filter((f) => !f.startsWith(".")).sort().map((f) => {
    let doc;
    try { doc = JSON.parse(readFileSync(join(folder, f), "utf8").replace(/^\uFEFF/, "")); } catch (e) {
      throw new Stop(`Import stopped, nothing written. logged/${f} is not exactly one JSON document (${e.message}).`);
    }
    const shape = doc !== null && typeof doc === "object" && !Array.isArray(doc) && Object.keys(doc).sort().join() === "date,rows,source";
    if (!shape || !(doc.source in PREFIX) || !/^\d{4}-\d{2}-\d{2}$/.test(doc.date) || !Array.isArray(doc.rows)) {
      throw new Stop(`Import stopped, nothing written. logged/${f} is not a day document {source, date, rows} of 8a.nu or toplogger.`);
    }
    for (const r of doc.rows) {
      if (r === null || typeof r !== "object" || r.source !== doc.source || r.date !== doc.date) {
        throw new Stop(`Import stopped, nothing written. logged/${f} holds a row that is not of its source and date (${doc.source}, ${doc.date}).`);
      }
    }
    const key = `${doc.source} ${doc.date}`;
    if (seen.has(key)) throw new Stop(`Import stopped, nothing written. logged/${seen.get(key)} and logged/${f} both hold ${key}.`);
    seen.set(key, f);
    return doc;
  });
}

// The union of the logs and the day files: a day file replaces the log rows of its source and date.
function readPool(dayDocs) {
  const dayKeys = new Set(dayDocs.map((d) => `${d.source} ${d.date}`));
  const logRows = [...read(join(inDir, "8a.json")).rows, ...read(join(inDir, "toplogger.json")).rows].filter((r) => !dayKeys.has(`${r.source} ${r.date}`));
  const dayRows = dayDocs.flatMap((d) => d.rows);
  return { rows: [...logRows, ...dayRows], isDay: (r) => dayRows.includes(r) };
}

const idOf = (r) => `${r.date}-${PREFIX[r.source]}${r.source_id}`;

// The result of a day file row: the row, then the old-app route of the same ascent id, then given-results.json. The repeat rule follows in classify.
function dayResults(rows, isDay) {
  const old = new Map();
  for (const { file, doc } of readFolder("oldapp/routes")) {
    if (doc.result === null || doc.result === undefined) { old.set(`${doc.date}-${PREFIX[doc.source]}${doc.ascentId}`, null); continue; }
    const result = RESULT_CODES[String(doc.result).toLowerCase()];
    if (!result) throw new Stop(`Import stopped, nothing written. oldapp/routes/${file}: the result code ${JSON.stringify(doc.result)} is not OS, FL, RP or attempt.`);
    old.set(`${doc.date}-${PREFIX[doc.source]}${doc.ascentId}`, result);
  }
  const ids = new Set(rows.map(idOf));
  for (const id of old.keys()) if (!ids.has(id)) throw new Stop(`Import stopped, nothing written. The old-app route ${id} has no row in a day file or a log.`);
  const given = read(join(importDir, "given-results.json"));
  for (const [id, v] of Object.entries(given)) if (!Object.values(CLASSES).includes(v)) throw new Stop(`Import stopped, nothing written. given-results.json: the result ${JSON.stringify(v)} of ${id} is not onsight, flash, redpoint or attempt.`);
  const used = new Set();
  const count = { "old-app route": 0, "given result": 0 };
  const out = rows.map((r) => {
    if (!isDay(r) || r.result !== null) return r;
    const id = idOf(r);
    if (old.get(id)) { count["old-app route"]++; used.add(id); return { ...r, result: old.get(id) }; }
    if (given[id]) { count["given result"]++; used.add(id); return { ...r, result: given[id] }; }
    return r;
  });
  const dayRows = new Set(out.filter((_, i) => isDay(rows[i])));
  for (const id of Object.keys(given)) if (!used.has(id)) console.log(`UNUSED given result: ${id}`);
  return { rows: out, isDay: (r) => dayRows.has(r), count };
}

// The old-app days (v1 import_oldapp.py): ticks are the keys of done with the value true, through the old-app key mapping of mapping/oldapp.json.
function buildDays(plan, mapOld) {
  const types = new Set(Object.values(plan.schedule.weekly_routine).filter(Boolean));
  const habits = new Map(plan.program.side_quests.flatMap((q) => (q.habits ?? []).map((h) => [h.id, h.exercise])));
  const quests = new Set(plan.program.side_quests.map((q) => q.side_quest));
  const keyOf = (f, kind, key) => {
    const t = mapOld.ticks[key];
    if (t === undefined) throw new Stop(`Import stopped, nothing written. oldapp/days/${f}: the ${kind} key "${key}" has no entry in mapping/oldapp.json ticks.`);
    return t;
  };
  const files = readFolder("oldapp/days");
  const days = files.map(({ file: f, doc: d }) => {
    const ticks = [];
    for (const [key, on] of Object.entries(d.done ?? {})) if (on === true && !ticks.includes(keyOf(f, "tick", key))) ticks.push(keyOf(f, "tick", key));
    const added = [];
    for (const key of d.added ?? []) {
      const t = keyOf(f, "added", key);
      if (!types.has(t) && !habits.has(t) && !quests.has(t)) throw new Stop(`Import stopped, nothing written. oldapp/days/${f}: "${t}" is no activity type, habit id or side quest id.`);
      if (!added.includes(t)) added.push(t);
    }
    const picks = { ...(d.picks ?? {}) };
    const values = {};
    for (const [key, num] of Object.entries(d.values ?? {})) {
      const t = keyOf(f, "value", key);
      const exercise = habits.has(t) ? habits.get(t) : quests.has(t) && picks[t] ? picks[t] : null;
      if (!exercise) throw new Stop(`Import stopped, nothing written. oldapp/days/${f}: the value "${key}" has no exercise (not a habit, and no pick).`);
      if (typeof num !== "number") throw new Stop(`Import stopped, nothing written. oldapp/days/${f}: the value of "${key}" is not a number.`);
      values[t] = { exercise, values: [{ rep: 1, side: null, value: num }] };
    }
    for (const n of Object.keys(d.notes ?? {})) console.log(`dropped ${d.date}: the old note "${n}" has no place in the seed day`);
    return { date: d.date, ticks, added, values, notes: {}, picks };
  }).sort((a, b) => (a.date < b.date ? -1 : 1));
  // PROVISIONAL: `captured` is the newest `updated` date of the day files (v1: the name of the capture folder).
  const captured = files.map(({ doc }) => String(doc.updated ?? "").slice(0, 10)).sort().pop() || null;
  return { captured, today: days };
}

// The measures (v1 import_oldapp.py, measures): one measure for each test file; the unit and the step id come from the Catalog.
const WEIGHT = /^\s*(\d+(?:[.,]\d+)?)\s*kg\s*$/i;
function buildMeasures(plan, fitness, mapOld) {
  const unitOf = (exercise) => [].concat(fitness.exercises.find((e) => e.id === exercise)?.unit ?? [])[0];
  const testUnit = (id) => plan.program.test_values.find((t) => t.id === id)?.unit;
  const TESTS = [["pushups_knee", "push-ups", null, null], ["dead_hang_s", "dead-hang", null, "dead-hang"], ["slackline_left_s", "slackline-stand", "left", "slackline-board-standing"], ["slackline_right_s", "slackline-stand", "right", "slackline-board-standing"], ["grip_left_kg", "grip-strength", "left", null], ["grip_right_kg", "grip-strength", "right", null]];
  return readFolder("oldapp/tests").map(({ file: f, doc: t }) => {
    if (t.plank_s !== null && t.plank_s !== undefined) throw new Stop(`Import stopped, nothing written. oldapp/tests/${f}: plank_s ${t.plank_s} has no test value in the plan.`);
    const results = [];
    for (const [key, id, side, fixed] of TESTS) {
      if (t[key] === null || t[key] === undefined) continue;
      if (id === "grip-strength") { results.push({ id, side, value: t[key], step: null, unit: testUnit(id) }); continue; }
      const step = id === "push-ups" ? mapOld.steps[t.pushups_step] : fixed;
      if (!step) throw new Stop(`Import stopped, nothing written. oldapp/tests/${f}: the push-up step ${JSON.stringify(t.pushups_step)} has no entry in mapping/oldapp.json steps.`);
      const unit = unitOf(step);
      if (!unit) throw new Stop(`Import stopped, nothing written. oldapp/tests/${f}: the step "${step}" is no exercise of the Catalog.`);
      results.push({ id, side, value: t[key], step, unit });
    }
    let note = t.note ?? "";
    const m = WEIGHT.exec(note);
    if (m) { results.push({ id: "weight", side: null, value: Number(m[1].replace(",", ".")), step: null, unit: testUnit("weight") }); note = ""; }
    return { date: t.date, note, results };
  }).sort((a, b) => (a.date < b.date ? -1 : 1));
}

// The training notes: manual notes. The id is <date>-app-<n>, n counted from 1 in the order of `created`.
function buildNotes(routes, training) {
  const tags = new Set([...training.skills, ...training.drills].map((x) => x.id));
  const routeDate = new Map(routes.map((r) => [r.id, r.date]));
  const next = new Map();
  return readFolder("oldapp/training").map(({ doc }) => doc).sort((a, b) => (a.created < b.created ? -1 : a.created > b.created ? 1 : 0)).map((n) => {
    for (const t of n.tags ?? []) if (!tags.has(t)) throw new Stop(`Import stopped, nothing written. The note of ${n.date} has the tag ${t}, which is no skill or drill of the training catalog.`);
    for (const r of n.routes ?? []) if (routeDate.get(r) !== n.date) throw new Stop(`Import stopped, nothing written. The note of ${n.date} has the route ${r}, which is no route of that date in the seed data.`);
    const k = (next.get(n.date) ?? 0) + 1;
    next.set(n.date, k);
    return { id: `${n.date}-app-${k}`, date: n.date, text: n.text ?? "", tags: [...(n.tags ?? [])], routes: [...(n.routes ?? [])], created: n.created, skill: null, origin: "app", chips: [] };
  });
}

try {
  const day = readPool(readDayFiles());
  const resolved = dayResults(day.rows, day.isDay);
  const mapper = makeMapper();
  const classified = classify(resolved.rows, readClassify(join(inDir, "8a-classify.csv")), (r) => resolved.isDay(r));
  const dayOf = new Map(classified.map((r, i) => [r, resolved.isDay(resolved.rows[i])]));
  const rows = pickRows(classified);
  const routes = rows.map((r) => route(r, mapper));
  routes.forEach(checkRoute);
  const ids = new Set(routes.map((r) => r.id));
  if (ids.size !== routes.length) throw new Stop("Import stopped, nothing written. Two routes have the same id.");
  const plan = read(planFile);
  const mapOld = read(join(inDir, "mapping/oldapp.json"));
  const sessions = buildSessions();
  const days = buildDays(plan, mapOld);
  const measures = buildMeasures(plan, read(join(catalogDir, "fitness-catalog.json")), mapOld);
  const notes = buildNotes(routes, read(join(catalogDir, "training-catalog.json")));
  mkdirSync(outDir, { recursive: true });
  for (const [name, doc] of [["routes", routes], ["sessions", sessions], ["track_daily", days], ["measures", measures], ["notes", notes]]) writeFileSync(join(outDir, `${name}.json`), dump(doc));
  for (const source of ["8a.nu", "toplogger"]) {
    const rs = routes.filter((r) => r.source === source);
    console.log(`${source}: ${new Set(rs.map((r) => r.date)).size} dates, ${rs.length} rows`);
  }
  const dayRoutes = rows.filter((r) => dayOf.get(r));
  console.log(`day file rows: ${dayRoutes.length}; results taken from an old-app route: ${resolved.count["old-app route"]}, from given-results.json: ${resolved.count["given result"]}`);
  console.log(`routes: ${routes.length}, sessions: ${sessions.length}, days: ${days.today.length}, measures: ${measures.length}, notes: ${notes.length}, written to ${outDir}`);
  for (const [kind, vals] of Object.entries(missing)) if (vals.size) console.log(`UNMAPPED ${kind}: ${[...vals].sort().join("; ")}`);
  const nulls = routes.filter((r) => r.result === null);
  console.log(`rows with result null: ${nulls.length}`);
} catch (e) {
  if (!(e instanceof Stop)) throw e;
  console.error(e.message);
  process.exit(1);
}
