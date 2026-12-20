# Scenarios: track

The Track group shows the views of `concept/04-track.md`. So far Today and Menu
have moved in. Menu has one fold: Gym routes. Track is private: signed out, it
shows the sign-in screen (`app-shell.md`, A25). The data of the climber is in
Cloud Firestore: `climbers/{uid}/gymRouteLists/{gym}`. The scenarios of Menu
are numbered G1 and up, the scenarios of Today T1 and up. The shell rules V5
(no horizontal scroll at 375 px) and V6 (the dark tokens when the system asks
for dark) hold for Today and Menu.

The checks of Today are:

- `app/tests/today-data.check.mjs`: T2 to T8, T14 and T15, the planned work of
  a date from the plan data and the Catalog, without a browser;
- `app/tests/today-view.check.mjs`: T1, T2, T9 to T13 and T16 on a fixture
  page, without sign-in, with fixed dates;
- `app/tests/today.check.mjs`: T1, T9 to T11 and T13 on the signed-in page,
  with both emulators, with the `?today=` hook of the app.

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

Today shows the planned work of one date, read-only (`concept/04-track.md`,
Today). The dates below are fixed, and no check depends on the real date. The
expected rows use the data of `data/plan/plan.json`.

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
  date control. When the climber leaves Today and comes back, then Today shows
  the current date.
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
  no week pick and no label "Recovery day".
- **T15** Given the plan data. Then exactly one event carries the marker
  `retest` (2027-01-29), and the baseline test (2026-12-14, a Monday) and the
  other events do not. Given a plan whose Planning has no marker, then Today
  still works, and a Friday shows "No activity".
- **T16** Given a row. Then a row is a list item with room for a tick and value
  fields: the name and the dose stand in their own elements, and the item can
  wrap to a second line at 320 px.
