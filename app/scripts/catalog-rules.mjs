// C11 (scenarios/catalog.md): the rules for the catalog data. Returns the list of problems; an empty list means the data is valid.
export const SKILL_TYPES = ["feet", "body", "move", "tactics"];
export const LEVELS = ["beginner", "intermediate", "advanced"];
export const EXERCISE_TYPES = ["warmup", "core", "mobility", "strength", "balance"];

import { isText } from "./text.mjs";

// `pictureFiles` lists the file names in data/catalog/pictures/ (a picture needs <exercise-id>.webp there).
export function validateCatalog(training, fitness, pictureFiles = []) {
  const problems = [];
  const ids = (name, list) => {
    const seen = new Set();
    for (const r of list) {
      if (seen.has(r.id)) problems.push(`${name}: repeated id "${r.id}"`);
      seen.add(r.id);
    }
    return seen;
  };
  const drills = ids("drills", training.drills);
  ids("skills", training.skills);
  const exercises = ids("exercises", fitness.exercises);
  ids("side quest sets", fitness.side_quest_sets);

  for (const s of training.skills) {
    if (!SKILL_TYPES.includes(s.type)) problems.push(`skill ${s.id}: skill type "${s.type}" is not in the concept`);
    if (!LEVELS.includes(s.level)) problems.push(`skill ${s.id}: skill level "${s.level}" is not in the concept`);
    for (const d of s.drills) if (!drills.has(d)) problems.push(`skill ${s.id}: unknown drill "${d}"`);
  }
  for (const e of fitness.exercises) {
    if (!EXERCISE_TYPES.includes(e.type)) problems.push(`exercise ${e.id}: exercise type "${e.type}" is not in the concept`);
    const hasDose = e.suggested_dose !== undefined && e.suggested_dose !== null && e.suggested_dose !== "";
    if (e.type === "warmup" && !hasDose) problems.push(`exercise ${e.id}: a warm-up exercise needs a suggested dose`);
    if (e.type !== "warmup" && hasDose) problems.push(`exercise ${e.id}: only a warm-up exercise has a suggested dose`);
    if (e.type !== "warmup" && e.content_gaps !== undefined) problems.push(`exercise ${e.id}: only a warm-up exercise has content gaps`);
    if (e.content_gaps !== undefined && !(Array.isArray(e.content_gaps) && e.content_gaps.length && e.content_gaps.every(isText))) problems.push(`exercise ${e.id}: content gaps must be a list of texts that are not empty`);
    if (e.draft_fields !== undefined) problems.push(`exercise ${e.id}: draft_fields is not kept; the property draft marks a draft`);
    if (e.picture !== undefined) {
      if (!isText(e.picture.alt)) problems.push(`exercise ${e.id}: a picture needs an alt text`);
      if (e.picture.caption !== undefined && !isText(e.picture.caption)) problems.push(`exercise ${e.id}: a picture caption must be a text that is not empty`);
      if (!pictureFiles.includes(`${e.id}.webp`)) problems.push(`exercise ${e.id}: a picture needs the WebP file pictures/${e.id}.webp`);
    }
  }
  if (fitness.tracking_notes !== undefined) problems.push("fitness catalog: tracking notes are not catalog content");
  if (fitness.editorial_items !== undefined) problems.push("fitness catalog: items to resolve are not catalog content");
  const hero = fitness.hero ?? {};
  if ("eyebrow" in hero) problems.push("fitness catalog: hero has no eyebrow");
  for (const f of ["title", "tagline"]) if (!isText(hero[f])) problems.push(`fitness catalog: hero ${f} must be a text that is not empty`);
  if (!(Array.isArray(fitness.how_to_use) && fitness.how_to_use.length && fitness.how_to_use.every(isText))) problems.push("fitness catalog: how_to_use must be a list of texts that are not empty");
  if (!isText(fitness.footer)) problems.push("fitness catalog: footer must be a text that is not empty");
  // No coach, PT or physio in catalog text. Keys are not text, so the field name coaching_note is fine; the whole word "coach" is meant, not "coached".
  const banned = /\b(PT|physios?|physiotherapists?|coach(es)?)\b/i;
  const scan = (v, at) => {
    if (typeof v === "string") { if (banned.test(v)) problems.push(`${at}: text names a coach, PT or physio ("${v.match(banned)[0]}")`); }
    else if (Array.isArray(v)) v.forEach((x, i) => scan(x, `${at}[${i}]`));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) scan(x, `${at}.${k}`);
  };
  scan(fitness, "fitness catalog");
  // Work notes (a note that says the entry is a draft or lacks source text) stay under Draft.
  for (const e of fitness.exercises) {
    if (e.draft === true) continue;
    for (const f of ["coaching_note", "safety_note"]) if (/\bdraft\b|missing source/i.test(e[f] ?? "")) problems.push(`exercise ${e.id}: ${f} holds a work note, but the exercise is not a Draft`);
  }
  for (const q of fitness.side_quest_sets) {
    // C39: the form is ladder or set; a ladder lists steps, a set lists exercises.
    if (q.form !== "ladder" && q.form !== "set") problems.push(`side quest ${q.id}: form "${q.form}" is not ladder or set`);
    if (q.form === "ladder" && q.exercises !== undefined) problems.push(`side quest ${q.id}: a ladder lists steps only`);
    if (q.form === "set" && q.steps !== undefined) problems.push(`side quest ${q.id}: a set lists exercises only`);
    for (const x of q.steps ?? q.exercises ?? []) if (!exercises.has(x)) problems.push(`side quest ${q.id}: unknown exercise "${x}"`);
  }
  return problems;
}

