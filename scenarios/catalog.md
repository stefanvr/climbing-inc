# Scenarios: catalog

The Catalog group shows the two catalogs of `concept/01-catalog.md`, from
`data/catalog/`. The data is bundled into the app build. Catalog is public:
signed out, its views open directly (`app-shell.md`, A24). The scenarios
are numbered C1 and up. The shell rules V5 (no horizontal scroll at 375 px)
and V6 (the dark tokens when the system asks for dark) hold for both views.
The check is `app/tests/catalog.check.mjs`; C11 is `app/tests/catalog-data.check.mjs`.

## Shell

- **C1** Given the Catalog group. When the page shows it, then the second row
  shows Training and Fitness. Training is the first view of the group.

## Training catalog

- **C2** Given skills. When Training shows, then it lists one card per skill,
  sorted by level: beginner, intermediate, advanced. Skills of one level keep
  the data order.
- **C3** Given a skill. When Training shows, then its card shows the title,
  the type, the level with its grade band, the description, What to look at,
  Common errors, Sources and its drills.
- **C4** Given a source with a URL. When Training shows, then the source title
  is a link to that URL.
- **C5** Given a drill of a skill. When Training shows, then the drill shows
  its title and its short description. When the climber opens it, then it
  shows the complete description on `--holiday` and the check on `--tint`.

## Fitness catalog

- **C6** Given exercises. When Fitness shows, then it lists one card per
  exercise, grouped by type in the concept order: Warmup, Core, Mobility,
  Strength, Balance.
- **C7** Given an exercise. When Fitness shows, then its card shows the title,
  the type, How, Look at, Common errors, Stop and the unit. The unit line
  has the label "Log unit" and shows Reps, Seconds or Kg, with "per leg" or
  "per hand" when the exercise is per side, such as "Seconds per hand". An
  exercise without a unit shows no unit line. A warm-up exercise also shows
  its suggested dose.
- **C13** Given Fitness. When it shows, then its section headings (Side
  quests and the exercise types) are small, muted and uppercase, with no rule
  above them, as in the proof of concept. The view title has no rule above it
  either (`style.md`, L3).
- **C9** Given a side quest set with form ladder. When Fitness shows, then a
  ladder card shows the set title and its exercises in order, on one line of
  points. It shows no done or current step: that is climber data.
- **C10** Given a side quest set with form levels. When Fitness shows, then
  it shows the exercises in groups: beginner, intermediate, advanced. (The
  data has no such set now; the check uses a fixture.)

## Data

- **C11** Given `data/catalog/`. When the build step reads it, then it stops
  with a message when:
  - an id repeats within a catalog;
  - a skill names a drill that does not exist;
  - a side quest step names an exercise that does not exist;
  - a warm-up exercise has no suggested dose, or another exercise has one;
  - a skill type, level or exercise type is not in the concept.

  Deferred to Plan, not active: the rules on `program.json` (a test value
  names a side quest set that does not exist, a test value hint is not a
  text, a warm-up routine item names an exercise that does not exist).
  The checks of the unit and the side of an exercise come with Track.

## Removed scenarios

- **C8** Removed. The warm-up routine is program data, not catalog data.
- **C12** Removed. The Program view shows `program.json`.
