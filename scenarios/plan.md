# Scenarios: plan

The Plan group shows the views of `concept/03-plan.md`, read-only. So far
Strategy, Program, Schedule, Planning and Progress have moved in. The data of a climber is one record in Cloud Firestore,
from `data/maintained/plan.json`. Plan is private: signed out, it shows the sign-in
screen (`app-shell.md`, A25). The scenarios are numbered P1 and up. The shell
rules V5 (no horizontal scroll at 375 px) and V6 (the dark tokens when the
system asks for dark) hold for Strategy, Program, Schedule, Planning and Progress. The checks use the Firestore emulator.
The checks name items of the fixture `app/tests/fixtures/plan/` (architecture, P1); the real data passes the
structure rules only. The app bundles the real Catalog, so the signed-in views check the seeded real record
and work out the expected rows from the data and the Catalog, with no literal item.
The checks are `app/tests/plan.check.mjs` (views),
`app/tests/planning-view.check.mjs` (P33 to P38, P44, P45, P48, P50, P55, P57 on a fixture page, without sign-in),
`app/tests/progression-data.check.mjs` (P60 to P63, no browser), `app/tests/progression-view.check.mjs` (P58, P61 to P64 on a fixture page, without sign-in),
`app/tests/plan-data.check.mjs` (P8 to P10, P20 to P23, P30, P31, P39 to P43, P46, P47, P49, P56, P59), `app/tests/plan-rules.check.mjs`
(P11 to P13) and `app/tests/seed-plan.check.mjs` (P14).

## Shell

- **P1** Given the Plan group. When the page shows it, then the second row
  shows Strategy, Program, Schedule, Planning and Progress. Strategy is the first view
  of the group. The current view link has `aria-current="page"`. The hash
  `#plan` opens Strategy.

## Strategy

- **P2** Given the strategy. When Strategy shows, then the view has the
  heading "Strategy", the sub-heading "Theme" with the theme text, then the
  sub-heading "Year plan (<year>)" with the year from the data. Each of the
  three sub-headings ("Theme", "Year plan (<year>)" and "How it works") stands
  above one card (`style.md`, L1) that holds the content of its section; the
  view has three cards.
- **P3** Given the year plan. When Strategy shows, then the year plan has one
  bold line "Year:" with the year goal, then one bold line per quarter, in
  data order. Each quarter line starts with its label ("Q1:", "Q2:" and so
  on) and holds the texts of all goals of that quarter, joined by a space.
- **P4** Given the rules of "How it works". When Strategy shows, then the
  sub-heading "How it works" has a list of the rules, in data order.
- **P5** Given a signed-in user who has no plan record yet. When Strategy
  shows, then the page shows "No Strategy data yet." and no theme, year plan
  or rules.
- **P6** Given a signed-in user and a plan record that the seed script wrote.
  When Strategy shows, then it shows that record, and the page has no control
  that changes it.
- **P7** Given a signed-in user on the Plan view Planning. When the view shows,
  then it shows the plan record (P33 to P38). It shows no placeholder.

## Program

Program says what (`concept/03-plan.md` › Program). It reads the Catalog
(`data/catalog/fitness-catalog.json`) for titles, set forms and suggested
doses. The data of Program is the field `program` of the plan record.

- **P15** Given the program. When Program shows, then the view has the heading
  "Program" and the sub-heading "Test values" with a table. The columns are
  Test value, Side quest and Unit. It has one row per test value, in data
  order. The test value shows its id as a label (hyphens as spaces, first
  letter capital). The side quest shows its title from the Catalog, or "–"
  when the test value has none. A ladder test shows the unit "Per step". An
  own measure shows its own unit, followed by " per leg" or " per hand" when
  it has a side ("kg per hand" with a side, "kg" without). `locked`
