# Scenarios: Import

Import turns the v1 history into seed data (`concept/05-import.md`). The scenarios are numbered I1
and up. No scenario needs a screen. The checks run the script on small fixture files (`data/import/v1/` holds the real inputs) and the seed
loads on the Firestore emulator only; the live data changes only after an approved seed run. A
"route record" is `climbers/{uid}/routes/{id}`; a "session record" is `climbers/{uid}/sessions/{date}`.

## Script

- **I1** Given a fixture log with 8a.nu ascents and TopLogger climbs, and a classify file. When the
  script runs, then it writes the seed data of the routes to `data/seed/track`, and the app shows no
  import screen. `locked`
- **I2** Given the same input. When the script runs a second time, then the output has the same bytes. `locked`

## Result

- **I3** Given classify picks `os`, `fl`, `rp` and `att`. Then the routes have the results onsight,
  flash, redpoint and attempt, in that order. `locked`
- **I4** Given a top-rope ascent with a pick, of a route that the climber sent earlier in the log. Then it
  keeps its pick. Given a top-rope ascent without a pick, of a route that the climber sent earlier. Then its
  result is redpoint. Given an earlier ascent that is only an attempt. Then the later ascent without a pick has
  the result null. `locked`
- **I5** Given a row without a pick and without an earlier send of its route. Then the route has the result null. `locked`

## Route record

- **I6** Given an 8a.nu ascent with the ascent id 9181041 on 2026-12-11. Then the route has the id
  `2026-12-11-8a9181041`, the `source` "8a.nu" and the `source_id` "9181041". `locked`
- **I7** Given a TopLogger climb with the climb id `ds9wswe7vgetvzesia0xn` on 2026-12-11. Then the route has
  the id `2026-12-11-tlds9wswe7vgetvzesia0xn`, the `source` "toplogger" and the `source_id` the climb id text. `locked`
- **I8** Given a row with `tries` 0. Then the route has `tries` 1. `locked`
- **I9** Given the seed data. Then every route has exactly the keys of the route record and passes
  the security rules of routes (`concept/04-track/routes.md`, Route record). The seed load of the
  routes on the emulator stores them, and a second load changes nothing.
- **I10** Given a row with `tries` null. Then the route has `tries` 1. `locked`
- **I11** Given an 8a.nu row of the crag `ivy-nl` and a TopLogger row with a gym id of the v1 mapping. Then each
  route has the `gym` and the `gym_slug` that the v1 mapping gives. A row whose gym id the mapping lacks stops the
  script, and it writes nothing (v1 rule). `locked`
- **I12** Given a row with a wall and a colour that the v1 mapping knows. Then the route has the `wall_chip` and the
  `colour_chip` of the mapping. Given a wall or a colour that the mapping lacks. Then the field is null, and the script
  prints a line for it (v1 rule). `locked`
- **I13** Given a row with an `extra` that holds more keys than the record. Then the route `extra` holds `project` and
  `zlaggable_id` only. `locked`
- **I14** Given a normalized row with `repeat` true, and a classify row with a non-empty `repeat` cell. Then the route has
  `repeat` true. `locked`
- **I15** Given the same date in the 8a.nu log and in the TopLogger log. Then the seed data holds the TopLogger rows of that
  date and no 8a.nu row of it. `locked`

## Sessions

- **I16** Given the 3 old-app sessions of 2026-12-13, 2026-12-14 and 2026-12-17. Then the seed data holds 3
  session records with the key `{date}`, and each passes the security rules of sessions. The `date`, `intensity`,
  `additions`, `feel`, `lead_confidence`, `symptoms` and `note` equal the old-app file. `locked`
- **I17** Given the old-app sessions. Then `location` is the id of the base location of `data/basecamp/basecamp.json`
  and `gym_slug` is its gym slug. `focus` is lower case ("projecting", "endurance", "technique"). The record has none of
  `planned_focus`, `planned_intensity`, `planned_additions` and `updated`. `locked`

## Days and deferred data

- **I18** Superseded by I24 and I25 (slice 2). `retired`
- **I19** Superseded by I24 to I31 (slice 2). `retired`

## Slice 2: full import from a refreshed export

The scenarios I20 and up check `concept/05-import.md`, Slice 2. They run on small fixture files in the layout
of `data/import/`. Each has the status `proposed`.

- **I20** Given a day file of 8a.nu with 3 rows, dated after the last date of the v1 log. When the script runs, then the
  seed routes hold 3 more routes with the ids `<date>-8a<source_id>`, and the record rules of I6 to I14 hold for them. `proposed`
- **I21** Given a day file of TopLogger with 2 rows. Then the seed routes hold 2 routes with the ids `<date>-tl<source_id>`,
  `source` "toplogger" and the gym of the v1 mapping. `proposed`
