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
  label. Only the climbing activity has it: not fitness and not a test.
- A weekday without activity says "No activity". A Friday that holds the kind
  test says "No activity" too, unless the date is a test date. A test
  date says "Test" as its activity.
- A test date is a date with a `test` entry of Planning, the baseline
  included (`../03-plan.md`, Notes, tests and skips). A skip date is no test
  day.
- Habits: one row for each habit that is active on the date, in the order of
  Program. A habit runs every day. A habit row shows the title of the habit's
  exercise and its dose of that date, when it has one.
- Micro exercises: one row for each micro exercise that is active on the date
  and whose side quest has the weekday among its micro exercise days. A row
  shows the title of the exercise, the name of its side quest and its dose of
  that date. Two active micro exercises of one side quest are two rows. The
  order is the order of Program for the side quests and the order of the set
  for the steps. There is no pick list and no preselection.
- On a test date the exercise that the cycle of Schedule replaces has no
  micro exercise row, because the test replaces it.
- The dose is the dose of the newest start or dose change on or before the
  date, shown as Planning shows it: "3 reps", "1 × 30 s", and for an
  exercise with an edge and a weight "3 reps, 20 mm edge, 10 kg per hand" when
  the plan fills the edge and the weight. An item without a dose shows none.
- A part without a row says "No habits." or "No micro exercises.".
- Planning notes, tests and skips do not show on Today. The test shows only as the
  activity.
- Today shows no rope, no session additions, no intensity and no week pick. It
  has no notes. The stopwatch sits in the dock (`index.md`, Stopwatch).

## Log

The log has the same rows as the plan. A date up to and including the current
date has the log; a later date has none.

- Each row has a tick, named after its row. The rows "No activity" have no tick.
  The row "Test" has a tick.
- Each active micro exercise has its own row, with its own tick and its own
  fields. There is no pick list and no preselection.
- A typed value never ticks its item: only the press of the climber on the tick does. A value saves on its
  own. Unticking keeps the values. Emptying a field keeps the tick. A press on the tick after a typed value
  saves the value (the field loses the focus), then ticks the item.
- A tick closes the row like a fold: the value fields hide. The row then shows its title and a summary of its
  values in the place of the dose (the dose hides while the summary shows), for example "Left 30, 30, 28 s · Right 30, 29, 27 s · 20 mm · 10 kg". A line of fields gives its
  values in field order, an empty field is left out, and a row without a value shows no summary. The summary
  text comes from the domain (`valueSummary` in `today-log.ts`). The summary is no part of the tick name.
  The dose shows again when the row opens, and in a closed row with no summary, so a closed row is one or
  two lines. `PROVISIONAL: the exact wording and the separators of the summary.`
  `PROVISIONAL: a long summary wraps; no clamp.`
- A closed ticked row has a fold arrow (a button of 44 px, named "Values of <title>", with `aria-expanded`). A press
  on the arrow opens the row again while the item stays ticked, so that the climber edits values without an
  untick; a second press closes it. The arrow saves nothing.
- On an earlier date a row with value fields that holds a stored value starts
  closed and shows its stored values as the summary, as the Measure card does on
  an earlier date (`measure.md`, Form). This holds also for a row that is not
  ticked. The fold arrow shows on such a row, and a press on it opens the row. A
  row of an earlier date with no stored value starts open. On the current date
  nothing changes. The activity row has a tick only, so it has no values and no
  closed state. `locked`
  `PROVISIONAL: a row of an earlier date with no stored value starts open, so the climber can still enter values.`
- An unticked row is open. An untick opens the row. A ticked row starts closed on every show of Today: another
  date, a return to Today, a reload. An error of a failed value save opens the row.
- The keyboard focus stays on the tick after a tick or an untick. `PROVISIONAL: the focus stays on the tick.`
- An activity has a tick only. An exercise without a unit has a tick only. Such a row has no fold arrow and
  no closed state. `PROVISIONAL: a row without value fields has a tick only and no fold.`
- The first unit of an exercise is logged for each rep: one field for each rep
  of the dose of the date, and for an exercise per side, a left and a right
  field for each rep. Without a dose, there is one rep. A further unit is
  logged once for the whole exercise. An exercise with the units
  seconds, mm-edge and kg, per hand, has seconds fields for each rep and each
  hand, one edge field and one weight field. The edge and the weight start with the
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
  stored state, and the row with it (closed when the stored state is ticked). A typed value stays in its field, marked "Not saved", so that the
  climber can try again. A retry is an action of the climber: Enter, or a changed text.
  Leaving the field does not save again.
