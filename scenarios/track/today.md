# Scenarios: track, Today

Today shows the planned work of one date and holds its log
(`concept/04-track/today.md`). The dates below are fixed, and no check
depends on the real date. The expected rows use the fixture plan
`app/tests/fixtures/plan/` (architecture, P1): its items have generic names, and
the real plan passes the structure rules only. The log scenarios (T17 and up) use a current date that
the check sets; a date up to the current date has the log.

- **T1** Given a signed-in climber. When the climber opens Track, then the group
  opens on Today, and Today shows the heading "Today", the date bar and the
  three parts, on the current date. With `?today=2026-12-20` the date bar says
  "Sun 20 Dec 2026". Today has no heading or text for Measure, Session or
  Training and no placeholder "comes in a later version".
- **T2** Given Sunday 2026-12-20 (week A). Then Activity shows "Fitness" with the
  focus "Focus B". Habits show "Exercise G" and "Exercise H" with
  "1 × 30 s", and no "Exercise I". Micro exercises show one row: "Exercise A" in
  "Set B", "3 reps". `locked`
- **T3** Given Tuesday 2026-12-22 (week B). Then Activity shows "Climbing" with
  the focus "Technique". Habits show the same two habits and "Exercise I" with
  "1 × 60 s". Micro exercises say "No micro exercises.". `locked`
- **T4** Given Friday 2026-12-25. Then Activity says "No activity", although
  the weekly routine holds the kind test. Habits show the three habits. Micro
  exercises show one row: "Exercise B" in "Set A", "3 reps". `locked`
- **T5** Given Wednesday 2027-01-06 (week A). Then Activity shows "Fitness" with
  the focus "Focus A". Habits show the three habits. Micro exercises show
  three rows, in this order: "Exercise E" in "Set C", "Exercise F" in "Set C",
  "Exercise A" in "Set B" with "3 reps". Two active
  micro exercises of one side quest are two rows. The view has no pick list and
  no preselection. `locked`
- **T6** Given the test date Friday 2027-01-29. Then Activity says "Test".
  Habits show the three habits. Micro exercises show "Exercise E" and
  "Exercise F" in "Set C" and "Exercise J" in "Set D", and no
  "Exercise B", because the test replaces it. Planning notes, tests and
  skips do not show on Today: not the text of a note, not the reason of the skip. `locked`
- **T7** Given a dose with an edge and a weight, a dose change and a stop. Then a
  row shows the dose of the date, as Planning shows it: "3 reps, 20 mm edge, 10
  kg per hand" for an exercise with an edge and a weight, the new dose from the date of a
  dose change, and no row from the date of a stop. A habit or a micro exercise
  without a dose shows no dose. `locked`
- **T8** Given a date before the start of an item. Then the item has no row. The
  date of its start has the row. A date before the `from` date of the rhythm
  shows the activity without a focus. A rhythm with only week A gives its focus
  on every week.
- **T9** Given Today. Then the date bar has the buttons "Previous day", "Next
  day" and "Today". "Next day" shows the next date, "Previous day" the date
  before, "Today" the current date. After each press the same button keeps the
  keyboard focus, and the parts show the planned work of the new date. Today has
  no checkbox, no select and no field, apart from the date input of the date
  bar (T52).
- **T52** Given the date bar. Then a date input with the name "Choose a date" lies over
  the date text, with the same box as the date field, at 375 px. When the climber
  picks another date (past or future), then the bar shows that date, the parts
  show its planned work, a live region announces it, the focus stays on the
  date control and the other Track views show the same date. When the pick
  clears the value, then the date stays. When the value has a year before 1000, then the date stays. `PROVISIONAL: the announcement and the focus after a pick, and the empty pick, are director defaults.`
- **T10** Given a browsed date. When a render comes from another read (the plan or
  the record ends), then Today keeps the browsed date and the focus on the
  date control. Given a half-typed value in a field with the focus, then the
  render keeps the text, the focus and the cursor. When the climber moves to
  another view of Track and back, then Today shows the browsed date (the Track
  date, `concept/04-track/index.md`). When the climber leaves the group Track and
  comes back, then Today shows the current date.
- **T11** Given a signed-in climber without a plan record, or with a record that
  lacks Schedule, Program or Planning. Then Today shows "No Plan data yet." and
  no date bar. Given a plan that names an item that the Catalog lacks, then the
  row shows the id of the item, the page writes a console error, and the other
  rows show.
