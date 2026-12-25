// P1 (architecture.md): the specs and scenarios of an area name no item of the real content data.
// The names are read from the data at run time; none is written down here.
import { readFileSync } from "node:fs";

const repo = new URL("../../../", import.meta.url).pathname;
const json = (p) => JSON.parse(readFileSync(repo + p, "utf8"));

// A name counts when it holds a space, a hyphen or a digit, or has at least MIN_WORD letters.
// A shorter single word ("Plank", "Core", "Balance", "Home") is a common word of the specs, not a content item.
export const MIN_WORD = 9;
// A gym name or a location name is a proper name: it counts from MIN_NAME letters, except the common words in COMMON.
export const MIN_NAME = 3;
export const COMMON = new Set(["home"]);
export const counts = (name, proper = false) => typeof name === "string" && (/[\s\-\d]/.test(name) || name.length >= (proper ? MIN_NAME : MIN_WORD)) && !(proper && COMMON.has(name.toLowerCase()));

const adder = (names) => (kind, v, proper = false) => { if (counts(v, proper) && !names.has(v.toLowerCase())) names.set(v.toLowerCase(), `${kind} "${v}"`); };

// The names of the catalogs: ids and titles of the exercises, the side quest sets, the skills and the drills.
export function catalogNames(names = new Map()) {
  const fitness = json("data/catalog/fitness-catalog.json");
  const training = json("data/catalog/training-catalog.json");
  const add = adder(names);
  for (const e of fitness.exercises) { add("exercise id", e.id); add("exercise title", e.title); }
  for (const s of fitness.side_quest_sets) { add("side quest set id", s.id); add("side quest set title", s.title); }
  // The hero title "Fitness catalog" is the plain name of the view, so the specs may use it; it is no content name.
  for (const s of training.skills) { add("skill id", s.id); add("skill title", s.title); }
  for (const d of training.drills) { add("drill id", d.id); add("drill title", d.title); }
  return names;
}

// The real content names: the catalogs, the gym names and slugs, the Basecamp ids and names, the birth date.
export function contentNames() {
  const gyms = json("data/catalog/gyms.json");
  const basecamp = json("data/maintained/basecamp.json");
  const names = catalogNames();
  const add = adder(names);
  for (const g of gyms) { add("gym slug", g.slug); add("gym name", g.name, true); add("gym slug8a", g.slug8a); }
  for (const l of basecamp.setup.locations) { add("location id", l.id); add("location name", l.name, true); }
  for (const h of basecamp.profile.health ?? []) { add("health item id", h.id); add("health item name", h.name); }
  add("birth date", basecamp.profile.birth_date);
  return names;
}

// The names of the real plan (data/maintained/plan.json) and of the catalogs that it uses: the Strategy texts and ids,
// the ids of Program (the title of a warm-up routine is the common term "Warm-up routine" and does not count), the focus labels of the fitness rhythm (a free text, so each one counts, however short),
// the ids and texts of the dated items of Planning.
export function planNames() {
  const plan = json("data/maintained/plan.json");
  const names = catalogNames();
  const add = adder(names);
  const all = (kind, v) => { if (typeof v === "string" && v.trim() && !names.has(v.toLowerCase())) names.set(v.toLowerCase(), `${kind} "${v}"`); };
  const st = plan.strategy;
  add("theme", st.theme); add("year goal", st.year_plan.year_goal);
  for (const q of st.year_plan.quarter_goals) for (const g of q.goals) { add("goal id", g.id); add("goal text", g.text); }
  for (const r of st.how_it_works) { add("rule id", r.id); add("rule text", r.text); }
  const pg = plan.program;
  for (const t of pg.test_values) add("test value id", t.id);
  for (const q of pg.side_quests) { add("side quest id", q.id); for (const h of q.habits ?? []) add("habit id", h.id); }
  for (const r of pg.warmup_routines) { add("warm-up routine id", r.id); for (const i of r.items) add("warm-up item id", i.id); }
  for (const r of plan.schedule.rhythms) if (r.activity_type === "fitness") for (const w of r.weeks) for (const x of Object.values(w.sessions)) all("fitness focus", x.focus);
  for (const q of plan.schedule.side_quests) add("schedule side quest id", q.id);
  add("cycle review", plan.schedule.cycle.review);
  for (const a of plan.planning.activations) add("activation id", a.id);
  for (const e of plan.planning.entries) { add("entry id", e.id); add("entry text", e.text); }
  return names;
}

// The names of the Track area: the real gyms, locations, catalogs and walls, the names of the routes of the seed,
// and the focus labels of the fitness rhythm (free text, so each one counts, however short).
// A wall name is a proper name: it counts from MIN_NAME letters (a wall of digits only is no name). A route name follows the general rule, so a colour such as "White" is a common word.
export function trackNames() {
  const names = contentNames();
  for (const [k, v] of planNames()) if (!names.has(k)) names.set(k, v);
  const add = adder(names);
  for (const f of ["routes", "routes-history"]) {
    for (const r of json(`data/seed/track/${f}.json`)) { if (!/^\d+$/.test(r.wall ?? "")) add("wall", r.wall, true); add("route name", r.name); }
  }
  return names;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// The hits of the names in the given lines: [file:line, what].
// A name may wrap to the next line of a paragraph, so each line is searched together with the start of the next line
// (joined by a space); a hit counts for the line where the name starts.
export function findHits(files, names, only = () => true) {
  const re = new RegExp(`(?<![\\w-])(${[...names.keys()].sort((a, b) => b.length - a.length).map(escape).join("|")})(?![\\w-])`, "i");
  const out = [];
  for (const f of files) {
    const lines = readFileSync(repo + f, "utf8").split("\n");
    lines.forEach((t, i) => {
      if (!only(f, t)) return;
      const next = lines[i + 1]?.trim() ?? "";
      const joined = next && !/^(#|- |\d+\. |\|)/.test(next) && t.trim() ? `${t} ${next}` : t;
      const m = joined.match(re);
      if (m && m.index < t.length) out.push(`${f}:${i + 1} ${names.get(m[1].toLowerCase())}`);
    });
  }
  return out;
}

export const SPEC_FILES = {
  catalog: ["concept/01-catalog.md", "scenarios/catalog.md"],
  basecamp: ["concept/02-basecamp.md", "scenarios/basecamp.md"],
  plan: ["concept/03-plan.md", "scenarios/plan.md"],
  today: ["concept/04-track/today.md", "scenarios/track/today.md"],
  // The Track parts of 5c. Today has its own guard (T50); Menu holds G25, which is the Catalog guard.
  track: ["concept/04-track/measure.md", "concept/04-track/session.md", "concept/04-track/routes.md", "concept/04-track/training.md", "concept/04-track/helpers.md",
    "scenarios/track/measure.md", "scenarios/track/session.md", "scenarios/track/routes.md", "scenarios/track/training.md", "scenarios/track/helpers.md"],
};
// scenarios/track/helpers.md holds the Catalog line G25 only.
export const MENU_FILE = "scenarios/track/helpers.md";
export const onlyG25 = (f, t) => f !== MENU_FILE || /^- \*\*G25\*\*/.test(t) || /^ {2}\(`catalog\.md`, C22/.test(t);
