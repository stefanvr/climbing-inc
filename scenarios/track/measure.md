# Scenarios: track, Measure

Measure shows the test values of Program for one date (`concept/04-track/measure.md`). The
scenarios are numbered M1 and up. The dates are fixed, and no check depends on the real date.
A "measure record" is `climbers/{uid}/measures/{date}`. The checks name items of the fixture
`app/tests/fixtures/track/` (architecture, P1): the test values `test-a` to `test-c` (ladder tests;
`test-a` has four steps, `test-c` has five and a first step with a side) and `test-d` and `test-e` (own
measures; `test-d` has a value for each hand), and the steps Exercise A to K. The real data passes the
structure rules only.

## Form

- **M1** Given Measure on the current date without a measure. Then the date bar, the section heading "Log",
  the card with the form, the section heading "History" and the history show, in this order. The card is open
  and its summary line holds the title "Measure". The form has one row for each test value of Program, in plan
  order. The history shows "No measures yet." `locked`
- **M2** Given the row of a ladder test. Then it has a step select with the empty choice "Step"
  and the steps of the set of its side quest, in set order. The select of `test-a` offers
  "Exercise A", "Exercise B", "Exercise C" and "Exercise D", the Catalog titles of the steps; the option
  value is the id of the exercise. `locked`
- **M3** Given the row of `test-a` with the step `exercise-a` chosen. Then the row shows one
  value field and the unit "reps", from the exercise of that step. Given the row of `test-c`
  with the step `exercise-g` chosen. Then the row shows the unit "seconds" and one value
  field for each side: left and right. `locked`
- **M4** Given the rows of `test-d` and `test-e`. Then neither has a step select. `test-d` shows a
  field for each hand, left and right, in kg. `test-e` shows one field in kg. `locked`
- **M5** Given a value that is no number. When the climber presses "Save", then "Enter numbers only,
  such as 12 or 91.6." shows at the field and nothing is stored. `locked`

## Save

- **M6** Given a date without a measure and the values `test-a` 7 on `exercise-a`, and `test-e` 70.5.
  When the climber presses "Save", then one measure record is stored with the key `{date}` and two
  results, each with exactly `id`, `side`, `value`, `step` and `unit`. The `test-a` result is
  `{id: "test-a", side: null, value: 7, step: "exercise-a", unit: "reps"}`. The `test-e` result is
  `{id: "test-e", side: null, value: 70.5, step: null, unit: "kg"}`. The card closes, its
  summary line ends with "Saved." (M28) and the history shows the date first. `locked`
- **M7** Given a stored ladder result with step `exercise-a` and unit "reps". When the Catalog later
  gives that exercise another unit, then the stored result keeps its step and its unit.
- **M8** Given a stored measure with `test-a` 7. When the climber enters `test-a` 8 on the same
  step and presses "Save", then the record holds one `test-a` result with value 8 and no second
  one. Every other result stays. `locked`
- **M9** Given a stored measure with `test-c` left 3 and right 4. When the climber enters left 7
  only and presses "Save", then left is 7, right stays 4, and the list holds one result for each side. `locked`
- **M10** Given a stored measure. When the climber leaves a field empty and presses "Save", then the
  stored result of that test value and side stays. An empty note keeps the earlier note. A save with
  every field empty and no note calls no write and stores nothing, and the status line says "Nothing to save." in the good
  style. `locked`
- **M11** Given a date that holds a measure. When the date shows, then the form shows the stored steps and
  values. On an earlier date the card is closed (M26) and its summary shows the measure (M27); the form
  holds the stored steps and values.
- **M12** Given a failed save (no connection, or another cause). Then the status line says "Not saved.
  Check the connection and try again." or "Not saved. Try again later." in the error style, the card stays
  open, the input stays and nothing is stored later.

## History

- **M13** Given measures on three dates. Then the history lists them newest first. A row shows the date and
  each result with its value, side, step and unit as stored. The step shows as its Catalog title, for example
  "Test a: 7 reps (Exercise A)"; an exercise that the Catalog lacks shows as its stored id. `locked`
- **M14** Given an earlier date. Then Measure shows the heading "Log" and the card, closed (M26). Given a date
  later than the current date. Then Measure shows the date bar and the line "A measure can be logged on its date
  or later.", no heading "Log", no card and no history, and reads and stores nothing. `locked` Measure does not
  enforce the test day of the cycle. `locked`
- **M15** Given the Track date changed in another view. Then Measure shows the form and the measure of the same
  date, and a step of the date bar in Measure shows the same date in Today, Session and Training.

## Record and rules