- **T12** Given a date with no habit and no micro exercise. Then Habits say "No
  habits." and Micro exercises say "No micro exercises.". Each part keeps its
  heading.
- **T13** Given Today at 375 px and at 320 px. Then the page has no horizontal
  scroll (V5), also with the longest titles, and with a dark system the dark
  tokens show (V6).
- **T14** Given any date. Then Today shows no rope, no additions, no intensity,
  no week pick, no label "Recovery day" and no notes field. The view holds no stopwatch: it sits in
  the dock (T54).
- **T15** Given the fixture plan. Then Today treats every `test` entry of Planning
  as a test date: the test of 2026-12-14 (a Monday) and the test of
  2027-01-29 say "Test", and the exercise that the cycle replaces has no
  row. A `skip` entry is no test day: Friday 2027-01-01 says "No activity". A
  test date need not be the cycle weekday. Given a plan whose Planning has no
  test entry, then Today still works, and a Friday shows "No activity".
  `locked`
- **T16** Given a row. Then a row is a list item that wraps: the tick with the
  name and the note stand in the first element, the dose in its own element, and
  the value fields in their own element below. At 320 px the item wraps to more
  lines and nothing is cut off.

## Log

The log scenarios use a store that the check controls (on the fixture page) or
the Firestore emulator (on the signed-in page). A "day record" is
`climbers/{uid}/days/{date}`.

- **T17** Given a date up to the current date, with the day loaded. Then each
  row has a checkbox named after its row, except the row "No activity". The
  row "Test" has a tick. Habits and micro exercises have their own tick
  each: two micro exercises of one side quest are two rows with two ticks. There
  is no pick list and no preselection. Given the day of a later date, then
  Today shows its plan and no checkbox and no field. `locked`
- **T18** Given a row. When the climber ticks it, then the tick saves at once,
  and after a reload the row is ticked. A typed value saves on its own and does
  not tick its item. When the climber unticks an item, then its values stay.
  When the climber empties a field, then the tick stays and the value is gone.
  There is no save button. When the climber types a value and then presses the
  tick, with the mouse or by touch, on the box or on its label, then the value
  is saved and the item ends ticked; a later, separate press unticks it.
- **T19** Given an exercise with a unit. Then it has one field for each rep of
  the dose of the date: "3 reps" gives three fields, "1 × 30 s" gives one, no
  dose gives one. An exercise per side has a left and a right field for each
  rep. An exercise without a unit has a tick only. An activity has a tick only.
- **T20** Given an exercise with the units seconds, mm-edge and kg, per hand
  ("Exercise B"). Then it has the seconds fields for each
  rep and each hand (three reps: six fields), one field for the edge in mm and
  one for the added weight in kg. The fields group by hand: left, right, and
  the edge with the weight. When the plan fills the edge or the weight in the
  dose of the date and the day has no log of the item, then the field starts
  with that value, and the first save of the item stores it. The fixture plan
  fills neither, so both start empty. `locked`
- **T21** Given today and an earlier date. Then both have ticks and fields. Given
  a date later than the current date. Then it shows the plan only: no tick and
  no log field, also for a date that holds a stored day record.
- **T22** Given a value text. Then "12", "12.5" and "12,5" are numbers (12, 12.5
  and 12.5), "0" is a number and an empty text clears the value. A negative
  number, "abc", "1.2.3", "1e3", a number over the limit of its unit (3600
  seconds, 1000 reps, 500 kg, 100 mm) are not saved, and the field says why
  ("Enter a number from 0 to 3600."). The field keeps the text and shows it as
  invalid.
- **T23** Given a day record. Then it is one document, with the key of the date.
  It holds `date` and `items`; an item holds `done`, `exercise` and `values`;
  a value holds `unit`, `rep`, `side` and `value` as in the concept. A save
  changes only the item that the climber touched, and the change applies to the
  item that the server holds. Given two sessions of one climber that touch
  different items of the same day, or different reps of one item, then both
  changes are in the record after both saves, whatever the order.
- **T24** Given a logged day and a plan that no longer asks an item on that date
  (a stop, a dose change, a change of the routine). Then the item still shows,
  with its tick and values and the note "Not in the plan on this date." A dose
  change that lowers the reps keeps the fields that hold a value.