- A save that fails after the climber left the date, or left Today and came
  back, still shows its alert, with the date ("Fri 25 Dec 2026: Not saved. ..."):
  the store of the signed-in user keeps a failure that no view showed until the
  next Today view shows it.
- Today reads the day record from the server each time a date shows. While it
  loads, the planned rows show at once, with the ticks and fields disabled.
  After a failed read Today says "The log of this day did not load. Try again
  later." and shows no tick and no log field, so that nothing overwrites a day that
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
- The fields of an exercise with the units seconds, mm-edge and kg, per hand,
  group by hand: a line for the left hand, a line for the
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

## Added items

The climber adds an item that the plan does not hold for the date. A planned item
that the climber adds again is a second round of it.

- A date up to the current date has three add buttons: "Add activity" under the
  rows of Activity, "Add habit" under Habits and "Add micro exercise" under
  Micro exercises. A later date has none, as it has no log. While the day loads,
  the buttons are disabled. After a failed read there are none.
- A button opens a choice. The choice lists the items that the climber can add.
  The climber presses one item, and the choice closes. The focus stays on the
  button. `PROVISIONAL: the choice is a list of buttons under its add button.`
- "Add activity" lists "Climbing" and "Fitness", except the type that the date
  plans. A date with no activity and a test date plan neither type.
- "Add habit" lists each habit of Program by the title of its exercise, in the
  order of Program. The weekday does not limit the list. The list also offers
  the habits that the date plans. A habit whose exercise is in the set of its
  side quest stands in the list only while it is active on the date. A habit
  whose exercise is not in that set, or whose side quest has no set, always
  stands in the list. `PROVISIONAL: an exercise that is not active as habit on the date leaves "Add habit".`
- "Add micro exercise" lists each micro exercise of Program in groups, one group
  for each side quest with a set. A group has the name of the side quest. The
  order is the order of Program for the groups and the order of the set for the
  steps. The weekday and the activation do not limit the list. The list also
  offers the micro exercises that the date plans. The climber picks the
  exercise in the choice. The added row has no pick list. An exercise that is
  active as a habit of the same side quest on the date does not stand in the
  group of that side quest: the climber adds it as the habit. When the habit
  is not active on the date (not started, or stopped), the exercise stands in
  the group again. One active habit is enough when two habits name the same
  exercise. An added item that the day already stores keeps its row, whatever
  the choices list.
- Each item is added once per date. The choice shows an item that the date
  holds as disabled. `PROVISIONAL: the option is disabled, not hidden.`
- An added row shows after the planned rows of its part, in the order of
  adding. It has the mark "Added" and a button "Remove <title>". A planned row
  has no remove button.
- An added activity shows its type and a tick. An added climbing activity has
  the link "Session", as a planned one. It starts ticked.
- An added habit shows the title of its exercise. An added micro exercise shows
  the title of its exercise and the name of its side quest. Each shows the dose
  that the plan gives to that item on the date, when it has one. Each has a
  tick and the value fields of a planned row. It starts unticked, and a typed value does not tick it. A tick closes
  the row, as a planned row closes.
- Unticking an added item keeps the row and its values and opens it. The button "Remove"
  deletes the item with its tick and its values. After a remove the focus goes
  to the add button of the part. `PROVISIONAL: the focus goes to the add button.`
- Adding and removing save at once. The rules of the log hold for them: the
  order of the saves, the messages of a failed save, the disabled state while
  the day loads, and no write after a failed read. A failed add shows no row. A
  failed remove keeps the row. `PROVISIONAL: the row of a new item shows when
  its save has ended.`
- While the remove of an added item runs, its tick and its fields are disabled,
  so that no save starts for it. A save of an added item that the server does not
  hold writes nothing, because the item was removed. It shows the message "Not
  saved. Try again later." and the tick goes back. Only an add creates an added
  item. `PROVISIONAL: the message for a save of a removed item.`
- An added item persists. After a reload the date shows it after the planned
  rows. Another date does not show it.

## Exercise log