- **P16** Given the program. When Program shows, then the sub-heading "Side
  quests" has a table with the columns Side quest, Habits and Micro
  exercises. It has one row per side quest in use (habits or a set), in data
  order. Habits show one per line, by the title of their exercise. Micro
  exercises shows the title and the form of the set of the side quest, such
  as "Balance (ladder)" or "Grip (set)". An empty cell shows "–". A side quest that is not in use has no
  row. The table shows no day, no date and no dose.
- **P17** Given the warm-up routine. When Program shows, then it has a
  sub-heading with the title of the routine from the data, and a table with
  the columns Exercise and Dose. It has one row per item, in data order. The
  Exercise cell shows the title of the exercise. The Dose cell shows the dose
  that applies on the current date (P44). A planned dose shows in bold (a
  strong element), such as **10 reps**. Without a warm-up assignment of
  Planning it shows the suggested dose of that exercise from the Catalog in
  plain text, such as "20 reps", with no bold and no mark.
- **P44** Given warm-up assignments in Planning and the current date. When
  Program shows a warm-up item, then its Dose cell shows the dose of the latest
  change of that item on or before the current date, as dose text (P36), in
  bold (a strong element). A change after the current date does not apply. On one date the
  latest in data order applies. An item without a change on or before the
  current date shows its suggested dose in plain text (no strong element). A record without
  Planning data, or without the list `warmup_doses`, shows the suggested dose
  for every item. Example: a change of the item `item-a` on 2026-12-14 to 3 reps
  and one on 2027-01-04 to 5 reps. On 2026-12-20 the Dose cell shows "3 reps"; on 2027-01-04 it
  shows "5 reps", both in bold; on 2026-12-13 it shows the suggested dose in plain text.
  The Program data holds no dose; only the view reads Planning. `locked`
- **P18** Given a signed-in user who has no plan record, or a record without
  a program. When Program shows, then the page shows "No Program data yet."
  and no table.
- **P19** Given a signed-in user and a plan record that the seed script wrote.
  When Program shows, then it shows that record, and the page has no control
  that changes it.

## Schedule

Schedule says when (`concept/03-plan.md` › Schedule). It reads Program (the
side quests and their habits) and the Catalog (titles). The data of Schedule
is the field `schedule` of the plan record. Each table shows no dose.

- **P23** Given the weekly routine and the rhythms. When Schedule shows, then
  the view has the heading "Schedule" and the sub-heading "Weekly routine"
  with one table. The columns are Day, Activity, Week A and Week B. The table
  has one row per weekday, Monday to Sunday, with the short day (Mon to Sun).
  The Activity cell shows the activity kind: "Climbing", "Fitness" or "Test",
  or "No activity" for a weekday without activity. The Week A and Week B
  cells show the focus of the session on that weekday in that week, without
  the activity. A climbing focus shows with a capital letter; a fitness focus
  shows as it is. When the rhythm of the activity has week A only, one cell
  spans Week A and Week B and shows the focus. A weekday without a session in
  that week shows "–". When the routine marks a weekday with an activity type
  that has no rhythm, one cell across both week columns shows "–". For a
  weekday that the routine marks as test, or that has no activity, one empty
  cell spans Week A and Week B. The table shows no rope, no title, no
  addition, no intensity and no dose. `locked`
- **P25** Given the side quests of Program, the days of Schedule and the
  activations of Planning. When Schedule shows, then the sub-heading "Side
  quests" has a table with the columns Side quest, Habits and Micro exercise
  days. It has one row per side quest of Program, in Program order. The side
  quest shows its title from the Catalog. Habits shows one line per habit,
  "Daily: <habit>" with the title of its exercise, or "–". Micro exercise days
  shows the days of that side quest, then ": ", then the current step: the
  title of each micro exercise of that side quest that is active in Planning
  on the current date (started on or before it and not stopped), joined with
  ", " in data order. When none is active, or Planning is absent, it shows the
  title of the side quest set instead, such as "Tue, Thu: <step title>" or
  "Tue, Thu: <set title>". For a set, several started exercises show as
  "Tue, Thu: <exercise title>, <exercise title>". A side quest without days shows "–". The table shows no
  dose.
