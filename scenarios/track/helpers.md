# Scenarios: track, Helpers

The dock of helpers on Session and Training, the helpers Warm-up, Available routes and Cheat sheet
(`concept/04-track/helpers.md`). The scenarios G1 to G32 are the scenarios of the former view Menu;
Available routes holds them. The scenarios H1 to H12 are new.

## Shell and dock

- **G1** Given a signed-in user on Track. When the page shows the group, then
  the second row shows Measure, Today, Session and Training, in this order. The
  hash `#menu` shows no Track view and the row has no link "Menu". The group still opens on Today. At 375 px and
  at 320 px no label is cut off and the row has no horizontal overflow. `locked`
- **H1** Given a signed-in climber on Session or on Training, on the current date, on an
  earlier date and on a later date, and in each state of the view (also with "No Plan data yet."). Then the page has
  the element `.dock`, fixed at the bottom, with the buttons "Warm-up", "Available routes" and "Cheat sheet", in
  this order, each at least 40 px high with its whole label, at 320, 375 and 1280 px, with no sideways scroll, and the body has the class `has-dock`. No Stopwatch button shows there. `locked`
- **H2** Given Today, Measure, or the old hash `#menu`. Then the page shows no button "Warm-up", no button
  "Available routes" and no button "Cheat sheet": Today and Measure show the Stopwatch dock alone (T54, M24). Leaving Session for Today
  drops the three buttons, and leaving Today for Session drops the button "Stopwatch".
- **H3** Given the dock of helpers. When the climber presses a button, then a modal dialog opens with
  the label of the button as its heading, and the page behind is inert. The dialog has the button
  "Close". Close, and Esc, close the dialog and the focus returns to the button. A change of the hash to
  another view closes an open dialog. `PROVISIONAL: the titles, as in the Stopwatch.`

## Warm-up

- **H4** Given a plan record with a Program that holds warm-up routines. When the climber opens
  Warm-up, then the dialog shows each routine of Program in the order of Program: its title as a
  heading and a table of its items with the columns Exercise and Dose. For the current date, the
  rows are the rows of the table of Program. For another Track date, the dose of an item is the
  latest warm-up assignment of Planning on or before that date, and the suggested dose of the
  Catalog exercise when there is none (P44). The code is the code of Program.
- **H5** Given a climber without a plan record, or with a plan record without a Program. When the climber
  opens Warm-up, then the dialog shows "No Program data yet." and no table.

## Cheat sheet

- **H11** Given the dock of helpers on Session or Training, and a mapping of route comment words to drills, a tag mapping and a Training
  catalog (a fixture in the data check; the data files in the page check). When the climber opens Cheat sheet, then the dialog shows the
  line "Start the comment of a route with Warmup: or Ex: and then the words, such as "Ex: <word>, <word>"", whose two words are the first
  word of the first two rows of the tables. Then it shows one heading and one table with the columns "Write" and "Drill" for each skill
  type that has a word, in the order of the chips of Training. A row is one drill: its words joined with ", " and its title; rows follow
  the skills (level, then data order) and the drills of a skill. A type without a word has no heading; a drill without a word has no
  row. Then it shows the heading "Scores and notes" and a table with the columns "Write" and "Meaning": one row for each tag code of the
  mapping, with an example value (4 for the confidence on lead, 2 for the fall fear on lead, else the lowest value of the range) and its range, and the row "Note: text". Last it shows the line "Without a drill: <words>", the words of the mapping that have
  no drill, joined with ", ", and no such line when every word has a drill. Every word and title comes from the data; no list is in the
  code. A drill in two skills shows once, in the first. `locked`
- **H12** Given a climber without a plan record, and a word of the mapping that points to a drill that the Catalog lacks. When the
  climber opens Cheat sheet, then the dialog opens at once with no line "Loading…", shows the tables, and writes nothing. The word
  shows in a row with the raw id of the drill and the muted mark. A mapping without words gives no table, no example and no line
  "Without a drill". `PROVISIONAL: the row of a missing drill stands in a table with the heading "Other".`

## Available routes: the start

- **H6** Given the dock of helpers and a stored gym route list. When the climber opens Available routes,
  then the dialog opens with the chip "Not sent only" pressed, the Ropes chip pressed (G11, when the list has
  ropes) and, with no wall chosen before, no wall chip pressed. The gym routes that the climber sent
  (OS, FL or RP) are hidden. A tap on the pressed chip shows them again. Until the lists and the logs have loaded, the dialog shows "Loading…".