- **T25** Given a save that fails. Then an alert says "Not saved. Check the
  connection and try again." for a lost connection, and "Not saved. Try again
  later." for any other cause. A failed tick goes back to the stored state. A
  typed value stays in its field, marked "Not saved", and a new change or Enter
  tries again; leaving the field after a failed Enter does not save again. A row
  with several fields shows each message on its own line, with the name of its
  field. A failed save writes nothing later, also not when the network
  returns. Given saves for one day, then they run in order: a quick double tap
  ends in the state that the climber sees.
- **T26** Given a date. Then the day record is read from the server each time the
  date shows. While it loads, the planned rows show at once, and the ticks and
  fields are disabled; the page does not jump when they enable. A failed read
  shows "The log of this day did not load. Try again later." and no tick and no log
  field. A quick step over several dates never shows the log of another date,
  and a read or a save that ends late never lands in the wrong day: a step
  during a save keeps the save for its own date.
- **T27** Given the model. Then the item key of the activity is `activity:climbing`,
  `activity:fitness` or `activity:test`; of a habit `habit:{habit}`; of a micro
  exercise `exercise:{side quest}:{exercise}`. A key with a dot or another special
  character is written and read back without a change.
- **T28** Given a stored day and the planned work of the date. Then the merge shows
  the planned rows in the order of Today, each with its stored item, and then the
  stored items with a log that the plan does not ask, in their part (an
  activity, a habit, a micro exercise). A stored item without a tick and
  without a value is not shown when the plan does not ask it.
- **T58** Given a row with value fields ("Exercise B", "Exercise H"). When the
  climber ticks it, then the row closes: its value fields hide, the tick saves, and a fold arrow
  named "Values of <title>" shows, at least 44 px high and wide. A press on the arrow opens the
  row again with `aria-expanded` true, and the item stays ticked. A value that the climber types
  then saves and the item stays ticked. A second press closes the row. The arrow saves nothing.
  When the climber unticks the item, then the row opens, the values stay, and the arrow is gone.
  After a tick and after an untick the keyboard focus stays on the tick. A row without value
  fields (an activity, an exercise without a unit) has a tick only: no arrow and no closed state.
  Given a stored day with ticked and unticked rows. Then each time the date shows (a reload,
  another date and back, a return to Today) the ticked rows start closed and the unticked rows
  start open. At 375 px and at 320 px, light and dark, a closed and an opened ticked row have no
  horizontal scroll. A failed value save opens its row.
  `PROVISIONAL: the focus stays on the tick; a row without value fields has no fold.`
- **T59** Given a closed ticked row. Then it shows its title and a summary of its values, for
  example "Left 30, 30, 28 s · Right 30, 29, 27 s · 20 mm · 10 kg" for "Exercise B" with
  three reps on each hand, an edge of 20 mm and a weight of 10 kg. An empty field is left out
  ("Left 30, 28 s · ..."); a ticked row with no value shows no summary. The summary stands in the
  place of the dose, so the dose is hidden while the summary shows; the dose shows again when the row
  opens, and in a closed row with no summary. The summary follows a change of a value, shows only
  while the row is closed, and is no part of the tick name. The
  domain function `valueSummary` gives the text. `PROVISIONAL: the exact wording and the separators.` `PROVISIONAL: a long summary wraps; no clamp.`
- **T62** Given an earlier date with a stored day. Then a row with value fields and a stored value starts closed and shows its summary of
  the stored values (T59), also when the row is not ticked; its fold arrow "Values of <title>" shows and a press opens the row. A row with
  value fields and no stored value starts open, and the activity row (a tick only) has no summary. On the current date an unticked row
  with a stored value starts open as before (T58). `locked`
  `PROVISIONAL: a row of an earlier date with no stored value starts open.`
- **T29** Given the log on a phone. Then a checkbox is named after its row; a field
  is named "<title>, <side>, rep <n> (<unit>)" without the parts that do not
  apply, for example "Exercise B, left, rep 2 (seconds)" and "Exercise B
  (kg)"; the sides and the unit have a visible short label; each
  control is at least 44 px high; each input has text of at least 16 px. At 375 px
  and at 320 px, light and dark, the page has no horizontal scroll and no label
  is cut off, also for "Exercise B" with six seconds fields. `locked`

