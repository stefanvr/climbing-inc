// The small data of the Progress checks (P1, architecture.md): generic items only, no content of data/. Today is Friday 25 Dec 2026, so
// the window of 14 days runs from 12 Dec to 25 Dec 2026. Five side quests in this order of Program: set-b (a set with a habit), set-a (a
// ladder of three steps), set-h and set-d (a habit and no set), and set-c (a ladder of one step with no micro exercise day).
export const NOW = "2026-12-25";
export const catalog = () => ({
  hero: { title: "H", tagline: "t" }, how_to_use: [], footer: "f",
  exercises: ["a", "b", "c", "d", "e", "f", "g", "h"].map((x) => ({ id: `ex-${x}`, title: `Exercise ${x.toUpperCase()}`, type: "core", unit: "reps", how: "How." })),
  side_quest_sets: [
    { id: "set-a", title: "Set A", form: "ladder", steps: ["ex-a", "ex-b", "ex-c"] },
    { id: "set-b", title: "Set B", form: "set", exercises: ["ex-d", "ex-e"] },
    { id: "set-c", title: "Set C", form: "ladder", steps: ["ex-f"] },
    { id: "set-h", title: "Set H", form: "set", exercises: [] },
    { id: "set-d", title: "Set D", form: "set", exercises: [] },
  ],
});
// `start` is the date that the ladder step of set-a starts; the planned days of set-a are the days from there up to today (every day is a micro exercise day).
export const plan = ({ start = "2026-01-01", extra = [] } = {}) => ({
  strategy: { text: "s" },
  program: {
    test_values: [],
    side_quests: [
      { id: "q-b", side_quest: "set-b", habits: [{ id: "habit-b", exercise: "ex-g" }], set: "set-b" },
      { id: "q-a", side_quest: "set-a", habits: [], set: "set-a" },
      { id: "q-h", side_quest: "set-h", habits: [{ id: "habit-h", exercise: "ex-h" }] },
      { id: "q-c", side_quest: "set-c", habits: [], set: "set-c" },
      { id: "q-d", side_quest: "set-d", habits: [{ id: "habit-d", exercise: "ex-h" }] },
    ],
    warmup_routines: [],
  },
  schedule: {
    weekly_routine: { monday: null, tuesday: null, wednesday: null, thursday: null, friday: null, saturday: null, sunday: null },
    rhythms: [],
    side_quests: [
      { id: "s-b", side_quest: "set-b", micro_exercise_days: ["monday", "wednesday", "friday"] },
      { id: "s-a", side_quest: "set-a", micro_exercise_days: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] },
      { id: "s-c", side_quest: "set-c", micro_exercise_days: [] },
    ],
    cycle: { test_every_weeks: 4, test_day: "friday", test_replaces: "ex-a", review: "r" },
  },
  planning: {
    activations: [
      { id: "1", date: "2026-01-01", change: "start", side_quest: "set-b", exercise: "ex-d" },
      { id: "2", date: "2026-01-01", change: "start", side_quest: "set-b", habit: "habit-b" },
      { id: "3", date: start, change: "start", side_quest: "set-a", exercise: "ex-b" },
      { id: "4", date: "2026-01-01", change: "start", side_quest: "set-h", habit: "habit-h" },
      { id: "5", date: "2026-01-01", change: "start", side_quest: "set-c", exercise: "ex-f" },
      { id: "8", date: "2026-01-01", change: "start", side_quest: "set-d", habit: "habit-d" },
      ...extra,
    ],
    entries: [], warmup_doses: [],
  },
});
// A stored day with the given item keys ticked; `extra` adds items (an added item has the prefix "added:").
export const day = (date, ticked = [], extra = {}) => ({ date, items: { ...Object.fromEntries(ticked.map((k) => [k, { done: true, exercise: null, values: [] }])), ...extra } });