// The gym list (concept/01-catalog.md › Gym list). Returns the list of problems.
export const GYM_FIELDS = ["slug", "name", "city", "country", "lat", "lon", "discipline", "hasOutdoorWall", "website", "slug8a"];
export function validateGyms(gyms) {
  const problems = [];
  const seen = new Set();
  const seen8a = new Set();
  gyms.forEach((g, i) => {
    const at = isText(g.slug) ? `gym ${g.slug}` : `gym #${i + 1}`;
    const bad = (msg) => problems.push(`${at}: ${msg}`);
    for (const f of Object.keys(g)) if (!GYM_FIELDS.includes(f)) bad(`field "${f}" is not allowed`);
    for (const f of ["slug", "name", "country"]) if (g[f] === undefined) bad(`${f} is required`);
    if (g.slug !== undefined) {
      if (!isText(g.slug)) bad("slug must be a text that is not empty");
      else {
        if (seen.has(g.slug)) bad(`repeated slug "${g.slug}"`);
        seen.add(g.slug);
        if (g.slug !== g.slug.toLowerCase()) bad("slug must be in lower case");
        if (g.slug.endsWith("-")) bad("slug must not end with a hyphen");
        if (typeof g.country === "string" && /^[A-Z]{2}$/.test(g.country) && !g.slug.startsWith(g.country.toLowerCase() + "-")) bad(`slug must start with "${g.country.toLowerCase()}-"`);
      }
    }
    if (g.name !== undefined && !isText(g.name)) bad("name must be a text that is not empty");
    if (g.city !== undefined && !isText(g.city)) bad("city must be a text that is not empty");
    if (g.country !== undefined && !(typeof g.country === "string" && /^[A-Z]{2}$/.test(g.country))) bad("country must be two capital letters");
    for (const f of ["lat", "lon"]) if (g[f] !== undefined && !(typeof g[f] === "number" && Number.isFinite(g[f]))) bad(`${f} must be a number`);
    if (g.discipline !== undefined && !(Array.isArray(g.discipline) && g.discipline.every(isText))) bad("discipline must be a list of texts that are not empty");
    if (g.hasOutdoorWall !== undefined && typeof g.hasOutdoorWall !== "boolean") bad("hasOutdoorWall must be true or false");
    if (g.slug8a !== undefined) {
      if (!(typeof g.slug8a === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(g.slug8a))) bad("slug8a must be a text of lower-case letters, digits and hyphens");
      else { if (seen8a.has(g.slug8a)) bad(`slug8a must be unique: "${g.slug8a}" repeats`); seen8a.add(g.slug8a); }
    }
    if (g.website !== undefined && !(typeof g.website === "string" && g.website.startsWith("https://"))) bad("website must start with https://");
  });
  return problems;
}
