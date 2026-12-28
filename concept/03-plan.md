# Plan

The plan says how the climber trains. The app shows the plan read-only. This
file holds the parts that the app has moved in so far: the data of the plan,
Strategy, Program, Schedule, Planning and Progress.

Progress shows the Fitness progression and the Climbing progression. An
Evaluation sets both (`glossary.md`).

## Data

- The plan of one climber is one record in Cloud Firestore (project
  `climbing-inc`). The key of the record is the account of the signed-in
  climber. The record is separate from the Basecamp record.
- Only the signed-in climber reads their own record. Later the coach reads it
  too. The security rules enforce this.
- The source of the record is `data/maintained/plan.json`. A local seed script
  writes the record once from this file.
- Each part of the plan is one field of the record. Strategy is the field
  `strategy`, Schedule is the field `schedule`, Program is the field
  `program`, Planning is the field `planning` and Progress is the field
  `progression`.

## Strategy

Strategy only describes and guides. No other tab reads a value from it. It has
no review field.

- Theme: the philosophy of the plan, as text.
- Year plan: the year, the year goal and a goal per quarter.
  - A quarter has an id, a label (`YYYY-Qn`) and a list of goals.
  - A goal has an id and a text.
- How it works: a list of the rules that the plan follows. Each rule has an id
  and a text.
- The data keeps the order of the quarters, the goals and the rules.

## Program

Program says what: it picks the side quests in use, their habits and their
set, and it holds the test values and the warm-up routine. Schedule
says when. Planning says how: it picks the exercise of a set (a step of a
ladder), with start, stop and dose. Planning may start any exercise of a set. Dependencies go one way: Program never reads Schedule, Planning or
Track. One exception: the Program view reads the warm-up assignments of Planning
(see the warm-up routine below). Program may read the Catalog
(`data/catalog/fitness-catalog.json`).

- Program is the field `program` of the plan record. It is read-only in the
  app, like the rest of the plan. The security rules stay as they are.
- A side quest is in use when it has habits or a set. The view shows only
  side quests in use.
- A side quest in use names its habits and its set.
  - A habit has an id and names its exercise.
  - The set is a side quest set of the Catalog, the set of that side quest.
    It is the ladder or the set that Planning picks micro exercises from.
    The view shows its title and its form, such as "Balance (ladder)" or
    "Grip (set)".
  - A habit of a side quest with a ladder counts as a step of that ladder
    when its exercise is a step of it: the climber does that step every day.
    The view Effort shows it as an active step, next to the active micro
    exercises. A habit whose exercise is not on the ladder counts for nothing.
    A set (form "set") has no habit step.
- Program does not pick micro exercises. Planning does. The data of a
  side quest holds no `micro_exercises`.
- A test value has an id and a kind: `ladder` or `own`.
  - A ladder test names its side quest. It measures the climber's step on
    that ladder at test time. The unit and the side come from the exercise of
    that step in the Catalog, at Measure (later). So it holds no unit and no
    side.
  - An own measure holds its own unit (reps, seconds or kg) and, when needed,
    its own side: `per_side`, a leg or a hand. It may name a side quest that
    it shows progress for. The set of that side quest is not used for the
    measure.
- The warm-up routine has a title and a list of items. Each item names an
  exercise of the Catalog. Program data holds no warm-up dose.
- The Program view shows, for each warm-up item, the dose that applies on the
  current date: the latest warm-up assignment of Planning on or before that
  date (see Warm-up assignment in Planning). Without such a change it shows the
  suggested dose of the exercise from the Catalog, in plain text, such as
  "20 reps". A planned dose shows in bold; the bold marks a planned dose.
  This is the only read of Planning by Program, and
  only by the view. The data stays one-way: Planning reads Program, and the
  Program record holds nothing of Planning.
- Program holds no dose for a habit, and no `rep_schemes`. Doses come with
  Planning.
- The data keeps the order of the test values, the side quests, the habits
  and the warm-up items.

## Schedule

Schedule says when. It shows three parts, read-only: the weekly routine with
its rhythms, the side quest days and the cycle. Dependencies go one way:
Schedule may read Program and the Catalog (`data/catalog/fitness-catalog.json`).
Program never reads Schedule. The data of Schedule never reads Planning; the view of
Schedule reads the active micro exercises of Planning for the current date, as the
Program view reads the warm-up dose.

- Schedule is the field `schedule` of the plan record. It is read-only in the
  app, like the rest of the plan. The security rules stay as they are.
- Weekly routine: each weekday, Monday to Sunday, has no activity or one
  activity kind: climbing, fitness or test. Test is the periodic test of the cycle. The routine
  holds the kind only: no rope, no title and no dose. The view shows "No
  activity" for a weekday without activity.
