# Scenarios: Import

Import turns the raw 8a.nu and TopLogger files into the route history of the seed data (`concept/05-import.md`).
The two day bookmarklets in `tools/` have their own checks (I52, I53).
The scenarios are numbered I1 and up. The scenarios I54 and up (Day import) include the Session view; the others need no screen. The checks run the script on small fixture files
(`app/tests/fixtures/import/`; `data/import/` holds the real inputs) and the seed loads on the Firestore emulator only; the live
data changes only after an approved seed run. A retired id is never used again. A
"route record" is `climbers/{uid}/routes/{id}`; a "session record" is `climbers/{uid}/sessions/{date}`.

## Script

- **I1** Given fixture raw files with 8a.nu ascents and TopLogger climbs, a classify file and the mapping files.
  When the script runs, then it writes `routes-history.json` to the output folder and no other file. `locked`
- **I2** Given the same input. When the script runs a second time, then the output has the same bytes. The real inputs
  of `data/import/` behave the same. `locked`

## Result

- **I3** Given classify picks `os`, `fl`, `rp` and `go`. Then the routes have the results onsight,
  flash, redpoint and go, in that order. `locked`
- **I4** Given a top-rope ascent with a pick, of a route that the climber sent earlier in the log. Then it
  keeps its pick. Given a top-rope ascent without a pick, of a route that the climber sent earlier. Then its
  result is redpoint. Given an earlier ascent that is only a go. Then the later ascent without a pick has
  the result null. `locked`
- **I5** Given a row without a pick and without an earlier send of its route. Then the route has the result null. `locked`

## Route record

- **I6** Given an 8a.nu ascent with the ascent id 9181041 on 2026-12-11. Then the route has the id
  `2026-12-11-8a9181041`, the `source` "8a.nu" and the `source_id` "9181041". `locked`
- **I7** Given a TopLogger climb with the climb id `ds9wswe7vgetvzesia0xn` on 2026-12-08. Then the route has
  the id `2026-12-08-tlds9wswe7vgetvzesia0xn`, the `source` "toplogger" and the `source_id` the climb id text. `locked`
- **I8** Given a row with `tries` 0. Then the route has no `tries`: the record has 22 keys. `locked`
- **I9** Given the seed data. Then every route of `routes-history.json` and of the snapshot `routes.json` has exactly the
  keys of the route record and passes the security rules of routes (`concept/04-track/routes.md`, Route record). The seed
  load of the routes on the emulator stores both files together, and a second load changes nothing. `locked`
- **I10** Given a row with `tries` null. Then the route has no `tries`. `locked`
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
  unfinished lead climb and a project are a go (the result "go"; the day data says "go", and an old day file "attempt"), the types give flash, onsight and redpoint, the name equal to the gym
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
- **I48** Given the snapshot files. Then the routes, sessions, days, measures and historic notes in them are dated 2026-12-12 or
  later. `locked`
- **I49** Given the snapshot sessions. Then each passes the security rules of sessions, and the seed load of the sessions
  on the emulator stores them, and a second load changes nothing. `locked`
- **I50** Given `routes.json` and the historic notes of `notes-source.json`. Then the notes seed builds one automatic note for each
  date of `routes.json` (id `<date>-auto`, origin "auto", every route of the date, the tags and approaches that the app gives), with
  the texts of the historic notes of that date joined with a blank line; no historic note is a record of its own. Each built note passes
  the security rules of notes, the seed load on the emulator stores them, and a second load changes nothing. `locked`
- **I51** Given the repository. Then `data/maintained/` holds `basecamp.json` and `plan.json`, the old folders of the two files
  do not exist, and no live script, source, test, spec or scenario names them. `locked`

## Go-live scripts

