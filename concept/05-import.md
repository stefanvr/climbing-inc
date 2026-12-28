# Import

Import moves the route history of the old apps into the data of the climber. The map shows Import
as a processing step (`domain-map/open-points.md`, Import). The history import builds no screen; the day import has one on Session > Routes (Day import).

Each item has a status: `given`, `proposed`, `open` or `locked`.

## Scope

- All Track data is app data. The exception is the route history before 2026-12-12: a script
  seeds it from raw 8a.nu and TopLogger files. `locked`
- `data/` shows the history path: the raw files, a script that normalizes them, the classification
  mapping, then the seed into the app. `locked`
- The Track data from 2026-12-12 on (routes, sessions, days, measures and training notes, with the
  classification) is a snapshot, like a backup. It is seeded once, at the switch to this app. It can
  also seed a development environment. `locked`
- The history is seeded by the script; the app has no import screen for it. The import of one day is in the app, on Session > Routes
  (Day import). `locked`
- `data/seed` holds all data that is seeded until the live release. It also serves local testing
  (`README.md`, seeds). `locked`
- The live data changes only after an approved seed run (`AGENTS.md`, Constraints, Deploy). `locked`

## Folders

```
data/
  import/
    raw/               2026-12-16-ascents.har.json, 2026-12-13-all.json
    mapping/           8a.json, toplogger.json, 8a-classify.csv, exercises.json, comment-tags.json
  samples/logged/      day files of the bookmarklets: real outputs, read by a check
  seed/track/          seed files
```

- The folders under `data/import/` are `raw/` and `mapping/`. `locked`
- `data/import/mapping/` also holds the two v1 files that derive `drills` and `tags` from a comment:
  `exercises.json` and `comment-tags.json`. `locked`
- The script reads `data/import/` and writes one seed file. It reads nothing else for routes. `locked`
- `data/samples/logged/` holds the day files of 2026-12-11 (TopLogger), 13, 15, 17 and 19 Dec. They are
  real outputs of the 8a.nu and TopLogger bookmarklets. The seed script does not read them; a check reads
  them as day data (I67). `locked`

## Sources

- The raw 8a.nu file is the stripped HAR capture of v1 (`2026-12-16-ascents.har.json`). It keeps the
  request method and url and the response status and content. The user id is replaced by `<user>`. It
  holds no header, cookie, token or email. `locked`
- The raw TopLogger file is the output "all" of the TopLogger bookmarklet of v1
  (`2026-12-13-all.json`). `locked`
- Both raw files come from the v1 project (`inbox/training-inc-v1/data/import/raw/`). The raw files
  are the only source of the history. `locked`
- The classification mapping is `8a-classify.csv`: the top-rope rows of 8a.nu with the pick of the
  climber. The code mappings (`8a.json`, `toplogger.json`) hold the gyms, colours and walls. `locked`
- The raw TopLogger file holds two hand corrections: the grades of Series k and Series L of 2026-12-11 are 5c, as
  the day file of that date holds them (`decisions.md`). `locked`
- The checks use small fixture files. `locked`

## Normalize

- The import script (`app/scripts/import-history.mjs`) is a Node port of the v1 normalize step
  (`clean_8a.py` and the TopLogger equivalent). It runs from the raw files to the history seed file.
  `locked`
- The normalized history is generated only. No file holds it; it exists inside one script run. `locked`
- A row of the raw files whose gym is not in the mapping stops the script. `locked`
- On a date that both sources hold, the TopLogger rows win and the 8a.nu rows of that date are
  dropped, as in v1. `locked`
- The history holds the rows dated before 2026-12-12. The snapshot holds the rows from 2026-12-12 on.
  `locked`

## Result of a route

- The result of a route comes from the pick of the climber in the classify file: `os` gives onsight,
  `fl` gives flash, `rp` gives redpoint and `go` gives go. `locked`
- The repeat rule applies only to a row without a pick: a top-rope ascent without a pick, of a route
  that the climber already sent earlier in the log, is a redpoint. A row with a pick keeps its pick,
  also after an earlier send. `locked`
- A row without a pick, and without an earlier send of its route, keeps an empty result (null). `locked`
- An ascent is a send when its pick is `os`, `fl` or `rp`, or, for a lead ascent, when its result is
  onsight, flash or redpoint. A go is never a send (`tools/README.md` of v1, classify_8a.py).
  `given`

