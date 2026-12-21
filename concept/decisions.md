# Decision log

Options for the project that the user rejected, deferred or accepted. Read this
log before you propose a change. A deferred row names the condition to revisit it.

| date | option | status | reason, or condition to revisit |
|---|---|---|---|
| 2026-12-18 | Drill lock state from climber-inc (`check_status`, `long_status`, `status`) in the catalog data or the Catalog view | rejected | Content is decided when it moves into the app (`AGENTS.md` › Purpose). |
| 2026-12-19 | The Catalog group does not show the gym list (v1) | rejected | The user wants a Gyms view, which may grow a map later. |
| 2026-12-21 | The Catalog tab "Location" holds the gym list as its sub section "Gyms" | accepted | The domain map names the Catalog zone "Location". The glossary term Location (the Basecamp place) stays; the Catalog view has its own entry. |
| 2026-12-19 | Personal gym fields (visited, bucket list, rating, last visit, notes) in the gym list | rejected | The gym list holds facts only. The personal part belongs to Track (visited gyms). |
| 2026-12-19 | Strategy in the Basecamp record, or bundled in the public build | rejected | The user chose an own plan record per climber in Cloud Firestore. Schedule, Program and Planning join it later. |
| 2026-12-19 | A review field in Strategy | rejected | Strategy is only a description, so it needs no review. |
| 2026-12-19 | A data link from Strategy to Side quest (domain map "guides") | rejected | Strategy is a description on which Program, Schedule and Planning are built. The domain map shows "guides" as an arrow to a frame around them. |
| 2026-12-19 | The v1 build check T67 (no rule `track-single-try-rate-6a` in Strategy) | rejected | It guards one old rule id. The four rules that moved in do not include it. |
| 2026-12-19 | Strategy text as the owner of the re-test and bouldering rules, instead of the Schedule cycle | rejected | The user settled it on 2026-12-19: Schedule owns the when, through the cycle (interval, day, replaced exercise, review). The bouldering part left the rhythm; the Strategy rule keeps it as text, without a day. |
| 2026-12-19 | Program picks the micro exercises (v1 derived them from Planning starts; the first slice held a `micro_exercises` list) | rejected | Dependencies go one way. Planning picks the step on the ladder, with start, stop and dose. |
| 2026-12-19 | A unit and a side on a test value on a ladder (v1 dead-hang in seconds, slackline stand per leg) | rejected | The step's exercise in the Catalog gives the unit and the side, at Measure. |
| 2026-12-19 | Grip strength as a ladder test on the fingerboard | rejected | Grip strength is measured with a grip meter: an own measure in kg per hand. |
| 2026-12-19 | A dose on the warm-up items in Program (v1 P12) | rejected | The domain map puts the warm-up dose in Planning. Until then an item shows the suggested dose from the Catalog. |
| 2026-12-19 | The columns Micro exercises (picked) and Test values in the table "Side quests in use" | rejected | The user inspected the view. The table shows the side quest, its habits, and its set under the heading Micro exercises. |
| 2026-12-19 | Another layout for the Program tables at 375 px (handover V1: a card per side quest, or a narrower table) | rejected | The user approved the current layout. |
| 2026-12-19 | The re-test interval and day as Strategy values (Strategy text or the Schedule cycle) | rejected | Schedule owns the when. The cycle holds the interval, the day, the replaced exercise and the review. The Strategy rule text stays unchanged. |
| 2026-12-19 | Bouldering as a rhythm addition on Saturday of week A | rejected | The rhythm holds no bouldering. The Strategy rule keeps bouldering as text, without a day. |
| 2026-12-19 | Additions and intensity in the rhythm (v1 "lead", "easy") | rejected | The climbing rhythm holds the focus only. |
| 2026-12-19 | Rope, title or dose in the weekly routine (v1 "Climbing (top-rope)", "PT program") | rejected | The weekly routine shows the activity kind only. The fitness rhythm holds the focus of each session. Dose belongs to Planning. |
| 2026-12-19 | The label "Recovery day" for a weekday without activity | rejected | The weekly routine shows "No activity". |
| 2026-12-20 | An "Up next" part in Planning (v1 cards for this week and next week) | deferred | Not built. The user decides when it comes. The drill entries are accepted separately. |
| 2026-12-20 | Week picks in Planning | rejected | Track moved in without week picks, and nothing needs them. The domain map leaves them out. |
| 2026-12-20 | The re-test only as a rule in Schedule, with no event in Planning | rejected | Planning holds the dated event. Schedule keeps the rule (every 4 weeks, on Friday). |
| 2026-12-20 | Week A and week B that always alternate, counted from a start week | rejected | An odd ISO week is week A and an even one is week B, so any calendar with week numbers shows the week. After a year with 53 weeks, week A runs twice in a row (28 Dec 2026 and 4 Jan 2027). |
| 2026-12-20 | A stopwatch on Today | deferred | Today logs typed values only. Revisit with Track › Measure (`direction.md`). |
| 2026-12-20 | Notes, rope, additions and intensity on a day of Today | rejected | The log holds ticks and values only. |
| 2026-12-20 | A pick list or a preselection of the micro exercise (v1 slot select) | rejected | Each active micro exercise has its own row, tick and fields. |
| 2026-12-20 | Ticks and values on a date later than the current date | rejected | A later date shows its plan only. |
| 2026-12-20 | One document for the whole log of a climber (v1 `track_daily` list in one file) | rejected | One document per date, with one map entry per item, so that two devices that touch different items do not overwrite each other, and a document stays far below 1 MiB. |
| 2026-12-20 | Offline logging: a save that waits in a queue and lands later | deferred | The log needs a network. A failed save writes nothing later. Revisit with the offline step. |
| 2026-12-20 | One edge and one weight for each rep of the weighted fingerboard | rejected | One edge and one added weight for the whole exercise; seconds for each rep and each hand. |
| 2026-12-20 | The visited list of v1 (`data/track/visited-gyms.json`) in the gym select of Session | rejected | The visited gyms are the gyms of the sessions that this app stores. |
| 2026-12-20 | A session form on a date later than the current date | rejected | A session is logged on its date or later; a later date shows one line. |
| 2026-12-20 | Routes inside the session document (v1 stored them with the session) | rejected | Routes are records of their own, later. |
| 2026-12-20 | The old v1 sessions, the import of sessions, and training notes in Session | deferred | A later step. The session record has the shape that an import can fill. |
| 2026-12-20 | Intensity and additions as defaults from the plan | rejected | The plan holds neither now. They start empty; only the focus has a default. |
| 2026-12-20 | The walls of the base location in Basecamp as the wall chips of a route (v1) | rejected | The wall chips are the walls of the gym route list of the gym of the route. Without a list the wall is typed text. Basecamp holds no walls. |
| 2026-12-20 | Hold colour chips from the route history, most common first (v1) | rejected | A fixed list of ten chips, then "More" with four more. The list does not depend on the logged routes. |
| 2026-12-20 | A change of a route that rewrites its gym to the location of the form (v1) | rejected | A change keeps the gym and every field that the climber did not change. |
| 2026-12-20 | Routes on a date later than the current date | rejected | A later date shows no routes. |
| 2026-12-20 | The old-app routes with the mark "old app", the route import, Add and Import tabs, and Stats | deferred | Later steps. The route record has the shape that an import can fill. |
| 2026-12-20 | Automatic training notes, the route import, comment tags, skill status and the old v1 notes in Training | deferred | Revisit with the import job. Training holds manual notes only; its record has the shape that an import fills (`concept/04-track/training.md`, Note record). |
| 2026-12-20 | The warm-up dose lives in Planning as dated changes (`planning.warmup_doses`); the Catalog's suggested dose shows only when Planning sets none | accepted | The domain map puts the warm-up dose in Planning. A change is dated like an activation and shows on the Planning timeline (`concept/03-plan.md` › Warm-up dose). |
| 2026-12-20 | The Program view reads the warm-up dose of Planning (the dose of the latest change on or before the current date) | accepted | The one exception to "Program never reads Planning". The data stays one-way: Program data holds no warm-up dose; only the view reads Planning (`concept/03-plan.md` › Program). |
| 2026-12-20 | The open point "dose change as activation, grouped by week" in Planning | accepted | Closed: the week grouping is a view choice, not a model difference. |
| 2026-12-20 | Drill entries in Planning, each with a week (no field `date`), optional items from the Training catalog only (id only; titles from the Catalog; each drill once a week), shown as the group "Drills" in the week card | accepted | The deferral of the skills and drills entries ended: the skills and drills that the Training catalog holds are planned, so Planning needs no complete Catalog. The 3 earlier-version entries whose items are all in the Training catalog moved in; the other 8 move in when their skills reach the Catalog. |
| 2026-12-21 | Progression is part of Measure, and the coach sets the step in chat from the Measure results | accepted | The app shows the current step of a side quest read-only. Measure has no spec yet, and the map still shows Progression as an external box (`concept/domain-map/open-points.md`). |
| 2026-12-21 | The open point "Hold colour" | accepted | Dropped: spec and code agree, and the glossary needs no entry. |
| 2026-12-21 | The open point "Enum casing" | accepted | Dropped: stale. The data check rejects unknown values (C11). The concept states the labels the climber sees. The code maps value to label. |
| 2026-12-21 | The five Track terms (Day record, Climbing session, Logged route, Training note, Track date) are locked in the glossary | accepted | The map and the specs already use them as settled. |
| 2026-12-21 | The open point "Side quest results" | accepted | Closed: the map is correct. Today records the logged exercises in the day record. The map later adds the habit link. |
| 2026-12-21 | The terms walk: Training session, Assignment, Warm-up assignment, Side quest assignment, Drill entry and Visited gyms are locked; the map labels that differ wait for a map update | accepted | The specs and the map use these words as settled. The terms without a spec enter the glossary with their own spec. |
| 2026-12-21 | The domain map update with the decided labels, the habit link and Progression in Measure | accepted | The map leads, and the terms walk locked the labels. The map now matches the glossary and the specs. Events wait for the measure and test cycle. |
| 2026-12-21 | Track › Measure, first slice: an entry form on the Track date and the history of the measures, newest first | accepted | The stopwatch comes later. The current step and the progression log come later (`concept/04-track/measure.md`). |
| 2026-12-21 | One measure for each date; a later result replaces the earlier result of the same test value and side | accepted | The date is the key of the record (`concept/04-track/measure.md`, Measure record). |
| 2026-12-21 | A ladder result stores `{id, side, value, step, unit}`: the step and the unit at test time, taken from the exercise of the chosen step in the Catalog | accepted | The unit of a result stays true when the Catalog changes. v1 stored the step, not the unit. |
| 2026-12-21 | The v1 baseline of 2026-12-14 loads as seed data | accepted | Push-ups 13 on knee-push-ups, dead-hang 22 s, slackline-stand left 5 s and right 10 s, weight 91.6 kg. The live data changes only after an approved seed run. |
| 2026-12-21 | A date later than the current date in Measure shows one line and no form, as in Today, Session and Training | accepted | The shared later-date rule. The line is "A measure can be logged on its date or later." (`concept/04-track/measure.md`, Scope). |
| 2026-12-21 | A ladder value without a chosen step is refused on Save with "Pick a step." | accepted | The unit and the side come from the step, so a result needs a step. |
| 2026-12-21 | A measure keeps one optional note | accepted | v1 had a note. An empty note keeps the earlier note. |
| 2026-12-21 | A press on a history row sets the Track date to the date of that row | accepted | As in v1. The row is a button. |
| 2026-12-21 | Import, first slice "history as seed": a Node script in `app/scripts` turns the v1 8a.nu and TopLogger route history into seed data in `data/seed/track`; the app gets no import screen | accepted | The in-app day import is a later slice (`concept/05-import.md`). |
| 2026-12-21 | Imported results reuse the v1 classify picks (os, fl, rp, att) and the v1 repeat rule; a row without a pick keeps an empty result | accepted | A top-rope ascent of a route that the climber sent earlier in the log is a redpoint (`concept/05-import.md`, Result of a route). |
| 2026-12-21 | The 3 old-app sessions load as seed data | accepted | This reverses the deferral of old sessions in the row of 2026-12-20 ("The old v1 sessions, the import of sessions, and training notes in Session"). The training notes stay deferred. |
| 2026-12-21 | The old-app days load as seed data | accepted | They are already in `data/track/track_daily.json`, which moves to `data/seed/track`. Import adds nothing for them. |
| 2026-12-21 | The 7 old-app routes and the old-app training note | deferred | They stay deferred, as in the rows of 2026-12-20. |
| 2026-12-21 | `data/seed` holds all data that is seeded until the live release, and serves local testing | accepted | One place for seed data (`concept/05-import.md`, Scope). |
| 2026-12-21 | The v1 inputs are copied once into `data/import/v1/`; the checks use small fixture files | accepted | `inbox/` is outside git. The script and a fresh clone need the inputs in the repo (`concept/05-import.md`, Sources). |
| 2026-12-21 | On a date that both sources hold, the TopLogger rows win and the 8a.nu rows are dropped | accepted | As in v1 (2026-12-11). |
| 2026-12-21 | Route gaps follow the v1 `import_routes.py` rules and mapping files; `extra` keeps the record fields only; `tries` null becomes 1 | accepted | As v1 did for `tries` 0, gym, wall and colour. |
| 2026-12-21 | Imported sessions as v1: base location, lower-case focus, `planned_*` and `updated` dropped | accepted | The session record has no field for the dropped values. |
| 2026-12-21 | The Import spec of the first slice is locked | accepted | The former defaults are locked: the source values (app, 8a.nu, toplogger), the TopLogger `source_id` (the climb id text), the route ids (`<date>-8a<source_id>`, `<date>-tl<source_id>`), `tries` 0 becomes 1, idempotence of the script, the file names `routes.json` and `sessions.json`, and the load scripts that follow the Measures seed (`concept/05-import.md`). |
| 2026-12-21 | Tracking notes and items to resolve of Fitness catalog v2 in the catalog or the app | rejected | They are work notes about the catalog, not catalog content (`concept/01-catalog.md`, Fitness catalog). |
| 2026-12-21 | The ladder drawing of v2 (a grid of numbered boxes) in the Fitness view | rejected | The current drawing, points on a line, is better (`scenarios/catalog.md`, C9). |
| 2026-12-21 | The Fitness view as fold-closed sections (Side quests, Warm-up, Core, Mobility, Strength, Balance) | rejected | The view order is now: intro, side quest ladders, exercise filter, open cards of the chosen type, footer. The fold rule C23 is retired. |
| 2026-12-21 | The intro of v2 (title, tagline, how-to-use list, footer) and the warm-up content gaps show in the Fitness view | accepted | This is an exception to "all other catalog data carries no review status": the content gaps of a warm-up exercise carry review status (`concept/01-catalog.md`, Exercise). |
| 2026-12-21 | The six exercises with unsourced v2 text take the text and carry the tag "Draft" until the climber approves it | accepted | The exercises are balance-board, dead-bug, hollow-hold, incline-push-ups, lower-incline-push-ups and floor-push-ups. |
| 2026-12-21 | The suggested dose of v2 on a non-warm-up exercise | rejected | The catalog keeps no dose except the warm-up dose; the dose of other work comes with Planning. |
| 2026-12-21 | The 13 pictures of v2 enter the app as WebP files, loaded with the card; a click opens one full size | accepted | About 0.7 MB in all. The source JPEG files stay out of the app. |
| 2026-12-21 | The content gaps of a warm-up exercise show on its card, in the amber warn style, not in the intro | accepted | User answer, round 2 (`concept/01-catalog.md`, Fitness view). |
| 2026-12-21 | The intro shows the eyebrow; the hero title is the visible heading of the view; a picture caption shows when the data has one | accepted | The view title "Fitness" stays in the tab only. The hollow-hold picture has the only caption. |
| 2026-12-21 | `AGENTS.md` › Purpose names the content gaps of a warm-up exercise as the second review mark, next to Draft | accepted | It makes the exception to "no review status" explicit. |
| 2026-12-21 | Picture place, thumb size, closing of the full size picture, small headings and the gap list label take the v2 page as default, then the user tunes | accepted | Marked PROVISIONAL in the concept and the scenarios until tuned. |
