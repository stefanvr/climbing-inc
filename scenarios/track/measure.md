# Scenarios: track, Measure

Measure shows the test values of Program for one date (`concept/04-track/measure.md`). The
scenarios are numbered M1 and up. The dates are fixed, and no check depends on the real date.
A "measure record" is `climbers/{uid}/measures/{date}`. The test values are those of
`data/plan/plan.json` › `program.test_values`: push-ups, dead-hang and slackline-stand (ladder
tests), and grip-strength and weight (own measures). The steps come from
`data/catalog/fitness-catalog.json`.

## Form

- **M1** Given Measure on a date without a measure. Then the date bar, the form and the history
  show. The form has one row for each test value of Program, in plan order. The history shows
  "No measures yet." `PROVISIONAL: the wording of the empty history.`
- **M2** Given the row of a ladder test. Then it has a step select with the empty choice "Step"
  and the steps of the set of its side quest, in set order. The select of push-ups offers
  knee-push-ups, incline-push-ups, lower-incline-push-ups and floor-push-ups.
- **M3** Given the row of push-ups with the step knee-push-ups chosen. Then the row shows one
  value field and the unit "reps", from the exercise of that step. Given the row of slackline-stand
  with the step slackline-board-standing chosen. Then the row shows the unit "seconds" and one value
  field for each side: left and right.
- **M4** Given the rows of grip-strength and weight. Then neither has a step select. Grip-strength shows a
  field for each hand, left and right, in kg. Weight shows one field in kg.
- **M5** Given a value that is no number. When the climber presses "Save", then "Enter numbers only,
  such as 12 or 91.6." shows at the field and nothing is stored. `PROVISIONAL: the wording is the v1 wording.`

## Save

- **M6** Given a date without a measure and the values push-ups 13 on knee-push-ups, and weight 91.6.
  When the climber presses "Save", then one measure record is stored with the key `{date}` and two
  results, each with exactly `id`, `side`, `value`, `step` and `unit`. The push-ups result is
  `{id: "push-ups", side: null, value: 13, step: "knee-push-ups", unit: "reps"}`. The weight result is
  `{id: "weight", side: null, value: 91.6, step: null, unit: "kg"}`. The status line says "Saved." and
  the history shows the date first. `PROVISIONAL: the wording "Saved."`
- **M7** Given a stored ladder result with step knee-push-ups and unit "reps". When the Catalog later
  gives that exercise another unit, then the stored result keeps its step and its unit.
- **M8** Given a stored measure with push-ups 13. When the climber enters push-ups 15 on the same
  step and presses "Save", then the record holds one push-ups result with value 15 and no second
  one. Every other result stays.
- **M9** Given a stored measure with slackline-stand left 5 and right 10. When the climber enters left 7
  only and presses "Save", then left is 7, right stays 10, and the list holds one result for each side.
- **M10** Given a stored measure. When the climber leaves a field empty and presses "Save", then the
  stored result of that test value and side stays. An empty note keeps the earlier note. A save with
  every field empty stores nothing new. `PROVISIONAL: an empty result keeps the earlier result, as in v1.`
- **M11** Given a date that holds a measure. When the date shows, then the form shows the stored steps and
  values.
- **M12** Given a failed save (no connection, or another cause). Then the status line says "Not saved.
  Check the connection and try again." or "Not saved. Try again later." in the error style, the input
  stays and nothing is stored later.

## History

- **M13** Given measures on three dates. Then the history lists them newest first. A row shows the date and
  each result with its value, side, step and unit as stored.
- **M14** Given an earlier date. Then Measure shows the form. Given a date later than the current date. Then
  Measure shows the date bar and the line "A measure can be logged on its date or later.", no form and
  no history, and reads and stores nothing. `PROVISIONAL: the wording of this line.` Measure does not
  enforce the re-test day of the cycle. `PROVISIONAL: confirm the v1 rule.`
- **M15** Given the Track date changed in another view. Then Measure shows the form and the measure of the same
  date, and a step of the date bar in Measure shows the same date in Today, Session and Training.

## Record and rules

- **M16** The measure record has the key `{date}`, so a date holds one measure. The rules let the owner read,
  create, update and delete a measure and nobody else. `PROVISIONAL: the refusals (keys, list length, text length) wait for the builder.`

## Seed baseline

- **M17** Given the seed run of the v1 baseline. Then the record of 2026-12-14 holds push-ups 13 on knee-push-ups
  (reps), dead-hang 22 (seconds), slackline-stand left 5 and right 10 (seconds), and weight 91.6 (kg), and the history
  shows it. A second run changes nothing. The check runs the seed on the emulators only; the live data changes
  only after an approved seed run. The steps of dead-hang and slackline-stand are the v1 progression steps of that date.

## Step and history row

- **M18** Given a ladder row with a value and no step chosen. When the climber presses "Save", then "Pick a
  step." shows at the step select and nothing is stored. `PROVISIONAL: the wording "Pick a step."`
- **M19** Given a history row of an earlier date. Then the row is a button that the keyboard reaches. When the
  climber presses it, then the Track date is the date of that row, the form shows that measure, and Today,
  Session and Training show the same date.
