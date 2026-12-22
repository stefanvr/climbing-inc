# Import

Import moves the route history of the old apps into the data of the climber. The map shows Import
as a processing step (`domain-map/open-points.md`, Import). The import builds no screen.

Each item has a status: `given`, `proposed`, `open` or `locked`.

## Scope

- All Track data is app data. The exception is the route history before 2026-12-12: a script
  seeds it from raw 8a.nu and TopLogger files. `locked`
- `data/` shows the history path: the raw files, a script that normalizes them, the classification
  mapping, then the seed into the app. `locked`
- The Track data from 2026-12-12 on (routes, sessions, days, measures and training notes, with the
  classification) is a snapshot, like a backup. It is seeded once, at the switch to this app. It can
  also seed a development environment. `locked`
- The app has no import screen. The import of a day in the app is a later slice (`decisions.md`). `locked`
- `data/seed` holds all data that is seeded until the live release. It also serves local testing
  (`README.md`, seeds). `locked`
- The live data changes only after an approved seed run (`AGENTS.md`, Constraints, Deploy). `locked`

## Folders

```
data/
  import/
    raw/               2026-12-16-ascents.har.json, 2026-12-13-all.json
    mapping/           8a.json, toplogger.json, 8a-classify.csv, exercises.json, comment-tags.json
  samples/logged/      day files of the bookmarklets: sample outputs
  seed/track/          seed files
```

- The folders under `data/import/` are `raw/` and `mapping/`. `locked`
- `data/import/mapping/` also holds the two v1 files that derive `drills` and `tags` from a comment:
  `exercises.json` and `comment-tags.json`. `locked`
- The script reads `data/import/` and writes one seed file. It reads nothing else for routes. `locked`
- `data/samples/logged/` holds the day files of 2026-12-11 (TopLogger), 13, 15, 17 and 19 Dec. They are
  sample outputs of the 8a.nu and TopLogger bookmarklets. The script and the seed do not read them.
  `locked`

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
  `fl` gives flash, `rp` gives redpoint and `att` gives attempt. `locked`
- The repeat rule applies only to a row without a pick: a top-rope ascent without a pick, of a route
  that the climber already sent earlier in the log, is a redpoint. A row with a pick keeps its pick,
  also after an earlier send. `locked`
- A row without a pick, and without an earlier send of its route, keeps an empty result (null). `locked`
- An ascent is a send when its pick is `os`, `fl` or `rp`, or, for a lead ascent, when its result is
  onsight, flash or redpoint. An attempt is never a send (`tools/README.md` of v1, classify_8a.py).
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
- `repeat` is the `repeat` of the normalized row. A non-empty `repeat` cell of the classify file sets
  it to true. `locked`
- `extra` keeps the fields of the record only: `project` and `zlaggable_id`. The other v1 keys
  (sector, set_at, rating, recommended, wall_id, grade_value, tick_type, foreknowledge) are dropped.
  `locked`
- `tries` 0 becomes 1, and `tries` null becomes 1. `locked`

## Seed files

`data/seed/track` holds these files. Other seeds (`README.md`, Measures seed) load such files into the
emulators and, after approval, into the live project. The files are plain JSON in the shape of the
records.

- `routes-history.json` holds the history routes. The script writes it. `locked`
- The snapshot holds the routes, sessions, days, measures and training notes from 2026-12-12 on, with
  the classification. The snapshot routes are in `routes.json`. `locked`
- The snapshot files are fixed files. No script regenerates them. The old-app export and
  `given-results.json` are not in `data/`. `locked`
- The seed of routes loads `routes-history.json` and the snapshot routes together. When a route id is in
  both files, the seed stops, writes nothing and names the id. `locked`
- The Days seed (`seed-days.mjs`) loads `track_daily.json` unchanged. `locked`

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

## Later

The day import in the app and the automatic training notes come later (`decisions.md`).

## Open questions

None.