- **P26** Given a list of days. When Schedule shows it, then each run of 3 or
  more consecutive days shows as a range, such as "Tue–Fri". Other days show
  as a comma list, such as "Wed, Fri, Sun". Example: the days Tue, Wed, Thu and
  Fri show "Tue–Fri"; the days Wed, Fri and Sun show "Wed, Fri, Sun"; the days
  Wed and Sun show "Wed, Sun"; the day Fri shows "Fri". `locked`
- **P27** Given the cycle. When Schedule shows, then the sub-heading "Cycle test"
  has a table with four rows, label and value: "Every" and "<n> weeks";
  "Day" and the weekday of the cycle, with a capital letter; "Note" and
  "Replaces <exercise title>" (the title of the Catalog exercise that the cycle
  names); "Review" and the review text of the cycle. The table has no column
  heads. `locked`
- **P28** Given a signed-in user who has no plan record, or a record without
  a schedule. When Schedule shows, then the page shows "No Schedule data yet."
  and no table.
- **P29** Given a signed-in user and a plan record that the seed script wrote.
  When Schedule shows, then it shows that record, and the page has no control
  that changes it.

## Planning

Planning says when the work of the program starts, changes and stops
(`concept/03-plan.md` › Planning). It reads Program (the habits of the side
quests) and the Catalog (titles, units, sides). The data of Planning is the
field `planning` of the plan record. The check sets the current date with the
test hook `?today=YYYY-MM-DD`. Week letters follow the rhythm rule of
`concept/03-plan.md` › Schedule: week A is an odd ISO week, week B an even one.
The example data is the fixture `app/tests/fixtures/plan/fixture-plan.json` › `planning`. The checks of
P33 to P38, P51 to P55 and P57 also run on a fixture page without sign-in
(`app/tests/planning-view.check.mjs`).

- **P33** Given the activations, notes, tests and skips. When Planning shows, then
  the view has the heading "Planning", then one card per week that has at
  least one item, in the sections of P51. A week without an item has no card. An item
  belongs to the week of its date (of its "from" date for a note, a test or a
  skip). A card starts with the heading "Week of <Mon d Mon> (<A or B>)" and
  holds a table with the columns Day and Change. The table has one row per
  item of the week, in date order; the notes of the week are no rows (P50). On one date the activations come first,
  then the tests and skips together, each in data order. Example: the week of
  Mon 14 Dec (A) has the rows Mon | "Start Exercise A in Set B, 3 reps", Mon |
  "Test text A.", Tue | "Start Exercise G (habit)", Tue |
  "Start Exercise H (habit), 1 × 30 s" and Fri | "Start Exercise B in
  Set A, 3 reps". The week of Mon 18 Jan has no card. With the
  fixture and the current date 2026-12-20 the view has 7 cards, all in Current;
  the first, the week of Mon 7 Dec, has the group "Drills" only (P48). `locked`
- **P34** Given the current date. When Planning shows, then the card of the
  week of the current date has `aria-current="date"` and the tag "this week"
  in its heading. No other card has the tag. A current date in a week without
  a card marks no card. The card of the current week always stands in Current
  (P51). Example: with the current date 2026-12-20, the week of Mon 14 Dec.
- **P35** Given the items of a week. When Planning shows the rows, then the
  Day cell shows the weekday only (Mon to Sun). The Change cell shows, for an
  activation, "Start <exercise title>", "Stop <exercise title>" or
  "<exercise title>: <dose>" (a dose change), each with no final period (an
  action, not a sentence). A micro exercise adds " in <set
  title>" after the title; a habit adds " (habit)". A start with a dose adds
  ", <dose>"; a start without a dose adds nothing. A note shows its text with
  a final period, and ", until <day>." when it has an "until" date. The
  <day> is the weekday when it falls in the same week, else the weekday with
  the day number and the month. A test or a skip shows its text with a final
  period; a test with no text shows "Test", with no final period.
  A test and a skip have one date, so their Day cell is the weekday. The text of a note, a test, a skip or
  a drill entry is not doubled when it already ends in a period. Examples: Tue | "Start Exercise I (habit),
  1 × 60 s"; Mon | "Note text A, until Sun 3 Jan."; Fri | "Skip reason A." (a
  skip). Titles come from the Catalog. `locked`
