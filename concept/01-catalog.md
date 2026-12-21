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
- Type: Warm-up, Core, Mobility, Strength or Balance.
- How.
- Look at.
- Common errors.
- Stop.
- Suggested dose: a warm-up exercise has one; other exercises have none.
- Unit: what a value of the exercise counts: reps, seconds, kg or edge mm.
  An exercise may log several units. An exercise without a unit has no
  value; that is the default. A test value keeps one unit.
- Per side: a one-sided exercise has one value for each side. The side is
  a leg or a hand. An exercise per side has a unit.
- Draft: an optional property. A draft exercise is one that the climber
  still tests. Its card shows the tag "Draft" beside the type. All other
  catalog data carries no review status.
- The catalog holds no dose except the suggested dose of a warm-up exercise.
  The dose of a habit or a micro exercise comes with Planning.
- Fitness view: Fitness shows sections in this order: Side quests, Warm-up,
  Core, Mobility, Strength, Balance. Warm-up is its own section, apart from
  the exercise types. Each section folds open and closed. All sections start
  closed. Inside a section, the exercise cards follow the side quest
  ladders: the sets in data order, and in each set the exercises in the
  order of its steps. An exercise on no ladder comes after them, in data
  order.

## Gym list

- The gym list is `data/catalog/gyms.json`. It holds facts about gyms only.
- Each gym has a stable id: its slug. A slug has the form
  `<country>-<name>-<city>`, in lower case. It may carry an extra part after
  the city, such as a district or a venue. A gym without a city has the form
  `<country>-<name>`. The build checks only what a machine can check: the
  slug is in lower case, starts with the lower-case country and a hyphen,
  and does not end with a hyphen.
- A gym has a name, a city, a country, a position (lat, lon), its
  disciplines, an outdoor wall flag and a website. The fields are `name`,
  `city`, `country`, `lat`, `lon`, `discipline`, `hasOutdoorWall` and
  `website`. A gym may also have `slug8a`, the slug of the gym on 8a.nu, which
  links the gym route list of 8a.nu to the gym (`04-track/menu.md`). A gym has no
  other field.
- Slug, name and country are required. The slug is unique. The other fields
  are optional, and the build checks each one that is present: a text that
  is not empty (`name`, `city`), two capital letters (`country`), a number
  (`lat`, `lon`), a list of texts that are not empty (`discipline`), true or
  false (`hasOutdoorWall`) and an address that starts with `https://`
  (`website`), and a text of lower-case letters, digits and hyphens that no
  other gym uses (`slug8a`).
- A gym has no personal field (visited, bucket list, rating, last visit,
  notes). The visited list holds the personal part
  (Track › Climbing session).
- The import mapping of gym ids comes with Track › Import.
- The climbing session uses the name. The other fields stay for later use.
- The Catalog group shows the gym list in the view Location. Location is the
  Catalog view of known places. Its sub section Gyms holds the gym list. The
  view hash is `#location`; `#gyms` stays as an alias. `PROVISIONAL: the hash
  #location and the alias #gyms are defaults of the director.` The sub
  heading "Gyms" sits above the discipline filter and the table, in the style
  of the sub headings of other views. `PROVISIONAL: the heading position and
  style are defaults of the director.` Gyms is a table with the
  columns Name, City, Country and Disciplines.
  - A gym with a website has its name as a link that opens in a new tab.
  - The Name and Country headers sort the table, ascending. Name sorts by
    name. Country sorts by country, then by name. The default is Name.
  - A check box for each discipline that the data holds filters the table. With
    none checked, every gym shows. With one or more checked, a gym shows when
    it has at least one of them; a gym without disciplines does not show.