- **H7** Given the climber pressed a wall chip in Available routes. When the climber closes the dialog and
  opens it again, also after a reload, then that wall chip is pressed, and the list shows its gym routes. A tap on the pressed chip
  releases it, and the next opening starts with no wall chip pressed. The wall is kept in the browser storage of the device
  and in no database record. A kept wall that the shown gym routes of the kind lack does not apply: no wall chip is pressed.
  `PROVISIONAL: a release counts as a choice of all walls; one wall for all gyms; the kind and the gym keep nothing.`
- **H9** Given Available routes with a list, at 390 px and at 320 px. Then the name of a gym route breaks only between
  words: no word of a name splits over two lines. The page and the dialog have no sideways scroll.
- **H10** Given the update bar shows on Session or on Track › Training. Then the bar stands above the dock of helpers
  (A35): the bottom of the bar is at or above the top of the dock, and the last element of the page that is in the flow ends above the bar.
- **H8** Given Available routes. Then it shows what the section Gym routes of the former Menu showed (G2 to G32), with
  the gym route import below the list. Opening the dialog reads the logs again (G31).

## Available routes

- **G2** Given Available routes. When the dialog opens, then it has the heading "Available routes" and
  the section of the gym routes, with no heading of its own, no chevron and no open or closed state: its content
  always shows. The dialog has no fold. It shows no placeholder for Warm-up or
  for Skills and drills, and not "comes in a later version".
- **G3** Given a signed-in climber without a stored list. When the dialog opens, then
  the section says "No gym route list yet." and shows the import control, on top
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
  focus is on the (i) button "List details" of the list (G33), not lost. After a refused import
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
  again later." for any other failure. The stored list stays. Given a failed read of the lists, then the dialog shows the
  alert "The gym route lists did not load. Try again later." and no import
  control. Given no network, then the write shows the same message within 15
  seconds, the button works again, and nothing is written when the network is
  back (the write is a transaction: it rejects and queues nothing). The read
  shows the read message, not "No gym route list yet.", because it asks the
  server, not the cache.

## List

- **G9** Given a stored list. When the section shows, then it shows the gym name,
  the date of the list and the number of shown ropes and boulders. The rows are
  in the order of the import, for the kind that is chosen (Ropes first, when it
  has a row).
- **G10** Given a gym route with an end date before today. When the dialog opens, then
  the row is hidden from the day after its end date, and shown on its end date.
  The stored list still holds it.
- **G11** Given filters. The kind is two chips, Ropes and Boulders. The wall
  is a group of chips with the visible label "Wall"; the maximum grade is a
  select field "Max grade" with "Any" first. `PROVISIONAL: the wall chips have
  no "All" chip; no pressed chip means all walls.` A tap on a wall chip presses
  it, one wall at a time; a tap on the pressed chip releases it. `PROVISIONAL:
  the wall chips behave like the Wall chips of the route log.` The wall chips
  wrap to more lines. At 375 px and at 320 px the filters do not overflow and
  the longest wall names of the list fit. The kind is one choice: a tap on the
  pressed kind chip keeps it pressed. With
  the real list at 375 x 740 px, below the bar, at least two gym routes show
  without a scroll. When the climber chooses Ropes or Boulders, a wall, or a
  maximum grade, then the list shows the gym routes that fit all three. The
  walls and the grades are those of the shown gym routes of the kind. The
  wall chips of the filter follow the order of the route list. The grades are
  in grade order: 4a < 4b < 4c < 5a < 5a+ and 5 < 5+ < 6A < 6A+. A
  switch of the kind presses no wall chip and sets the grade back to "Any". The
  control that the climber used keeps the focus (kind, wall chip, maximum
  grade, gym). When the filters match nothing, the list says "No gym routes
  match the filters."
- **G12** Given a closed row. Then it shows the colour swatch, the card label,
  the name, the wall, and the columns Grade, Logs and Best, and no other
  detail. The wall stands in the line of the name when it fits, and in the next line when not. A header row above the rows names the columns. The swatch has a text
  alternative that names the colour. The row is a native `details` element.
- **G13** Given an open row. Then it shows the set date, the end date, the
  height, the sector and the second colour (with its swatch and name). A value
  that is `null` shows no line. The row has no link, and no setter.
- **G14** Given a gym route and the logs of the climber. Then a log belongs to
  the gym route only when its `extra.zlaggable_id` is the id of the gym route;
  a log with the same name, grade or wall but another id does not belong to
  it. Logs shows the number of logs, go logs and logs without a result
  included; a gym route without logs shows 0.
