# Today

Today answers two questions: what does the plan ask on this date, and what did
the climber do? It shows the planned work of one date. On today and on earlier
dates each row has a tick, and an exercise with a unit has value fields. A later
date shows its plan only. Track opens on Today.

- Today is the view `#today` in the group Track. It opens on the Track date (`index.md`).
- Today reads the plan record: Schedule, Program and Planning, and the Catalog.
  Plan never reads Today. Today reads and writes the day record of the date
  (Log).

## Date

The date bar and the browsed date are the rules of the Track date (`index.md`, Track date). Today
keeps the browsed date, the focus, and a half-typed value with its cursor through a
render that comes from another read (the plan or the record ends after Today shows).

## Parts

Today shows three parts for a date, in this order: Activity, Habits and Micro
exercises. Each part has a heading.

- Activity: one row. The kind comes from the weekly routine of the weekday: the
  row says "Climbing" or "Fitness", and the focus of the rhythm follows. The
  rhythm of the activity type gives the focus: week A on an odd ISO week, week B
  on an even one, and the one week of a rhythm that has only week A. A date
  before the `from` date of the rhythm has no focus. Climbing shows its focus
  with a capital, as Schedule does; fitness shows its focus text as it is.
- The row of a climbing activity has the link "Session" after the tick row. It
  opens Session on the same date (`session.md`). It is no part of the tick
  label. Only the climbing activity has it: not fitness and not a re-test.
- A weekday without activity says "No activity". A Friday that holds the kind
  test says "No activity" too, unless the date is a re-test date. A re-test
  date says "Re-test" as its activity.
- A re-test date is a date with an event of Planning that carries the marker
  `retest` (`../03-plan.md`, Notes and events).
- Habits: one row for each habit that is active on the date, in the order of
  Program. A habit runs every day. A habit row shows the title of the habit's
  exercise and its dose of that date, when it has one.
- Micro exercises: one row for each micro exercise that is active on the date
  and whose side quest has the weekday among its micro exercise days. A row
  shows the title of the exercise, the name of its side quest and its dose of
  that date. Two active micro exercises of one side quest are two rows. The
  order is the order of Program for the side quests and the order of the set
  for the steps. There is no pick list and no preselection.
- On a re-test date the exercise that the cycle of Schedule replaces has no
  micro exercise row, because the re-test replaces it.
- The dose is the dose of the newest start or dose change on or before the
  date, shown as Planning shows it: "3 reps", "1 × 30 s", and for the
  weighted fingerboard "3 reps, 20 mm edge, 10 kg per hand" when the plan
  fills the edge and the weight. An item without a dose shows none.
- A part without a row says "No habits." or "No micro exercises.".
- Planning notes and events do not show on Today. The re-test shows only as the
  activity.
- Today shows no rope, no additions, no intensity and no week pick. It has no
  stopwatch and no notes.

## Log

The log has the same rows as the plan. A date up to and including the current
date has the log; a later date has none.

- Each row has a tick, named after its row. The rows "No activity" have no tick.
  The row "Re-test" has a tick.
- Each active micro exercise has its own row, with its own tick and its own
  fields. There is no pick list and no preselection.
- A value ticks its item. Unticking keeps the values. Emptying a field keeps
  the tick. When the climber types a value and then presses the tick (mouse or
  touch, the box or its label), the item ends ticked with its value. A later,
  separate press unticks it.
- An activity has a tick only. An exercise without a unit has a tick only.
- The first unit of an exercise is logged for each rep: one field for each rep
  of the dose of the date, and for an exercise per side, a left and a right
  field for each rep. Without a dose, there is one rep. A further unit is
  logged once for the whole exercise. The weighted fingerboard (seconds,
  mm-edge, kg, per hand) has seconds fields for each rep and each hand, one
  edge field and one weight field. The edge and the weight start with the
  value of the dose, when the plan fills them and the day has no log of the
  item.
- A value is a number of 0 or more, with a decimal point or a decimal comma.
  The limits are 3600 seconds, 1000 reps, 500 kg and 100 mm. A text that is no
  number, or is over the limit, is not saved, and the field says why.
- A save happens at once on a tick, and on a change of a value (the climber
  leaves the field or presses Enter). There is no save button. Saves of one
  day run in order. A quick double tap ends in the state that the climber sees.
- The log needs a network, and a failed save writes nothing later (`index.md`, Common log
  rules). In a row with several fields each message stands on its own line, with the name
  of its field, for example "Left, rep 2: Not saved". A failed tick goes back to the
  stored state. A typed value stays in its field, marked "Not saved", so that the
  climber can try again. A retry is an action of the climber: Enter, or a changed text.
  Leaving the field does not save again.
