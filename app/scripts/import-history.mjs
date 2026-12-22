// Import (concept/05-import.md): turns the raw history files of data/import into data/seed/track/routes-history.json.
// Reads   <in>/raw/*.har.json     stripped HAR captures of the 8a.nu ascent lists (v1 clean_8a.py)
//         <in>/raw/*-all.json     the output "all" of the TopLogger bookmarklet
//         <in>/mapping/{8a,toplogger,exercises,comment-tags}.json and <in>/mapping/8a-classify.csv
// Writes  <out>/routes-history.json: the routes dated before the cut (2026-12-12). A failing step writes nothing.
// Usage:  node scripts/import-history.mjs [--in DIR] [--out DIR]
// Defaults: data/import, data/seed/track. The same input gives the same bytes.
// The rules are those of the v1 tools normalize.py and import_routes.py (ported to Node, not run).
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = new URL("../../", import.meta.url).pathname;
const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? resolve(args[i + 1] ?? "") : dflt; };
const importDir = opt("--in", join(root, "data/import"));
const outDir = opt("--out", join(root, "data/seed/track"));
const mapDir = join(importDir, "mapping");
const CUT = "2026-12-12"; // the history holds the rows before this date; the snapshot holds the rows from it on

class Stop extends Error {}
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const dump = (doc) => `${JSON.stringify(doc, null, 1)}\n`;

const PREFIX = { "8a.nu": "8a", toplogger: "tl" };
const CLASSES = { os: "onsight", fl: "flash", rp: "redpoint", att: "attempt" };
const COPY = ["date", "source", "source_id", "kind", "grade", "rope", "result", "repeat"];
const COPY_AFTER = ["name", "wall", "colour", "colour2", "comment", "gym"];
const missing = { wall: new Set(), colour: new Set(), exercise: new Set(), "comment tag": new Set() };

// ---- Normalize (v1 normalize.py): the raw files to rows ----
const RESULT_8A = { os: "onsight", f: "flash", rp: "redpoint" };
const RESULT_TL = { OS: "onsight", FL: "flash", RP: "redpoint", attempt: "attempt" };
const upper = (v) => (typeof v === "string" && v ? v.toUpperCase() : null);
const clean = (v) => (typeof v === "string" && v.trim() ? v.trim() : null); // a trimmed text, or null when empty

function row8a(a) {
  let result = RESULT_8A[a.type] ?? null;
  if (a.type === "tr" && a.repeat) result = "redpoint";
  if (a.type === "go") result = "attempt"; // a lead climb that the climber did not finish
  if (a.project === true) result = "attempt";
  let name = a.zlaggableName ?? null;
  if (name === (a.cragName ?? null)) name = null; // at some gyms the route name is the gym name
  return {
    date: String(a.date).slice(0, 10), source: "8a.nu", source_id: String(a.ascentId), kind: "route", grade: String(a.difficulty).toLowerCase(),
    rope: a.type === "tr" ? "top_rope" : "lead", result, repeat: Boolean(a.repeat), tries: a.tries ?? null, name, wall: a.wall_name ?? null,
    colour: upper(a.color_1), colour2: upper(a.color_2), comment: clean(a.comment), gym: a.cragName ?? null, gym_id: a.cragSlug ?? null,
    extra: { project: a.project === true, wall_id: a.wall_id ?? null, zlaggable_id: a.zlaggableId ?? null },
  };
}

function rowTl(date, kind, r) {
  return {
    date, source: "toplogger", source_id: r.climbId, kind, grade: r.grade ?? null, rope: kind === "boulder" ? null : r.lead ? "lead" : "top_rope",
    result: RESULT_TL[r.result] ?? null, repeat: Boolean(r.repeat), tries: r.tries ?? null, name: r.name ?? null, wall: r.wall_raw ?? null,
    colour: upper(r.colour), colour2: upper(r.colour2), comment: clean(r.comment), gym: r.gym ?? null, gym_id: r.gymId ?? null, extra: {},
  };
}

function rawFiles(suffix) {
  let names;
  try { names = readdirSync(join(importDir, "raw")); } catch { throw new Stop(`Import stopped, nothing written. The folder ${join(importDir, "raw")} is missing.`); }
  const files = names.filter((n) => n.endsWith(suffix)).sort();
  if (!files.length) throw new Stop(`Import stopped, nothing written. No file *${suffix} in ${join(importDir, "raw")}.`);
  return files.map((n) => ({ name: n, path: join(importDir, "raw", n) }));
}

// A later capture replaces an earlier one: an ascent id of 8a.nu, a date of TopLogger.
function normalize8a() {
  const byId = new Map();
  for (const f of rawFiles(".har.json")) {
    let har;
    try { har = read(f.path); } catch (e) { throw new Stop(`Import stopped, nothing written. ${f.name} is not JSON (${e.message}).`); }
    if (!Array.isArray(har?.log?.entries)) throw new Stop(`Import stopped, nothing written. ${f.name} is no HAR capture (log.entries is missing).`);
    for (const e of har.log.entries) {
      if (!String(e.request?.url ?? "").includes("/ascents?")) continue;
      const text = e.response?.content?.text;
      if (!text) continue;
      for (const a of JSON.parse(text).ascents ?? []) byId.set(a.ascentId, a);
    }
  }
  return [...byId.values()].map(row8a);
}

