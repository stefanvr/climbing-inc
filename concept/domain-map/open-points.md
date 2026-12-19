# Domain map: open points

The domain map ([index.html](index.html)) shows the model as the user sees
it. This file lists where that model and the implementation differ, and
where the spec disagrees with the data or says nothing. Each point is open
until the user decides it.

## Model and implementation

### Plan

- **Week picks.** `planning.json` › `week_picks` holds no rows. The build,
  the app and the checks (P22, T146, T147) support week picks. The model
  leaves them out.
- **Planning is the how.** The model: Program says what, Schedule says when,
  Planning says how (the dose of the warm-up, of the habits and of the micro
  exercises, and the skills and drills to work on). In the implementation:
  - the warm-up routine has no dose in the plan. A warm-up item shows the
    suggested dose of its exercise from the Catalog.
  - a dose change is an activation with a date. The model thinks per week;
    the Planning view groups the activations by week.
  - the skills and drills to work on are planning entries of kind `drills`.
    Their items are mostly skill ids.
- **Notes and events.** Planning notes (a holiday minimum) and events (the
  baseline test, a review, a re-test) are planning entries. The model does
  not place them yet. The map shows them in Planning, where they are stored.
- **Cycle.** The map shows the cycle in Schedule, as a "when".

### Track

- **Side quest results.** The model: Today records the activity (a climbing
  session) and the side quests (the results of their habits and micro
  exercises). In storage, the side quest results are values in the Today day
  of the date, per item key. They are no record of their own.
- **Import makes the training notes.** The model: the import of a day file
  creates the training notes of the matched skills and drills. The spec
  calls them automatic notes.

### Import

- **One processing step.** The model shows one processing step that takes
  the cleaned log or a day file, applies the translation lists and produces
  routes. The implementation has two programs with the same mapping files:
  `tools/import_routes.py` for the history, and the route import of the page
  for a day file.
- **Classification.** The model has an automatic classification (the
  classify list, for the history) and a manual classification (the climber
  picks the result in the import list, for a day file).

### Terms

- **Coach.** The map uses the role "Coach". The glossary has no such term.
- **Location.** The map calls the Catalog group with the gym list
  "Location". In Basecamp, a location is a place where the climber trains.

## Spec and data

From the domain analysis of 18 December 2026 (`runs/domain-map-analysis.md`).
The director checked the first two against the data.

- **Hold colour** (conflict). The glossary calls a hold colour a name. A
  route stores the hex in `colour` and the name in `colour_chip`.
- **Session location** (conflict). The spec says a Basecamp location. The
  session stores its name (`"IVY Climbing"`), not the id `ivy-climbing`.
- **Gym key term** (wording). Basecamp calls `location.gym` "the id in the
  gym list". The gym list and the glossary call it the slug.
- **Progression** (gap). Current steps, working levels and skill
  evaluations have data, but no spec section and no view.
- **Analyse** (gap). The glossary links `analyse.md`, which is not in the
  archive. The Stats rules live only in 04-track › Routes. The spec does not
  state the TopLogger route key.
- **Enum casing** (wording). The spec writes FEET, Beginner, Warmup. The
  data uses lower case.
