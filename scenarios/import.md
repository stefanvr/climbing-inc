# Scenarios: Import

Import turns the raw 8a.nu and TopLogger files into the route history of the seed data (`concept/05-import.md`).
The two day bookmarklets in `tools/` have their own checks (I52, I53).
The scenarios are numbered I1 and up. No scenario needs a screen. The checks run the script on small fixture files
(`app/tests/fixtures/import/`; `data/import/` holds the real inputs) and the seed loads on the Firestore emulator only; the live
data changes only after an approved seed run. A retired id is never used again. A
"route record" is `climbers/{uid}/routes/{id}`; a "session record" is `climbers/{uid}/sessions/{date}`.

## Script

- **I1** Given fixture raw files with 8a.nu ascents and TopLogger climbs, a classify file and the mapping files.
  When the script runs, then it writes `routes-history.json` to the output folder and no other file, and the app shows no
  import screen. `locked`
- **I2** Given the same input. When the script runs a second time, then the output has the same bytes. The real inputs
  of `data/import/` behave the same. `locked`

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
- **I9** Given the seed data. Then every route of `routes-history.json` and of the snapshot `routes.json` has exactly the
  keys of the route record and passes the security rules of routes (`concept/04-track/routes.md`, Route record). The seed
  load of the routes on the emulator stores both files together, and a second load changes nothing. `locked`
- **I10** Given a row with `tries` null. Then the route has `tries` 1. `locked`
- **I11** Given an 8a.nu row of the crag `ivy-nl` and a TopLogger row with a gym id of the v1 mapping. Then each
  route has the `gym` and the `gym_slug` that the v1 mapping gives. A row whose gym id the mapping lacks stops the
  script, and it writes nothing (v1 rule). `locked`
- **I12** Given a row with a wall and a colour that the v1 mapping knows. Then the route has the `wall_chip` and the
  `colour_chip` of the mapping. Given a wall or a colour that the mapping lacks. Then the field is null, and the script
  prints a line for it (v1 rule). `locked`
- **I13** Given a row with an `extra` that holds more keys than the record. Then the route `extra` holds `project` and
  `zlaggable_id` only. `locked`
- **I14** Given a raw row with `repeat` true, and a classify row with a non-empty `repeat` cell. Then the route has
  `repeat` true. `locked`
- **I15** Given the same date in the 8a.nu file and in the TopLogger file. Then the history holds the TopLogger rows of that
  date and no 8a.nu row of it. `locked`
- **I38** Given a comment "Warmup: silent feet, watch feet" with the tag "CL:3". Then the route has `drills`
  ["DRILL-001", "DRILL-004"] and `tags` `{lead_confidence: 3}`. Given the comment "Ex: silent, free" and "Warmup: free".
  Then `drills` holds the drills of the mapped parts and is [] for "free". An unmapped exercise, a tag value outside its range
  and an unknown tag code add nothing and print a line. `locked`

## Normalize and the cut

- **I41** Given raw 8a.nu ascents of the types `go`, `f`, `os` and `rp`, a project, a route name equal to the gym name, and a
  TopLogger boulder and lead climb. Then the rows follow the v1 normalize rules (`concept/05-import.md`, Normalize): an
  unfinished lead climb and a project are attempts, the types give flash, onsight and redpoint, the name equal to the gym
  name is null, the grade has lower case, the comment is trimmed, a boulder has the kind "boulder" and no rope. `locked`
- **I42** Given rows dated before, on and after 2026-12-12. Then `routes-history.json` holds only the rows dated before
  2026-12-12, newest date first. `locked`
- **I43** Given an ascent id that two pages of the HAR hold. Then the history holds it once. Given two raw files with the same
  ascent id. Then the later file name wins. `locked`
- **I44** Given a missing raw file, a file of the wrong shape, a file that is no JSON, a classify file with another header, or a
  row with a grade that the security rules refuse. Then the script stops, writes nothing and names the cause. `locked`

## Seed of the routes and the folders

- **I33** Given a committed `routes-history.json` that differs from the script output on the committed inputs. When
  `npm test` runs, then it fails and names the file. `locked`
- **I34** Given the seed files. When the Dev seed runs on the emulators, then the days, measures, routes (history and snapshot),
  sessions and notes of the seed are stored, and a second load changes nothing. `locked`
- **I40** Given the real inputs of `data/import`. Then no exercise is UNMAPPED, and the exercise names map to their drills. `locked`
- **I45** Given a route id that is in `routes-history.json` and in `routes.json`. When the route seed runs, then it stops,
  writes nothing and names the id. `locked`
- **I46** Given the folder `data/`. Then `data/import/` holds `raw/` and `mapping/` only, with the five mapping files, the
  day files are in `data/samples/logged/`, and no old-app export, `given-results.json` or `v1/` folder exists. `locked`
- **I47** Given the raw files. Then they hold no header, cookie, token or e-mail address, and the 8a.nu user id in the urls is
  `<user>`. `locked`
- **I48** Given the snapshot files. Then the routes, sessions, days, measures and notes in them are dated 2026-12-12 or
  later. `locked`
- **I49** Given the snapshot sessions. Then each passes the security rules of sessions, and the seed load of the sessions
  on the emulator stores them, and a second load changes nothing. `locked`
- **I50** Given the snapshot notes. Then each passes the security rules of notes, and the seed load of the notes on the
  emulator stores them, and a second load changes nothing. `locked`
- **I51** Given the repository. Then `data/maintained/` holds `basecamp.json` and `plan.json`, the old folders of the two files
  do not exist, and no live script, source, test, spec or scenario names them. `locked`

## Day bookmarklets

- **I52** Given the fixture ascents of 8a.nu. When `mapDay` of `tools/8a-day.js` runs for a date, then the day data holds the source
  "8a.nu", the date and the routes of that date only, with the keys, the rope, the result and the project rule of
  `tools/8a-day.md`, and the script reads one page of 50 ascents. `locked`
- **I53** Given the fixture try logs of TopLogger and a fake fetch and fake storage. When `mapDay` and `main` of
  `tools/toplogger-day.js` run, then the day data holds one route per climb per date with the tries, the result, the rope and the
  grade of `tools/toplogger-day.md`, the output holds no token and no user id, and an expired login copies nothing. `locked`

## Retired

The ids below belonged to the old-app import, the day files and the generated sessions, days, measures and notes. The rules
are gone (`concept/05-import.md`, Seed files). No id is used again.

- **I16**, **I17**, **I18**, **I19**, **I20** to **I32**, **I35** to **I37** and **I39**. `retired`

I16 and I30 (the record rules of the sessions and notes) continue as I49 and I50, on the snapshot files.