- **P36** Given a dose. When Planning shows it, then it shows "<reps> reps"
  ("1 rep" for one), or "<reps> × <target> <unit>" with the unit short form
  s, reps or kg when the dose has a target. An edge adds ", <n> mm edge". A
  weight adds ", <n> kg" and, when the exercise has a side, " per hand" or
  " per leg". Examples: "3 reps"; "1 × 30 s"; "3 reps, 20 mm edge, 10 kg per
  hand". The dose never shows seconds that the climber logs.
- **P37** Given a signed-in user who has no plan record, or a record without
  Planning data. When Planning shows, then the page shows "No Planning data
  yet." and no card, and no heading "Current" or "History".
- **P38** Given a signed-in user and a plan record that the seed script wrote.
  When Planning shows, then it shows that record, and the page has no control
  that changes it. The fold line of History (P53) is a view control, not a
  change of the record.
- **P48** Given drill entries. When Planning shows a week with a drill entry,
  then the card holds, after the table, the group "Drills": one item line per
  item of the drill entries of the week, in data order, entry by entry, each as
  "<Training catalog title> (<id>)", then the text of the entries, once each,
  with a capital first letter and a final period. An entry with no items shows
  only its text. A week with only drill entries has a card with the group and no
  table. A week without a drill entry has no group.
  Example (current date 2026-12-20): the week of Mon 7 Dec shows "Skill A (TEST-001)", "Skill B
  (TEST-002)", then "Drills text A."; the week of Mon 14 Dec shows its
  table, then the two items of its two entries, "Drill A (TEST-101)" and
  "Drill B (TEST-102)". `locked`
- **P50** Given a week with one or more notes. When Planning shows the card of
  that week, then each note stays in the card of the week of its "from" date.
  The notes stand above the table, inside the card, in date order (data order
  on one date), and the table holds no note row. A note shows its text only,
  with no Day cell and no date of its own (the ", until <day>." of P35 is part
  of the text). One note is one line; several notes are a bullet list, one item
  per note. The note block is highlighted: the 4px left border in `--tr` of the
  note box (`style.md`, L14) and the fill `--tint`. The rows of the table have
  neither. A week with notes and no other row has the notes and no table.
  Example: in a week with a start on Mon, a note on Wed and a skip on Sat, the
  notes block shows the Wed note and the rows run Mon start, Sat skip.
  `locked`
- **P45** Given a warm-up assignment in Planning. When Planning shows the
  rows, then the change is a row in the week of its date, with the Day cell as
  for any item and the Change cell "<exercise title>: <dose> (warm-up)" with no final period, the
  title being the title of the exercise of the item. On one date the activations
  come first, then the warm-up assignments, then the tests and skips; the notes are no rows (P50).
  Example: Wed | "Warm-up A: 3 reps (warm-up)". `PROVISIONAL: the row ends
  with no period, as an action.`
- **P51** Given the week cards and the current date. When Planning shows, then
  the previous week is the Monday-to-Sunday week before the week of the current
  date. The section "Current" holds the week cards from the Monday of the
  previous week on, in date order, oldest first, the future weeks included. The
  section "History" holds the week cards before that Monday. "Current" and
  "History" are section headings (`style.md`, L17). Current has no fold. A
  section with no week card shows no heading. `PROVISIONAL: no empty line for
  an empty section.` Example: with the fixture and the current date 2027-01-04,
  Current holds the weeks of Mon 28 Dec, 4 Jan, 11 Jan and 25 Jan; History
  holds the weeks of Mon 21 Dec, 14 Dec and 7 Dec. With the current date
  2026-12-20 Current holds all 7 cards and History is not shown.