- A save that fails after the climber left the date, or left Today and came
  back, still shows its alert, with the date ("Fri 25 Dec 2026: Not saved. ..."):
  the store of the signed-in user keeps a failure that no view showed until the
  next Today view shows it.
- Today reads the day record from the server each time a date shows. While it
  loads, the planned rows show at once, with the ticks and fields disabled.
  After a failed read Today says "The log of this day did not load. Try again
  later." and shows no tick and no field, so that nothing overwrites a day that
  the app did not read. A late read or save never lands in another date.
- A logged day keeps its ticks and values when the plan changes. An item with a
  log that the plan no longer asks on that date still shows, with its log and
  the note "Not in the plan on this date."
- A stored item that the app never writes (no `values`, `values` that is no
  list, an entry that is no value) does not lock the day. Today shows what it
  can read, keeps what is stored when the item is saved, and writes a console
  error. A value with a unit that the app does not know stays stored, has no
  field, and never shows the word "undefined".
- A field is named "<title>, <side>, rep <n> (<unit>)" without the parts that do
  not apply: a rep number shows only when the item has more than one rep. The
  fields show short visible labels for left, right and the unit. A touch target
  is at least 44 px high, and the text of an input is at least 16 px.
- The fingerboard fields group by hand: a line for the left hand, a line for the
  right hand, and a line each for the edge and the weight. The fields start on
  the line of the title, and the fields of all lines line up in columns, because
  the labels Left, Right, Edge and Weight have one width. A line of fields names
  its unit in its label ("Left (s)", "seconds"), so that a wrapped line never
  leaves a unit that belongs to nothing; a single field has its unit after it.
  With three reps each hand is one line at 375 px. At 320 px the fields wrap and
  nothing is cut off. The dose stands at the right of the title, or under the
  title on a phone; it never starts left of the tick and the title.
- PROVISIONAL: an edge or weight that starts
  with the value of the dose is stored with the first save of its item, and
  the item then holds it.

## Day record

- One day is one document, in the data of the climber, with the date as its
  key: `climbers/{uid}/days/{YYYY-MM-DD}`. It holds `date` and `items`.
  `items` is a map by item key. The record for a date exists after the first
  save of that date.
- The item key names the item: `activity:climbing`, `activity:fitness`,
  `activity:retest`, `habit:{habit}`, and `exercise:{side quest}:{exercise}`.
  Another kind of key, for an item that the climber adds, can join without a
  change of the records that exist.
- An item holds `done` (the tick), `exercise` (the Catalog id of its exercise,
  or null for an activity) and `values`. A value holds `unit`, `rep` (from 1,
  or null for a value of the whole exercise), `side` (`left`, `right` or null)
  and `value` (a number). The exercise id keeps the history readable when
  Program changes.
- A save changes only the item that the climber touched, in a transaction. The
  change (a tick, or one value) applies to the item that the server holds, so
  two devices that touch different items, or different values of one item, do
  not overwrite each other.
- The saves of one date run one after the other. A read of a date waits until
  the saves of that date have ended, good or failed, also after the climber
  left Today and came back. Until then the ticks and fields stay disabled.
  The order lives in the store of the signed-in user, not in the view.
- The security rules let only the signed-in owner read, create and update a
  day. They check that the key is a valid date, that `date` equals the key,
  that the date is not later than tomorrow in the time zone UTC+14, that the
  keys are `date` and `items`, that `items` is a map of at most 100 items, and
  that nothing is deleted. The rules cannot check the items: the app checks
  the item keys, the units and the values, and the day is the owner's own data.
  `climbers/{uid}` and `plans/{uid}` stay read-only for clients.

Example:

```
climbers/{uid}/days/2026-12-18
{ date: "2026-12-18",
  items: {
    "habit:core-plank": { done: true, exercise: "plank",
      values: [{ unit: "seconds", rep: 1, side: null, value: 30 }] },
    "exercise:grip-strength:fingerboard": { done: true, exercise: "fingerboard",
      values: [{ unit: "seconds", rep: 1, side: "left", value: 7 },
               { unit: "seconds", rep: 1, side: "right", value: 6.5 },
               { unit: "mm-edge", rep: null, side: null, value: 20 },
               { unit: "kg", rep: null, side: null, value: 10 }] } } }
```

## States

- Without a plan record, or with a record that lacks Schedule, Program or
  Planning, Today says "No Plan data yet." and shows no date bar. While the
  plan loads, and after a failed read, Today shows its heading only, as the
  Plan views do.
- When the plan names an item that the Catalog lacks, Today shows the id of the
  item in place of its title and writes a console error. It does not break.
- Today has no horizontal scroll at 375 px and at 320 px, in light and in dark.
