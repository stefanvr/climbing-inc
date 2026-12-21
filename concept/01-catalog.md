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

- Intro: the catalog holds an eyebrow, a title, a tagline (together the
  hero), a list
  of how-to-use points and a footer text. `locked`
- The catalog holds no tracking notes and no items to resolve. They are
  work notes about the catalog, not catalog content. `locked`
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
- Coaching note: a short text on how to run the exercise. `PROVISIONAL: the
  note shows on every card; the label "Coaching note" is a default of the
  director.`
- Safety note: a short text on the safety of the exercise. `PROVISIONAL: the
  note shows on every card, in the style of Stop; the label "Safety note" is
  a default of the director.`
- Picture: an optional picture of right and wrong form. It has an alt text
  and may have a caption. The picture is a WebP file in the repository.
  A picture caption shows when the data has one. `locked` `PROVISIONAL: the
  file is data/catalog/pictures/<exercise-id>.webp.`
- Content gaps: an optional list of texts that name what a warm-up exercise
  still lacks. Only a warm-up exercise has it. `locked`
- Suggested dose: a warm-up exercise has one; other exercises have none.
- Unit: what a value of the exercise counts: reps, seconds, kg or edge mm.
  An exercise may log several units. An exercise without a unit has no
  value; that is the default. A test value keeps one unit.
- Per side: a one-sided exercise has one value for each side. The side is
  a leg or a hand. An exercise per side has a unit.
- Draft: an optional property. A draft exercise is one that the climber
  still tests, or one whose text the climber has not yet approved. Its card
  shows the tag "Draft" beside the type. The exercises balance-board,
  dead-bug, hollow-hold, incline-push-ups, lower-incline-push-ups and
  floor-push-ups take the text of Fitness catalog v2 and carry the tag
  until the climber approves that text. `locked` `PROVISIONAL: the property
  draft marks them; the v2 field list draft_fields is not kept.`
- Review status: only the property Draft and the content gaps of a warm-up
  exercise carry review status. All other catalog data carries none. The
  content gaps show on the Fitness view. `locked`
- The catalog holds no dose except the suggested dose of a warm-up exercise.
  The dose of a habit or a micro exercise comes with Planning. A suggested
  dose of Fitness catalog v2 on another exercise stays out of the catalog.
  `locked`
- Fitness view: Fitness shows these parts in this order. `locked`
  1. The intro: the eyebrow "Personal training reference", then the hero
     title "Climbing fitness catalogue" as the visible heading of the view,
     then the tagline and the how-to-use list. The view title "Fitness"
     stays in the browser tab only.
     The content gaps of a warm-up exercise show on its card, in the amber
     warn style, not in the intro.
  2. The side quest ladders, one card per set, in the current drawing: the
     steps as points on one line.
  3. The exercise filter: one chip for each type, in the order Warm-up,
     Core, Mobility, Strength, Balance.
  4. The exercise cards of the chosen type, all open. Folds do not exist.
  5. The footer text, at the end of the view.

  The exercise cards follow the side quest ladders: the sets in data order,
  and in each set the exercises in the order of its steps. An exercise on no
  ladder comes after them, in data order. `PROVISIONAL: one chip is always
  pressed, and Warm-up is pressed first; there is no chip for all types.`
- Picture on a card: the card loads the picture with it, and a click on the
  picture opens it at full size. `locked` `PROVISIONAL: default from the v2
  page; the user tunes it: a wide picture under the text, up to the card
  width; a click on the full size picture or the key Escape closes it.`
- Visual details: small muted headings above the ladders ("Progression
  ladders") and above the chips ("Exercise entries"), and the label "Content
  gaps" of the gap list. `PROVISIONAL: default from the v2 page; the user
  tunes it.`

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