- Rhythm: one rhythm for each activity type, climbing and fitness. A rhythm
  has the activity type, the date it starts (`from`) and its weeks.
  - A week has a label (A or B) and sessions on weekdays. A session is on a
    weekday that the weekly routine marks with the activity type of the
    rhythm.
  - The climbing rhythm has two weeks, A and B. Week A is an odd ISO week and
    week B is an even ISO week. Each session holds the focus only:
    endurance, technique, projecting or strength.
  - The fitness rhythm has week A only. Each session holds a focus, a free
    text that is not empty and that the view shows as it is, and no dose.
  - A rhythm with only week A runs every week.
  - A rhythm holds no additions, no intensity and no dose.
- The view shows the rhythms inside the weekly routine table: the columns Day,
  Activity, Week A and Week B. Activity shows the kind. The week columns show
  the focus only. A rhythm with week A only fills both week columns.
- Side quest days: for each side quest of Program, the weekdays of its micro
  exercises. A side quest of Program without days has no entry. The view shows
  every side quest of Program: its habits from Program, each as "Daily: <habit>",
  and its days followed by ": " and the current step. The current step is the
  micro exercise of that side quest that is active in Planning on the current
  date, by its Catalog title, joined with ", " in data order when several are
  active (the started exercises of a set, or the current step of a ladder).
  When none is active it is the title of the side quest set. Schedule
  holds no dose and no step.
- Cycle: the interval in weeks, the weekday, the exercise that the test
  replaces, and the review. The weekday is a weekday that the weekly routine
  marks as test. The exercise is an exercise of the Catalog.
- Schedule owns the when. A Strategy rule that names a time stays text; the
  data of Schedule does not repeat it. The cycle holds the interval and the day.
  The rhythm holds the sessions of its activity type only.
- The data keeps the order of the weeks, the sessions and the side quests.
  The view shows the weeks in data order and the days in weekday order.

## Planning

Planning says how the program is carried out, with the dated starts, dose
changes and stops and their doses. It shows the dated items of the plan as a
timeline, read-only. Dependencies go one way:
Planning may read Program, Schedule, the Catalog
(`data/catalog/fitness-catalog.json`) and the Training catalog
(`data/catalog/training-catalog.json`). Program and Schedule never read Planning (the one exception: the views, see Schedule above).

- Planning is the field `planning` of the plan record, with the lists
  `activations`, `entries` and `warmup_doses`. It is read-only in the app, like the rest of
  the plan. The security rules stay as they are.
- Planning picks the micro exercises: an activation names a step of the set of
  its side quest. Program picks the habits; an activation names a habit of
  the program.
- The activations of a habit or a micro exercise form its side quest assignment.

### Activation

- An activation is a start, a dose change or a stop of one habit or one micro
  exercise, on a date. It has an id, a date, the change, the side quest, the
  habit or the exercise, and for a start or a dose change an optional dose.
- A start turns the item on, from its date. A start can give a dose.
- A dose change gives an active item a new dose, from its date. A dose change
  has a dose.
- A stop turns it off, from its date. The stop date itself is off. A stop has
  no dose.
- An item is active from its start up to the day before its stop. Without a
  stop, it stays active. After a stop, a new start turns it on again. A start
  names an item that is not active on its date. A dose change and a stop name
  an item that is active on their date. On one date the activations apply in
  data order.
- An item without a start is never active.
- A micro exercise activation names an exercise of the set of its side quest:
  a step of a ladder or an exercise of a set. A side quest can have more than one active micro exercise.
- A habit activation names a habit of its side quest in Program.

### Warm-up assignment

- Planning holds the actual dose of a warm-up item. The Catalog's suggested
  dose shows only when Planning sets no dose.
- A warm-up assignment is dated, like a dose change of an activation. It is
  an entry of the list `warmup_doses` with a `date`, an `item` and a `dose`.
  `PROVISIONAL: the list name warmup_doses and the field names are defaults of
  the director.`
- `item` is the id of a warm-up item of a warm-up routine of Program. `dose`
  has the shape of the dose of an activation (see Dose); its exercise is the
  exercise of the item. A warm-up exercise has no unit in the Catalog, so the
  rule that an exercise without a unit has no dose does not apply to a warm-up
  dose. The dose text of "reps" holds, and a target shows without a unit.
- A warm-up assignment gives the item a new dose from its date. On one date
  the changes apply in data order. The dose of an item on a date is the dose
  of its latest change on or before that date.
- The list may be absent or empty. An absent list passes the data check.

### Dose