- **M16** The measure record has the key `{date}`, so a date holds one measure. The rules let the owner read,
  create, update and delete a measure and nobody else. The note has at most 2000 characters, the list at most 9 results,
  and a value is a number from 0 to 100000 (the limits of `concept/04-track/measure.md`, Measure record).
  `PROVISIONAL: the limits set by the builder`

## Seed baseline

- **M17** Given the seed run of the baseline of 2026-12-14. Then the record of 2026-12-14 equals the
  baseline of `data/seed/track/measures.json`, and the history shows it. A second run changes nothing.
  The check runs the seed on the emulators only; the live data changes only after an approved seed
  run. The signed-in page shows the lines of the baseline, worked out from the data. `locked`

## Step and history row

- **M18** Given a ladder row with a value and no step chosen. When the climber presses "Save", then "Pick a
  step." shows at the step select and nothing is stored. `locked`
- **M19** Given a history row of an earlier date. Then the row is a button that the keyboard reaches. When the
  climber presses it, then the Track date is the date of that row, Measure shows that date with the card closed and its
  summary showing that measure (M27), and Today, Session and Training show the same date.
- **M25** Given Measure. When the climber picks a date in the date input of the date bar (T52), then Measure shows the card
  (closed on an earlier date, M26) and the measure of the picked date, reads it, reports it as the Track date and keeps the focus on the date control. Given a
  later date, then it shows the line of M14. `locked`

## Unsaved input

- **M20** Given input in the form (a step, a value, the note). When the climber steps to another date and back, goes to another
  view and back, or a render comes from another read, then the input is still there and the form says "Not saved yet." below the
  button, as Session does. A failed save keeps the input, the draft and the line. After a good save the draft of that date is gone
  and the line is empty. A form that equals the stored measure keeps no draft and no line. Another date has its own form and its
  own draft. Given a measure that another device stored while the form holds input. Then the form shows the input, and the next
  save merges it into the stored measure: the results that the input does not name stay. `locked`

## Card

- **M26** Given Measure on a date that shows the card. Then the form is a fold card (`scenarios/style.md`, L13) with the title
  "Measure" in a summary line, and its fields inside. A press on the summary line, or Space or Enter on it, opens and closes
  the card. On the current date the card starts open. Only an earlier date starts closed (a later date shows no card, M14). The state of a date stays
  while the climber steps to other dates and back, as long as the view lives. The history below stays outside the card
  and shows in both states. `locked`
- **M27** Given Measure with the card closed. Then the summary line shows each stored result as the history row shows it
  (M13), then the note as "Note: <text>", separated by " · ", such as "Test a: 7 reps (Exercise A) · Test e: 70.5 kg · Note: Felt
  strong". The current date and an earlier date show the same text. Given a date without a stored measure, the summary shows
  "(no measure logged)". A stored measure with nothing to show gives no summary text. With the card open, no summary text shows.
  Input that the climber has not saved does not change the summary; it stays in the closed card, and the form says "Not saved
  yet." when the card opens. The summary text is the decision of the domain module (`-data` check); the view shows it.
  `PROVISIONAL: the separator " · " and the label "Note: " are those of the Climbing session summary (S24).` `locked`
- **M28** Given the card open and a good save. Then the card closes (the stored closed state of that date), the summary
  line shows the stored measure and ends with "Saved.", and the keyboard focus moves to the summary line. A live region in
  the summary line announces "Saved." once. "Saved." goes at the next open of the card or the next change of the form. The
  status line stays empty. A failed save keeps the card open and shows its message in the status line (M12). `locked`

## Change of sides

- **M21** Given a stored measure with `test-c` without a side (a step whose exercise has no side). When the climber
  chooses a step whose exercise has a side, enters left 7 only and presses "Save", then the stored measure holds `test-c`
  left 7 only, and the result without a side is gone. The reverse holds: a stored left and right are gone when a step without a
  side is saved. The other test values stay. When the sides are the same as the stored sides, the save replaces per test value and
  side (M8, M9). `locked`

## Layout

- **M22** Given Measure on any date. Then the date bar starts 12 px below the top bar (L15) and the heading "Log", or the line of a
  later date, starts 12 px below the date bar, and the card starts 12 px below the heading, as in Today and Session. `PROVISIONAL: the 12 px (L15).`

## Stopwatch

- **M24** Given Measure, signed in. Then the dock and the dialog "Stopwatch" are the same as on Today, and the rules of T54 to T57
  (`scenarios/track/today.md`, Stopwatch) hold. Esc after Stop copies the stopped seconds and shows "Copied <n> s" in the dock.
  Close does not fill a field of the form.