- **P52** Given History with week cards. When Planning shows, then History
  stands below Current, and its cards run from the newest week to the oldest.
  Example (current date 2027-01-04): Mon 21 Dec, Mon 14 Dec, Mon 7 Dec.
- **P53** Given History. When Planning shows, then History is a fold section
  (`style.md`, L13): the heading "History" with the fold button on its line at
  the right, a round outline of 44 px, chevron down when closed. History starts
  closed at each show of Planning, and its week cards are hidden. Nothing
  saves the state. The week cards of an open History stand on the page, below
  the heading, as cards (`style.md`, L1), not inside another card.
- **P54** Given History. When the user presses the heading line, or presses
  Space or Enter with the focus on it, then History opens and the chevron turns
  up; the same press closes it again. The control is no button that changes the
  record (P38).
- **P55** Given Planning that names an item id that the Catalog lacks: a Fitness
  exercise or set id in an activation or a habit, the exercise of a warm-up
  item, or a skill or drill id in a drill entry. When Planning shows, then it
  does not fail. The line or the drill item shows the raw id followed by the
  muted mark "(not in Catalog)" in the place of the title, and every other card
  and line shows as usual. Example: a start of the exercise id "exercise-zz"
  in the set "Set B" shows "Start exercise-zz (not in Catalog) in Set B, 3 reps"; a drill item "TEST-999"
  shows "TEST-999 (not in Catalog)". `PROVISIONAL: the wording of the mark.`
- **P56** Given an item id that the Catalog lacks, in Program, Schedule or the
  warm-up routines. When the domain makes the title of the exercise, the side
  quest set or the micro set, then it is the raw id followed by the mark "(not in
  Catalog)", as in P55. The label of a micro set that the Catalog lacks has no
  form in brackets: "<id> (not in Catalog)". A set that the Catalog holds keeps
  "<title> (<form>)". `PROVISIONAL: the wording of the mark.`
- **P57** Given a plan record whose Program, Schedule or warm-up routines name
  an item id that the Catalog lacks: the side quest of a test value, a side
  quest, a habit exercise, the set of a micro exercise, the exercise of a warm-up
  item, or the exercise that the cycle test replaces. When Program, Schedule or
  the helper Warm-up shows, then the view does not fail and shows no
  "undefined". Each such title shows as in P55: the raw id and the muted mark
  "(not in Catalog)", and every other row and view shows as usual. A micro set
  that the Catalog lacks shows no form (P56). A warm-up item whose exercise the
  Catalog lacks shows a planned dose (P44) in bold with no unit, and a dash when
  it has no planned dose. `PROVISIONAL: the wording of the mark.`

## Progress