- **G15** Given two stored lists. When the dialog opens, then a choice "Gym" comes
  first and the list of the chosen gym shows. With one list there is no choice.

- **G28** Given the logs of a rope gym route. Then Best shows one pill for
  each rope that was climbed, top-rope first. Each pill holds the best result
  of its rope: OS beats FL, FL beats RP, RP beats Go. A pill reads the result
  label alone, for example "FL" or "Go". A lead pill is full; a top-rope
  pill is open. A boulder has one open pill. A gym route without a pill shows
  a dash. A pill has a text alternative with the full words and the rope, for
  example "Best result top-rope flash". `PROVISIONAL: the rope order
  (concept/04-track/helpers.md).`
- **G29** Given the chip "Not sent only" in the filters. When it is pressed,
  then each gym route with the best result OS, FL or RP on any rope is hidden;
  a gym route with go results only, or without logs, stays. It works with the
  kind, the wall and the maximum grade, and a tap on the pressed chip shows
  the gym routes again. The chip keeps the keyboard focus. At 375 px and at
  320 px the filters do not overflow.
- **G33** Given the filters of Available routes. Then "Not sent only" is a toggle chip (`.chip.toggle`, L21): pressed, it shows the check mark of
  L21 before its label; unpressed, it shows none. The kind chips and the wall chips are single-choice chips with the look of L5: they are not
  `.chip.toggle` and show no check mark, pressed or not (L21 keeps the toggle chip for a chip that turns on and off on its own). The kind chips
  and "Not sent only" stand in one row; the label "Wall" stands in the row of the wall chips; "Max grade" stays a select field with a label,
  input text at least 16 px. Each chip and the select are 32 px high, the size of the mini button "Hide go" of Stats (`button.mini`); the chip text is 13 px, the select text stays 16 px against the iOS zoom. The summary line ("<gym> · list of <date> · N ropes · N boulders") is not shown at the start: a round (i) button of 32 px, with the accessible name "List details" and `aria-expanded`, stands at the right end of the row of the kind chips. A press shows the line below that row and sets `aria-expanded` true; a second press hides it. A render of the list (a filter) keeps the state. A switch of the kind, a wall or "Not sent only" works as in G11
  and G29.
- **G34** Given the fixture list of 113 ropes and 10 boulders, Available routes in the dialog of the dock (with its title and the Close
  footer) at 375 x 812 px with the filters at their start. Then at least 4 gym routes show fully above the footer, and at 320 x 812 px at
  least 3. Before the compact layout the numbers were 2 and 1. A closed row is at least 44 px high; the rows form one list with a hairline between them, and the fold button of a row is 24 px, as high as a result pill. Every gym route keeps the swatch, the card
  label, the name, the wall, and the columns Grade, Logs and Best; the compact layout hides no information.
- **G30** Given logs that do not load. Then the section shows the list without the
  columns Logs and Best and without the chip, and the message "The logs did not
  load. Try again later."
- **G31** Given the logs of the climber. Then the app reads them from
  `climbers/{uid}/routes`, all dates, each time the dialog opens, and writes
  nothing. The rules stay as they are.
- **G32** Given a stored log with the result "go". Then Best shows the pill "Go" for it, with the text alternative "top-rope go" or "lead go".
  A stored result "attempt" gives no pill.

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
- **G19** Given Available routes on the signed-in page at 375 px. Then the page has no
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
- **G25** Given a gym with `slug8a`. Then the gym is linked to the gym of that slug on 8a.nu
  (`catalog.md`, C22 holds the rule of the field). `locked`
- **G26** Given a signed-in climber who imports a list. Then the stored document
  holds the fields of G16 and no setter.
- **G27** Given the specs and scenarios of Track except Today (`concept/04-track/`
  and `scenarios/track/`, except `today.md`, which T50 guards). Then none names an
  item of the content data: the name, slug or `slug8a` of a gym, the id or name of a
  location, the id or title of a skill, a drill, an exercise or a side quest set, a
  focus label of the fitness rhythm, or the wall or the name of a route of
  `data/seed/track/`. A scenario that needs such an item names an item of a fixture
  (`app/tests/fixtures/`). The check reads the names from the data at run time,
  with the rule of C36 for what counts as a name. A wall name counts from three
  letters. Measured values are no item: a number is not
  guarded. `locked`