- **T32** Given a save of a date that still runs. When the climber steps to
  another date and back, or leaves Today and comes back, then the read of that
  date waits until the save has ended, good or failed. The ticks and fields
  stay disabled while it waits. After the wait the day shows the saved value,
  and a next value saves without a loss of the first. A read of another date
  does not wait.
- **T33** Given a row with fields at 375 px and at 320 px, light and dark. Then
  the lines of fields start at the same left edge as the title, and the first
  fields of all lines (left, right, edge, weight) start at one left edge. With
  three reps "Exercise B" has one line for each hand at 375 px. The dose never
  starts left of the title. A line of fields names its unit in its label. `locked`
- **T34** Given a save that fails after the climber left the date, or left Today
  and came back. Then the next view shows the alert with the date, for example
  "Fri 25 Dec 2026: Not saved. Check the connection and try again.", and the
  tick shows the state that the server holds.
- **T35** Given a stored item with no `values`, with `values` that is no list, or
  with an entry that is no value. Then the day is not locked, the row shows what
  can be read, a save keeps the entries that are values (also one with an unknown
  unit), and the console shows an error. No text and no name says "undefined".

## Added items

The added items follow `concept/04-track/today.md` › Added items. The checks use
the plan data and a current date that the check sets.

- **T36** Given a date up to the current date, with the day loaded. Then Activity
  ends with "Add activity", Habits with "Add habit" and Micro exercises with "Add
  micro exercise", also on a date that plans none of their items. While the day
  loads, the three buttons are disabled. After a failed read, and on a later
  date, there are none.
- **T37** Given a date. When the climber presses "Add activity", then a choice lists
  "Climbing" and "Fitness", except the type that the date plans: Tue 2026-12-22
  plans Climbing and offers Fitness only; Mon 2026-12-21 and a test date offer
  both. When the climber picks one, then the choice closes and the focus stays
  on the button. Then the date shows an added activity of that type, ticked,
  with the mark "Added" and a button "Remove <type>", after the planned row. The
  page saves at once. An added Climbing has the link "Session". `locked`
- **T38** Given Mon 2026-12-14, which plans no habit. When the climber presses
  "Add habit", then the choice lists "Exercise G", "Exercise H" and
  "Exercise I", in the order of Program. When the climber picks "Exercise H", then
  Habits show an added "Exercise H", unticked, with the mark, the button "Remove
  Exercise H", the field "Exercise H (seconds)" and no dose. `locked`
- **T39** Given Mon 2026-12-21. When the climber presses "Add micro exercise", then
  the choice lists groups in the order of Program: "Set C" with its
  steps in the order of the set, "Set D", "Set B" and "Set A". The
  weekday and the activation do not limit it. When the climber picks "Exercise
  E", then Micro exercises show an added "Exercise E" with
  the note "Set C", unticked, with the mark, a remove button and the field
  "Exercise E (reps)". The row has no select and no pick list. An
  added item of a planned exercise shows the dose of the date, "3 reps" for
  "Exercise A" on Sun 2026-12-20. `locked`
- **T39a** Given a side quest with a ladder and a habit that names a step of that ladder (the fixture changes the habit of "Set C" to "Exercise F", active from
  15 Dec). When the climber presses "Add micro exercise" on Mon 2026-12-21, then the group "Set C" lists "Exercise E" only, and "Add habit" lists "Exercise F". Given a
  swap: Planning stops that habit and starts a habit of "Exercise E" on 28 Dec. Then on 21 Dec the choices are as before, and on 30 Dec "Add habit" lists "Exercise E",
  not "Exercise F", and the group "Set C" lists "Exercise F" only. Given a habit that starts after the date. Then the group lists both steps and "Add habit" does not list
  its exercise. Given a habit that names an exercise that is not in the set of its side quest. Then "Add habit" lists it and the group is whole. One active habit is
  enough when two habits name the same exercise. The other groups do not change. An added item that the day already stores keeps its row. `locked`
  `PROVISIONAL: an exercise that is not active as habit on the date leaves "Add habit".`
- **T40** Given Tue 2026-12-22, which plans "Exercise H". When the climber adds
  "Exercise H", then Habits show the planned "Exercise H", then an added "Exercise H", after
  all planned habits. Each has its own tick and its own field: a value in one
  does not change the other. In the choice the item "Exercise H" is then disabled, so
  each item is added once per date. A planned micro exercise added again is a
  second round in the same way. `locked`
