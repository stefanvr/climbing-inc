# Helpers

A helper is a tool that opens in a dialog over the page, from a button in a bottom dock. Session and
Training show the dock of helpers. It holds three helpers: Warm-up, Available routes and Cheat sheet. Today and
Measure show the Stopwatch dock instead (`index.md`, Stopwatch). The Track view Menu does not exist:
the helpers took its place. `locked`

## Dock

- The dock of helpers is the element `.dock`, a bar fixed at the bottom of the page, the same element
  as the Stopwatch dock. So the update bar stands above it (`scenarios/app-shell.md`, A35). `locked`
- It shows on Session and on Training, on every date, and in each state of the view: also with the
  line "No Plan data yet.", and on a later date with no form. It shows on no other view. The
  Stopwatch dock and the dock of helpers never show together.
- It holds the buttons "Warm-up", "Available routes" and "Cheat sheet", in this order. `PROVISIONAL: the button labels and their order are defaults of the
  director, from the words of the climber.`
- Three buttons fit at 320 px, 375 px and 1280 px: each is at least 40 px high, no text is cut off, and
  the page has no sideways scroll. At a narrow width a label wraps to two lines and all buttons take the
  height of the highest. The update bar and the page keep their room above the dock.
- A button opens a modal dialog with the label of the button as its heading. The page behind the
  dialog is inert. The dialog has the button "Close". Close, and Esc in the same way, close the
  dialog. `PROVISIONAL: the dialog titles and the button Close are defaults of the director, as in
  the Stopwatch.`
- A dialog is built each time it opens. It shows the Track date of the page.
- Leaving Session and Training (a hash change to another view) drops an open dialog.
- A helper writes nothing to the database. The one exception is the import of Available routes.
- The hash `#menu` names no view: the app treats it as an unknown hash, which opens Today. `PROVISIONAL: no alias for
  #menu.`

## Warm-up

Warm-up answers one question: what is in my warm-up today?

- The dialog shows every warm-up routine of Plan › Program, in the order of Program. Each routine
  has its title as a heading and a table of its items with the columns Exercise and Dose, as
  Program shows them (`03-plan.md`, Program view). The dose of an item is the dose that applies on
  the Track date: the latest warm-up assignment of Planning on or before that date, in bold; without
  one, the suggested dose of the exercise in the Catalog. Program uses the same rule for the
  current date. The code of Program and of Warm-up is one.
- A climber with no plan record, or a record without a Program, sees "No Program data yet." While
  the plan record loads, the dialog shows "Loading…". After a failed read it shows "The plan did not
  load. Try again later." `PROVISIONAL: the line for a missing Program is the line of Program; the
  wording of the failed read.`

## Available routes

Available routes answers one question: what can the climber do in this session? It is the
helper that holds the gym routes of the former Menu view. The dialog holds the section below,
with no heading of its own: the heading of the dialog is "Available routes". The section has no
chevron and no open or closed state. Nothing saves a state.

- Each time the dialog opens, the app reads the logs of the climber again (G31). Until the lists
  and the logs have loaded, the dialog shows "Loading…". `PROVISIONAL: the wording of the loading
  line.`
- The climber's own data holds the gym route lists. The climber imports them; the app never writes
  the other records.
- The dialog starts with the chip "Not sent only" pressed and with the wall that the climber chose
  last. The app keeps the wall chosen last on the device of the climber only (the browser storage
  of the device, no database): a tap on a wall chip keeps its wall, a tap on the pressed chip keeps
  "no wall". With no choice yet, no wall chip is pressed and all walls show. A kept wall that the
  shown gym routes of the kind lack does not apply: all walls show. `PROVISIONAL: a release of a
  wall chip counts as a choice of all walls; one device-wide wall for all gyms; a switch of the kind
  or of the gym keeps nothing.`

## Cheat sheet

Cheat sheet answers one question: what can I write in a route comment? `locked`

- The dialog has the heading "Cheat sheet" and the button "Close", as the other helpers. `locked`
- It starts with the line: Start the comment of a route with **Warmup:** or **Ex:** and then the words,
  such as "Ex: <word>, <word>". The two words are the first word of each of the first two rows of the
  tables below, so the line never names a word that the mapping lacks. With one row it names one word;
  without a row it names none. `locked`
- Then one heading and one table for each skill type, in the order of the chips of Training (Move, Body,
  Feet, Tactics). The columns are "Write" and "Drill". A row is one drill: its words, joined with ", ",
  and its title in the Training catalog. The type of a drill is the type of the first skill that holds
  it. Rows follow the skills (level, then data order) and the drills of a skill. A type without a word
  shows no heading and no table; a drill without a word shows no row. `locked`
- Then the heading "Scores and notes" and a table with the columns "Write" and "Meaning": the tag codes
  of `data/import/mapping/comment-tags.json` with an example and their range, and the line "Note: text", a note on a
  line of its own. `locked`
- Then the line "Without a drill: <words>": the words of the mapping that have no drill, joined with
  ", ". Without such a word the line is absent. `locked`
- The words and the drills come from the files that the import reads (`05-import.md`):
  `data/import/mapping/exercises.json`, `comment-tags.json` and the Training catalog. The code holds
  no word. The helper reads no record and needs no loading state: it also works with "No Plan data yet.".
  `locked`
- A word that points to a drill that the Catalog lacks gives a row with the raw id of the drill and the
  muted mark, as Planning does (`03-plan.md`). A word with several drills stands in one row for each
  drill. `PROVISIONAL: such a row stands in a last table with the heading "Other", which also holds the
  drills of a skill of a type that the chips lack; the heading.`
- `PROVISIONAL: the wording of the lines and of the column heads; the meanings "confidence on lead" and
  "fall fear on lead"; the example values of the tags (4 for the confidence on lead, 2 for the fall fear on lead; the lowest value of the range for another field); the words in the
  first column keep their lower case, with no capitals, because the climber types them.`

## Gym routes

A gym route is one route or boulder that is on the wall of a gym now. A gym
route list is all gym routes of one gym, from one import. The word "route"
alone is not a gym route: it means a logged climb.

### Import

- The climber runs a bookmarklet on 8a.nu. It puts a JSON text on the
  clipboard. The climber pastes the text into the import control of the section.
- Each import replaces the whole list of that gym. The list of another gym
  stays.
- The text is untrusted. The app reads it as data and shows every text as
  text, never as HTML. A colour is valid only as `#RRGGBB`.
