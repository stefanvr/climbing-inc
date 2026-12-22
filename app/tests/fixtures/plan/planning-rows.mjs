// What Planning must show for fixtures/plan/fixture-plan.json: one card per week with an item, the heading and the rows (Day, Change), and the Drills group.
// The notes of a week are the fourth item of a card (P50): they stand above the table, with no date. Worked out by hand from the data, the fixture catalogs and the ISO week parity; it does not come from the view code.
export const EXPECTED = [
  ["Week of Mon 7 Dec (B)", [], ["Skill A (TEST-001)", "Skill B (TEST-002)", "Drills text A."], []],
  ["Week of Mon 14 Dec (A)", [
    ["Mon", "Start Exercise A in Set B, 3 reps"],
    ["Mon", "Test text A."],
    ["Tue", "Start Exercise G (habit)"],
    ["Tue", "Start Exercise H (habit), 1 × 30 s"],
    ["Fri", "Start Exercise B in Set A, 3 reps"],
  ], ["Drill A (TEST-101)", "Drill B (TEST-102)"], []],
  ["Week of Mon 21 Dec (B)", [
    ["Tue", "Start Exercise I (habit), 1 × 60 s"],
  ], [], ["Note text A, until Sun 3 Jan."]],
  ["Week of Mon 28 Dec (A)", [
    ["Tue", "Start Exercise F in Set C"],
    ["Fri", "Skip reason A."],
  ], [], ["Note text B."]],
  ["Week of Mon 4 Jan (A)", [["Tue", "Start Exercise E in Set C"]], [], []],
  ["Week of Mon 11 Jan (B)", [["Wed", "Start Exercise J in Set D"]], [], []],
  ["Week of Mon 25 Jan (B)", [["Fri", "Test."]], [], []],
];