- **T41** Given an added habit or micro exercise. Then it starts unticked. A typed
  value does not tick it. A tick closes the row (T58). When the climber unticks
  it, then the row stays, open and unticked, with its values. An added activity starts ticked. The tick of an added item saves as
  that of a planned row, with the same rules of T18.
- **T42** Given an added item. When the climber presses its remove button, then the
  item leaves the date with its tick and its values, the page saves at once, and
  the item is enabled in the choice again. A planned row has no remove button.
  The remove keeps the other items. The focus goes to the add button of the part.
  `PROVISIONAL: the focus goes to the add button of the part.`
- **T43** Given added items with ticks and values. When the page opens again and
  shows that date, then each added item shows after the planned rows of its part,
  in the order of adding, with its tick and its values. Another date shows none
  of them. An added item without a tick and without a value still shows.
- **T44** Given the model. Then the item key of an added item is
  `added:activity:{kind}`, `added:habit:{habit}` or
  `added:exercise:{side quest}:{exercise}`, and the item holds `done`,
  `exercise`, `values` and `added`. A day record without added items shows as
  before. A stored item with an `added:` key of an unknown kind is not shown and
  stays stored.
- **T45** Given a save of an add or a remove that fails. Then the alert says "Not
  saved. Check the connection and try again." or "Not saved. Try again later."
  A failed add shows no row. A failed remove keeps the row. A read of the date waits for the saves of
  that date. A second press during a save changes nothing.
- **T46** Given the security rules. Then a day record with added items passes, as
  the rules check only the keys of the day, the date and the size of `items`.
  An update that removes one item from `items` passes. The delete of the day
  record is refused.
- **T47** Given Today at 375 px and at 320 px, light and dark, with added items in each
  part and an open choice. Then the page has no horizontal scroll, no title is
  cut off, and each add button, each option and each remove button is at least
  44 px high.
- **T48** Given the seed script for the days and `data/seed/track/days.json`, the day records of the app for 13 Dec and 15 to
  23 Dec 2026. When it runs with an email, then the day records of that climber hold these days as they are in the file: the date
  and the items, with no mapping. The script writes no day of another climber, refuses an existing day that differs unless
  `--overwrite` is given, and changes nothing on a second run.
- **T49** Given an added row. When the climber presses its remove button and the
  remove still runs, then its tick and its fields are disabled, and no save starts
  for the row. Given a save of an added key that the server does not hold (the
  item was removed, also by another device), then the store rejects it with the
  code "not-found" and writes nothing: the item is not created again, and a
  reload does not show it. The alert says "Not saved. Try again later." A save of
  a planned key that the server does not hold still creates it. An add keeps an
  item that the server holds.

- **T50** Given the specs and scenarios of Today (`concept/04-track/today.md`
  and `scenarios/track/today.md`). Then none names an item of
  `data/maintained/plan.json` or of the catalogs that the plan uses: a focus
  label, the id or text of a plan item, the id or title of an exercise, a side
  quest set, a skill or a drill. A scenario that needs such an item names an item
  of the fixture `app/tests/fixtures/plan/`. The check reads the names from the
  data at run time, with the rule of P49 for what counts as a name.
  `locked`
- **T51** Given a plan whose only fitting day lies after the first week of
  the real plan. Then the search for the day of the signed-in Today checks runs
  from the first date of the plan up to tomorrow of the clock, and finds that
  day. When no day fits, it throws an error that names the missing condition and
  the window searched. `locked`

## Exercise log

- **T63** Given Today on the current date, signed in. Then each row that holds a Catalog exercise (a habit row, a micro exercise
  row, an added row of an exercise) has a button "Log of <title>", 44 px high and wide, after the tick label on the title line. The
  activity row and the row "Test" have none. On an earlier date and on a later date no row has it. The button does not move the tick
  or a field: the tick and the fields have the same boxes with and without it. At 375 px and 320 px, light and dark, no horizontal scroll.
  `PROVISIONAL: which rows, the name, the place.`
- **T64** Given days with the exercise of a row inside the window and one outside it. When the climber presses "Log of <title>", then a
  modal dialog titled with the title opens, with a button "Close". It lists one line for each entry, newest first: the date as
  the date bar writes it, split in the weekday ("Fri") and the date ("25 Dec 2026"), and the summary of the values when the entry has
  values, in three columns: the weekdays, the dates and the summaries each start at the same x on every line. A line holds no "Done" or "Not done". The entry of the current date counts; the day exactly 3 months before counts; the day before it does not; a day that holds another exercise is no entry; a
  day with an item that has no tick is no entry, also when it holds values. At 320 px a long summary wraps and nothing scrolls sideways. Close and Esc close the dialog, and the focus returns to the button.
  The dialog writes nothing: no save, add or remove call. `PROVISIONAL: the window, the dialog.`