- The gym of the text is the 8a.nu slug. The Catalog links it: a gym of
  `data/catalog/gyms.json` has the optional field `slug8a`. The list stores
  the slug of the Catalog gym.
- The app refuses an import with a message in plain words, and the stored list
  stays, when:
  - the text is not JSON;
  - the text is not a list of the bookmarklet (source `8a.nu`, a gym, an
    import date, `missing` and a list of rows);
  - the Catalog links no gym to the 8a.nu slug;
  - `missing` is not empty: 8a.nu gave no ropes or no boulders;
  - the list has no rows, or more than 400;
  - a row is invalid: the message names its place in the list;
  - a date does not exist (30 Feb, hour 24), in the import date or in a row;
  - the import date is more than one day after now: a wrong clock on the
    device that ran the bookmarklet must not lock a gym, because no import
    with an earlier date could replace that list. The check takes the clock
    as an argument; the `?today=` hook of the app is not used for it;
  - the stored list would hold more than 800 kB of text. The limit stays below
    the 1 MiB of a document, so that very long texts get their own reason and
    are never a failed write;
  - the import date is older than the date of the stored list of that gym.
- A failed write shows a message that names the cause that the app knows. A
  lost connection says "Check the connection and try again." A newer stored
  list says that a newer list is stored. Any other failure says that the list
  was not saved and names no cause. A good import shows the new counts in the
  status line above the list, closes the import control, brings the status
  line and the list into view, and puts the keyboard focus on the (i) button of
  the list. A refused import and a failed write show their alert in the
  import control, where the climber pressed, and keep it in view.
- The write fails without a server, and then writes nothing: it never waits
  in a queue that lands later. A read that cannot reach the server is a failed
  read, not an empty list.

### Stored data

- One list is one document, in the data of the climber, with the key of the
  gym: `climbers/{uid}/gymRouteLists/{gym}`. The security rules let only the
  signed-in owner read and write it. The records `climbers/{uid}` and
  `plans/{uid}` stay read-only for clients.
- A list has `source` (`8a.nu`), `gym` (the slug of the Catalog gym),
  `extracted_at` (the import date, from the text) and `gym_routes`.
  `extracted_at` has one form: whole seconds and `Z`, for example
  `2026-12-19T17:50:11Z`. The parser cuts fractions of a second. The rules
  and the app compare the date as a text, and that order is the order of time.
- A gym route has `id` (the 8a.nu id), `kind` (`rope` or `boulder`), `name`,
  `grade`, `sector`, `wall`, `colour`, `colour2`, `card_label`, `set_at`,
  `expires_at` and `height`. A value that 8a.nu does not give is `null`.
- The app never stores or shows the name of a setter.
- The rules check the keys and types of the list, the form of `extracted_at`,
  and keep the number of gym routes between 1 and 400. A list of 176 gym routes is about 43 kB, far below
  the 1 MiB limit of a document. The rules cannot check each row; the app does,
  and the list is the owner's own.

### View

- The section shows the gym name, the date of the list, and the number of shown
  ropes and boulders. With more than one list, a choice by gym comes first.