A row of an exercise has an information button that opens the earlier log of that exercise. It helps the climber to
see the last times of the exercise before logging the day.

- The button shows on the current date only. On an earlier date and on a later date it is absent. `PROVISIONAL: the button is for the current date only; the user decided "only when the chosen date is the current day".`
- Each row that holds a Catalog exercise has it: a habit row, a micro exercise row and an added row of an exercise. The activity row and the row
  "Test" have none. `PROVISIONAL: which rows have the button.`
- The button is a button of 44 px by 44 px with the mark "i" and the name "Log of <title>". It stands at the end of the title line, after the tick
  label, and never moves the tick or the fields. `PROVISIONAL: the mark, the name and the place.`
- A press opens a modal dialog in the style of the helper dialogs (`helpers.md`, Dock): the title of the exercise as its title,
  and a button "Close". Close and Esc close it, and the focus returns to the button. `PROVISIONAL: the dialog and its title.`
- The window runs from the same day 3 calendar months before the current date up to and including the current date. A day that has no
  such day (31 May gives 31 Feb) takes the last day of that month. The log of the current date counts. `PROVISIONAL: the window of 3 months.`
- An entry is a day record of the window with a ticked item of this exercise (the key of the item does not matter: the item holds the
  Catalog id of its exercise). A day with values and no tick is no entry. A planned item and an added item of one exercise on one date
  make one entry: its values are those of the first ticked item (planned before added) that holds values. `PROVISIONAL: one entry for each date.`
- The dialog lists one line for each entry, newest first, in three columns: the weekday as the date bar writes it ("Fri"), the date ("25 Dec 2026"), and, when the
  entry holds values, the summary of the values (`valueSummary` in `today-log.ts`, as a closed row shows it). The weekdays, the dates and the
  summaries each start at the same place on every line, and the text uses tabular figures. At 320 px a long summary wraps inside its column. The line has no word "Done".
- While the dialog reads, it says "Loading…". With no entry it says "No log in the last 3 months.". After a failed read it says
  "The log did not load. Try again later.". `PROVISIONAL: the three texts.`
- The dialog only reads, with one read of the window from the server, when it opens. It writes nothing and changes no row.
- The store reads the window as one query of the days of the climber (`readRange` of the day store). The security rules need no change.
- At 375 px and at 320 px, light and dark, the row and the dialog have no horizontal scroll.

## Day record

- One day is one document, in the data of the climber, with the date as its
  key: `climbers/{uid}/days/{YYYY-MM-DD}`. It holds `date` and `items`.
  `items` is a map by item key. The record for a date exists after the first
  save of that date.
- The item key names the item: `activity:climbing`, `activity:fitness`,
  `activity:test`, `habit:{habit}`, and `exercise:{side quest}:{exercise}`.
  An item that the climber adds has the key of its planned kind with the
  prefix `added:`: `added:activity:climbing`, `added:activity:fitness`,
  `added:habit:{habit}` and `added:exercise:{side quest}:{exercise}`. The kind
  of the key is the mark "Added". The records without such a key keep working.
- An item holds `done` (the tick), `exercise` (the Catalog id of its exercise,
  or null for an activity) and `values`. A value holds `unit`, `rep` (from 1,
  or null for a value of the whole exercise), `side` (`left`, `right` or null)
  and `value` (a number). The exercise id keeps the history readable when
  Program changes.
  An added item also holds `added`, the time of adding in milliseconds since
  1970. It sets the order of the added rows. A remove deletes the key from
  `items`. A save of an `added:` key never creates it: only an add does.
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
  that the document is not deleted. A remove of an item is an update. The rules cannot check the items: the app checks
  the item keys, the units and the values, and the day is the owner's own data.
  `climbers/{uid}` and `plans/{uid}` stay read-only for clients.

Example (with the items of the fixture `app/tests/fixtures/plan/`):

```
climbers/{uid}/days/2026-12-18
{ date: "2026-12-18",
  items: {
    "habit:habit-b": { done: true, exercise: "exercise-h",
      values: [{ unit: "seconds", rep: 1, side: null, value: 30 }] },
    "added:habit:habit-b": { done: false, exercise: "exercise-h", values: [], added: 1766059200000 },
    "exercise:set-a:exercise-b": { done: true, exercise: "exercise-b",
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
