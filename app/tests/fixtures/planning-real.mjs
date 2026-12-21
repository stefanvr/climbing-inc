// What Planning must show for data/plan/plan.json: one card per week with an item, the heading and the rows (Day, Change).
// Worked out by hand from the data, the Catalog titles and the ISO week parity; it does not come from the view code.
export const REAL = [
  ["Week of Mon 7 Dec (B)", [], ["Silent feet (FOOT-001)", "Watch your feet (FOOT-002)", "Done before the plan."]],
  ["Week of Mon 14 Dec (A)", [
    ["Mon", "Start Dead hang in Pull-up, 3 reps"],
    ["Mon", "Baseline test."],
    ["Tue", "Start One leg while brushing teeth (habit)"],
    ["Tue", "Start Plank (habit), 1 × 30 s"],
    ["Fri", "Start Weighted fingerboard in Grip strength, 3 reps"],
  ], ["Edging (inside and outside edge) (FOOT-005)", "Weight transfer and balance (MOV-002)", "Three-point balance (BODY-001)", "Relaxed arms / long arms (MOV-003)"]],
  ["Week of Mon 21 Dec (B)", [
    ["Mon", "Holiday minimum: 2 climbing sessions a week, until Sun 3 Jan."],
    ["Tue", "Start Deep squat (habit), 1 × 60 s"],
  ], []],
  ["Week of Mon 28 Dec (A)", [
    ["Tue", "Start Slackline — standing in Balance"],
    ["Fri", "Full logging starts."],
    ["Sat–Sun", "Monthly review, no re-test. It makes January final."],
  ], []],
  ["Week of Mon 4 Jan (A)", [["Tue", "Start Balance board squat in Balance"]], []],
  ["Week of Mon 11 Jan (B)", [["Wed", "Start Knee push-ups in Push-up"]], []],
  ["Week of Mon 25 Jan (B)", [
    ["Fri", "Re-test, in place of the weighted fingerboard."],
    ["Sat–Sun", "Monthly review."],
  ], []],
];