The scenarios P58 to P64 hold the view Progress (`concept/03-plan.md`, Progress; backlog #127). The wiring check is in `app/tests/plan.check.mjs`
(P58); the fixture checks use the fixture `app/tests/fixtures/plan/` (P1).

- **P58** Given a signed-in climber with a plan record. When the hash is `#progress`, then the page opens Progress with the heading "Progress", the view link has
  `aria-current="page"`, and the page shows the sections "Fitness" and "Climbing", in this order, from the record. The cards and the stages follow the data and the
  Catalog. Given a climber with no plan record, or a record without Program. Then Progress shows the line "No Progress data yet." and no heading. The view reads no
  more than the other Plan views read. At 320 px the five view links fit the second row of the shell. `locked`
- **P60** Given the evaluations of `progression`. Then the stage of a skill is its latest evaluation on or before today. On one date the later evaluation in data order
  wins. An evaluation after today counts for nothing. The older evaluations stay in the data. `locked`
- **P61** Given a Program with side quests. Then Fitness has one card for each side quest that has a set of the form ladder, in the order of Program; a side quest with
  habits and no set, and a side quest with a set of the form set, have no card. The header reads "<set title> — <step name>". The bar has one segment for each step of the
  ladder, numbered from 1, and the segments up to the highest active step are filled in the accent colour. The active steps are those of Effort (AN34): the active
  micro exercises and the active habits that are a step of the ladder. The card has no information button and no status. Under the bar: with an active step before
  the last step, "Next: <title of the next step>"; on the last step, no line; with no active step, the header reads "<set title> — not started" with "not started" in the muted colour (the step name of an active card is in the accent colour; both reach 4.5 to 1), no segment is filled,
  and the line reads "Starts <day month>: <title of the step>" for the earliest later start in Planning of a step of the ladder, else "No start planned.". `locked`
  `PROVISIONAL: the lines "Next:", "Starts" and "No start planned."; a Program with no ladder shows no heading "Fitness".`
- **P62** Given skills with evaluations. Then Climbing has one card for each stage that holds a skill, in the order Learning, Refining, Validating, Familiar, Not a
  current priority. Under the heading of a stage stands its meaning, muted: "Not yet familiar, I am learning it.", "I can use it, I improve timing and
  consistency.", "I check how well and how naturally I use it.", "I know it and have used it.", "I leave it for later.". A card lists its skills in the order of
  the Training catalog. A skill shows its title, then muted its type and the date of its stage ("Feet · 13 Dec"; the year follows when it is not the current year),
  then its reason when there is one. A stage shows no bar and no number. `locked`
  `PROVISIONAL: the label and the meaning of the stage "Not a current priority".`
- **P63** Given the states of the record. Then a skill without an evaluation does not show. With no evaluation at all, or a record without `progression`, Climbing shows
  the line "No evaluation yet." and the view does not fail. A skill id that the Catalog lacks shows its raw id with the mark of P55, no type, and comes last. `locked`
  `PROVISIONAL: the line "No evaluation yet."; a skill without an evaluation stays out.`
- **P64** Given Progress at 320, 375 and 1280 px, in light and in dark. Then the page has no horizontal scroll. The Fitness cards stand in one column on a phone and in
  columns of at least 260 px on a wide window. The dark tokens hold. The text reaches 4.5 to 1 on its surface: the step name, the line under the bar, the numbers
  on the filled segments, the meaning, the type and date line, the title and the reason. `locked`

## Data

- **P8** Given `data/maintained/plan.json`. When the data check reads it, then the
  strategy has a theme, a year plan with a year, a year goal and at least one
  quarter, and at least one rule. The check fails when one is missing.
- **P9** Given the quarters, the goals and the rules. Then each has an id and
  a text, each quarter has a label and at least one goal, and the ids are
  unique within their list. The check fails when an id is missing or repeats.
- **P10** Given the data check finds an error. When `npm test`, `npm run
  build` or `npm run deploy` runs, then the run stops before the build.
- **P20** Given `data/maintained/plan.json`. When the data check reads it, then the
  program is required, and the check fails when it has no test value, no side
  quest or no warm-up routine, or when a routine has no title or no item. The
  check fails when an id is missing or repeats within its list, in the test
  values, the side quests, the habits of a side quest, the routines and the items of a routine.
- **P21** Given the program and the Catalog. When the data check reads them,
  then it fails when:
  - a side quest of the program, or of a test value, is not a side quest of the
    Catalog;
  - a habit names an exercise that does not exist;
  - a side quest names a set that does not exist, or a set that is not the set
    of its side quest;
  - a side quest of the program holds `micro_exercises` (Planning picks the
    micro exercises, not the program);
  - a warm-up item names an exercise that does not exist;
  - a side quest of the program repeats.
- **P22** Given the test values. When the data check reads them, then it fails
  when a test value has no kind, or a kind other than `ladder` or `own`. It
  fails when a ladder test has no side quest, or holds a unit, a per side or
  a with step field. It fails when an own measure holds no unit, holds a unit
  that is not reps, seconds or kg, holds a per side that is not leg or hand,
  or holds a with step field. The check fails when the program holds
  `rep_schemes`.
- **P30** Given `data/maintained/plan.json`. When the data check reads it, then the
  schedule is required. The check fails when a weekday of the weekly routine
  is missing or has a kind other than climbing, fitness or test (no activity
  is `null`). It fails when there is no rhythm, when a rhythm has an activity
  type other than climbing or fitness, or repeats an activity type, when it
  has no `from` date, no week or a repeated week id, or when a session is on a
  weekday that the weekly routine does not mark with the activity type of the
  rhythm. It fails when a climbing session has a focus other than endurance,
  technique, projecting or strength, when a fitness session has no focus or
  holds a title, and when a session holds an addition, an intensity or a dose.
- **P31** Given the schedule and Program. When the data check reads them, then
  it fails when a side quest entry of the schedule is not a side quest of
  Program, when it repeats, when its days are not weekdays or repeat. It fails
  when the cycle has an interval that is not a whole number of weeks above
  zero, a day that is not a weekday or that the weekly routine does not mark
  as test, an exercise that is not in the Catalog, or no review. It fails when
  the schedule holds a rope, a title or a dose in the weekly routine. The
  record still passes the rules of Strategy and Program (P8, P9, P20 to P22).
- **P14** Given `data/maintained/plan.json` and the email of an account that signed
  in once. When the seed script runs with that email, then it writes the record
  (with its field `planning`) under the uid of that account in `plans`, and no other record. It exits 1
  and writes nothing when the data check fails, when the email has no account,
  or when the email is missing.
- **P39** Given `data/maintained/plan.json`, the program and the Catalog. When the
  data check reads them, then `planning` is required, and `activations` and `entries` are lists (an empty list passes). The check fails when
  either is missing or is not a list, and when an
  activation or a note, a test or a skip has no id, or an id repeats within `planning`.
  It fails when an activation has a change other than start, dose or stop,
  when its date is not a date (`YYYY-MM-DD`), when it names both a habit and an
  exercise or neither, when its side quest is not a side quest of the program,
  when its habit is not a habit of that side quest, when its exercise is not a
  step of the ladder or an exercise of the set of that side quest (a set lets
  Planning start any of its exercises, with no order), or when the program gives that side quest
  no set. It fails when a start names an item that is active on its date, and
  when a dose change or a stop names an item that is not active on its date. A
  dose change without a dose fails, and so does a stop with a dose. An item is
  active from its start up to the day before its stop, so a start on the date
  of a stop passes. The check fails when `planning` holds `week_picks`.
- **P40** Given the dose of an activation. When the data check reads it, then
  it fails when the dose is not an object, when it names an exercise without a
  unit, when `reps` is not a positive whole number, or when `target`, `edge_mm`
  or `kg` is not a positive number. It fails when an exercise with several
  units has a `target`. It fails when `edge_mm` is set and the exercise has no
  unit mm-edge, when `kg` is set and it has no unit kg, and when the dose holds
  another key, such as `seconds` (the climber logs seconds; Planning never plans
  them). `reps` defaults to 1 when absent. Example: `{ "reps": 3 }` passes for an
  exercise with a unit, and so does `{ "reps": 3, "edge_mm": 20, "kg": 10 }` for
  an exercise with the units mm-edge and kg. `locked`
- **P47** Given the drill entries of `planning.entries` and the Training catalog.
  When the data check reads them, then it fails when `week` is missing, is not
  a date or is not a Monday, when `items` is present and is not a list, when an
  item has no id, when an item id is not a skill or a drill of the Training
  catalog, when an item holds a field other than `id` (such as `title`), when
  `text` is set and is empty, when the entry has no items and no text, and when
  an entry holds a field other than `id`, `kind`, `week`, `items` and `text`
  (such as `date`). An empty or absent `items` list passes when `text` is set.
  The ids are unique with the other entries. The check fails when one week
  holds the same item id more than once, across all the drill entries of the
  week. `PROVISIONAL: the date field is removed; the week alone places the
  entry.`
- **P46** Given the list `warmup_doses` of `planning`. When the data check
  reads it, then it is optional; when present it must be a list (an empty list
  passes). It fails when an entry has no date or a date that is not a date
  (`YYYY-MM-DD`), when its item is not the id of a warm-up item of a warm-up
  routine of the program, or when it has no dose. The dose follows P40 for the
  exercise of the item, except that a warm-up exercise has no unit and still
  takes a dose (`{ "reps": 3 }` passes). An absent list passes.
- **P41** Given the notes. When the data check reads the entries, then it
  fails when a kind is not note, test, skip or drills (the kind `event` is no
  kind), when an entry has no date in `from` (a `drills` entry follows P47),
  when `from` is not a date, when the `until` of a note is not a date or is
  before `from`, or when the text of a note is empty.
- **P42** Given `data/maintained/plan.json`. When the data check reads it, then
  `planning` holds the lists `activations` and `entries`, may hold
  `warmup_doses`, and holds no week picks. No entry has the kind `event`, and a
  drill entry holds no field `date`. The fixture plan
  holds every kind of entry: start, note, test, skip and drills. Schedule keeps
  the cycle (the interval and the weekday). `locked`
- **P43** Given a test or a skip in Planning. When the data check reads it, then
  a test is one date in `from` and has no `until`; a skip is one date in `from`
  with no `until`, and its `text` is the reason and must not be empty. The
  text of a test is optional; when present it must not be empty. The date of a
  test or a skip need not be the weekday `test_day` of the cycle of Schedule.
  The data check computes no test date from the cycle. `PROVISIONAL: the text of
  a test is optional; the date of a test or a skip need not be the cycle weekday.`

- **P59** Given the field `progression` of `data/maintained/plan.json`. When the data check reads it, then `progression` and its list `evaluations` are required. An
  evaluation has an id that is unique within the list, a date that is a real date, a skill that is a skill (not a drill) of the Training catalog, a stage that is
  `learning`, `refining`, `validating`, `familiar` or `not-a-priority`, and optionally a reason that is not empty. No other field is allowed. Each rule fails on its
  mutation of the fixture; the real data passes. `locked`
- **P49** Given the specs and scenarios of the Plan area (`concept/03-plan.md`
  and `scenarios/plan.md`). Then none names an item of `data/maintained/plan.json`
  or of the catalogs that the plan uses: a rule id or text, a goal id or text,
  the id of a test value, a side quest, a habit or a warm-up item, a focus label
  of the fitness rhythm, the review text of the cycle, the id or text of an
  activation or an entry, the id or title of an exercise, a skill, a drill or a
  side quest set. A scenario that needs such an item names an item of the
  fixture `app/tests/fixtures/plan/`. The check reads the names from the data at
  run time, with the rule of C36 for what counts as a name. A focus label of the
  fitness rhythm counts at any length, because it is free text. The title of a
  warm-up routine does not count: it is the common term "Warm-up routine".
  `locked`

## Access

- **P11** Given two signed-in accounts, each with a plan record. When one
  account reads its own record, then the read succeeds. When it reads the
  record of the other account, then the security rules refuse the read.
- **P12** Given a signed-out visitor. When the visitor reads a plan record,
  then the security rules refuse the read.
- **P13** Given a signed-in climber. When the climber writes a plan record
  from the app, then the security rules refuse the write. Only the seed script
  writes.

## Retired

The check of P32 pinned the exact text of two Strategy rules of the real data, which P1 forbids. The combined Weekly routine table of P23 replaces the Rhythm tables of P24. No id is used again.

- **P24**. `retired`
- **P32**. `retired`
