# Domain map: open points

The domain map ([index.html](index.html)) shows the model as the user sees
it. This file lists where that model and the implementation differ, and
where the spec disagrees with the data or says nothing. The map leads. It
changes only by a deliberate sync or adjustment. A difference between the map
and the app is an open point here. Each point is open until the user decides
it.

## Model and implementation

### Plan

No open points.

### Track

- **Available routes on the concept map.** `open` The domain map is a concept map. The
  helper Available routes and its gym route list are not on it. The user decides whether and how
  they belong there. Details stay in `04-track/helpers.md`.
- **Track views.** The map lists Measure, Today, Climbing session and Training
  session. The app has Measure, Today, Session and Training
  (`app/src/routes.ts`). The map calls the last two
  views "Climbing session" and "Training session". The app labels them
  "Session" and "Training". Both Catalog and Track hold a view "Training";
  the hash `training-log` separates them in the code. Do the two views keep
  one name?
- **Routes as part of Session.** The map overview lists Routes next to
  Today, Session and Training notes, as if Routes were a view. In the
  concept, Routes is a part of Session (`04-track/routes.md`,
  `04-track/index.md`).
- **Available routes and gym route lists.** The app has the helper Available routes on Session and
  Training, with the gym routes (`04-track/helpers.md`). A paste of a bookmarklet text from 8a.nu
  replaces the gym route list of one gym. The Catalog gym field `slug8a`
  links the lists (`01-catalog.md`). The map has no box for the helper or the
  lists. The map has no import of this kind. In the future, the log marks the
  gym routes that the climber sent (`direction.md`).
- **"Logged track" and stored gym route lists.** The map card "Logged
  track" says "What the climber did, per date". The app also stores the gym
  route lists per climber (`04-track/helpers.md`). A gym route list is not
  something the climber did. In which zone and data column does a stored
  gym route list belong?
- **Today and Session link.** The map shows two arrows "record" from Today:
  to the Climbing session and to the Side quest. In the spec, Today ticks
  the climbing activity and links to Session on the same date. Today,
  Session and Training share one Track date (`04-track/index.md`). The map
  does not show the Track date.
- **Import makes the training notes.** The map: the import of a day file
  creates the training notes of the matched skills and drills. Training holds
  manual notes only (`04-track/training.md`). The record field `origin` with
  the value "auto" is reserved. `PROVISIONAL: notes with origin "auto" show
  with the import`. The decision log defers the automatic notes.
- **Visited gyms.** The map shows the box "Visited gyms: Gyms before the app,
  plus every gym logged since". The spec derives the visited gyms from the
  sessions that this app stores (`04-track/session.md`). The decision log
  rejects a stored list of visited gyms. Where does the app derive the visited gyms:
  from Session, from the gym list, or from both?
- **Session additions.** The session offers a fixed list of additions.
  `PROVISIONAL: the fixed list, because the plan holds no additions now`
  (`04-track/session.md`, `app/src/session.ts`). Does the plan or Schedule
  hold additions?
- **Edge or weight from the dose.** Edge and weight on Today start with the
  dose. `PROVISIONAL` where the app stores the start value
  (`04-track/today.md`). The log pre-fills edge and weight from the plan
  (`03-plan.md`). Does the plan dose or the log value own the number?
- **Free items outside the plan.** The map shows no item that the plan does
  not hold. The decision log defers adding an activity, a habit or a micro
  exercise on Today. The day record can hold such an item
  (`04-track/today.md`).
- **Location id in Session.** The session stores the id of a Basecamp location
  and the gym slug (`04-track/session.md`). Basecamp may later lack that
  location. Who owns the location id: Basecamp or Session?
- **Delete a route.** Deleting a route unlinks it from the training notes in
  one transaction (`04-track/training.md`, `04-track/routes.md`). The map
  edge from Route to Training note says only "linked".
- **Offline logging.** A failed save writes nothing later. The decision log
  defers offline logging (`decisions.md`, `04-track/index.md`). The map does
  not show this property of the logged data.

### Import

- **One processing step.** The map shows one processing step. It takes the
  cleaned log or a day file, applies the translation lists and produces
  routes. `05-import.md` specifies the history path: raw 8a.nu and TopLogger
  files, a Node script in `app/scripts` that normalizes them, the
  classification mapping, then seed data in `data/seed/track`. The script
  seeds only the route history before 2026-12-12. The day file path is the in-app
  day import on Session > Routes (`05-import.md`, Day import). The imports in the app are the day import
  and the gym route list paste (`04-track/helpers.md`).
- **Snapshot.** All Track data is app data. The data from 2026-12-12 on is a
  snapshot, like a backup: fixed seed files, seeded once at the switch to this
  app, and usable for a dev environment. The map does not show it.
- **Classification.** The map has an automatic classification (the classify
  list, for the history) and a manual classification (the climber picks the
  result in the import list, for a day file). The history path reuses the classify
  picks and the repeat rule (`05-import.md`, Result of a route). The manual
  classification of a day file is the result buttons of the day import (`05-import.md`, Day import). The route form has a Result
  field that the climber fills in (`04-track/routes.md`).
- **Open.** The `PROVISIONAL` marks of `05-import.md` wait for the user.

### Terms

- **Map terms outside the glossary.** The map and this file use these terms.
  The glossary has no entry for "Measure", "Day file", "Cleaned
  log", "Translation lists", "Processing", "classify list"
  and "classification". Each term enters the glossary with its own spec:
  Measure for Measure, the import job for the import terms.

## Spec and data

- **Progression** (gap). Progression is part of Plan, not of Track or Measure.
  There are two: the fitness progression (the climber's current step on the
  ladder of each side quest) and the climbing progression (the climber's
  stage of each skill). An Evaluation sets both and may change the
  planning. The coach does it in chat now (`glossary.md`, Evaluation;
  `03-plan.md`). The view Progress of Plan shows both read-only. Measure results reach the progressions only through
  Evaluation; the map has no Measure to Progression edge. `04-track/measure.md`
  defers the current step; `04-track/training.md` defers the skill status.
- **Analyse** (partly closed). `06-analyse.md` holds Stats, computed from the
  logged routes. The periods (chips, cycle) are built; progress markers are not. The map shows
  Analyse as a zone with Stats and Effort.
