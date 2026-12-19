// P8, P9 and P20 to P22 (scenarios/plan.md): the rules for data/plan/plan.json.
// `fitness` is the fitness catalog (data/catalog/fitness-catalog.json); the program rules read it.
// Returns the list of problems; an empty list means the data is valid.
const isText = (v) => typeof v === "string" && v.trim() !== "";
const UNITS = ["reps", "seconds", "kg"];
const SIDES = ["leg", "hand"];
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

export function validatePlan(plan, fitness) {
  return [...validateStrategy(plan?.strategy), ...validateProgram(plan?.program, fitness)];
}

function validateProgram(g, fitness) {
  if (!g || typeof g !== "object") return ["program is required"];
  const problems = [];
  const exercises = new Map(list(fitness?.exercises).map((e) => [e.id, e]));
  const sets = new Map(list(fitness?.side_quest_sets).map((x) => [x.id, x]));
  const stepsOf = (set) => (set.form === "levels" ? Object.values(set.levels ?? {}).flat() : set.steps ?? []);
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
    const micro = list(q?.micro_exercises);
    if (q?.set !== undefined) {
      if (!sets.has(q.set)) problems.push(`${at}: set "${q.set}" is not in the catalog`);
      else if (q.set !== q.side_quest) problems.push(`${at}: set "${q.set}" is not the set of side quest "${q.side_quest}"`);
    } else if (micro.length) problems.push(`${at}: micro exercises and no set`);
    const seen = new Set();
    micro.forEach((m) => {
      if (seen.has(m)) problems.push(`${at}: repeated id "${m}" in micro exercises`);
      seen.add(m);
      const set = sets.get(q?.set);
      if (set && !stepsOf(set).includes(m)) problems.push(`${at}: micro exercise "${m}" is not a step of set "${q.set}"`);
    });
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
