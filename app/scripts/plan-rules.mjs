// P8, P9, P20 to P22 and P30 to P32 (scenarios/plan.md): the rules for data/plan/plan.json.
// `fitness` is the fitness catalog (data/catalog/fitness-catalog.json); the program and schedule rules read it.
// Returns the list of problems; an empty list means the data is valid.
const isText = (v) => typeof v === "string" && v.trim() !== "";
const UNITS = ["reps", "seconds", "kg"];
const SIDES = ["leg", "hand"];
const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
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

export function validatePlan(plan, fitness) {
  return [
    ...validateStrategy(plan?.strategy),
    ...validateProgram(plan?.program, fitness),
    ...validateSchedule(plan?.schedule, plan?.program, fitness),
  ];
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
    if (!Number.isInteger(c.retest_every_weeks) || c.retest_every_weeks < 1) problems.push("cycle: interval must be a whole number of weeks above zero");
    if (!WEEKDAYS.includes(c.retest_day)) problems.push("cycle: day must be a weekday");
    else if (routine[c.retest_day] !== "test") problems.push(`cycle: ${c.retest_day} does not hold the test in the weekly routine`);
    if (!list(fitness?.exercises).some((e) => e.id === c.retest_replaces)) problems.push(`cycle: exercise "${c.retest_replaces}" is not in the catalog`);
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