- **I22** Given a day file and the v1 log that hold the same id, with a different grade. Then the seed holds one route with
  that id, and it has the grade of the day file. `given`
- **I23** Given an 8a.nu day file and a TopLogger day file of the same date. Then the seed holds the TopLogger routes of the
  date and no 8a.nu route of it. `proposed`
- **I24** Given 3 old-app day files. Then `track_daily.json` holds 3 days; each `ticks` list holds the keys of `done` with the
  value true, and `added`, `values` and `picks` equal the file. Given the 5 old-app day files of the export (13, 15, 16, 17
  and 18 Dec). Then the generated `track_daily.json` equals the committed one. `proposed`
- **I25** Given an old-app test file with push-ups 13 on the step "knees", dead-hang 22, slackline left 5 and right 10, and
  null grip and plank values, and the note "91.6kg". Then the measure has 4 results with `{id, side, value, step, unit}`, none for grip
  and plank, and an empty note. `proposed` `PROVISIONAL: the weight result; Q4`
- **I26** Given a day file row with the result null and an old-app route of the same ascent id with the result "attempt".
  Then the route has the result attempt. Given the old-app result "RP". Then the route has the result redpoint. `proposed`
  `PROVISIONAL: the code mapping`
- **I27** Given a day file row with the result "redpoint" and an old-app route of the same ascent id with the result
  "attempt". Then the route has the result redpoint. Given an old-app route with the result "attempt" and a `given-results.json`
  entry "onsight" for the same id. Then the result is attempt. `proposed` `PROVISIONAL: the order of precedence`
- **I28** Given a day file row with the result null, a top-rope rope, no old-app route, and an earlier send of the route in the
  seed, and no `given-results.json` entry. Then the result is redpoint (repeat rule). Given no earlier send. Then the result is
  null. `proposed` `PROVISIONAL: the order of precedence`
- **I29** Given an old-app route with `exercise` "free", `kind` "warmup", `project` false and `single_try` false. Then the route
  has none of these as a key, and `kind` is the kind of the day file row. Given an old-app route with a comment that differs
  from the day file row. Then the route has the comment of the day file row. `given`
- **I36** Given the entries of `given-results.json`: `2026-12-15-8a9187933` onsight, `2026-12-15-8a9187931` onsight and
  `2026-12-19-8a9193678` attempt, and day file rows of these ids with the result null. Then the routes have these results.
  `proposed` `PROVISIONAL: the file layout`
- **I37** Given a file in `logged/` with two day documents, of two dates. Then the seed holds the routes of both. Given two
  equal documents of one source and date. Then the routes count once. Given two different documents of one source and date.
  Then the script stops and writes nothing. `proposed` `PROVISIONAL: more than one document in a file`
- **I38** Given a day file row with the comment "Warmup: silent feet, watch feet". Then the route has `drills`
  ["DRILL-001", "DRILL-004"]. Given the comment "Warmup: free". Then `drills` is []. Given an old-app route with other
  `drills`. Then they are not read. `proposed` `PROVISIONAL: Q3`
- **I39** Given an old-app route with an ascent id that no day file or log holds. Then the script stops and writes nothing.
  `proposed` `PROVISIONAL: stop, or ignore with a printed line`
- **I30** Given an old-app training note of 2026-12-13 with tags ["DRILL-001", "FOOT-001"] and 2 route ids of that date.
  Then `notes.json` holds one note with the id `2026-12-13-app-1`, the nine fields of the note record, the tags and the routes
  of the file, and passes the security rules of notes. `origin` is "app", `skill` is null and `chips` is empty. `given`
- **I31** Given a note with a tag that is not in the training catalog, or a route id that the seed lacks. Then the script
  stops and writes nothing. `proposed` `PROVISIONAL: stop, or drop the tag`
- **I32** Given the inputs of `data/import/`. When the script runs twice, then both runs give the same bytes in the 5 seed
  files (`routes.json`, `sessions.json`, `track_daily.json`, `measures.json`, `notes.json`). Given a failing step (a gym that
  the mapping lacks). Then the script writes none of the 5 files. `proposed`
- **I33** Given a committed seed file that differs from the script output on the committed inputs. When `npm test` runs,
  then it fails and names the file. `proposed`
- **I34** Given the seed after the script. When the Dev seed runs on the emulators, then the days, measures, routes, sessions
  and notes of the seed are stored, and a second load changes nothing. `proposed`
- **I35** Given the old-app sessions folder with 4 files. Then `sessions.json` holds 4 session records. `proposed`
  `PROVISIONAL: 3 or 4; Q6, and I16 holds 3`