## Route record of an import

A history route has the fields of the route record (`04-track/routes.md`, Route record). The rules
below name what differs from a route that the app writes.

- `source` is "8a.nu" or "toplogger". `locked`
- `source_id` of an 8a.nu route is the ascent id, as text. `source_id` of a TopLogger route is the
  climb id text. `locked`
- The id is `<date>-8a<source_id>` for 8a.nu and `<date>-tl<source_id>` for TopLogger. The id starts
  with the date, so the security rules accept it. `locked`
- The other fields follow the v1 `import_routes.py` rules (`tools/README.md` of v1, row rules) and the
  mapping files, also for the gym (`gym`, `gym_slug`), the wall and the colour. `locked`
- `drills` and `tags` come from the comment, by the v1 rules: a comment that starts with `Warmup:`,
  `Warm-up:` or `Ex:`, the drills of `exercises.json` and the tags of `comment-tags.json`. `locked`
- The helper Cheat sheet of Session and Training shows the words of `exercises.json` with their drills and
  the codes of `comment-tags.json` (`04-track/helpers.md`, Cheat sheet). A new word in the mapping shows
  there without a code change. `locked`
- `repeat` is the `repeat` of the normalized row. A non-empty `repeat` cell of the classify file sets
  it to true. `locked`
- `extra` keeps the fields of the record only: `project` and `zlaggable_id`. The other v1 keys
  (sector, set_at, rating, recommended, wall_id, grade_value, tick_type, foreknowledge) are dropped.
  `locked`
- The route record has no `tries`. The history import and the day import drop the value of the source: the raw files and the day data of
  the bookmarklets still hold it. No row of the raw files holds tries above 1: the 22 rows that had tries 2 (21 8a.nu lead redpoints of 2025
  and 1 TopLogger boulder of 2026-08-13) hold tries 1 and stay one redpoint each. The correction at the source (8a.nu, TopLogger) is a backlog
  item. `locked` (user, backlog 93)

## Seed files

`data/seed/track` holds these files. Other seeds (`README.md`, Measures seed) load such files into the
emulators and, after approval, into the live project. The files are plain JSON in the shape of the
records.

- `routes-history.json` holds the history routes. The script writes it. `locked`
- The snapshot holds the routes, sessions, days, measures and training notes from 2026-12-12 on, with
  the classification. The snapshot routes are in `routes.json`. `locked`
- The notes of the snapshot are not stored as records. `notes-source.json` holds the historic notes, a source of text only. The notes seed
  (`app/scripts/notes-seed.mjs`) builds one automatic note for each date of `routes.json` from the seeded routes of that date, with the rule of
  the app (`app/src/training-notes.ts`: id `<date>-auto`, origin "auto", routes, tags, approaches), and puts the texts of the historic notes of
  that date into it. Several texts on one date join with a blank line, in the order of `created`. A historic note keeps its text only: its own
  record, tags and routes are not written. The `created` of a built note is noon UTC of its date. A date of `routes-history.json` gets no
  note, and a text on a date without routes in `routes.json` stops the seed. `locked` (user, 2026-12-23),
  `PROVISIONAL: the history dates before 2026-12-12 get no automatic note; created is noon UTC.`
- The snapshot files are fixed files. No script regenerates them. The old-app export and
  `given-results.json` are not in `data/`. `locked`
- The seed of routes loads `routes-history.json` and the snapshot routes together. When a route id is in
  both files, the seed stops, writes nothing and names the id. `locked`
- The Days seed (`seed-days.mjs`) loads `days.json`, the day records of the app, unchanged. `locked`

## The command

- `node scripts/import-history.mjs` is the one command. It reads `data/import/` and writes
  `routes-history.json` to `data/seed/track`. `locked`
- The script writes nothing when any step fails. A second run on the same inputs gives the same bytes.
  `locked`
- `npm test` fails when `routes-history.json` differs from the output of the script on the committed
  inputs. `locked`

## Day bookmarklets

- `tools/` holds the two day bookmarklets: `8a-day.js` and `toplogger-day.js`, each with its use doc (`8a-day.md`,
  `toplogger-day.md`). A bookmarklet copies the day data of one date (`glossary.md`, Day data) to the clipboard. The use docs
  hold the output shape and the mapping rules of the bookmarklets; this document does not copy them. `locked`
