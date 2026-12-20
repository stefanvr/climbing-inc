# Domain map: open points

The domain map ([index.html](index.html)) shows the model as the user sees
it. This file lists where that model and the implementation differ, and
where the spec disagrees with the data or says nothing. The map leads. It
changes only by a deliberate sync or adjustment. A difference between the map
and the app is an open point here. Each point is open until the user decides
it.

## Model and implementation

### Plan

- **Week picks.** The map leaves week picks out. The decision log defers them
  until Track moves in (`decisions.md`). Track has moved in: Today, Session,
  Routes, Training and Menu exist. `data/plan/plan.json` holds no
  `week_picks`. The Plan scenarios (`scenarios/plan.md`) fail when Planning
  holds them. Today shows no week pick. Does the deferral stay?
- **Planning is the how.** The map: Program says what, Schedule says when,
  Planning says how (the dose of the warm-up, of the habits and of the micro
  exercises, and the skills and drills to work on). In the implementation:
  - The warm-up routine has no dose in Planning. A warm-up item shows the
    suggested dose of its exercise from the Catalog (`03-plan.md`). The map
    shows the box "Warm-up dose". Program holds no warm-up dose.
  - A dose change is an activation with a date. The map shows the box "Side
    quest dose, activations", and the data matches it. The Planning view
    groups the activations by week (`03-plan.md`).
  - The map shows the box "Skills and drills, entries". Planning entries hold
    the kinds `note` and `event` only. The decision log defers the drill
    entries until the Catalog holds the missing skills.
- **Plan tab order.** The map orders Strategy, Program, then Schedule and
  Planning side by side. The app orders the tabs Strategy, Schedule, Program,
  Planning (`app/src/routes.ts`). The concept lists Program, Schedule,
  Planning (`03-plan.md`). Which order does the map guide?

### Track

- **Track views.** The map lists Measure, Today, Climbing session and Training
  session. The app has Measure, Today, Menu, Session and Training
  (`app/src/routes.ts`). The map has no Menu view. The map calls the last two
  views "Climbing session" and "Training session". The app labels them
  "Session" and "Training". Both Catalog and Track hold a view "Training";
  the hash `training-log` separates them in the code. Do the two views keep
  one name?
- **Routes as part of Session.** The map overview lists Routes next to
  Today, Session and Training notes, as if Routes were a view. In the
  concept, Routes is a part of Session (`04-track/routes.md`,
  `04-track/index.md`).
- **Menu and gym route lists.** The app has Track › Menu with the fold Gym
  routes (`04-track/menu.md`). A paste of a bookmarklet text from 8a.nu
  replaces the gym route list of one gym. The Catalog gym field `slug8a`
  links the lists (`01-catalog.md`). The map has no box for the Menu or the
  lists. The map has no import of this kind. In the future, the log marks the
  gym routes that the climber sent (`direction.md`).
- **"Logged track" and stored gym route lists.** The map card "Logged
  track" says "What the climber did, per date". The app also stores the gym
  route lists per climber (`04-track/menu.md`). A gym route list is not
  something the climber did. In which zone and data column does a stored
  gym route list belong?
- **Today and Session link.** The map shows two arrows "record" from Today:
  to the Climbing session and to the Side quest. In the spec, Today ticks
  the climbing activity and links to Session on the same date. Today,
  Session and Training share one Track date (`04-track/index.md`). The map
  does not show the Track date. The glossary status of Track date is
  `proposed`.
- **Side quest results.** The map shows the Side quest results as an own box
  with the arrow "record" from Today. In the spec, the results are values in
  the day record of the date, per item key (`04-track/today.md`). They have
  no record of their own. The point waits for the user to accept the day
  record. The glossary status of Day record is `proposed`.
- **Import makes the training notes.** The map: the import of a day file
  creates the training notes of the matched skills and drills. Training holds
  manual notes only (`04-track/training.md`). The record field `origin` with
  the value "auto" is reserved. `PROVISIONAL: notes with origin "auto" show
  with the import`. The decision log defers the automatic notes.
- **Visited gyms.** The map shows the box "Visited gyms: Gyms before the app,
  plus every gym logged since". The spec derives the visited gyms from the
  sessions that this app stores (`04-track/session.md`). The decision log
  rejects the visited list of v1. Where does the app derive the visited gyms:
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
  routes. The app has no import yet. The decision log defers the route
  import. The only import in the app is the gym route list paste
  (`04-track/menu.md`). The repository has no `tools/import_routes.py`. Does
  the point still hold for this repository?
- **Classification.** The map has an automatic classification (the classify
  list, for the history) and a manual classification (the climber picks the
  result in the import list, for a day file). The app and the concept have no
  classification. The route form has a Result field that the climber fills in
  (`04-track/routes.md`).

### Terms

- **Location.** The map names the Catalog zone with the gym list "Location".
  The app calls this Catalog view "Gyms" (`app/src/routes.ts`,
  `01-catalog.md`). The glossary says a Location is a Basecamp place where the
  climber trains. The map says "gym location". The glossary says a climbing
  location links to a gym by its slug.
- **Map terms outside the glossary.** The map and this file use these terms.
  The glossary lacks them or defines them differently:
  - "Training session": the glossary has Climbing session and Training note.
  - "Route": the glossary has Logged route and Gym route. The word "route"
    alone is not a gym route (`04-track/menu.md`).
  - "Side quest dose": the glossary has Dose, Activation, Start, Dose change
    and Stop. "Warm-up dose" is not a term.
  - "Notes and events": the glossary has Planning note and Event.
  - "Skills and drills" as Planning entries: the glossary has no entry.
  - "Side quest days": the glossary defines Schedule by the days of the micro
    exercises of each side quest.
  - "Measure", "Progression", "Visited gyms", "Day file", "Cleaned log",
    "Translation lists", "Processing", "Stats", "Analyse", "classify list" and
    "classification": the glossary has no entry.
  - "Chat maintained", "Curated", "Logged" and "Derived": labels of the map
    only.
- **Glossary status.** The map uses Day record, Climbing session, Logged
  route, Training note and Track date as settled. Their glossary status is
  `proposed`, not `locked`.

## Spec and data

- **Hold colour.** The routes spec states the fields. `colour_chip` holds the
  hold colour, as a name. The hex fields `colour` and `colour2` hold hex
  values (`04-track/routes.md`). The code writes the name to `colour_chip`
  and sets `colour` to null. Spec and code agree. The glossary has no entry
  "Hold colour". Does the glossary state it?
- **Progression** (gap). The concept has no section and no view for current
  steps, working levels or skill evaluations. Track › Measure and Analyse ›
  Stats are empty views (`app/src/main.ts`). The map shows Progression as an
  external box "chat" that feeds Side quest. The decision log defers the
  skill status in Training.
- **Analyse** (gap). The concept has no `analyse.md`. Stats rules appear
  only as the deferred Stats (`decisions.md`). The spec does not state the
  TopLogger route key. It has only the fields `source` and `source_id`
  (`04-track/routes.md`). The map shows Analyse as a zone with Stats and
  Progress.
- **Enum casing** (wording). The Catalog concept writes FEET, BODY, MOVE,
  Beginner, Intermediate and Advanced, and the type Warm-up
  (`01-catalog.md`). The values are not checked against `data/catalog/*.json`.
