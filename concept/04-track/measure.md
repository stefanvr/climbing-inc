# Measure

Measure shows the test values of Program for one date in Track: an entry form in a fold card
under the heading "Log", and the history of the measures, newest first. A measure is one test day. This part holds
the first slice. The stopwatch sits in the dock (`index.md`, Stopwatch). The current step is part of Plan (Fitness progression).

## Scope

- Measure belongs to the Track date (`index.md`, Track date) and shows the same date bar
  as Today, Session and Training. A step on one shows the same date on the others. The
  Track date is the only date of a measure.
- A date holds one measure. A later result replaces the earlier result of the same test
  value and side. `locked`
- The climber logs a measure on the current date and on an earlier date. On a later date
  Measure shows no form, no history, no read and no save, and one line: "A measure can be
  logged on its date or later." It shows no heading "Log" and no card either. `locked`
- The plan's cycle sets the test day. Measure does not enforce it: the climber can
  measure on any earlier date. `locked`
- Measure needs a network (`index.md`, Common log rules). A failed save shows the same
  messages as Today, Session, Routes and Training, and writes nothing later.

## Form

- The section heading "Log" stands above the form card, and the heading "History" below it
  (`scenarios/style.md`, L17). The form is a fold card with the title "Measure" in its summary line
  (L13, L18). A press on the summary line, or Space or Enter on it, opens and closes the card. `locked`
- On the current date the card starts open. Only an earlier date starts closed (a later date shows no card).
  The state of a date stays while the view lives. `locked`
- A closed card shows after the title the stored results, each as a history row shows it, then "Note: <text>",
  separated by " · ". A date without a stored measure shows "(no measure logged)". An open card shows no summary. The domain
  module decides the text; the view shows it.
  `PROVISIONAL: the separator " · " and the label "Note: " are those of the Climbing session summary.` `locked`
- Input that the climber has not saved stays in a closed card, and the form says "Not saved yet." when it opens.
- The form shows one row for each test value of Program, in the order of the plan data
  (`data/maintained/plan.json` › `program.test_values`; `concept/03-plan.md`, Program). `locked`
- A ladder test has a step select and a value field. The select offers the steps of the set of
  its side quest, in set order, each shown as the title of its exercise in the Catalog, with the
  empty choice "Step". The record stores the id of the exercise. `locked`
- A ladder value without a chosen step is refused on "Save": the row shows "Pick a step." at
  the step select and nothing is stored. `locked`
- The unit and the side of a ladder result come from the exercise of the chosen step in
  the Catalog. The row shows that unit. A step whose exercise has a side shows one value
  field for each side: left and right. `locked`
- An own measure has no step. It shows its own unit. An own measure with `per_side` has one
  value field for each side, left and right; an own measure without it has one field. `locked`
- A value is a number. A value that is no number shows "Enter numbers only, such as 12 or
  91.6." at the field and stores nothing. `locked`
- A result may be empty: the climber skips that test value on that day. An empty field
  keeps the earlier result of its test value and side. An empty note keeps the earlier
  note. `locked`
- The form has one optional note. `locked`
- Opening a date that holds a measure shows its stored results in the form.
- "Save" writes the entered results into the measure of the date, and creates the measure
  when the date has none. A good save closes the card; its summary line shows the stored measure and ends with "Saved."; the focus
  moves to the summary line; "Saved." goes at the next open of the card or the next change of the form. A save with every
  field empty and no note stores nothing and says "Nothing to save." in the status line, in the good style. A failed save keeps
  the card open and the input, and shows its message in the status line, in the error style. `locked`

## Unsaved input

- The input of a date is kept in memory until the climber saves it or the app closes, as in Session. A step to another date, another
  view or a render from another read does not lose it. A form with input that equals the stored measure (or the empty form) keeps
  nothing. A failed save keeps the input. `locked`
- A form with input that differs from the stored measure (or the empty form) says "Not saved yet." below the button, as Session does
  (same wording, place and style). A good save, and input that equals the stored measure, clear it. `locked`
- When the stored measure of the date is not the one that the form started from (another device saved), the form shows the input of
  the climber, and the next save merges it into the stored measure. `locked`

## History

- The heading "History" stands below the form card. The history lists the measures, newest
  first, by date. A row shows the date and the results of its measure, each with its value,
  side, step and unit as stored. The step shows as the Catalog title of its exercise, and as the stored id when the Catalog
  lacks the exercise. `locked`
- A row of the history is a button. A press sets the Track date to the date of that row: Measure shows that date (an earlier
  date with the card closed and its summary showing the measure), and Today, Session and Training follow the same date. `locked`
- Without a measure, the history shows "No measures yet." `locked`
- The seed baseline shows in the history like any other measure.

## Reads

- The measure of a date comes from the server each time a date shows. The history comes
  from the server by a query on `date`, newest first.
- A failed read shows "The measures did not load. Try again later." in the alert at the
  top, and as a plain line in place of the form and the history. `locked`

## Measure record

- One measure is one document: `climbers/{uid}/measures/{date}`. The date is the key, so a
  date holds one measure.
- The fields: `date` and `results`; `note` (a text, "" when empty). `results` is a list of
  results, each with exactly the fields `id`, `side`, `value`, `step` and `unit`. `locked`
  - `id`: the id of the test value.
  - `side`: "left", "right", or null for a value without a side.
  - `value`: a number.
  - `step`: the id of the exercise of the step at test time, or null for an own measure.
  - `unit`: the unit at test time: "reps", "seconds" or "kg". A ladder result takes it from
    the exercise of the step in the Catalog. An own measure takes it from the test value.
- The list holds at most one result for each pair of `id` and `side`. A save replaces the
  result of the same pair and keeps every other result.
  When the sides of a test value change (a stored result without a side and a saved result with
  left or right, or the reverse), the save replaces every stored result of that test value on the
  date and keeps the other test values. `locked`
- The security rules let only the signed-in owner read, create, update and delete a measure. The key is a date that exists and
  `date` equals it. The keys are exactly `date`, `note` and `results`. The note is a text of at most 2000 characters. `results` is
  a list of at most 9 results. A result has an `id` of 1 to 100 characters, a `side` that is null, "left" or "right", a `value`
  that is a number from 0 to 100000, a `step` that is null or a text of at most 100 characters, and a `unit` from "reps",
  "seconds" and "kg". The app refuses a note over the limit with "The note is too long: N of 2000 characters.".
  `PROVISIONAL: the limits set by the builder`

Example (the fixture items of `app/tests/fixtures/track/`: test value `test-a` is a ladder, `test-c` is a
ladder with a step that has a side, `test-e` is an own measure):

```
climbers/{uid}/measures/2026-12-14
{ date: "2026-12-14", note: "",
  results: [
    { id: "test-a", side: null, value: 7, step: "exercise-a", unit: "reps" },
    { id: "test-c", side: "left", value: 3, step: "exercise-g", unit: "seconds" },
    { id: "test-c", side: "right", value: 4, step: "exercise-g", unit: "seconds" },
    { id: "test-e", side: null, value: 70.5, step: null, unit: "kg" } ] }
```

## Seed baseline

The seed file `data/seed/track/measures.json` holds the baseline measure of 2026-12-14. It loads as seed data. `locked`
The live data changes only after an approved seed run (`AGENTS.md`, Constraints, Deploy).
The steps of a ladder result in the baseline are the progression steps of that date.

## Later

The current step of a side quest is the
Fitness progression of Plan, set in an Evaluation (`glossary.md`, Fitness
progression; `domain-map/open-points.md`, Progression).
