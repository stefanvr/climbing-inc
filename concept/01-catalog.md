# Catalog

Three catalogs hold the content that the plan and the log point at: the
Training catalog for climbing skills, the Fitness catalog for fitness, and
the Gym list for climbing gyms.

## Training catalog

### Skill

- Title.
- Type: FEET, BODY or MOVE.
- Level: a stage and a French grade band. Beginner: up to 5b. Intermediate:
  5c–6b. Advanced: 6b+. The catalog sorts the skills by level.
- Description.
- What to look at: the skill level check.
- Drills: the drills that train the skill.
- Common errors.
- Sources.

### Drill

- Title.
- Short description.
- Complete description.
- Check.

## Fitness catalog

- Side quest set: the exercises of one side quest. Each side quest has one
  set. Its form is a ladder or levels.
  - Ladder: the exercises in an ordered progression of difficulty.
  - Levels: the exercises in groups per level: beginner, intermediate and
    advanced.
  - Which exercises the climber uses is climber data, not catalog data.

### Exercise

- Title.
- Type: Warmup, Core, Mobility, Strength or Balance.
- How.
- Look at.
- Common errors.
- Stop.
- Suggested dose: a warm-up exercise has one; other exercises have none.
- Unit: what a value of the exercise counts: reps, seconds or kg. It has
  the shape of the unit of a test value. An exercise without a unit has no
  value; that is the default.
- Per side: a one-sided exercise has one value for each side. The side is
  a leg or a hand. An exercise per side has a unit.
- How many reps Today logs is program data: the rep schemes of the Plan
  group (not in this repo yet).

## Gym list

- The gym list is `data/catalog/gyms.json`: a copy of the user's gym file,
  with all fields as they are. The file is not in this repo yet; it comes
  with Track › Session.
- Each gym has a stable id: its slug.
- A gym has a name, a city, a country, a position (lat, lon), its
  disciplines, an outdoor wall flag, a visited flag, a bucket list flag, a
  rating, a website, a last visit and notes.
- The climbing session uses the name and the visited flag. The other fields
  stay for later use.
- The Catalog group does not show the gym list.
