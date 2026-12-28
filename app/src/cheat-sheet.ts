// The model of the helper Cheat sheet (concept/04-track/helpers.md, Cheat sheet; scenarios H11, H12): what the climber can write in a route
// comment. Domain module: no DOM, no Firebase. It reads the same mapping as the import (data/import/mapping/exercises.json and
// comment-tags.json) and the Training catalog, and holds no word of its own.
import type { Skill, TrainingCatalog } from "./catalog";
import { SKILL_TYPE_ORDER, skillsByLevel } from "./catalog";
import { catalogTitle } from "./plan-logic";

export interface CheatMaps {
  exercises: Record<string, { drills: string[] }>;
  commentTags: Record<string, { field: string; min: number; max: number }>;
}
// A row is one drill: its words joined with ", " and its title. A drill that the Catalog lacks shows its raw id with the mark (P57).
export interface CheatRow { words: string; title: string; missing: boolean }
// `type` is a skill type of the Training chips, or null for the drills that no skill of a known type holds.
export interface CheatGroup { type: string | null; rows: CheatRow[] }
export interface CheatTag { write: string; meaning: string }
export interface CheatSheet { example: string[]; groups: CheatGroup[]; tags: CheatTag[]; withoutDrill: string[] }

// The meaning of a tag field. A field that this table lacks shows its name with spaces. PROVISIONAL: the wording of the meanings and the examples.
const TAG_MEANING: Record<string, string> = { lead_confidence: "confidence on lead", fall_fear: "fall fear on lead" };
// The example value of a tag, next to its meaning. A field that this table lacks, or an example outside the range of the mapping, takes the lowest value.
const TAG_EXAMPLE: Record<string, number> = { lead_confidence: 4, fall_fear: 2 };
const exampleValue = (t: { field: string; min: number; max: number }): number => {
  const v = TAG_EXAMPLE[t.field];
  return v !== undefined && v >= t.min && v <= t.max ? v : t.min;
};

export function cheatSheet(maps: CheatMaps, catalog: Pick<TrainingCatalog, "skills" | "drills">): CheatSheet {
  const words = Object.keys(maps.exercises);
  const wordsOf = (drillId: string): string[] => words.filter((w) => maps.exercises[w].drills.includes(drillId));
  const titles = new Map(catalog.drills.map((d) => [d.id, d.title]));
  const placed = new Set<string>();
  const rowOf = (id: string): CheatRow | null => {
    if (placed.has(id)) return null;
    const w = wordsOf(id);
    if (!w.length) return null;
    placed.add(id);
    return { words: w.join(", "), title: catalogTitle(titles.get(id), id), missing: !titles.has(id) };
  };
  const rowsOf = (skills: Skill[]): CheatRow[] => skills.flatMap((s) => s.drills.map(rowOf).filter((r): r is CheatRow => r !== null));

  const sorted = skillsByLevel(catalog.skills);
  const groups: CheatGroup[] = [];
  const known = new Set(SKILL_TYPE_ORDER);
  // The type of a drill is the type of the first skill that holds it, so the types fill in order of the skills, then show in the order of the chips.
  const byType = new Map<string, CheatRow[]>();
  for (const s of sorted.filter((x) => known.has(x.type))) byType.set(s.id, rowsOf([s]));
  for (const type of SKILL_TYPE_ORDER) {
    const rows = sorted.filter((s) => s.type === type).flatMap((s) => byType.get(s.id) ?? []);
    if (rows.length) groups.push({ type, rows });
  }
  // Drills that no skill of a known type holds, in the order of the mapping: the skills of another type first, then the drills the Catalog lacks.
  const other = [...rowsOf(sorted.filter((s) => !known.has(s.type))), ...[...new Set(words.flatMap((w) => maps.exercises[w].drills))].map(rowOf).filter((r): r is CheatRow => r !== null)];
  if (other.length) groups.push({ type: null, rows: other });

  const tags = Object.entries(maps.commentTags).map(([code, t]) => ({
    write: `${code}:${exampleValue(t)}`,
    meaning: `${TAG_MEANING[t.field] ?? t.field.replace(/_/g, " ")}, from ${t.min} to ${t.max}`,
  }));
  const example = groups.flatMap((g) => g.rows).slice(0, 2).map((r) => r.words.split(", ")[0]);
  return { example, groups, tags, withoutDrill: words.filter((w) => maps.exercises[w].drills.length === 0) };
}
