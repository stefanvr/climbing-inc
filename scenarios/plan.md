# Scenarios: plan

The Plan group shows the views of `concept/03-plan.md`, read-only. So far
Strategy and Program have moved in. The data of a climber is one record in Cloud Firestore,
from `data/plan/plan.json`. Plan is private: signed out, it shows the sign-in
screen (`app-shell.md`, A25). The scenarios are numbered P1 and up. The shell
rules V5 (no horizontal scroll at 375 px) and V6 (the dark tokens when the
system asks for dark) hold for Strategy and Program. The checks use the Firestore emulator.
The checks are `app/tests/plan.check.mjs` (views),
`app/tests/plan-data.check.mjs` (P8 to P10, P20 to P22), `app/tests/plan-rules.check.mjs`
(P11 to P13) and `app/tests/seed-plan.check.mjs` (P14).

## Shell

- **P1** Given the Plan group. When the page shows it, then the second row
  shows Strategy, Schedule, Program and Planning. Strategy is the first view
  of the group. The current view link has `aria-current="page"`. The hash
  `#plan` opens Strategy.

## Strategy

- **P2** Given the strategy. When Strategy shows, then the view has the
  heading "Strategy", the sub-heading "Theme" with the theme text, then the
  sub-heading "Year plan (<year>)" with the year from the data.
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
- **P7** Given a signed-in user on the Plan views Schedule and Planning. When the view shows, then it shows the placeholder
  "<View> comes in a later version." (`app-shell.md`, A10). (Program has its
  view: P15 to P18.)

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
  it has a side ("kg per hand" for grip strength, "kg" for weight).
- **P16** Given the program. When Program shows, then the sub-heading "Side
  quests in use" has a table with the columns Side quest, Habits, Micro
  exercises, Set and Test values. It has one row per side quest in use
  (habits, a set or micro exercises), in data order. Habits and micro
  exercises show one per line, by the title of their exercise. Set shows the
  title and the form of the set, such as "Balance (ladder)". Test values show
  the labels of the test values of that side quest, joined by ", ". An empty
  cell shows "–". A side quest that is not in use has no row. The table shows
  no day, no date and no dose.
- **P17** Given the warm-up routine. When Program shows, then it has a
  sub-heading with the title of the routine from the data, and a table with
  the columns Exercise and Dose. It has one row per item, in data order. The
  Exercise cell shows the title of the exercise. The Dose cell shows the
  suggested dose of that exercise from the Catalog.
- **P18** Given a signed-in user who has no plan record, or a record without
  a program. When Program shows, then the page shows "No Program data yet."
  and no table.
- **P19** Given a signed-in user and a plan record that the seed script wrote.
  When Program shows, then it shows that record, and the page has no control
  that changes it.

## Data

- **P8** Given `data/plan/plan.json`. When the data check reads it, then the
  strategy has a theme, a year plan with a year, a year goal and at least one
  quarter, and at least one rule. The check fails when one is missing.
- **P9** Given the quarters, the goals and the rules. Then each has an id and
  a text, each quarter has a label and at least one goal, and the ids are
  unique within their list. The check fails when an id is missing or repeats.
- **P10** Given the data check finds an error. When `npm test`, `npm run
  build` or `npm run deploy` runs, then the run stops before the build.
- **P20** Given `data/plan/plan.json`. When the data check reads it, then the
  program is required, and the check fails when it has no test value, no side
  quest or no warm-up routine, or when a routine has no title or no item. The
  check fails when an id is missing or repeats within its list, in the test
  values, the side quests, the habits of a side quest, the micro exercises of a
  side quest, the routines and the items of a routine.
- **P21** Given the program and the Catalog. When the data check reads them,
  then it fails when:
  - a side quest of the program, or of a test value, is not a side quest of the
    Catalog;
  - a habit names an exercise that does not exist;
  - a side quest names a set that does not exist, or a set that is not the set
    of its side quest;
  - a micro exercise is not a step of the set of its side quest, or a side
    quest has micro exercises and no set;
  - a warm-up item names an exercise that does not exist;
  - a side quest of the program repeats.
- **P22** Given the test values. When the data check reads them, then it fails
  when a test value has no kind, or a kind other than `ladder` or `own`. It
  fails when a ladder test has no side quest, or holds a unit, a per side or
  a with step field. It fails when an own measure holds no unit, holds a unit
  that is not reps, seconds or kg, holds a per side that is not leg or hand,
  or holds a with step field. The check fails when the program holds
  `rep_schemes`.
- **P14** Given `data/plan/plan.json` and the email of an account that signed
  in once. When the seed script runs with that email, then it writes the record
  under the uid of that account in `plans`, and no other record. It exits 1
  and writes nothing when the data check fails, when the email has no account,
  or when the email is missing.

## Access

- **P11** Given two signed-in accounts, each with a plan record. When one
  account reads its own record, then the read succeeds. When it reads the
  record of the other account, then the security rules refuse the read.
- **P12** Given a signed-out visitor. When the visitor reads a plan record,
  then the security rules refuse the read.
- **P13** Given a signed-in climber. When the climber writes a plan record
  from the app, then the security rules refuse the write. Only the seed script
  writes.
