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

// The real content names: ids and titles of the catalogs, the gym names and slugs, the Basecamp ids and names, the birth date.
export function contentNames() {
  const fitness = json("data/catalog/fitness-catalog.json");
  const training = json("data/catalog/training-catalog.json");
  const gyms = json("data/catalog/gyms.json");
  const basecamp = json("data/maintained/basecamp.json");
  const names = new Map();
  const add = (kind, v, proper = false) => { if (counts(v, proper) && !names.has(v.toLowerCase())) names.set(v.toLowerCase(), `${kind} "${v}"`); };
  for (const e of fitness.exercises) { add("exercise id", e.id); add("exercise title", e.title); }
  for (const s of fitness.side_quest_sets) { add("side quest set id", s.id); add("side quest set title", s.title); }
  add("hero title", fitness.hero?.title);
  for (const s of training.skills) { add("skill id", s.id); add("skill title", s.title); }
  for (const d of training.drills) { add("drill id", d.id); add("drill title", d.title); }
  for (const g of gyms) { add("gym slug", g.slug); add("gym name", g.name, true); add("gym slug8a", g.slug8a); }
  for (const l of basecamp.setup.locations) { add("location id", l.id); add("location name", l.name, true); }
  for (const h of basecamp.profile.health ?? []) { add("health item id", h.id); add("health item name", h.name); }
  add("birth date", basecamp.profile.birth_date);
  return names;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// The hits of the names in the given lines: [file:line, what].
export function findHits(files, names, only = () => true) {
  const re = new RegExp(`(?<![\\w-])(${[...names.keys()].sort((a, b) => b.length - a.length).map(escape).join("|")})(?![\\w-])`, "i");
  const out = [];
  for (const f of files) {
    readFileSync(repo + f, "utf8").split("\n").forEach((t, i) => {
      if (!only(f, t)) return;
      const m = t.match(re);
      if (m) out.push(`${f}:${i + 1} ${names.get(m[1].toLowerCase())}`);
    });
  }
  return out;
}

export const SPEC_FILES = {
  catalog: ["concept/01-catalog.md", "scenarios/catalog.md"],
  basecamp: ["concept/02-basecamp.md", "scenarios/basecamp.md"],
};
// scenarios/track/menu.md holds the Catalog line G25 only.
export const MENU_FILE = "scenarios/track/menu.md";
export const onlyG25 = (f, t) => f !== MENU_FILE || /^- \*\*G25\*\*/.test(t) || /^ {2}\(`catalog\.md`, C22/.test(t);
