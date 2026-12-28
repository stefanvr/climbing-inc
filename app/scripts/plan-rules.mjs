// P8, P9, P20 to P22, P30 to P32, P39 to P43, P46, P47 and P59 (scenarios/plan.md): the rules for data/maintained/plan.json.
// `fitness` is the fitness catalog (data/catalog/fitness-catalog.json); the program and schedule rules read it.
// `training` is the Training catalog (data/catalog/training-catalog.json); the drill entries of Planning read it.
// Returns the list of problems; an empty list means the data is valid.
import { isText } from "./text.mjs";
import { WEEKDAYS } from "../src/plan-logic.ts";
import { setExercises } from "../src/catalog.ts";
const UNITS = ["reps", "seconds", "kg"];
const SIDES = ["leg", "hand"];
const KINDS = ["climbing", "fitness", "test"];
const RHYTHM_TYPES = ["climbing", "fitness"];
const FOCUSES = ["endurance", "technique", "projecting", "strength"];
const list = (v) => (Array.isArray(v) ? v : []);

// Each item has a text id that is unique within its list.
function checkIds(problems, name, items) {
  const seen = new Set();
  items.forEach((r, i) => {
    if (!isText(r?.id)) problems.push(`${name} #${i + 1}: id is required`);
    else if (seen.has(r.id)) problems.push(`${name}: repeated id "${r.id}"`);
    else seen.add(r.id);
  });
}

export function validatePlan(plan, fitness, training) {
  return [
    ...validateStrategy(plan?.strategy),
    ...validateProgram(plan?.program, fitness),
    ...validateSchedule(plan?.schedule, plan?.program, fitness),
    ...validatePlanning(plan?.planning, plan?.program, fitness, plan?.schedule, training),
    ...validateProgression(plan?.progression, training),
  ];
}

const isDate = (v) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === v;
};
const isNumber = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
const CHANGES = ["start", "dose", "stop"];
const ENTRY_KINDS = ["note", "test", "skip", "drills"];
// The dose keys, each with the Catalog unit that it needs. `reps` needs none; `target` needs an exercise with one unit.
const DOSE_KEYS = { reps: null, target: null, edge_mm: "mm-edge", kg: "kg" };

