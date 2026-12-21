// Import, first slice "history as seed" (concept/05-import.md): turns the v1 history of the old apps into seed data.
// Reads   <in>/8a.json, <in>/toplogger.json, <in>/8a-classify.csv, <in>/mapping/{8a,toplogger}.json, <in>/sessions/*.json
//         and the Basecamp record (the base location of the sessions).
// Writes  <out>/routes.json and <out>/sessions.json: plain JSON lists of route records and session records.
// Usage:  node scripts/import-history.mjs [--in DIR] [--out DIR] [--basecamp FILE]
// Defaults: data/import/v1, data/seed/track, data/basecamp/basecamp.json. Same input gives the same bytes. The script stops with a
// message and writes nothing on a gym that the mapping lacks, a malformed input or a record that the security rules would refuse.
// The row rules are those of the v1 tools import_routes.py and import_oldapp.py (ported, not run).
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = new URL("../../", import.meta.url).pathname;
const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? resolve(args[i + 1] ?? "") : dflt; };
const inDir = opt("--in", join(root, "data/import/v1"));
const outDir = opt("--out", join(root, "data/seed/track"));
const basecampFile = opt("--basecamp", join(root, "data/basecamp/basecamp.json"));

class Stop extends Error {}
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const dump = (doc) => `${JSON.stringify(doc, null, 1)}\n`;

const PREFIX = { "8a.nu": "8a", toplogger: "tl" };
const CLASSES = { os: "onsight", fl: "flash", rp: "redpoint", att: "attempt" };
const COPY = ["date", "source", "source_id", "kind", "grade", "rope", "result", "repeat"];
const COPY_AFTER = ["name", "wall", "colour", "colour2", "comment", "gym"];
const SYMPTOMS = ["fingers", "ankle", "knee", "fatigue"];
const missing = { wall: new Set(), colour: new Set() };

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

// A top-rope 8a.nu row takes its result and repeat mark from the classify file (v1: classify). The pick wins; the repeat rule fills only a
// row without a pick: a top-rope row without a pick and a result, after an earlier send of its route (same zlaggable_id), is a redpoint.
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
  return rows.map((r) => {
    const pick = r.source === "8a.nu" && r.rope === "top_rope" ? table[r.source_id] : undefined;
    if (!pick) return r;
    let result = pick.result ?? r.result;
    const z = r.extra?.zlaggable_id;
    if (!pick.result && result === null && z != null && (sends.get(z) ?? []).some((k) => before(k, order(r)))) result = "redpoint";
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
  const colours = { "8a.nu": m8.colours, toplogger: mTl.colours };
  const gyms = { "8a.nu": m8.crag_slugs, toplogger: mTl.gyms };
  const chip = (table, source, hex) => {
    if (!hex) return null;
    const entry = table[hex];
    if (!entry) { missing.colour.add(`${source}:${hex}`); return null; }
    return entry.chip;
  };
  return {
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

// PROVISIONAL: the v1 comment tags (CL:3) and drill comments (Ex:silent) are not ported; no input row has one. The script stops on such a comment.
const TAG_OR_DRILL = /(?<![\w-])[A-Za-z]+:[^\s,;]+|^\s*(?:warm-?up|ex)\s*:/i;

function route(row, mapper) {
  if (typeof row.comment === "string" && TAG_OR_DRILL.test(row.comment)) throw new Stop(`Import stopped, nothing written. The comment of ${row.source} row ${row.source_id} of ${row.date} has a tag or drill part that the script does not map: ${JSON.stringify(row.comment)}`);
  const out = { id: `${row.date}-${PREFIX[row.source]}${row.source_id}` };
  for (const k of COPY.slice(0, 8)) out[k] = row[k];
  out.tries = row.tries || 1; // 0 or null becomes 1
  for (const k of COPY_AFTER) out[k] = row[k] ?? null;
  out.gym_slug = mapper.gymSlug(row);
  out.extra = { project: Boolean(row.extra?.project), zlaggable_id: row.extra?.zlaggable_id ?? null };
  out.wall_chip = mapper.wallChip(row);
  [out.colour_chip, out.colour2_chip] = mapper.colourChips(row);
  out.drills = [];
  out.tags = {};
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

function buildSessions() {
  const basecamp = read(basecampFile);
  const loc = basecamp.setup.locations.find((l) => l.id === basecamp.setup.base_location_id);
  if (!loc?.gym) throw new Stop(`The base location of ${basecampFile} has no gym.`);
  const folder = join(inDir, "sessions");
  return readdirSync(folder).filter((f) => f.endsWith(".json")).sort().map((f) => {
    const s = read(join(folder, f));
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

try {
  const pool = [...read(join(inDir, "8a.json")).rows, ...read(join(inDir, "toplogger.json")).rows];
  const mapper = makeMapper();
  const rows = pickRows(classify(pool, readClassify(join(inDir, "8a-classify.csv"))));
  const routes = rows.map((r) => route(r, mapper));
  routes.forEach(checkRoute);
  const ids = new Set(routes.map((r) => r.id));
  if (ids.size !== routes.length) throw new Stop("Import stopped, nothing written. Two routes have the same id.");
  const sessions = buildSessions();
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "routes.json"), dump(routes));
  writeFileSync(join(outDir, "sessions.json"), dump(sessions));
  for (const source of ["8a.nu", "toplogger"]) {
    const rs = routes.filter((r) => r.source === source);
    console.log(`${source}: ${new Set(rs.map((r) => r.date)).size} dates, ${rs.length} rows`);
  }
  console.log(`routes: ${routes.length}, sessions: ${sessions.length}, written to ${outDir}`);
  for (const [kind, vals] of Object.entries(missing)) if (vals.size) console.log(`UNMAPPED ${kind}: ${[...vals].sort().join("; ")}`);
  const nulls = routes.filter((r) => r.result === null);
  console.log(`rows with result null: ${nulls.length}`);
} catch (e) {
  if (!(e instanceof Stop)) throw e;
  console.error(e.message);
  process.exit(1);
}
