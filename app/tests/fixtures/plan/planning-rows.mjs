// What Planning must show for fixtures/plan/fixture-plan.json: one card per week with an item, the heading and the rows (Day, Change), and the Drills group.
// Worked out by hand from the data, the fixture catalogs and the ISO week parity; it does not come from the view code.
export const EXPECTED = [
  ["Week of Mon 7 Dec (B)", [], ["Skill A (SKILL-001)", "Skill B (SKILL-002)", "Drills text A."]],
  ["Week of Mon 14 Dec (A)", [
    ["Mon", "Start Exercise A in Set B, 3 reps"],
    ["Mon", "Test text A."],
    ["Tue", "Start Exercise G (habit)"],
    ["Tue", "Start Exercise H (habit), 1 × 30 s"],
    ["Fri", "Start Exercise B in Set A, 3 reps"],
  ], ["Drill A (DRILL-001)", "Drill B (DRILL-002)"]],
  ["Week of Mon 21 Dec (B)", [
    ["Mon", "Note text A, until Sun 3 Jan."],
    ["Tue", "Start Exercise I (habit), 1 × 60 s"],
  ], []],
  ["Week of Mon 28 Dec (A)", [
    ["Tue", "Start Exercise F in Set C"],
    ["Fri", "Note text B."],
    ["Fri", "Skip reason A."],
  ], []],
  ["Week of Mon 4 Jan (A)", [["Tue", "Start Exercise E in Set C"]], []],
  ["Week of Mon 11 Jan (B)", [["Wed", "Start Exercise J in Set D"]], []],
  ["Week of Mon 25 Jan (B)", [["Fri", "Test."]], []],
];