- A bookmarklet runs in the signed-in tab of its source. It needs no app and no repository file. `locked`
- The checks `app/tests/8a-day.check.mjs` and `app/tests/toplogger-day.check.mjs` run the scripts on the fixtures in
  `app/tests/fixtures/day/` (I52, I53). `locked`
- The use docs name the views of the app, not an earlier version (A37). `locked`

## Day import

The paste box of Session > Routes (`04-track/routes.md`) reads day data (`glossary.md`, Day data) of 8a.nu or TopLogger, shows a
preview, and saves the ticked routes. The data is `{source, date, rows}`: one row per route or boulder, with the fields that
`tools/8a-day.md` and `tools/toplogger-day.md` give. Another shape is no day data. A row needs a `source_id` and a `kind` (`route`;
`boulder` only for TopLogger). The bookmarklets that make the day data are in `tools/` (Day bookmarklets). The rules are in
`app/src/route-import.ts`; the scenarios are I54 to I70, I78 and I80.

- The tab "Import" of the route logging card (`04-track/routes.md`, Import) shows one paste box for the day data of both sources. The source of the data tells them apart
  (`source`). The box holds a text area and the button "Read". A paste alone saves nothing. `locked`
  The panel has the legend "Import day data" and the text area has the label "Day data of 8a.nu or TopLogger".
  `PROVISIONAL: the wording of the legend and of the label`
- The mapping rules are those of the seed import and live in one module that the seed script imports: the comment, drills and tags,
  the gym slug, the wall chip and the colour chips, with the mapping files of `data/import/mapping/`. The gym of a row is found
  by its `gym_id`: the TopLogger gym id, or the crag slug of 8a.nu (`8a.json`, `crag_slugs`). A row with a gym that the mapping lacks
  shows "Gym <name> is not known." and is not imported. `locked` (rule), `PROVISIONAL: the wording`
- Read shows one row per route: the route line of the list, with a tick "Import" (on; the row is the control, see `concept/04-track/routes.md` › States), and for a row that cannot import one line
  and a disabled tick. A reading error shows one line under Read and saves nothing: "This is not day data of 8a.nu or TopLogger.
  Copy it again with the bookmarklet." and "No routes for <date>.". `locked`,
  `PROVISIONAL: the wording of the first line`
- The preview has the button "Cancel" beside the save button. Cancel clears the preview and the text, and saves nothing. It does
  nothing while a save runs. `PROVISIONAL: the button, its wording and the clear`
- When the date of the data is not the Session date, the box says "This data is of <date>." with "Go to <date>" and "Cancel". Go
  shows that date and the preview. Cancel clears the preview. `locked`
- 8a.nu: the rows are in the order of the ascent id, oldest first. The rope and the result are those of the day data. A project
  ascent is a go. The new bookmarklets write `go` for it. Old day files and the raw files may say `attempt`, which the import reads as `go`. A top-rope repeat is a redpoint. A row without a result (also a lead route, and a TopLogger row) shows the
  four result buttons Onsight, Flash, Redpoint and Go. The `source_id` gives the id `<date>-8a<source_id>`. `locked`
- TopLogger: one route per climb per date. The rows are the routes, then the boulders. The row has the toggle
  "top-rope" and "lead", which starts at the `rope` of the row. The result comes from the day data; a row without a result shows the four result buttons, as an 8a.nu row. A boulder is
  a route record of kind boulder, without a rope, in `routes`; there is no collection of boulders. The wall is the raw wall name,
  with no chip. The id is `<date>-tl<source_id>`. `locked`
- A route has no tries: the climber logs each go as its own route. The day import ignores the `tries` of a row (the bookmarklets keep
  writing it), except that a day file with a row of more than 1 try is refused as a whole: the line "<climb> has <n> tries. Log each go as its
  own route. Nothing is imported." names the climb (its name, else its grade and `source_id`), and nothing is saved. A `tries` of 0, 1 or
  none passes. The rule holds for both sources. `locked` for TopLogger (user, backlog 93), `PROVISIONAL: 8a.nu reject rule is a director default`,
  `PROVISIONAL: the wording of the line`
- A day file in which two rows hold the same `source_id` is refused as a whole: the line "Ascent <id> is in the file twice. Nothing is
  imported." (8a.nu) or "Climb <id> is in the file twice. Nothing is imported." (TopLogger) names the id, no preview shows and nothing is
  saved. A number and its text form are the same id. The check runs in `readDay`, before the rows are read. `locked` (user, backlog 71),
  `PROVISIONAL: the wording of the line`
