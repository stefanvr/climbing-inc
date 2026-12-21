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
  `PROVISIONAL: idempotence is the rule of the other seeds.`

## Result

- **I3** Given classify picks `os`, `fl`, `rp` and `att`. Then the routes have the results onsight,
  flash, redpoint and attempt, in that order. `locked`
- **I4** Given a top-rope ascent of a route that the climber sent earlier in the log. Then its result
  is redpoint. Given an earlier ascent that is only an attempt. Then the later ascent keeps its pick. `locked`
- **I5** Given a row without a pick. Then the route has the result null. `locked`

## Route record

- **I6** Given an 8a.nu ascent with the ascent id 9181041 on 2026-12-11. Then the route has the id
  `2026-12-11-8a9181041`, the `source` "8a.nu" and the `source_id` "9181041".
  `PROVISIONAL: the source value, the source_id and the id form.`
- **I7** Given a TopLogger climb with the climb id `ds9wswe7vgetvzesia0xn` on 2026-12-11. Then the route has
  the id `2026-12-11-tlds9wswe7vgetvzesia0xn`, the `source` "toplogger" and the `source_id` the climb id text.
  `PROVISIONAL: the source value, the source_id and the id form.`
- **I8** Given a row with `tries` 0. Then the route has `tries` 1. `PROVISIONAL: the tries of 0.`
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

- **I18** Given the 5 old-app days. Then Import writes nothing for them: they are in
  `data/seed/track/track_daily.json` (after the parallel move) and the Days seed loads them. `locked`
- **I19** Given the seed data after Import. Then it holds no old-app route and no training note. `locked`