// P39 to P41: Planning reads the program (habits, sets) and the Catalog (steps, units). It holds activations, notes, tests and skips.
function validatePlanning(pl, program, fitness, schedule, training) {
  if (!pl || typeof pl !== "object") return ["planning is required"];
  const problems = [];
  const exercises = new Map(list(fitness?.exercises).map((e) => [e.id, e]));
  const sets = new Map(list(fitness?.side_quest_sets).map((x) => [x.id, x]));
  const quests = new Map(list(program?.side_quests).map((q) => [q.side_quest, q]));
  if (pl.week_picks !== undefined) problems.push("planning: week_picks are not allowed (week picks come with Track)");

  if (!Array.isArray(pl.activations)) problems.push("planning: activations must be a list");
  if (!Array.isArray(pl.entries)) problems.push("planning: entries must be a list");
  const acts = list(pl.activations);
  const entries = list(pl.entries);
  const trainingIds = new Set([...list(training?.skills), ...list(training?.drills)].map((x) => x?.id));
  checkIds(problems, "activation", acts);
  checkIds(problems, "planning entry", entries);
  const ids = new Set(acts.map((a) => a?.id));
  entries.forEach((e) => { if (isText(e?.id) && ids.has(e.id)) problems.push(`planning: repeated id "${e.id}"`); });

  // The item of an activation: a key for the replay and the exercise, or null when the item is wrong.
  const parsed = [];
  acts.forEach((a, i) => {
    const at = `activation ${a?.id ?? `#${i + 1}`}`;
    let ok = true;
    if (!CHANGES.includes(a?.change)) { problems.push(`${at}: change must be start, dose or stop`); ok = false; }
    if (!isDate(a?.date)) { problems.push(`${at}: date is required, a date as YYYY-MM-DD`); ok = false; }
    const q = quests.get(a?.side_quest);
    let key = null, exerciseId = null;
    if (a?.habit !== undefined && a?.exercise !== undefined) problems.push(`${at}: names both a habit and an exercise`);
    else if (a?.habit === undefined && a?.exercise === undefined) problems.push(`${at}: names neither a habit nor an exercise`);
    else if (!q) problems.push(`${at}: side quest "${a?.side_quest}" is not a side quest of the program`);
    else if (a.habit !== undefined) {
      const h = list(q.habits).find((x) => x.id === a.habit);
      if (!h) problems.push(`${at}: habit "${a.habit}" is not a habit of side quest "${a.side_quest}"`);
      else { key = `habit:${a.habit}`; exerciseId = h.exercise; }
    } else if (!q.set) problems.push(`${at}: the program gives side quest "${a.side_quest}" no set`);
    else if (!setExercises(sets.get(q.set)).includes(a.exercise)) problems.push(`${at}: exercise "${a.exercise}" is not an exercise of the set of side quest "${a.side_quest}"`);
    else { key = `exercise:${a.side_quest}:${a.exercise}`; exerciseId = a.exercise; }
    if (a?.change === "dose" && a.dose === undefined) problems.push(`${at}: a dose change has no dose`);
    if (a?.change === "stop" && a.dose !== undefined) problems.push(`${at}: a stop has a dose`);
    if (a?.dose !== undefined) checkDose(problems, at, a.dose, exercises.get(exerciseId), exerciseId);
    if (ok && key) parsed.push({ i, id: a.id, date: a.date, change: a.change, key, exercise: exerciseId });
  });
  // Replay in date order, data order on the same date: a start turns an item on, a stop turns it off from its date.
  const on = new Map();
  [...parsed].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.i - y.i)).forEach((a) => {
    const active = on.get(a.key) === true;
    const at = `activation ${a.id}`;
    if (a.change === "start") {
      if (active) problems.push(`${at}: starts "${a.exercise}", which is active on ${a.date}`);
      on.set(a.key, true);
    } else if (!active) problems.push(`${at}: a ${a.change === "dose" ? "dose change" : "stop"} of "${a.exercise}" is not active on ${a.date}`);
    else if (a.change === "stop") on.set(a.key, false);
  });

  entries.forEach((e, i) => {
    const at = `planning entry ${e?.id ?? `#${i + 1}`}`;
    if (!ENTRY_KINDS.includes(e?.kind)) problems.push(`${at}: kind must be note, test, skip or drills`);
    if (e?.kind === "drills") { checkDrills(problems, at, e, trainingIds); return; }
    if (!isDate(e?.from)) problems.push(`${at}: from is required, a date as YYYY-MM-DD`);
    if (e?.until !== undefined) {
      if (!isDate(e.until)) problems.push(`${at}: until must be a date as YYYY-MM-DD`);
      else if (isDate(e.from) && e.until < e.from) problems.push(`${at}: until is before from`);
    }
    // P43: a test or a skip is one date. A skip needs its reason as text; the text of a test is optional.
    // PROVISIONAL: the text of a test is optional. The date of a test or a skip need not be the weekday of the cycle.
    if (e?.kind === "test" || e?.kind === "skip") {
      if (e.until !== undefined) problems.push(`${at}: a ${e.kind} is one date, with no until date`);
      if (e.kind === "test" ? e.text !== undefined && !isText(e.text) : !isText(e.text)) problems.push(`${at}: text ${e.kind === "test" ? "must not be empty" : "is required"}`);
    } else if (!isText(e?.text)) problems.push(`${at}: text is required`);
  });
  checkDrillsOnce(problems, entries);
  validateWarmupDoses(problems, pl.warmup_doses, program, exercises);
  return problems;
}

