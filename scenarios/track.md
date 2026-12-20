# Scenarios: track

The Track group shows the views of `concept/04-track.md`. So far Today and Menu
have moved in. Today shows the planned work of a date and holds its log. Menu
has one fold: Gym routes. Track is private: signed out, it shows the sign-in
screen (`app-shell.md`, A25). The data of the climber is in Cloud Firestore:
`climbers/{uid}/gymRouteLists/{gym}` and `climbers/{uid}/days/{date}`. The
scenarios of Menu are numbered G1 and up, the scenarios of Today T1 and up. The shell rules V5
(no horizontal scroll at 375 px) and V6 (the dark tokens when the system asks
for dark) hold for Today and Menu.

The checks of Today are:

- `app/tests/today-data.check.mjs`: T2 to T8, T14 and T15, the planned work of
  a date from the plan data and the Catalog, without a browser;
- `app/tests/today-log-data.check.mjs`: T18 to T20, T22, T24, T27, T28, T32, T34 and T35,
  the pure model and the order of saves and reads of the log (keys, fields, merge, number parsing), without a
  browser;
- `app/tests/today-view.check.mjs`: T1, T2, T9 to T13 and T16 on a fixture
  page, without sign-in, with fixed dates;
- `app/tests/today-log-view.check.mjs`: T17 to T26, T29 and T32 to T35 on a fixture page
  with a fake store, without sign-in, with fixed dates;
- `app/tests/today-log-rules.check.mjs`: T27 (a key with a dot or a bracket
  in a field path), T30 and T31, the security rules, on the Firestore
  emulator;
- `app/tests/today.check.mjs`: T1, T9 to T11 and T13 on the signed-in page,
  with both emulators, with the `?today=` hook of the app;
- `app/tests/today-log.check.mjs`: T17, T18, T21, T23, T25 and T26 on the
  signed-in page, with both emulators.

The checks of Menu are:

- `app/tests/gym-routes-data.check.mjs`: G6 to G7 (the refusals and the
  colour), G16 to G18 and G25, the pure parser and the data rules, without a
  browser;
- `app/tests/gym-routes-view.check.mjs`: G2, G7, G9 to G15 and G19 on a fixture
  page, without sign-in;
- `app/tests/gym-routes-rules.check.mjs`: G20 to G24, the security rules, on
  the Firestore emulator;
- `app/tests/gym-routes.check.mjs`: G1, G3 to G6, G8, G19 and G26 on the
  signed-in page, with both emulators.

The fixture is `app/tests/fixtures/gym-routes-fixture.json`: a made-up list in
the format of the bookmarklet. No real list is in the repository, because a
real list holds the names of setters.

## Shell

- **G1** Given a signed-in user on Track. When the page shows the group, then
  the second row shows Measure, Today, Menu, Session and Training, in this
  order. Menu is the hash `#menu`. The group still opens on Today. At 375 px and
  at 320 px no label is cut off and the row has no horizontal overflow.

## Menu

- **G2** Given Menu. When the view shows, then it has the heading "Menu" and one
  fold, "Gym routes". The page shows no fold or placeholder for Warm-up or for
  Skills and drills, and not "comes in a later version".
