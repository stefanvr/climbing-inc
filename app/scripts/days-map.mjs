// Maps the days of the old app (data/track/track_daily.json, `today` list) onto the day records of the app
// (concept/04-track/today.md, Day record). Pure: no Firebase, no clock. The rules (scenarios/track/today.md, T48):
// - an old tick of an activity type that the plan holds on the date is the item `activity:{type}`; another type is `added:activity:{type}`;
// - an old tick of a habit is `habit:{habit}`; an old added habit that the plan does not hold on the date is `added:habit:{habit}`;
// - an old tick of a slot has a pick: the item is `exercise:{side quest}:{pick}` when the plan holds that micro exercise on the date,
//   else, when the old day added the slot, `added:exercise:{side quest}:{pick}`, else `exercise:{side quest}:{pick}` (stored work of an item that the plan does not hold);
// - the unit of an old value is the first unit of its exercise in the Catalog (the old value has no unit);
// - an added item holds `added`, the time of adding: noon UTC of the date plus its place in the old list, in milliseconds.
const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const weekdayOf = (d) => WEEKDAYS[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7];

// The items of Planning that are active on a date, by key, as src/plan-logic.ts (activeItems) computes them.
function activeOn(activations, date) {
  const state = new Map();
  activations.map((a, i) => ({ a, i })).filter((x) => x.a.date <= date)
    .sort((x, y) => (x.a.date < y.a.date ? -1 : x.a.date > y.a.date ? 1 : x.i - y.i))
    .forEach(({ a }) => {
      const key = a.habit !== undefined ? `habit:${a.habit}` : `exercise:${a.side_quest}:${a.exercise}`;
      const cur = state.get(key) ?? { on: false };
      state.set(key, a.change === "start" ? { on: true } : a.change === "dose" ? cur : { on: false });
    });
  return new Set([...state].filter(([, v]) => v.on).map(([k]) => k));
}

export function mapDays(v1, plan, catalog) {
  const notes = [];
  const days = [];
  const habitExercise = new Map(plan.program.side_quests.flatMap((q) => q.habits.map((h) => [h.id, h.exercise])));
  const unitOf = (exercise) => [].concat(catalog.exercises.find((e) => e.id === exercise)?.unit ?? [])[0];
  for (const old of v1.today) {
    const date = old.date;
    const weekday = weekdayOf(date);
    const active = activeOn(plan.planning.activations, date);
    const retest = plan.planning.entries.some((e) => e.kind === "event" && e.retest === true && e.from === date);
    const planned = retest ? null : plan.schedule.weekly_routine[weekday];
    const microDays = (q) => plan.schedule.side_quests.find((s) => s.side_quest === q)?.micro_exercise_days ?? [];
    const items = {};
    let order = 0;
    const stamp = () => Date.parse(`${date}T12:00:00Z`) + order++;
    const keys = [...new Set([...old.ticks, ...Object.keys(old.values ?? {}), ...old.added])];
    for (const id of keys) {
      const ticked = old.ticks.includes(id);
      const wasAdded = old.added.includes(id);
      const v = (old.values ?? {})[id];
      let key, kind, exercise, addedItem;
      if (id === "climbing" || id === "fitness") {
        kind = "activity"; exercise = null;
        addedItem = planned !== id;
        key = `${addedItem ? "added:" : ""}activity:${id}`;
      } else if (habitExercise.has(id)) {
        kind = "habit"; exercise = v?.exercise ?? habitExercise.get(id);
        addedItem = wasAdded && !active.has(`habit:${id}`);
        key = `${addedItem ? "added:" : ""}habit:${id}`;
      } else if (plan.program.side_quests.some((q) => q.set && q.side_quest === id)) {
        const pick = old.picks?.[id];
        if (!pick) { notes.push(`${date} ${id}: the old slot has no pick; not mapped.`); continue; }
        kind = "exercise"; exercise = pick;
        const here = active.has(`exercise:${id}:${pick}`) && microDays(id).includes(weekday);
        addedItem = wasAdded && !here;
        key = `${addedItem ? "added:" : ""}exercise:${id}:${pick}`;
      } else { notes.push(`${date} ${id}: unknown old item; not mapped.`); continue; }
      const values = [];
      for (const x of v?.values ?? []) {
        const unit = unitOf(exercise ?? v.exercise);
        if (!unit) { notes.push(`${date} ${id}: the exercise has no unit; value ${x.value} not mapped.`); continue; }
        values.push({ unit, rep: x.rep ?? null, side: x.side ?? null, value: x.value });
      }
      if (!ticked && !values.length && !addedItem) continue;
      items[key] = { done: ticked, exercise, values, ...(addedItem ? { added: stamp() } : {}) };
      if (kind === "habit" && wasAdded && !addedItem) notes.push(`${date} ${id}: added in the old app, and the plan holds it on that date: merged into the planned item (old rule).`);
      if (!ticked && addedItem) notes.push(`${date} ${id}: added and not ticked in the old app.`);
    }
    for (const n of Object.keys(old.notes ?? {})) notes.push(`${date}: the old note "${n}" has no place in the day record; not mapped.`);
    days.push({ date, items });
  }
  return { days, notes };
}