// P59: the progression holds the evaluations of the climbing skills. An evaluation names a skill (not a drill) of the Training catalog.
const STAGES = ["learning", "refining", "validating", "familiar", "not-a-priority"];
function validateProgression(pr, training) {
  if (!pr || typeof pr !== "object" || Array.isArray(pr)) return ["progression is required"];
  const problems = [];
  Object.keys(pr).forEach((k) => { if (k !== "evaluations") problems.push(`progression holds "${k}" (it holds evaluations only)`); });
  if (!Array.isArray(pr.evaluations)) return [...problems, "progression: evaluations must be a list"];
  const skills = new Set(list(training?.skills).map((x) => x?.id));
  checkIds(problems, "evaluation", pr.evaluations);
  pr.evaluations.forEach((e, i) => {
    const at = `evaluation ${e?.id ?? `#${i + 1}`}`;
    if (!isDate(e?.date)) problems.push(`${at}: date is required, a date as YYYY-MM-DD`);
    if (!skills.has(e?.skill)) problems.push(`${at}: skill "${e?.skill}" is not a skill of the Training catalog`);
    if (!STAGES.includes(e?.stage)) problems.push(`${at}: stage must be ${STAGES.slice(0, -1).join(", ")} or ${STAGES.at(-1)}`);
    if (e?.reason !== undefined && !isText(e.reason)) problems.push(`${at}: reason must not be empty`);
    Object.keys(e ?? {}).forEach((k) => { if (!["id", "date", "skill", "stage", "reason"].includes(k)) problems.push(`${at}: holds "${k}"`); });
  });
  return problems;
}