function normalizeTl() {
  const days = new Map();
  for (const f of rawFiles("-all.json")) {
    let src;
    try { src = read(f.path); } catch (e) { throw new Stop(`Import stopped, nothing written. ${f.name} is not JSON (${e.message}).`); }
    if (src?.source !== "toplogger" || !Array.isArray(src.days)) throw new Stop(`Import stopped, nothing written. ${f.name} is not a TopLogger all-output.`);
    for (const d of src.days) days.set(d.date, d);
  }
  return [...days.values()].flatMap((d) => [...(d.routes ?? []).map((r) => rowTl(d.date, "route", r)), ...(d.boulders ?? []).map((r) => rowTl(d.date, "boulder", r))]);
}

// The classify file: { source_id: { result, repeat } }. Stops on an unknown value.
function readClassify(file) {
  const text = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const head = ["date", "grade", "name", "colour", "source_id", "classification", "repeat"];
  if (lines[0].split(";").map((c) => c.trim()).join(";") !== head.join(";")) throw new Stop("Import stopped, nothing written. 8a-classify.csv: unexpected header");
  const table = {};
  lines.slice(1).forEach((line, n) => {
    const cells = line.split(";");
    if (cells.length !== head.length) throw new Stop(`Import stopped, nothing written. 8a-classify.csv line ${n + 2}: ${cells.length} cells, expected ${head.length}`);
    const [, , , , id, cls, rep] = cells.map((c) => c.trim());
    if (cls && !(cls.toLowerCase() in CLASSES)) throw new Stop(`Import stopped, nothing written. 8a-classify.csv line ${n + 2}: unknown classification "${cls}" (use os, fl, rp or att)`);
    table[id] = { result: CLASSES[cls.toLowerCase()] ?? null, repeat: Boolean(rep) };
  });
  return table;
}

// A top-rope 8a.nu row takes its result and repeat mark from the classify file (v1: classify). The pick wins; the repeat rule fills only a
// row without a pick: a top-rope row without a pick and without a result, after an earlier send of its route (same zlaggable_id), is a redpoint.
// A send is a pick os, fl or rp (top rope) or a result onsight, flash or redpoint (lead). An attempt is never a send.
const SEND_RESULTS = ["onsight", "flash", "redpoint"];
function classify(rows, table) {
  const order = (r) => [r.date, Number(r.source_id)];
  const before = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const isSend = (r) => (r.rope === "top_rope" ? SEND_RESULTS.includes(table[r.source_id]?.result) : SEND_RESULTS.includes(r.result));
  const sends = new Map();
  for (const r of rows) {
    const z = r.source === "8a.nu" ? r.extra?.zlaggable_id : null;
    if (z != null && isSend(r)) sends.set(z, [...(sends.get(z) ?? []), order(r)]);
  }
  const earlierSend = (r) => (sends.get(r.extra?.zlaggable_id) ?? []).some((k) => before(k, order(r)));
  return rows.map((r) => {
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
  const m8 = read(join(mapDir, "8a.json"));
  const mTl = read(join(mapDir, "toplogger.json"));
  const exercises = read(join(mapDir, "exercises.json"));
  const commentTags = Object.fromEntries(Object.entries(read(join(mapDir, "comment-tags.json"))).map(([k, v]) => [k.toUpperCase(), v]));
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


try {
  const rows = [...normalize8a(), ...normalizeTl()];
  const classified = classify(rows, readClassify(join(mapDir, "8a-classify.csv")));
  const mapper = makeMapper();
  // Every row is mapped, so a gym that the mapping lacks, or an unmapped exercise, shows also for a row from the cut on; the file holds the history only.
  const routes = pickRows(classified).map((r) => route(r, mapper)).filter((r) => r.date < CUT);
  routes.forEach(checkRoute);
  if (new Set(routes.map((r) => r.id)).size !== routes.length) throw new Stop("Import stopped, nothing written. Two routes have the same id.");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "routes-history.json"), dump(routes));
  for (const source of ["8a.nu", "toplogger"]) {
    const rs = routes.filter((r) => r.source === source);
    console.log(`${source}: ${new Set(rs.map((r) => r.date)).size} dates, ${rs.length} rows`);
  }
  console.log(`routes: ${routes.length}, written to ${join(outDir, "routes-history.json")}`);
  for (const [kind, vals] of Object.entries(missing)) if (vals.size) console.log(`UNMAPPED ${kind}: ${[...vals].sort().join("; ")}`);
  console.log(`rows with result null: ${routes.filter((r) => r.result === null).length}`);
} catch (e) {
  if (!(e instanceof Stop)) throw e;
  console.error(e.message);
  process.exit(1);
}
