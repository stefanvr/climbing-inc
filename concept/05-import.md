# Import

Import moves the history of the old apps into the data of the climber. This part holds two
slices: "history as seed" and "full import from a refreshed export". The map shows Import as a
processing step (`domain-map/open-points.md`, Import). Neither slice builds a screen.

Each item has a status: `given`, `proposed`, `open` or `locked`.

## Scope

- A Node script in `app/scripts` turns the v1 route history from 8a.nu and TopLogger into seed
  data in `data/seed/track`. `locked`
- The app gets no import screen in this slice. The import of a day in the app is a later slice.
  `locked`
- `data/seed` holds all data that is seeded until the live release. It also serves local testing
  (`README.md`, seeds; `decisions.md`). `locked`
- The old-app sessions (4 records) load as seed data too. `locked`
- The old-app days, measures, routes and training note load through the second slice ("Full import
  from a refreshed export"). `decisions.md`, 2026-12-21, reverses the deferral of the old-app routes and
  of the training note. `given`
- The live data changes only after an approved seed run (`AGENTS.md`, Constraints, Deploy).
  `locked`

## Sources

- The 8a.nu ascents: the normalized log of v1 (`8a.json`, 724 rows) and the classify file
  (`8a-classify.csv`, 529 top-rope rows with the pick of the climber). `given`
- The TopLogger climbs: the normalized log of v1 (`toplogger.json`, 29 rows). `given`
- The old-app sessions: the 4 session files of the old-app capture (13, 14, 17 and 19 Dec 2026). `given`
- The v1 inputs are copied once into the repo, under `data/import/v1/`: `8a.json`, `8a-classify.csv`,
  `toplogger.json`, the 4 old-app session files, and the v1 mapping files that the script needs. The
  checks use small fixture files. `locked`
- On a date that both sources hold, the TopLogger rows win and the 8a.nu rows of that date are
  dropped, as in v1. `locked`

## Result of a route

- The result of an imported route comes from the pick of the climber in the classify file:
  `os` gives onsight, `fl` gives flash, `rp` gives redpoint and `att` gives attempt. `locked`
- The repeat rule applies only to a row without a pick: a top-rope ascent without a pick, of a route that
  the climber already sent earlier in the log, is a redpoint. A row with a pick keeps its pick, also after
  an earlier send. `locked`
- A row without a pick, and without an earlier send of its route, keeps an empty result (null). `locked`
- An ascent is a send when its pick is `os`, `fl` or `rp`, or, for a lead ascent, when its result is
  onsight, flash or redpoint. An attempt is never a send (`tools/README.md` of v1, classify_8a.py).
  `given`

## Route record of an import

An imported route has the fields of the route record (`04-track/routes.md`, Route record). The
rules below name what differs from a route that the app writes.

- `source` is "8a.nu" or "toplogger". `locked`
- `source_id` of an 8a.nu route is the ascent id, as text. `source_id` of a TopLogger route is the
  climb id text. `locked`
- The id is `<date>-8a<source_id>` for 8a.nu and `<date>-tl<source_id>` for TopLogger. The id starts
  with the date, so the security rules accept it. `locked`
- The other fields follow the v1 `import_routes.py` rules (`tools/README.md` of v1, row rules) and the v1
  mapping files, also for the gym (`gym`, `gym_slug`), the wall and the colour. `locked`
- `repeat` is the `repeat` of the normalized row. A non-empty `repeat` cell of the classify file sets it
  to true. `locked` (the v1 rules decide it)
- `extra` keeps the fields of the record only: `project` and `zlaggable_id`. The other v1 keys (sector,
  set_at, rating, recommended, wall_id, grade_value, tick_type, foreknowledge) are dropped. `locked`
- `tries` 0 becomes 1, and `tries` null becomes 1. `locked`

A second run changes nothing: the same input gives the same ids and the same data. `locked`

## Session record of an import

An imported session has the fields of the session record (`04-track/session.md`, Session record).

- `date`, `intensity`, `additions`, `feel`, `lead_confidence`, `symptoms` and `note` come from the
  old-app session file. `given`
- As in v1: `location` is the base location (IVY Climbing). The script takes the id and the `gym_slug`
  from `data/basecamp/basecamp.json` (`setup.base_location_id` and the `gym` of that location).
  `focus` is lower case. `planned_focus`, `planned_intensity`, `planned_additions` and `updated` are
  dropped. `locked`

## Seed data

- The script writes the route seed data to `data/seed/track`. `locked`
- The seed data is plain JSON in the shape of the records. Other seeds (`README.md`, Measures
  seed) load such files into the emulators and, after approval, into the live project. `locked`

## Later

The day import in the app and the automatic training notes come later (`decisions.md`).

## Open questions of the first slice

None. The questions of the first draft are settled (`decisions.md`, 2026-12-21).

# Slice 2: full import from a refreshed export

The climber refreshes the inputs on another machine and commits them. A refresh means: replace the
input files, run one command, and the seed data is complete. After the live seed run, the climber
switches from the old app to this app. Each rule below has the status `proposed` unless it says
otherwise. A `PROVISIONAL` mark names what is open.

## Scope of slice 2

- The import is the missing function for the switch to this app. It comes before the Fitness
  tuning. `given`
- The climber refreshes the inputs. The script never fetches data. `given`
- Day files are a route source (see Sources of slice 2). `given`
- The old-app days, the measures (the old-app tests), the old-app routes and the training note get
  an import path. None of them stays a hand-written seed or a deferral. `given`
- The TopLogger fix lies between the live page and v1. The repo copy `data/import/v1/toplogger.json`
  already has the fixed format. Slice 2 changes nothing in TopLogger. `given`
- The live data changes only after an approved seed run (`AGENTS.md`, Constraints, Deploy). `given`

## Input folders

A refresh replaces files in these folders and edits no script.

```
data/import/
  v1/                 history of v1: 8a.json, 8a-classify.csv, toplogger.json, mapping/
  logged/             day files of the bookmarklets (one file for each date and source)
  oldapp/
    days/  routes/  sessions/  tests/  training/     the old-app export, one JSON file for each record
```

- `data/import/v1/` keeps its files and meaning (Sources). `proposed`
- `data/import/logged/` holds the day files. The script reads every file of the folder and takes the
  source and the date from the content, not from the file name. `proposed`
  `PROVISIONAL: the file name is not read`
- A file in `logged/` may hold more than one day document, one after the other. The script reads
  each document. Two equal documents of the same source and date count once. Two different documents
  of the same source and date stop the script. `proposed`
  `PROVISIONAL: more than one document in a file; the stop on two different documents`
- `data/import/given-results.json` holds the results that the climber gives for routes that no log
  holds a result for. It maps a route id to a result (onsight, flash, redpoint or attempt). `proposed`
  `PROVISIONAL: the file name and the layout`. The climber gives these results: `2026-12-15-8a9187933`
  onsight, `2026-12-15-8a9187931` onsight and `2026-12-19-8a9193678` attempt. `given`
  (the values)
- `data/import/oldapp/` holds the folders `days`, `routes`, `sessions`, `tests` and `training`, as the
  old-app export `db/` holds them. A refresh replaces the whole folder content. `proposed`
- The two CSV files of the export (`logs.csv`, `sessions.csv`) are not inputs. `proposed`
  `PROVISIONAL: the CSV files are copies`. Evidence: `logs.csv` holds 658 rows, and the log of v1 holds
  724 8a.nu rows; the old-app JSON files hold the records.
- The 4 session files of the first slice move from `data/import/v1/sessions/` to
  `data/import/oldapp/sessions/`, so that one refresh covers every old-app record. `proposed`
  `PROVISIONAL: the move; see Open questions`.

## Sources of slice 2

- A day file is the output of a bookmarklet that logs one day of 8a.nu or of TopLogger. It has the
  shape `{source, date, rows}`. Each row has the fields of a row of `8a.json` (`source`, `source_id`,
  `kind`, `grade`, `rope`, `result`, `repeat`, `tries`, `name`, `wall`, `colour`, `colour2`, `comment`,
  `gym`, `gym_id`, `extra`). The rows follow the normalized rows of the first slice, so the route
  rules of the first slice apply to them. `given` (shape); `proposed` (use of the rules)
- The route source is the union of the v1 logs and the day files. The v1 logs stay the history up to
  their last date; the day files add the later days and the days of the bookmarklets. `proposed`
- A day file row has no classify pick. A day file row without a result (null) takes the result from an
  earlier log of the same date and route: an old-app route of `oldapp/routes/` with the same ascent id.
  Where no log holds it, the climber gives the result (`given-results.json`). `given` (the rules);
  `proposed` (the details below)
- Result code of an old-app route: "OS" becomes onsight, "FL" flash, "RP" redpoint, "attempt" attempt,
  compared without case. A code that is not in this list stops the script. `proposed`
  `PROVISIONAL: the codes OS and FL are not in the files (only RP and attempt appear); the code of an attempt`
- Precedence of the result of a day file row: first the result of the row, when it is not null; then the
  result of the old-app route; then the result of `given-results.json`; then the repeat rule of the first
  slice; then null. `proposed`
  `PROVISIONAL: the order; the classify pick of the first slice does not apply to day files`
- A day file row with no result from any of these keeps null. `proposed`
- Precedence on one route: the same id (`<date>-8a<source_id>` or `<date>-tl<source_id>`) in the v1
  log and in a day file gives one route. The day file row wins. `given`
- Precedence on one date: the TopLogger rows win and the 8a.nu rows of that date are dropped, whether
  the rows come from a log or from a day file. This keeps the rule of the first slice. `given`
  (the rule); `proposed` (the extension to day files)
- A day file of a date that a log also holds replaces the log rows of the same source and date.
  `proposed` `PROVISIONAL: replace, or merge by id`. The two give the same result when the ids match.
- An old-app route (`oldapp/routes/`) adds to the route with the same id. It never creates a route
  that no day file or log holds. `proposed`
  `PROVISIONAL: the 7 old-app routes all equal the 7 rows of the day file of 2026-12-13`.
  Evidence: the 7 ascent ids of `oldapp/routes/` equal the 7 `source_id` values of the day file of 2026-12-13.
- A source row whose gym is not in the v1 mapping stops the script (first slice, I11). The rule
  holds for day files. `proposed`

## Old-app route fields

An old-app route file has the fields `ascentId`, `colour`, `colour_raw`, `colour2_raw`, `comment`,
`date`, `drills`, `exercise`, `grade`, `kind`, `name`, `project`, `repeat`, `result`, `rope`,
`single_try`, `source`, `tries`, `updated`, `wall` and `wall_raw`. The day file row is the route in
the new format (`given`). The old-app route adds only what the day file row lacks:

- The old-app route gives the result for a day file row with a null result (Sources of slice 2). `given`
- `single_try` is not carried. The route record has no `single_try`: v1 stops on it
  (`inbox/training-inc-v1/scenarios/v1-track.md`, T62 and T66; `tools/import_routes.py` writes none). `given`
- `kind` "warmup", `exercise` and `project` are not carried. The route record has `kind` route or boulder only
  (`04-track/routes.md`, Route record); the day file row holds the kind, and `extra.project`. `given` (the user:
  "this is the correct new format")
- When the old-app route and the day file row hold different values, the day file row wins. This covers the
  comment of the 2 warm-ups: the day file holds "Warmup: silent feet, watch feet" where the old-app route holds
  "Warmup: silent and watch feet". `given`
- `drills` and `tags` of the route record come from the `comment` of the day file row, by the v1 rules
  (`tools/README.md` of v1, route rules: a comment that starts with `Warmup:`, `Warm-up:` or `Ex:`; the drills of
  `mapping/exercises.json`; the comment tags of `mapping/comment-tags.json`). The old-app `drills` are not read.
  `proposed` `PROVISIONAL: the mapping files move into data/import/v1/mapping; Q3`.
  Evidence: for the 3 warm-ups of 2026-12-13, the v1 exercise mapping gives DRILL-001 and DRILL-004, DRILL-001 and
  DRILL-004, and none; the old-app `drills` hold the same lists.
- The result code "RP" and the rope code "TR" map as in the code mapping of Sources of slice 2. `proposed`

## Days

- The seed data `data/seed/track/track_daily.json` is generated from `data/import/oldapp/days/`. It
  is no longer written by hand. `given` (no hand-written seed); `proposed` (the generation)
- An old-app day file has `date`, `done` (a map of item to true), optional `added`, `picks` and `values`,
  and `updated`. The seed day has `date`, `ticks`, `added`, `values`, `notes` and `picks`
  (`app/scripts/days-map.mjs` reads it). `ticks` are the keys of `done` with the value true, in
  the order of the file; the other keys copy; `notes` is empty. `proposed`
  `PROVISIONAL: the order of ticks, and that the field updated is dropped`
- The Days seed (`seed-days.mjs`) loads the generated file unchanged. `proposed`

## Measures

- The seed data `data/seed/track/measures.json` is generated from `data/import/oldapp/tests/`, one
  measure for each test file. `given` (no hand-written seed); `proposed` (the generation)
- A test file has `date`, `pushups_knee`, `pushups_step`, `dead_hang_s`, `slackline_left_s`,
  `slackline_right_s`, `grip_left_kg`, `grip_right_kg`, `plank_s`, `note` and `updated`. `proposed`
  `PROVISIONAL: the mapping below is derived from the one test file and the current seed`
- Each field with a value becomes one result of the measure record (`04-track/measure.md`, Measure
  record): `pushups_knee` with the step "knees" becomes push-ups on knee-push-ups in reps;
  `dead_hang_s` becomes dead-hang in seconds; `slackline_left_s` and `slackline_right_s` become
  slackline-stand, side left and right, in seconds on slackline-board-standing. The unit and the step
  id come from the exercise of the Catalog. A null field gives no result. `proposed`
- The measure of 2026-12-14 keeps its results in the new measure format, and the text of the test `note`
  ("91.6kg") is dropped: the measure `note` is empty. `given` (the user: "keep the new, drop note, keep
  measure"). Whether the weight is a result: `open` (Q4)

## Training note

- The seed data `data/seed/track/notes.json` is generated from `data/import/oldapp/training/`, and a new
  seed script loads it as `climbers/{uid}/notes/{id}`, as the Routes seed does for routes.
  `proposed` `PROVISIONAL: the file name notes.json and the script name seed-notes.mjs`
- An old-app note file has `created`, `date`, `routes` (route ids), `tags` (ids), `text` and `updated`.
  The note record has the nine fields of `04-track/training.md`, Note record, and takes `date`,
  `text`, `tags`, `routes` and `created` from the file. `proposed`
- The old-app note is a manual note: `skill` is null, `origin` is "app" and `chips` is empty. `given`
- The id is `<date>-app-<n>` with n counted from 1 in the order of `created`, so the id of the app form
  holds. `proposed` `PROVISIONAL: the old id (2026-12-13-mxm8d5tvp8r) is dropped`
- The `text` keeps its language. `proposed`
- Each id in `tags` is a skill or a drill of the training catalog, and each id in `routes` is a route of the
  same date in the seed data. The script stops and writes nothing when one is not. `proposed`
  `PROVISIONAL: stop, or drop the tag with a printed line`. Evidence: the one note has the tags DRILL-001 and
  FOOT-001, both in `data/catalog/training-catalog.json`, and the 2 route ids of 2026-12-13.

## Sessions

The sessions follow the first slice (Session record of an import), read from
`data/import/oldapp/sessions/`.

## The command

- `node scripts/import-history.mjs` is the one command. It reads `data/import/` and writes
  `routes.json`, `sessions.json`, `track_daily.json`, `measures.json` and `notes.json` to
  `data/seed/track`. `proposed`
  `PROVISIONAL: the script keeps its name`
- The script writes nothing when any step fails. A second run on the same inputs gives the same bytes.
  `proposed`
- `npm test` fails when a seed file differs from the output of the script on the committed inputs. `proposed`
  (the first slice holds this rule for routes and sessions; see `README.md`, Import history)
- A refresh is: replace the files in `data/import/`, run the command, commit the inputs and the seed
  data. `proposed`

## Open questions of slice 2

The questions Q1, Q2 and Q5 of the first draft are settled (`decisions.md`, 2026-12-21). The numbers stay.

- **Q3 Drills and tags of an imported route.** `open` The route record has `drills` and `tags`, and v1 fills
  them from the comment of the row. The script of the first slice stops on such a comment
  (`app/scripts/import-history.mjs`, the PROVISIONAL line before `out.drills`). 3 of the 7 comments of
  2026-12-13 start with "Warmup:" (9182040, 9182041, 9182043). The user said that single try and the
  pre-processing of notes have moved into the app. Does the import derive `drills` and `tags` from the comment (the
  proposal above), or does the app derive them at read time, so the seed keeps `[]` and `{}`? The route record
  needs no change either way.
- **Q4 Weight of 2026-12-14.** `open` The v1 rule gives a note that holds only a weight the `weight` result and an
  empty note (`inbox/training-inc-v1/tools/README.md`, Measure note). The current `measures.json` holds the
  result weight 91.6 kg, and `decisions.md` (2026-12-21, "The v1 baseline of 2026-12-14 loads as seed data") lists it.
  The answer "keep the new, drop note, keep measure" drops the note. Does the measure keep the weight result 91.6 kg?
- **Q6 Old-app sessions: 3 or 4.** `open` `oldapp/sessions/` of the export holds 3 files (13, 14 and 17
  Dec). `data/import/v1/sessions/` holds 4 (13, 14, 17 and 19 Dec), and the commit `bb5abfc` added the
  19 Dec file. The first slice names 4 in Scope and 3 in I16. Does the refreshed export hold the 4 files,
  and is I16 stale?