// P47: a drill entry. `week` is required, a Monday; it alone places the entry. `items` is optional; an item holds the id of a skill or a drill of the Training catalog.
function checkDrills(problems, at, e, trainingIds) {
  const monday = (d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 1;
  if (!isDate(e.week)) problems.push(`${at}: week is required, a date as YYYY-MM-DD`);
  else if (!monday(e.week)) problems.push(`${at}: week ${e.week} is not a Monday`);
  if (e.items !== undefined && !Array.isArray(e.items)) problems.push(`${at}: items must be a list`);
  const items = Array.isArray(e.items) ? e.items : [];
  if (items.length === 0 && e.text === undefined) problems.push(`${at}: has no items and no text`);
  items.forEach((it, i) => {
    if (!isText(it?.id)) problems.push(`${at}: item #${i + 1}: item id is required`);
    else if (!trainingIds.has(it.id)) problems.push(`${at}: item "${it.id}" is not a skill or a drill of the Training catalog`);
    Object.keys(it ?? {}).forEach((k) => { if (k !== "id") problems.push(`${at}: item ${it?.id ?? `#${i + 1}`} holds "${k}" (an item holds the id only)`); });
  });
  if (e.text !== undefined && !isText(e.text)) problems.push(`${at}: text must not be empty`);
  Object.keys(e).forEach((k) => { if (!["id", "kind", "week", "items", "text"].includes(k)) problems.push(`${at}: a drill entry holds "${k}"`); });
}

// P47: a drill is added once. One week holds an item id at most once, across all its drill entries.
function checkDrillsOnce(problems, entries) {
  const seen = new Set(), reported = new Set();
  entries.filter((e) => e?.kind === "drills" && isDate(e.week)).forEach((e) => {
    list(e.items).forEach((it) => {
      if (!isText(it?.id)) return;
      const key = `${e.week}|${it.id}`;
      if (seen.has(key) && !reported.has(key)) { reported.add(key); problems.push(`planning: item "${it.id}" is more than once in the week of ${e.week}`); }
      seen.add(key);
    });
  });
}

// P46: the warm-up dose changes. The list is optional. An item is a warm-up item of a routine of the program.
// A warm-up exercise has no unit in the Catalog, so its dose skips the unit rule (`allowNoUnit`).
function validateWarmupDoses(problems, doses, program, exercises) {
  if (doses === undefined) return;
  if (!Array.isArray(doses)) { problems.push("planning: warmup_doses must be a list"); return; }
  const items = new Map(list(program?.warmup_routines).flatMap((r) => list(r?.items)).map((it) => [it?.id, it]));
  doses.forEach((c, i) => {
    const at = `warm-up dose change #${i + 1}`;
    if (!isDate(c?.date)) problems.push(`${at}: date is required, a date as YYYY-MM-DD`);
    const item = items.get(c?.item);
    if (!item) problems.push(`${at}: item "${c?.item}" is not a warm-up item of the program`);
    if (c?.dose === undefined) problems.push(`${at}: dose is required`);
    else checkDose(problems, at, c.dose, exercises.get(item?.exercise), item?.exercise, true);
  });
}

// P40: the dose of an activation. `exercise` is the Catalog exercise; an exercise with several units takes no target.
function checkDose(problems, at, dose, exercise, exerciseId, allowNoUnit = false) {
  if (!dose || typeof dose !== "object" || Array.isArray(dose)) { problems.push(`${at}: dose must be an object`); return; }
  const units = exercise ? [].concat(exercise.unit ?? []) : [];
  if (exercise && units.length === 0 && !allowNoUnit) problems.push(`${at}: a dose names exercise "${exerciseId}" without a unit`);
  Object.keys(dose).forEach((k) => { if (!(k in DOSE_KEYS)) problems.push(`${at}: dose holds "${k}" (a dose has reps, target, edge_mm and kg)`); });
  if (dose.reps !== undefined && !(Number.isInteger(dose.reps) && dose.reps > 0)) problems.push(`${at}: reps must be a positive whole number`);
  if (dose.target !== undefined) {
    if (!isNumber(dose.target)) problems.push(`${at}: target must be a positive number`);
    if (units.length > 1) problems.push(`${at}: an exercise with several units takes no target`);
  }
  ["edge_mm", "kg"].forEach((k) => {
    if (dose[k] === undefined) return;
    if (!isNumber(dose[k])) problems.push(`${at}: ${k} must be a positive number`);
    if (exercise && !units.includes(DOSE_KEYS[k])) problems.push(`${at}: ${k} needs the unit ${DOSE_KEYS[k]}`);
  });
}

// P30 and P31: the schedule. Schedule reads the program (side quests) and the Catalog (exercises).
function validateSchedule(sc, program, fitness) {
  if (!sc || typeof sc !== "object") return ["schedule is required"];
  const problems = [];
  const routine = sc.weekly_routine && typeof sc.weekly_routine === "object" ? sc.weekly_routine : {};
  WEEKDAYS.forEach((d) => {
    if (!(d in routine)) problems.push(`weekly routine: ${d} is missing`);
    else if (routine[d] !== null && !KINDS.includes(routine[d])) problems.push(`weekly routine: ${d} has the kind ${JSON.stringify(routine[d])} (use ${KINDS.join(", ")} or null)`);
  });
  Object.keys(routine).forEach((d) => { if (!WEEKDAYS.includes(d)) problems.push(`weekly routine: "${d}" is not a weekday`); });

  const rhythms = list(sc.rhythms);
  if (rhythms.length === 0) problems.push("rhythms needs at least one rhythm");
  const types = new Set();
  rhythms.forEach((r, i) => {
    const at = `rhythm ${r?.activity_type ?? `#${i + 1}`}`;
    if (!RHYTHM_TYPES.includes(r?.activity_type)) problems.push(`${at}: activity type must be ${RHYTHM_TYPES.join(" or ")}`);
    else if (types.has(r.activity_type)) problems.push(`${at}: repeated activity type "${r.activity_type}"`);
    else types.add(r.activity_type);
    if (!isText(r?.from) || !/^\d{4}-\d{2}-\d{2}$/.test(r.from) || Number.isNaN(Date.parse(r.from))) problems.push(`${at}: from is required, a date as YYYY-MM-DD`);
    const weeks = list(r?.weeks);
    if (weeks.length === 0) problems.push(`${at} needs at least one week`);
    checkIds(problems, `${at} week`, weeks);
    weeks.forEach((w, j) => {
      const wat = `${at} week ${w?.id ?? `#${j + 1}`}`;
      if (!isText(w?.week)) problems.push(`${wat}: label is required`);
      const sessions = w?.sessions && typeof w.sessions === "object" ? w.sessions : {};
      Object.entries(sessions).forEach(([d, x]) => {
        if (!WEEKDAYS.includes(d)) problems.push(`${wat}: "${d}" is not a weekday`);
        else if (routine[d] !== r?.activity_type) problems.push(`${wat}: ${d} is not a ${r?.activity_type} day in the weekly routine`);
        if (r?.activity_type === "climbing" && !FOCUSES.includes(x?.focus)) problems.push(`${wat}: ${d} focus must be ${FOCUSES.join(", ")}`);
        if (r?.activity_type === "fitness" && !isText(x?.focus)) problems.push(`${wat}: ${d} focus is required`);
        if (x?.title !== undefined) problems.push(`${wat}: ${d} holds a title; use focus`);
        if (x?.additions !== undefined) problems.push(`${wat}: ${d} holds additions`);
        if (x?.intensity !== undefined) problems.push(`${wat}: ${d} holds intensity`);
        if (x?.dose !== undefined) problems.push(`${wat}: ${d} holds a dose; doses come with Planning`);
      });
    });
  });

  const programQuests = new Set(list(program?.side_quests).map((q) => q.side_quest));
  const quests = list(sc.side_quests);
  checkIds(problems, "schedule side quest", quests);
  const named = new Set();
  quests.forEach((q, i) => {
    const at = `schedule side quest ${q?.id ?? `#${i + 1}`}`;
    if (!programQuests.has(q?.side_quest)) problems.push(`${at}: side quest "${q?.side_quest}" is not a side quest of the program`);
    else if (named.has(q.side_quest)) problems.push(`${at}: repeated side quest "${q.side_quest}"`);
    else named.add(q.side_quest);
    const days = list(q?.micro_exercise_days);
    days.forEach((d, j) => {
      if (!WEEKDAYS.includes(d)) problems.push(`${at}: day "${d}" is not a weekday`);
      else if (days.indexOf(d) !== j) problems.push(`${at}: repeated day "${d}"`);
    });
    ["dose", "rep_scheme", "rep_schemes"].forEach((k) => { if (q?.[k] !== undefined) problems.push(`${at}: holds a dose (${k}); doses come with Planning`); });
  });

  const c = sc.cycle;
  if (!c || typeof c !== "object") problems.push("cycle is required");
  else {
    if (!Number.isInteger(c.test_every_weeks) || c.test_every_weeks < 1) problems.push("cycle: interval must be a whole number of weeks above zero");
    if (!WEEKDAYS.includes(c.test_day)) problems.push("cycle: day must be a weekday");
    else if (routine[c.test_day] !== "test") problems.push(`cycle: ${c.test_day} does not hold the test in the weekly routine`);
    if (!list(fitness?.exercises).some((e) => e.id === c.test_replaces)) problems.push(`cycle: exercise "${c.test_replaces}" is not in the catalog`);
    if (!isText(c.review)) problems.push("cycle: review is required");
  }
  return problems;
}

function validateProgram(g, fitness) {
  if (!g || typeof g !== "object") return ["program is required"];
  const problems = [];
  const exercises = new Map(list(fitness?.exercises).map((e) => [e.id, e]));
  const sets = new Map(list(fitness?.side_quest_sets).map((x) => [x.id, x]));
  if (g.rep_schemes !== undefined) problems.push("program: rep_schemes are not allowed (doses come with Planning)");

  const tests = list(g.test_values);
  if (tests.length === 0) problems.push("program needs at least one test value");
  checkIds(problems, "test value", tests);
  tests.forEach((t, i) => {
    const at = `test value ${t?.id ?? `#${i + 1}`}`;
    if (t?.kind !== "ladder" && t?.kind !== "own") { problems.push(`${at}: kind is required, "ladder" or "own"`); return; }
    if (t.side_quest !== undefined && !sets.has(t.side_quest)) problems.push(`${at}: side quest "${t.side_quest}" is not in the catalog`);
    if (t.with_step !== undefined) problems.push(`${at}: ${t.kind === "ladder" ? "a ladder test" : "an own measure"} holds no with step`);
    if (t.kind === "ladder") {
      if (t.side_quest === undefined) problems.push(`${at}: a ladder test needs a side quest`);
      if (t.unit !== undefined) problems.push(`${at}: a ladder test holds no unit`);
      if (t.per_side !== undefined) problems.push(`${at}: a ladder test holds no per side`);
    } else {
      if (t.unit === undefined) problems.push(`${at}: an own measure needs a unit`);
      else if (!UNITS.includes(t.unit)) problems.push(`${at}: unit must be ${UNITS.join(", ")}`);
      if (t.per_side !== undefined && !SIDES.includes(t.per_side)) problems.push(`${at}: per side must be ${SIDES.join(" or ")}`);
    }
  });

  const quests = list(g.side_quests);
  if (quests.length === 0) problems.push("program needs at least one side quest");
  checkIds(problems, "side quest", quests);
  const named = new Set();
  quests.forEach((q, i) => {
    const at = `side quest ${q?.id ?? `#${i + 1}`}`;
    if (!sets.has(q?.side_quest)) problems.push(`${at}: side quest "${q?.side_quest}" is not in the catalog`);
    else if (named.has(q.side_quest)) problems.push(`${at}: repeated side quest "${q.side_quest}"`);
    else named.add(q.side_quest);
    const habits = list(q?.habits);
    checkIds(problems, `${at} habit`, habits);
    habits.forEach((h) => { if (!exercises.has(h?.exercise)) problems.push(`${at}: habit exercise "${h?.exercise}" is not in the catalog`); });
    if (q?.micro_exercises !== undefined) problems.push(`${at}: holds micro_exercises (Planning picks the micro exercises, not the program)`);
    if (q?.set !== undefined) {
      if (!sets.has(q.set)) problems.push(`${at}: set "${q.set}" is not in the catalog`);
      else if (q.set !== q.side_quest) problems.push(`${at}: set "${q.set}" is not the set of side quest "${q.side_quest}"`);
    }
  });

  const routines = list(g.warmup_routines);
  if (routines.length === 0) problems.push("program needs at least one warm-up routine");
  checkIds(problems, "warm-up routine", routines);
  routines.forEach((r, i) => {
    const at = `warm-up routine ${r?.id ?? `#${i + 1}`}`;
    if (!isText(r?.title)) problems.push(`${at}: title is required`);
    const items = list(r?.items);
    if (items.length === 0) problems.push(`${at}: needs at least one item`);
    checkIds(problems, `${at} item`, items);
    items.forEach((it) => { if (!exercises.has(it?.exercise)) problems.push(`${at}: exercise "${it?.exercise}" is not in the catalog`); });
  });
  return problems;
}

function validateStrategy(s) {
  const problems = [];
  if (!s || typeof s !== "object") return ["strategy is required"];
  const ids = (name, list) => {
    const seen = new Set();
    list.forEach((r, i) => {
      if (!isText(r?.id)) problems.push(`${name} #${i + 1}: id is required`);
      else if (seen.has(r.id)) problems.push(`${name}: repeated id "${r.id}"`);
      else seen.add(r.id);
    });
  };
  const texts = (name, list) => list.forEach((r, i) => { if (!isText(r?.text)) problems.push(`${name} #${i + 1}: text is required`); });

  if (!isText(s.theme)) problems.push("theme is required");
  const yp = s.year_plan ?? {};
  if (yp.year === undefined || yp.year === null || yp.year === "") problems.push("year is required");
  if (!isText(yp.year_goal)) problems.push("year goal is required");
  const quarters = Array.isArray(yp.quarter_goals) ? yp.quarter_goals : [];
  if (quarters.length === 0) problems.push("year plan needs at least one quarter");
  ids("quarter", quarters);
  quarters.forEach((q, i) => {
    const at = `quarter ${q?.id ?? `#${i + 1}`}`;
    if (!isText(q?.quarter)) problems.push(`${at}: label is required`);
    const goals = Array.isArray(q?.goals) ? q.goals : [];
    if (goals.length === 0) problems.push(`${at}: needs at least one goal`);
    ids(`${at} goal`, goals);
    texts(`${at} goal`, goals);
  });
  const rules = Array.isArray(s.how_it_works) ? s.how_it_works : [];
  if (rules.length === 0) problems.push("how it works needs at least one rule");
  ids("rule", rules);
  texts("rule", rules);
  return problems;
}