- **T65** Given the dialog. While the read runs it says "Loading…". With no entry it says "No log in the last 3 months.". After a failed
  read it says "The log did not load. Try again later." and lists nothing. `PROVISIONAL: the three texts.`
- **T66** Given the domain functions. Then `logWindowStart` gives the day 3 calendar months before a date, and the last day of the month
  for a day that the month lacks ("2026-05-31" gives "2026-02-28"). `exerciseLog` gives the entries of one exercise from stored days,
  newest first, outside the window none, one entry for each date (a planned and an added item of one exercise make one), only for a ticked item, with the summary of
  `valueSummary` for the first ticked item that holds values. An entry holds the date and the summary.
- **T67** Given the day store and the Firestore emulator with the security rules. Then `readRange(from, to)` returns the days of the
  climber from `from` up to and including `to`, in date order, from the server, and no day of another climber; it needs no change of the rules.

## Day record and rules

- **T30** Given the security rules. Then the signed-in owner reads the days of the
  climber, creates a day whose key is a valid date and equals `date`, and
  updates it. Another account and a signed-out visitor read and write nothing.
- **T31** Given a write to a day. Then the rules refuse: a key that is not a
  date (`2026-02-3`, `20261201`, a month 13), a `date` that differs from the key, a
  date later than tomorrow in the time zone UTC+14, a key other than `date`
  and `items`, an `items` that is no map or holds more than 100 items, and a
  delete. A date of the past passes. The rules cannot check the keys and the
  values of the items (a rule cannot loop over a map): the app checks them. The
  records `climbers/{uid}` and `plans/{uid}` stay read-only for a client.

## Stopwatch

The stopwatch of Today and Measure (`concept/04-track/index.md`, Stopwatch). Measure points here (M24).

- **T54** Given Today, signed in. Then the dock holds the button "Stopwatch". The button opens the modal dialog "Stopwatch": the
  digits "0:00", the line "0 s", the hint "Starts after 5 seconds. Close copies the seconds.", and the buttons "Start" and
  "Close". A button of the page behind the dialog takes no focus. The button "Stopwatch" shows on Today and Measure only: on no other view of
  Track and not on the profile. Session and Training show the dock of helpers instead (H1). After Close of a stopwatch that was never started the dock shows no line.
- **T55** Given a stopwatch with a clock that the check sets. Then Start gives the lead-in: the digits read 5, 4, 3, 2, 1 each
  second and the line reads "Get ready", and Stop is disabled and does nothing. After 5 s the digits count up as m:ss ("0:00",
  "0:01", "1:05") and the line reads "<n> s". Stop freezes the time; then the buttons are "Restart" and "−1 s". "−1 s" takes one
  second off and stops at 0, where it is disabled. Restart gives a new lead-in and a new count from 0.
- **T56** Given a stopwatch. When the climber presses Close, or Esc, then a stopped time is copied to the clipboard as a plain
  number and the dock shows "Copied <n> s" for a few seconds; when copying fails, the dock shows "<n> s (copy failed)". A stopped
  time of 0 is copied too. Close without a stopped time (not started, in the lead-in, or running) copies nothing, discards the
  time, leaves the clipboard as it is and shows no line. The stopwatch is idle after Close, and the next opening shows 0:00. A
  few seconds is 6 s.
- **T57** Given the stopwatch in use on Today or Measure. Then it writes nothing to the database (no request of the write
  channel, no changed record) and the date bar stays usable. The screen wake lock is requested when Start is pressed and
  released at Stop or Close. A browser without a wake lock, or a refusal of the lock, gives no error.
- **T60** Given the dock shows "Copied <n> s" after Close. When the climber leaves Today and Measure within 6 s and returns, then
  the dock shows no line.
- **T61** Given the stopwatch runs (it holds the screen wake lock). When the browser drops the lock because the tab hides and the
  tab then shows again, then the stopwatch requests the lock again. After Stop or Close a tab that shows again requests nothing.