- A grade that is no grade of the app gives "<grade> is not a grade of the app. Not imported."; no grade gives "Unknown grade. Not
  imported.". The grade rule is that of the route record. `PROVISIONAL: the wording`
- A row with a name or wall of more than 200 characters, or a comment of more than 1000, gives "A text is too long. Not
  imported.". The limits are those of the route record. `PROVISIONAL: the wording`
- A row of a warm-up or exercise comment (the app reads the prefix `Warmup:`, `Warm-up:` or `Ex:` of the comment) shows the tag
  "warm-up: <text>" or "exercise: <text>" on the preview row. The saved route
  line does not show it. `locked`
- The note of a route has two sources, and the import, the route list and the training note share one rule (`noteOf` in
  `app/src/route-import.ts`). `locked`
  - The comment with the tags stripped, when that text is no drill comment (it does not start with `Warmup:`, `Warm-up:` or `Ex:`).
  - The text after "Note:" of each line of the comment that starts with "Note:", trimmed. A drill comment can hold such a line.
  The note is the parts in comment order, joined with a single space. A "Note:" line is no drill text: it does not feed the drills,
  the approach or the unknown-exercise report. An empty "Note:" line gives no note, and a comment with no part gives none. A row with a
  note shows "note: <text>" in the hint line of the preview row, after the tag, joined with " · " to the other hints. The saved route
  line shows the note as a middle column (`04-track/routes.md`), and the line of the automatic training note as line 4
  (`04-track/training.md`). `locked` (user), `PROVISIONAL: a comment typed in the route form counts as a note, as an imported one;
  "Note:" matches in any case with spaces before the colon; the parts join with a space; an empty "Note:" line gives no note.`
- A record has the 22 keys of the route record (`04-track/routes.md`, Route record). `extra` is `{project, zlaggable_id}`: `zlaggable_id` is the 8a.nu gym route id
  of the row, and null for a TopLogger row or a row without a whole-number id. Available routes matches a log to a gym route by it.
  There is no single-try mark. `locked`
- A re-import writes the same ids. A row of a route that the date already holds says "saved" and starts from the rope and the result
  that the climber picked before: a result of the day data wins. `locked`
- A TopLogger day that saves a route replaces the 8a.nu routes of the date: the preview says "Replaces <n> 8a.nu routes of this
  date.", the save writes first, then deletes those routes through the route store, which also takes them out of the training
  notes. A day of boulders only deletes none. An 8a.nu day on a date that holds TopLogger routes shows no rows, and the line says
  "<n> TopLogger routes of this date. The 8a.nu routes are left out." `locked`, `PROVISIONAL: the wording of the singular, of the
  line "left out" and of the failed delete ("The 8a.nu routes of this date are not all deleted. Save again to retry.")`
- Save: the button says "Save <n> routes" (the ticked rows that can import). It stays disabled while a ticked row has no result, and
  a line says "Pick a result for each route (<n> left)." The routes are written one after another in climbing order. The result line
  is "Saved <n> routes." or "Saved <k> of <n> routes. Save again to retry." A good save closes and clears the box, and the list
  shows the routes. `locked`, `PROVISIONAL: the wording of the pick line and of the singular`
- The import writes no session record. A good save of routes that the date did not hold before also creates or extends the
  automatic training note of the date (`04-track/training.md`, Automatic notes): one note for each date, listing the saved routes
  also when a route has no drill. The note store writes it after the routes. A failed
  note write adds "The training notes are not all written. Rebuild notes in Training repairs them." to the result line. `locked` (the note), `PROVISIONAL: the wording of
  the failure line`. The security rules of the routes accept the records; they need no change. The rules of the notes already accept
  origin "auto". `locked`
- The exercise mapping reads "edge inside" as "edge outside": drill DRILL-006, skill "Edging (inside and outside edge)". `locked`
- The domain rules (the skill of a drill, the merge into a stored note) are in `app/src/training-notes.ts`; the view calls them. `locked`
- The structure follows `architecture.md`: the module `route-import.ts` parses and maps (domain), `route-import-view.ts` draws, and
  `route-log-store.ts` writes through the route store (`put`). `locked`

## Open questions

None.