- **I73** Given a climber with data in every collection (also a collection that the seed never writes, a nested collection and a
  document that holds only a subcollection) and a second climber. When `clean-live.mjs` runs without `--yes`, then it prints the
  number of documents of each collection, deletes nothing and writes no backup. With `--yes` it writes one JSON file for each
  collection, `climber.json`, `plan.json` and `manifest.json` to a folder outside the repository (default
  `~/climbing-inc-backups/<UTC time>/`), reads them back and compares their counts with the counts that it read, and only then deletes the
  climber record, every collection below it and the plan record. A backup that fails, does not match or would overwrite a file leaves
  every document in place and exits 1. The second climber stays. With one emulator host set, or no account, it exits 1 and
  writes nothing. `locked` (user, 2026-12-23: the backup protects against a mishap), `PROVISIONAL: the file layout of the backup, the timestamp as {"__timestamp"}.`
- **I74** Given the seed data and the database of one climber. When `compare-live.mjs` runs, then for each area (basecamp, plan,
  days, measures, sessions, routes, notes, gym route lists) it prints the counts in the repository and in the database, the ids only in the repository,
  the ids only in the database and the ids that differ with their fields. Right after the seed scripts it reports no difference and exits 0;
  after a changed, a missing or an extra record it exits 1. The gym route lists are not seeded: the area lists them and counts for no
  difference. The script only reads. `locked` (user, 2026-12-23)
- **I75** Given the seed files of `data/seed/track`. Then they hold the agreed content: five sessions (13, 14, 17, 19, 22 Dec), ten
  days (13 and 15 to 23 Dec) as day records, 33 routes of `routes.json` (7, 7, 5, 5 and 9 on 13, 15, 17, 19 and 22 Dec), the comment of
  each route equal to the comment of its row in the sample file of its date, the seven hand-picked results, the gym route id and the result of
  each 22 Dec route, and five automatic notes with the historic text of 13 Dec. `locked`

## Day bookmarklets

- **I52** Given the fixture ascents of 8a.nu. When `mapDay` of `tools/8a-day.js` runs for a date, then the day data holds the source
  "8a.nu", the date and the rows of that date only, newest ascent id first, with the keys, the rope, the result, the name rule and
  the project rule of `tools/8a-day.md`, and the script reads one page of 50 ascents. `locked`
- **I53** Given the fixture try logs of TopLogger and a fake fetch and fake storage. When `mapDay` and `main` of
  `tools/toplogger-day.js` run, then the day data holds one row per climb per date (a boulder is a row of kind boulder) with the `tries` of the climb that day, the result, the rope and the
  grade of `tools/toplogger-day.md`, the output holds no token and no user id, and an expired login copies nothing. `locked`

## Day import

The day import of Session > Routes (`concept/05-import.md`, Day import). The checks use the fixtures in
`app/tests/fixtures/route-import/` (a mapping and a day file of each source, in the shape of the bookmarklets); the real mapping files pass
I63 and I67.

- **I54** Given a pasted text. When Read runs, then day data of 8a.nu or TopLogger with a valid date and a list of rows
  gives a preview. Another text (not JSON, another source, a date that does not exist, no list of rows, a row without a
  `source_id` or a `kind`, a boulder of 8a.nu, a list under the name `routes`) gives the line "This is not day data of 8a.nu or TopLogger. Copy it again with the bookmarklet." and no preview.
  A day without a row gives "No routes for <date>.". `locked`
- **I55** Given 8a.nu day data. Then the rows are in the order of the ascent id, oldest first. The rope and the result are those
  of the day data; a project ascent is a go (the day data says "go", and an old day file "attempt"; the record says "go"). A row without a result has the four
  result buttons Onsight, Flash, Redpoint and Go, also a lead route. `locked`
- **I56** Given TopLogger day data. Then the rows are the routes and then the boulders. A route starts at the `rope` of its
  row, and the climber can change it. The result comes from the day data; a row without a result has the four result buttons, as in I55. A boulder is a
  route record of kind boulder without a rope. The wall is the raw wall name and has no chip. `locked`
