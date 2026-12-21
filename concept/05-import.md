# Import

Import moves the history of the old apps into the data of the climber. This part holds the
first slice, "history as seed". The map shows Import as a processing step
(`domain-map/open-points.md`, Import). The first slice builds no screen.

Each item has a status: `given`, `proposed`, `open` or `locked`.

## Scope

- A Node script in `app/scripts` turns the v1 route history from 8a.nu and TopLogger into seed
  data in `data/seed/track`. `locked`
- The app gets no import screen in this slice. The import of a day in the app is a later slice.
  `locked`
- `data/seed` holds all data that is seeded until the live release. It also serves local testing
  (`README.md`, seeds; `decisions.md`). `locked`
- The old-app sessions (3 records) load as seed data too. `locked`
- The old-app days (5 records) are already in `data/track/track_daily.json`. That file moves to
  `data/seed/track` in a parallel build. Import adds nothing for the days. `locked`
- The 7 old-app routes and the old-app training note stay deferred (`decisions.md`). `locked`
- The live data changes only after an approved seed run (`AGENTS.md`, Constraints, Deploy).
  `locked`

## Sources

- The 8a.nu ascents: the normalized log of v1 (`8a.json`, 724 rows) and the classify file
  (`8a-classify.csv`, 529 top-rope rows with the pick of the climber). `given`
- The TopLogger climbs: the normalized log of v1 (`toplogger.json`, 29 rows). `given`
- The old-app sessions: the 3 session files of the old-app capture (13, 14 and 17 Dec 2026). `given`
- The v1 inputs are copied once into the repo, under `data/import/v1/`: `8a.json`, `8a-classify.csv`,
  `toplogger.json`, the 3 old-app session files, and the v1 mapping files that the script needs. The
  checks use small fixture files. `locked`
- On a date that both sources hold, the TopLogger rows win and the 8a.nu rows of that date are
  dropped, as in v1. `locked`

## Result of a route

- The result of an imported route comes from the pick of the climber in the classify file:
  `os` gives onsight, `fl` gives flash, `rp` gives redpoint and `att` gives attempt. `locked`
- A top-rope ascent of a route that the climber already sent earlier in the log is a redpoint
  (the v1 repeat rule). `locked`
- A row without a pick keeps an empty result (null). `locked`
- An ascent is a send when its pick is `os`, `fl` or `rp`, or, for a lead ascent, when its result is
  onsight, flash or redpoint. An attempt is never a send (`tools/README.md` of v1, classify_8a.py).
  `given`

## Route record of an import

An imported route has the fields of the route record (`04-track/routes.md`, Route record). The
rules below name what differs from a route that the app writes.

- `source` is "8a.nu" or "toplogger". `PROVISIONAL: the source values.`
- `source_id` of an 8a.nu route is the ascent id, as text. `source_id` of a TopLogger route is the
  climb id text. `PROVISIONAL: the TopLogger source_id.`
- The id is `<date>-8a<source_id>` for 8a.nu and `<date>-tl<source_id>` for TopLogger. The id starts
  with the date, so the security rules accept it. `PROVISIONAL: the route ids.`
- The other fields follow the v1 `import_routes.py` rules (`tools/README.md` of v1, row rules) and the v1
  mapping files, also for the gym (`gym`, `gym_slug`), the wall and the colour. `locked`
- `repeat` is the `repeat` of the normalized row. A non-empty `repeat` cell of the classify file sets it
  to true. `locked` (the v1 rules decide it)
- `extra` keeps the fields of the record only: `project` and `zlaggable_id`. The other v1 keys (sector,
  set_at, rating, recommended, wall_id, grade_value, tick_type, foreknowledge) are dropped. `locked`
- `tries` 0 becomes 1, and `tries` null becomes 1. `PROVISIONAL: the tries of 0.` The rule for null is `locked`.

A second run changes nothing: the same input gives the same ids and the same data.
`PROVISIONAL: idempotence is the rule of the other seeds; the record does not say it.`

## Session record of an import

An imported session has the fields of the session record (`04-track/session.md`, Session record).

- `date`, `intensity`, `additions`, `feel`, `lead_confidence`, `symptoms` and `note` come from the
  old-app session file. `given`
- As in v1: `location` is the base location (IVY Climbing). The script takes the id and the `gym_slug`
  from `data/basecamp/basecamp.json` (`setup.base_location_id` and the `gym` of that location).
  `focus` is lower case. `planned_focus`, `planned_intensity`, `planned_additions` and `updated` are
  dropped. `locked`

## Seed data

- The script writes the route seed data to `data/seed/track`. `PROVISIONAL: the file names
  routes.json and sessions.json.`
- The seed data is plain JSON in the shape of the records. Other seeds (`README.md`, Measures
  seed) load such files into the emulators and, after approval, into the live project.
  `PROVISIONAL: the load scripts of routes and sessions follow the Measures seed.`

## Later

The day import in the app, the old-app routes, the old-app training note and the automatic training
notes come later (`decisions.md`).

## Open questions

None. The questions of the first draft are settled (`decisions.md`, 2026-12-21).