- A dose belongs to one activation of one exercise, or to one warm-up assignment.
  It names an exercise with a unit. An exercise without a unit has no dose. A dose has:
  - `reps`: how many values the log holds for the exercise, each with its
    own value. A positive whole number; default 1.
  - `target`: an optional amount per rep in the unit of the exercise: reps,
    seconds or kg. Only an exercise with one unit has a target.
  - `edge_mm` and `kg`: an optional edge in millimetres and an optional
    weight in kilograms. Only an exercise with several units has them, each
    only when that unit is in its unit list.
- Planning plans no seconds for an exercise with several units. The climber
  logs the seconds only.
- When the plan holds an edge or a weight, the log pre-fills it when Track
  moves in. The climber can change it.
- Planning shows a dose as text: "3 reps", "1 × 30 s". An edge and a weight
  follow: "3 reps, 20 mm edge, 10 kg per hand". The words "per hand" or "per
  leg" come from the side of the exercise.
- An exercise per side gets the same dose for each side.

### Notes, tests and skips

- The list `entries` holds planning notes, tests, skips and drill entries (see
  Drill entries). A note, a test or a skip has an id, a kind (`note`, `test` or
  `skip`) and a "from" date. "Until" is not before "from".
- A planning note explains a deviation from the plan. It has a text and an optional "until" date. It does not
  change the schedule.
- A test is a test date: one date in "from", no "until". Its text is optional.
  `PROVISIONAL: the text of a test is optional.`
- A skip is a skipped test: one date in "from", no "until". Its text is the
  reason and must not be empty.
- The date of a test or a skip need not be the weekday of the cycle, and no
  test date is computed from the cycle. `PROVISIONAL: the date need not be the
  cycle weekday.` Schedule keeps the rule of the cycle. A test or a skip does not change the schedule.

### Drill entries

- A drill entry plans the skills and drills of a week. It is an entry of the
  list `entries` with an id, the kind `drills`, a required `week`, optional
  `items` and an optional `text`. `PROVISIONAL: this data shape is a default of
  the director.`
- `week` is the Monday of its week. The week alone places the entry. The data
  has no field `date`. `PROVISIONAL: the date field is removed; the week alone
  places the entry.`
- `items` is a list of items, each with the `id` of a skill or a drill of the
  Training catalog, and nothing else. The list may be empty or absent. Titles
  come from the Training catalog. An id that the Training catalog lacks is
  invalid, like an unknown exercise in an activation.
- `text` is a short remark. An entry with no
  items needs a text, because an entry with neither says nothing.
- A drill is added once: in one week, an item id appears at most once across
  all the drill entries of the week.
- A skill or a drill that is not in the Training catalog yet gets no entry. It
  moves in when its skill reaches the Training catalog. The weekly "Up next" part
  stays deferred.

### View

- Planning shows a timeline: one card per week that has an item. A week
  without an item has no card. The cards stand in two sections. "Current" holds
  the cards from the Monday of the previous week on, in date order (oldest
  first), the future weeks included. "History" holds the older cards, newest
  first; it stands below Current and starts closed (a fold section: the heading
  line opens and closes it; nothing saves the state). A section with no card
  shows no heading. The previous week is the Monday-to-Sunday week before the
  week of the current date.
- An item belongs to the week of its date: the date of an activation or of a
  warm-up assignment, the "from" date of a note, a test or a skip. A drill entry
  belongs to its `week`. The week starts on Monday.
- The heading of a card is "Week of <Mon d Mon> (<A or B>)". Week A is an odd
  ISO week and week B is an even ISO week.
- A card holds a table with the columns Day and Change. It has one row per
  item, except the notes. The notes stand above the table, inside the card, with
  no date: one note is a line, several notes are a bullet list, in date order;
  the block is highlighted. The rows follow in date order. On one date the activations come first, then the warm-up
  dose changes, then the tests and skips, each in data order.
  `locked`
- A row shows the weekday of its date, not the day number or the month, because
  the heading gives the week. A date in another week keeps its day number and month.
- An activation shows as the change: "Start <title>", "Stop <title>" or
  "<title>: <dose>" for a dose change. A micro exercise adds " in <set title>"
  and a habit adds " (habit)". A start with a dose adds ", <dose>". A note shows
  its text, and ", until <day>" when it has an "until" date. A test or a skip shows its
  text; a test with no text shows "Test". Titles come from the Catalog.
- An item that the Catalog lacks keeps its line: the raw id stands in the place of the title,
  followed by the muted mark "(not in Catalog)", and the rest of Planning shows as usual. The
  domain makes this title, not the view (P55). `PROVISIONAL: the wording of the mark.`