- The top of the section is short, because a real list has more than a hundred
  gym routes and a phone shows few: the filters take as few lines as the width
  allows, and the first gym routes show on the first screen. The filters stay at
  the top of the dialog; a dialog has no bottom dock. "Not sent only" is a toggle chip
  (`scenarios/style.md`, L21): it turns on and off on its own, as "Hide repeats" on
  Stats, and an on chip shows a check mark before its label. The kind chips
  (Ropes, Boulders) and the wall chips are single-choice chips with the look of
  L5, with no check mark, because L21 keeps the toggle chip for a chip that
  turns on and off on its own. Their behaviour does not change: the kind is one
  choice and one kind is always on; the walls and "Not sent only" keep the
  rules below. The kind chips and "Not sent only" stand in one row. The label
  "Wall" stands in the row of the wall chips. The maximum grade stays a select
  field, in a row with its label. Every wall name of a gym fits at 375 px and at
  320 px. The chips and the select are 32 px high, the size of the mini button "Hide go" of Stats; the chip text is 13 px and the select text 16 px. The summary line of the list (gym, date, counts) is behind a round 32 px (i) button "List details" at the right end of the row of the kind chips: hidden at the start; a press shows it below that row, a second press hides it; the state survives a render (scenario G33).
- The rows are compact: a closed row has less padding, and the wall stands in
  the line of the name when the width allows and goes to the next line when
  not. A closed row is at least 44 px high, so that its tap target stays. The rows form one list with a hairline between them, and the fold button of a row is 24 px, as high as a result pill. On a
  phone of 375 x 812 px the first screen shows more gym routes than before the
  change (scenario G34).
- Without a list the import control stands on top and open. With a list it
  stands below the list and starts closed.
- A render that comes from another read (the record or the plan ends after
  the dialog opens) keeps what the climber sees: the pasted text, the filters, the
  state of the import control and the result of an import that ended. Closing
  the dialog and opening it again starts the filters again (the start of the dialog). An import that ends
  after a render still shows its result.
- A gym route past its end date is hidden from the day after its end date. It
  stays in the stored data.
- Filters: the kind (ropes or boulders), the wall, and the maximum grade. The
  walls and grades are those of the shown gym routes of the kind. A switch of
  the kind sets the wall and the grade back to "All" and "Any". Ropes use
  French grades and boulders use Font grades; both sort by the grade order
  (4a < 4b < 4c < 5a < 5a+; 5 < 5+ < 6A < 6A+). The rows keep the order of the
  import. A choice of a filter keeps the keyboard focus on that control. When
  the filters match nothing, the list says "No gym routes match the filters."
- A closed row is for a quick scan: the colour swatch, the card label, the
  name and the wall, then the columns Grade, Logs and Best. A header row above
  the rows names the columns. `PROVISIONAL: the header labels Grade, Logs and
  Best, as in the first version.` An open row shows the set date, the end date,
  the height, the sector and the second colour. It shows a link only when the
  data has one; the data has none yet.
- Colour never carries information alone: each swatch has a text alternative
  with the colour name.
- Without a list the section says "No gym route list yet." and shows the import
  control with a short help text.
- Logs and best result: a log (a stored route of the climber) belongs to a
  gym route when its 8a.nu id (`extra.zlaggable_id`) is the id of the gym
  route. Nothing else matches: not the name, the grade or the wall. The app
  reads the logs of the climber, all dates, each time the dialog opens. `locked`
- The column Logs is the number of logs of the gym route. A go counts as
  a log. A log without a result counts too. A gym route without logs shows 0.
  `PROVISIONAL: the count includes every log, as in the first version.`
- The column Best shows a pill for each rope that was climbed. A pill holds
  the best result of that rope: onsight (OS) > flash (FL) > redpoint (RP) >
  go (Go). A pill reads the result label alone; it never reads the
  rope. The fill of the pill shows the rope, as the dot of the routes logged
  does: a full pill means lead, an open pill means top-rope or no rope. The
  pills stand one over the other. A boulder has no rope: it has one open pill.
  A log without a result gives no pill. A gym route without a pill shows a
  dash. `PROVISIONAL: the rope order is top-rope first, then lead. The result
  labels are "OS", "FL", "RP" and "Go". A log of a rope gym route without a
  rope gives an open pill, after the rope pills.` A pill has a text
  alternative with the full words and the rope, for example "Best result
  top-rope flash". The line colour of the pill is the result colour of the
  style guide. Colour never carries the result alone: the label carries it.
- The filter "Not sent only" is a toggle chip. Pressed, it hides each gym route that
  has the best result OS, FL or RP on any rope. A gym route with go results only,
  or without logs, stays. It works with the kind, the wall and the maximum
  grade. It starts pressed (above); a tap on the pressed chip releases it. A switch
  of the kind keeps it. `PROVISIONAL: the chip stands in the row of the kind
  chips, right of them. The label is "Not sent only". A switch of the kind or of
  the gym keeps the chip as it is.`
- When the logs do not load, the section shows the gym routes without the columns
  Logs and Best and without the chip, and says "The logs did not load. Try
  again later." `PROVISIONAL: the wording of this message and the choice to
  show the list without the columns.`