- **I57** Given a row with a gym that the mapping lacks, a grade that is no grade of the app, or no grade. Then the row shows one line ("Gym <name> is not known.", "<grade> is not a grade of the app. Not imported.", "Unknown
  grade. Not imported."), its Import tick is off and disabled, and the other rows import. `locked`
- **I58** Given rows with a wall, colours, a drill comment and a comment tag. Then the chips, the drills and the tags follow the
  mapping files of the seed import. A warm-up or exercise row shows the tag "warm-up: <text>" or "exercise: <text>", and "no drill
  link" when no drill matches. The saved route line does not show the tag. `locked`
- **I59** Given a record of a row. Then it has the 22 keys of the route record and the id `<date>-8a<source_id>` or
  `<date>-tl<source_id>`. A re-import writes the same ids, marks the rows "saved", and starts from the result and the rope that
  the climber picked before. `locked`
- **I60** Given a TopLogger day on a date that holds 8a.nu routes. Then the preview says "Replaces <n> 8a.nu routes of this
  date." and the save deletes them, through the route store. A day of boulders only deletes none. Given an 8a.nu day on a date
  that holds TopLogger routes. Then it has no rows, and the line says "<n> TopLogger routes of this date. The 8a.nu routes are
  left out." `locked`
- **I61** Given the rows with their picks. Then the button says "Save <n> routes" with the ticked rows that can import, it stays
  disabled while a ticked row has no result, and the line says "Pick a result for each route (<n> left)." The save writes the
  picks. `locked`
- **I62** Given the records of both sources and a boulder. When they are written to Cloud Firestore, then the security rules of
  the routes accept them, also a second write of the same ids. A record without a gym slug is refused. `locked`
- **I63** Given the seed script. Then it imports the mapping rules from the module of the day import, and the rules give the
  stored drills and tags of every route of `routes-history.json`. `locked`
- **I64** Given Session on a date. Then the tab "Import" of the route logging card (I68) shows one paste box with a text area and
  the button "Read". A paste alone saves nothing. Read shows one row per route; a text that is no day data gives its line under
  Read. `locked`
- **I65** Given day data of another date than the Session date. Then the box says "This data is of <date>." with "Go to <date>"
  and "Cancel". Cancel clears the preview. Go shows that date, and the preview shows. `locked`
- **I66** Given a preview. Then each row has the tick "Import" (on). Save writes the ticked routes one after another, says
  "Saved <n> routes.", closes the box and shows the routes in the list. A failed write says "Saved <k> of <n> routes. Save again
  to retry." and keeps the preview; a second save writes the same docs. At 375 px the page has no horizontal scroll. `locked`
- **I67** Given the six day files of `data/samples/logged`, real outputs of the bookmarklets, and the real mapping files. Then Read
  gives a day of each file with its source and date, and the rows are 5 (TopLogger, 2026-12-11), 7 (13 Dec), 7 (15 Dec), 5 (17 Dec),
  5 (19 Dec) and 9 (22 Dec, Alpamayo, no comments), each one a row that can import. The comment of each row stays as the site gives it; the import parses it (the text, the
  tags, the drills and the tag of the row). `locked`

- **I68** Given Session on a date at a gym location. Then below the list a row of two chips, "Add" and "Import", has neither
  pressed at the start, and no form and no paste box show. A press on "Add" makes it pressed and shows the form fields at once, with
  no fold button "Add route"; a second press on "Add" unpresses it and hides the form. A press on "Import" makes it the only pressed
  chip, shows the paste box and hides the form. A press on a route line to change it presses "Add" and shows the route in the form.
  A saved import leaves no chip pressed. The choice stays while the view lives. Both chips are 44 px high, and at 375 px and 320 px
  the page has no horizontal scroll. `locked`,
  `PROVISIONAL: at the start no form shows; a press on the pressed chip unpresses it; a saved import returns to no chip pressed.`

- **I69** Given a preview whose rows carry drill comments, and the fake route store and note store. When the climber presses Save,
  then the routes are written first, then the one automatic note of the date (N20) with every saved route, also a route without a drill
  ("free", "fast"), the tags of the drills and the approaches of the comments. A row that the date held before ("saved") adds nothing to
  the note, and a new route after a saved row keeps its own approach and drills. A second import of the date adds its routes to the same note. A failed note write adds "The training notes are not all written. Rebuild notes in Training repairs them." to the result line, and the routes stay
  saved. The add form creates no note. `locked`, `PROVISIONAL: a saved row adds nothing to the note; the failure wording.`
- **I70** Given the six day files of `data/samples/logged`, the real mapping files and the real training catalog. Then the note of each
  date lists all its routes, with these tags and chips: 13 Dec routes 9182040 and 9182041, tags FOOT-001, DRILL-001, FOOT-002, DRILL-004 (in
  catalog order), chip Warmup; 15 Dec routes 9187924 and 9187930, tag FOOT-001 and DRILL-001, chip Ex, none for "fast"; 17 Dec one route
  each for MOV-002 (DRILL-007) and BODY-001 (DRILL-008), chip Warmup; 19 Dec FOOT-005 (DRILL-006, routes 9193462 and 9193463, chip Ex, "edge
  inside" and "edge outside") and MOV-003 (DRILL-009); the TopLogger day and the 22 Dec day give a note with their routes and no tags. The mapping reads
  "edge inside" as DRILL-006. `locked`
- **I71** Given a row whose comment, with its tags stripped, is text that does not start with `Warmup:`, `Warm-up:` or `Ex:`. Then
  the hint line of the row says "note: <text>", after the tag if any, and joined with " · " to the other hints. A comment of tags
  only, an empty comment and a drill comment give no note. At 375 px the page has no horizontal scroll. `locked`
- **I72** Given an 8a.nu day row whose `extra.zlaggable_id` is a whole number. Then the saved route holds that number in
  `extra.zlaggable_id`, so Gym routes shows the log. A row without a whole-number id and a TopLogger row hold null. `extra` holds
  `project` and `zlaggable_id` only. `locked`

- **I76** Given comments with a line that starts with "Note:" (any case, spaces before the colon allowed): a drill comment ("Warmup: <drill>" and a Note: line),
  a plain comment and a Note: line, a Note: line without text, and a drill comment without a Note: line. Then the note is the text after
  "Note:" of each such line, trimmed; the plain text (when the comment is no drill comment) and the Note: lines join with a single space, in comment
  order; a drill comment gives its Note: lines only; an empty Note: line gives no note. A Note: line is no drill text: the drills and the approach
  stay as without it, and no unknown-exercise report comes. The hint line of the preview row says "note: <text>" with the same rule. `locked`,
  `PROVISIONAL: "Note:" matches in any case with spaces before the colon; the parts join with a space; an empty Note: line gives no note.`

- **I78** Given a day file whose row has more than 1 `tries` (a TopLogger climb, or an 8a.nu ascent). When the climber pastes it, then the file is
  refused as a whole with one line that names the climb ("<climb> has <n> tries. Log each go as its own route. Nothing is imported."), no preview
  shows and nothing is saved. A `tries` of 0, 1 or none passes, and the import ignores the value: no saved route holds `tries`. `locked` for
  TopLogger (user, backlog 93), `PROVISIONAL: 8a.nu reject rule is a director default`, `PROVISIONAL: the wording of the line`

## Migration of tries

- **I79** Given a climber with routes that hold `tries` and routes that do not, and a second climber with the same routes. When
  `migrate-tries.mjs <email>` runs without `--yes`, then it prints the number of routes, the number of routes with `tries` and the id of each such
  route, and writes nothing. With `--yes` it deletes the field `tries` from those routes only, keeps every other field and record, and leaves the
  second climber as it is. A second run finds nothing to change and writes nothing. With one emulator host set, or no account, it exits 1 and
  writes nothing. `locked` (user, backlog 93: a dry-run-first migration takes `tries` out of the live records)

## Retired

The ids below belonged to the old-app import, the day files and the generated sessions, days, measures and notes. The rules
are gone (`concept/05-import.md`, Seed files). No id is used again.

- **I16**, **I17**, **I18**, **I19**, **I20** to **I32**, **I35** to **I37** and **I39**. `retired`

I16 and I30 (the record rules of the sessions and notes) continue as I49 and I50, on the snapshot files.