- Program, Schedule and the warm-up routines (also in the helper Warm-up) follow the same rule for an
  item id that the Catalog lacks: the side quest title, the habit and warm-up exercise titles, the micro
  set and the exercise of the cycle test. A micro set that the Catalog lacks shows no form in brackets. A
  warm-up item whose exercise the Catalog lacks shows its planned dose in bold with no unit, else a dash
  (P56, P57). `PROVISIONAL: the wording of the mark.`
- A row for an activation is an action, not a sentence: "Start …", "Stop …" and
  a dose change end with no period. The text of a note, a test, a skip and a drill
  entry ends with a period.
- A warm-up assignment is an action too. It shows as "<exercise title>: <dose>
  (warm-up)" with no final period. The title is the title of the exercise of the
  item. `PROVISIONAL: the warm-up row ends with no period, as an action.`
- After the table, a card shows the group "Drills" when its week has a drill
  entry. The group lists the items of the drill entries of the week, in data
  order, entry by entry, each as "<Training catalog title> (<id>)", then the
  text of the entries, once each. An entry with no items shows only its text. A
  text starts with a capital letter and ends with a period. A week that has only
  drill entries gets a card with the group and no table.
- The card of the week of the current date carries a small "this week" tag
  and `aria-current="date"`.
- Without Planning data the view shows "No Planning data yet."
- The data keeps the order of the activations and the entries. The view
  sorts the rows by date.

## Progress

Progress shows where the climber stands: the Fitness progression and the
Climbing progression. It is read-only. It reads the plan record (Program,
Planning and `progression`), the Fitness Catalog and the Training catalog.
It adds no read and no security rule. `locked`
(user decision 2026-12-28, backlog #127)

- Progress is the fifth view of Plan, after Planning. Its hash is `#progress`.
  `PROVISIONAL: the lines "Next:", "Starts", "No start planned." and "No evaluation yet.", the label and the meaning of the stage "Not a current priority", the rule that a skill without an evaluation stays out, and no heading "Fitness" for a Program without a ladder.`

### Data

- `progression` is a field of the plan record. It holds the list
  `evaluations`. Both are required in the data. The app does not fail on a
  record without `progression`: it shows no evaluation.
- An evaluation has an id, a date, a skill and a stage, and optionally a
  reason.
  - The skill is a skill of the Training catalog, not a drill.
  - The stage is `learning`, `refining`, `validating`, `familiar` or
    `not-a-priority`.
  - The reason is one line in the climber's own words. It is not empty when
    present.
- The stage of a skill is its latest evaluation on or before today. On one
  date the later evaluation in data order wins. The older evaluations stay in
  the data.
- An Evaluation (`glossary.md`) adds evaluations. The app never writes them.

### Fitness

- Fitness has one card for each side quest of Program that has a set of the
  form ladder, in the order of Program. The card has the look of the health
  card of Effort, with the filled segments in the accent colour and no
  status colour. It has no information button.
- The header reads "<set title> — <step name>". The step name and the filled
  segments come from the active steps of the side quest today (see Program,
  and `06-analyse.md`, Effort): a habit on the ladder counts as the step.
  With no active step the header reads "<set title> — not started", "not started" in the muted colour, and no
  segment is filled.
- Under the bar stands one line. With an active step it reads "Next: <title
  of the step after the last active step>"; on the last step there is no
  line. With no active step and a later start in Planning it reads "Starts
  <day month>: <title of the step>", for the earliest later start of a step
  of the ladder. With no active step and no later start it reads "No start
  planned.".

### Climbing

- Climbing has one card for each stage that holds a skill, in the order
  Learning, Refining, Validating, Familiar, Not a current priority. A stage
  without a skill does not show.
- Under the heading of a stage stands its meaning, muted:
  - Learning: "Not yet familiar, I am learning it."
  - Refining: "I can use it, I improve timing and consistency."
  - Validating: "I check how well and how naturally I use it."
  - Familiar: "I know it and have used it."
  - Not a current priority: "I leave it for later."
- A card lists its skills in the order of the Training catalog. A skill shows
  its title, then muted its type and the date of its stage, such as
  "Feet · 13 Dec". The year follows the date when it is not the current year.
  The reason follows, when there is one. The stages are labels, not grades:
  there is no bar and no number.
- A skill without an evaluation does not show. With no evaluation at all,
  Climbing shows the line "No evaluation yet.". A skill id that the Catalog
  lacks shows its raw id and the mark of Planning (`scenarios/plan.md`, P55).
- With no plan record, or a record without Program, Progress shows the line
  "No Progress data yet.", as the other Plan views do.