- **G3** Given a signed-in climber without a stored list. When Menu shows, then
  the fold says "No gym route list yet." and shows the import control, on top
  and open: a short help text ("Run the bookmarklet on 8a.nu, then paste its
  text here."), a text area and the button "Import". Given a stored list, then
  the import control stands below the list and starts closed.

## Import

- **G4** Given a good text in the format of the bookmarklet, for a gym that the
  Catalog links. When the climber presses "Import", then the app stores the
  list under the Catalog gym, the status line shows the new counts ("Imported
  <gym name>: <n> ropes and <m> boulders."), and the list shows. After a reload
  the list shows again. A double click on "Import" saves once. A render that
  comes from another read (the plan or the record ends) keeps the pasted text,
  the filters, the open import control, and the result of an import. After a
  good import the import control is closed, the status line and the list are in
  view (also when the climber pressed "Import" far down the page), and the
  focus is on the summary line of the list, not lost. After a refused import
  the alert is in the import control and in view.
- **G5** Given a stored list. When the climber imports a text for the same gym,
  then the new list replaces the whole list: a gym route that the new text
  lacks is gone, and one that it holds shows. A list of another gym stays.
- **G6** Given an import that fails a rule, then the app refuses it, shows its
  reason in plain words in the alert, and keeps the stored list. The reasons
  are: not JSON; not a list of the bookmarklet; a gym that the Catalog does not
  link; a `missing` that is not empty; no gym routes; more than 400; an invalid
  row (the message names its place); a date that does not exist, such as 30
  Feb; an import date more than one day after the clock; a list over 800 kB
  of stored text ("too large"); an import date older than the stored list.
  An import with the same date as the stored list is allowed, also when the
  text has fractions of a second (the stored date has whole seconds).
- **G7** Given a text with HTML in a name or a sector. When the list shows, then
  the text shows as text and no element comes from it. A colour that is not
  `#RRGGBB` makes the row invalid.
- **G8** Given a failed write. When the climber presses "Import", then the alert
  names the cause: "The list was not saved. Check the connection and try again."
  for a lost connection, "The list was not saved. A newer list of this gym is
  stored." when the stored list is newer, and "The list was not saved. Try
  again later." for any other failure. The stored list stays. Given a failed read of the lists, then Menu shows the
  alert "The gym route lists did not load. Try again later." and no import
  control. Given no network, then the write shows the same message within 15
  seconds, the button works again, and nothing is written when the network is
  back (the write is a transaction: it rejects and queues nothing). The read
  shows the read message, not "No gym route list yet.", because it asks the
  server, not the cache.

## List

- **G9** Given a stored list. When the fold shows, then it shows the gym name,
  the date of the list and the number of shown ropes and boulders. The rows are
  in the order of the import, for the kind that is chosen (Ropes first, when it
  has a row).
- **G10** Given a gym route with an end date before today. When Menu shows, then
  the row is hidden from the day after its end date, and shown on its end date.
  The stored list still holds it.
- **G11** Given filters. The kind is two chips, Ropes and Boulders. The wall
  and the maximum grade are two select fields side by side, "Wall" with "All"
  first and "Max grade" with "Any" first. At 375 px and at 320 px the fields do
  not overflow and the longest wall name of IVY ("Instructiewand", "Bouldering
  Wall") fits. With the real list at 375 x 740 px, below the bar, at least
  three gym routes show without a scroll. When the climber chooses Ropes or
  Boulders, a wall, or a maximum grade, then the list shows the gym routes
  that fit all three. The walls and the grades are those of the shown gym
  routes of the kind. The grades are in grade order: 4a < 4b < 4c < 5a < 5a+ and 5 < 5+ < 6A < 6A+. A
  switch of the kind sets the wall and the grade back to "All" and "Any". The
  control that the climber used keeps the focus (kind, wall, maximum grade,
  gym). When the filters match nothing, the list says "No gym routes match the
  filters."
- **G12** Given a closed row. Then it shows the colour swatch, the card label,
  the name, the grade and the wall, and no other detail. The swatch has a text
  alternative that names the colour. The row is a native `details` element.
- **G13** Given an open row. Then it shows the set date, the end date, the
  height, the sector and the second colour (with its swatch and name). A value
  that is `null` shows no line. The row has no link, and no setter.
- **G14** Given a gym route that the data holds. Then the view shows no climbing
  result: no "Not sent", no best result and no number of logs.
- **G15** Given two stored lists. When Menu shows, then a choice "Gym" comes
  first and the list of the chosen gym shows. With one list there is no choice.

## Data and rules

- **G16** Given the parser. When it reads a text of the bookmarklet, then a list
  has the keys `source`, `gym`, `extracted_at` and `gym_routes`, and each gym
  route has exactly the keys `id`, `kind`, `name`, `grade`, `sector`, `wall`,
  `colour`, `colour2`, `card_label`, `set_at`, `expires_at` and `height`. No
  setter, no flag and no 8a.nu wall id is in it. A missing optional value is
  `null`; a name is trimmed.
- **G17** Given a list with 124 ropes and 52 boulders. Then the parser accepts it
  and keeps the order of the import.
- **G18** Given the grade order. Then the sort key puts 4a before 4b, 4c before 5a,
  5a before 5a+, 5 before 5+ and 5+ before 6A.
- **G19** Given Menu on the signed-in page at 375 px. Then the page has no
  horizontal overflow (V5), and with a dark system the dark tokens show (V6).
- **G20** Given a signed-in climber. Then the climber reads, creates and replaces
  a list under their own key `climbers/{uid}/gymRouteLists/{gym}`, when the list
  has the keys `source` (`8a.nu`), `gym` (the key), `extracted_at` and
  `gym_routes` and nothing else. `extracted_at` has the form of whole seconds
  and `Z`.
- **G21** Given another climber, or a signed-out visitor. Then the visitor
  neither reads nor writes the list or the lists of another climber, and cannot
  list them.
- **G22** Given a list with another key, an extra field, a wrong type, an
  `extracted_at` with fractions of a second or an offset, no gym route or more
  than 400. Then the rules refuse the write.
- **G23** Given a stored list. Then the rules refuse a write with an
  `extracted_at` older than the stored one, and refuse a delete.
- **G24** Given the records `climbers/{uid}` and `plans/{uid}`. Then they stay
  read-only for a client (`basecamp.md` B18 to B20, `plan.md` P11 to P13).
- **G25** Given `data/catalog/gyms.json`. Then the IVY gym has `slug8a` `ivy-nl`
  (`catalog.md`, C22 holds the rule of the field).
- **G26** Given a signed-in climber who imports a list. Then the stored document
  holds the fields of G16 and no setter.

## Today

Today shows the planned work of one date and holds its log
(`concept/04-track.md`, Today). The dates below are fixed, and no check
depends on the real date. The expected rows use the data of
`data/plan/plan.json`. The log scenarios (T17 and up) use a current date that
the check sets; a date up to the current date has the log.

- **T1** Given a signed-in climber. When the climber opens Track, then the group
  opens on Today, and Today shows the heading "Today", the date bar and the
  three parts, on the current date. With `?today=2026-12-20` the date bar says
  "Sun 20 Dec 2026". Today has no heading or text for Measure, Session or
  Training and no placeholder "comes in a later version".
- **T2** Given Sunday 2026-12-20 (week A). Then Activity shows "Fitness" with the
  focus "Spinning". Habits show "One leg while brushing teeth" and "Plank" with
  "1 × 30 s", and no "Deep squat". Micro exercises show one row: "Dead hang" in
  "Pull-up", "3 reps".
- **T3** Given Tuesday 2026-12-22 (week B). Then Activity shows "Climbing" with
  the focus "Technique". Habits show the same two habits and "Deep squat" with
  "1 × 60 s". Micro exercises say "No micro exercises.".
- **T4** Given Friday 2026-12-25. Then Activity says "No activity", although
  the weekly routine holds the kind test. Habits show the three habits. Micro
  exercises show one row: "Weighted fingerboard" in "Grip strength", "3 reps".
- **T5** Given Wednesday 2027-01-06 (week A). Then Activity shows "Fitness" with
  the focus "PT program". Habits show the three habits. Micro exercises show
  three rows, in this order: "Balance board squat" in "Balance", "Slackline —
  standing" in "Balance", "Dead hang" in "Pull-up" with "3 reps". Two active
  micro exercises of one side quest are two rows. The view has no pick list and
  no preselection.
- **T6** Given the re-test date Friday 2027-01-29. Then Activity says "Re-test".
  Habits show the three habits. Micro exercises show "Balance board squat" and
  "Slackline — standing" in "Balance" and "Knee push-ups" in "Push-up", and no
  "Weighted fingerboard", because the re-test replaces it. Planning notes and
  events do not show on Today: not the holiday minimum, not "Full logging
  starts", not the text of the re-test event.
- **T7** Given a dose with an edge and a weight, a dose change and a stop. Then a
  row shows the dose of the date, as Planning shows it: "3 reps, 20 mm edge, 10
  kg per hand" for the weighted fingerboard, the new dose from the date of a
  dose change, and no row from the date of a stop. A habit or a micro exercise
  without a dose shows no dose.
- **T8** Given a date before the start of an item. Then the item has no row. The
  date of its start has the row. A date before the `from` date of the rhythm
  shows the activity without a focus. A rhythm with only week A gives its focus
  on every week.
- **T9** Given Today. Then the date bar has the buttons "Previous day", "Next
  day" and "Today". "Next day" shows the next date, "Previous day" the date
  before, "Today" the current date. After each press the same button keeps the
  keyboard focus, and the parts show the planned work of the new date. Today has
  no date picker, no checkbox, no text field and no select.
- **T10** Given a browsed date. When a render comes from another read (the plan or
  the record ends), then Today keeps the browsed date and the focus on the
  date control. Given a half-typed value in a field with the focus, then the
  render keeps the text, the focus and the cursor. When the climber leaves
  Today and comes back, then Today shows the current date.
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
  no week pick, no label "Recovery day", no stopwatch and no notes field.
- **T15** Given the plan data. Then exactly one event carries the marker
  `retest` (2027-01-29), and the baseline test (2026-12-14, a Monday) and the
  other events do not. Given a plan whose Planning has no marker, then Today
  still works, and a Friday shows "No activity".
- **T16** Given a row. Then a row is a list item that wraps: the tick with the
  name and the note stand in the first element, the dose in its own element, and
  the value fields in their own element below. At 320 px the item wraps to more
  lines and nothing is cut off.

### Log

The log scenarios use a store that the check controls (on the fixture page) or
the Firestore emulator (on the signed-in page). A "day record" is
`climbers/{uid}/days/{date}`.

- **T17** Given a date up to the current date, with the day loaded. Then each
  row has a checkbox named after its row, except the row "No activity". The
  row "Re-test" has a tick. Habits and micro exercises have their own tick
  each: two micro exercises of one side quest are two rows with two ticks. There
  is no pick list and no preselection. Given the day of a later date, then
  Today shows its plan and no checkbox and no field.
- **T18** Given a row. When the climber ticks it, then the tick saves at once,
  and after a reload the row is ticked. A value in a field ticks its item. When
  the climber unticks an item, then its values stay. When the climber empties a
  field, then the tick stays and the value is gone. There is no save button.
  When the climber types a value and then presses the tick, with the mouse or by
  touch, on the box or on its label, then the item ends ticked with its value; a
  later, separate press unticks it.
- **T19** Given an exercise with a unit. Then it has one field for each rep of
  the dose of the date: "3 reps" gives three fields, "1 × 30 s" gives one, no
  dose gives one. An exercise per side has a left and a right field for each
  rep. An exercise without a unit has a tick only. An activity has a tick only.
- **T20** Given the weighted fingerboard. Then it has the seconds fields for each
  rep and each hand (three reps: six fields), one field for the edge in mm and
  one for the added weight in kg. The fields group by hand: left, right, and
  the edge with the weight. When the plan fills the edge or the weight in the
  dose of the date and the day has no log of the item, then the field starts
  with that value, and the first save of the item stores it. The real plan
  fills neither, so both start empty.
- **T21** Given today and an earlier date. Then both have ticks and fields. Given
  a date later than the current date. Then it shows the plan only: no tick and
  no field, also for a date that holds a stored day record.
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
  shows "The log of this day did not load. Try again later." and no tick and no
  field. A quick step over several dates never shows the log of another date,
  and a read or a save that ends late never lands in the wrong day: a step
  during a save keeps the save for its own date.
- **T27** Given the model. Then the item key of the activity is `activity:climbing`,
  `activity:fitness` or `activity:retest`; of a habit `habit:{habit}`; of a micro
  exercise `exercise:{side quest}:{exercise}`. A key with a dot or another special
  character is written and read back without a change.
- **T28** Given a stored day and the planned work of the date. Then the merge shows
  the planned rows in the order of Today, each with its stored item, and then the
  stored items with a log that the plan does not ask, in their part (an
  activity, a habit, a micro exercise). A stored item without a tick and
  without a value is not shown when the plan does not ask it.
- **T29** Given the log on a phone. Then a checkbox is named after its row; a field
  is named "<title>, <side>, rep <n> (<unit>)" without the parts that do not
  apply, for example "Weighted fingerboard, left, rep 2 (seconds)" and "Weighted
  fingerboard (kg)"; the sides and the unit have a visible short label; each
  control is at least 44 px high; each input has text of at least 16 px. At 375 px
  and at 320 px, light and dark, the page has no horizontal scroll and no label
  is cut off, also for the fingerboard with six seconds fields.

- **T32** Given a save of a date that still runs. When the climber steps to
  another date and back, or leaves Today and comes back, then the read of that
  date waits until the save has ended, good or failed. The ticks and fields
  stay disabled while it waits. After the wait the day shows the saved value,
  and a next value saves without a loss of the first. A read of another date
  does not wait.
- **T33** Given a row with fields at 375 px and at 320 px, light and dark. Then
  the lines of fields start at the same left edge as the title, and the first
  fields of all lines (left, right, edge, weight) start at one left edge. With
  three reps the fingerboard has one line for each hand at 375 px. The dose never
  starts left of the title. A line of fields names its unit in its label.
- **T34** Given a save that fails after the climber left the date, or left Today
  and came back. Then the next view shows the alert with the date, for example
  "Fri 25 Dec 2026: Not saved. Check the connection and try again.", and the
  tick shows the state that the server holds.
- **T35** Given a stored item with no `values`, with `values` that is no list, or
  with an entry that is no value. Then the day is not locked, the row shows what
  can be read, a save keeps the entries that are values (also one with an unknown
  unit), and the console shows an error. No text and no name says "undefined".

### Day record and rules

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
