# Catalog

Three catalogs hold the content that the plan and the log point at: the
Training catalog for climbing skills, the Fitness catalog for fitness, and
the Gym list for climbing gyms.

## Training catalog

### Skill

- Title.
- Type: FEET, BODY, MOVE or TACTICS. TACTICS holds the skills of managing a
  route and the rope, not of moving on the wall.
- Level: a stage and a French grade band. Beginner: up to 5b. Intermediate:
  5c–6b. Advanced: 6b+. The catalog sorts the skills by level.
- Description.
- What to look at: the skill level check.
- Drills: the drills that train the skill.
- Common errors.
- Sources.

### Skill filter

- Training has a bottom dock, the same dock as Fitness, with the single-choice
  chips Move, Body, Feet and Tactics, in this order (the skill types MOVE,
  BODY, FEET and TACTICS). One chip is always pressed, and Move is pressed first; there is no
  chip for all types. Only the skills of the pressed type show. The level sort
  stays. The chips have the look of the Fitness chips: no check mark, no
  toggle look. A press, also on the pressed chip, jumps to the top of the
  skill list: the first card sits just under the top bar, as a press on a
  Fitness chip jumps to its cards. The focus stays on the chip, and with
  reduced motion the jump is instant. The choice is not saved. The
  page keeps room under its last card for the dock. `locked`
  `PROVISIONAL: the choice is not saved.`

### Drill

- Title.
- Short description.
- Complete description.
- Check.

## Fitness catalog

- Intro: the catalog holds a title and a tagline (together the hero), a list
  of how-to-use points and a footer text. The hero has no eyebrow. `locked`
- The catalog holds no tracking notes and no items to resolve. They are
  work notes about the catalog, not catalog content. `locked`
- Side quest set: the exercises of one side quest. Each side quest has one
  set. Its form is a ladder or a set.
  - Ladder: exercises of rising difficulty that the climber masters in
    order. The data lists them as `steps`.
  - Set: a group of exercises, with no order of difficulty. The data lists
    them as `exercises`, in the order that the card shows.
  - Which exercises the climber uses is climber data, not catalog data.

### Exercise

- Title.
- Type: Warm-up, Core, Mobility, Strength or Balance.
- How.
- Look at, Common errors and Stop: optional for every exercise. The card
  shows each one only when the exercise has it. `locked`
- Coaching note: a short text on how to run the exercise. The note shows on
  every card, under the label "Coaching note". `locked`
- Safety note: a short text on the safety of the exercise. The note shows on
  every card in a box with a solid red line and a reddish background, in the
  form of the note of the planning week, under the label "Safety note". `locked`
- Picture: an optional picture of right and wrong form. It has an alt text
  and may have a caption. The picture is a WebP file in the repository.
  A picture caption shows when the data has one. The file is
  data/catalog/pictures/<exercise-id>.webp. `locked`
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
  shows the tag "Draft" beside the type. The property draft marks it, and it
  stays until the climber approves the text. The work notes in the notes
  (coaching note, safety note) of a Draft exercise stay there, under Draft.
  An exercise without the tag holds no work notes. `locked`
- No coach, PT or physio: the text of the Fitness catalog names no coach,
  PT or physio. `locked`
- Review status: only the property Draft and the content gaps of a warm-up
  exercise carry review status. All other catalog data carries none. The
  content gaps show on the Fitness view. `locked`
- The catalog holds no dose except the suggested dose of a warm-up exercise.
  The dose of a habit or a micro exercise comes with Planning. A suggested
  dose of an exercise other than a warm-up stays out of the catalog.
  `locked`
- Fitness view: Fitness shows these parts in this order. `locked`
  1. The intro: the hero
     title of the catalog as the visible heading of the view,
     then the tagline and the how-to-use list. The view title "Fitness"
     stays in the browser tab only.
     The content gaps of a warm-up exercise show on its card, in the amber
     warn style, not in the intro.
  2. The side quest cards, one card per set. A ladder card draws the steps as
     points on one line. A set card lists its exercises as a plain list in
     data order, with no step numbers and no arrows.
  3. The exercise cards of the chosen type, all open. Folds do not exist.
  4. The footer text, at the end of the view.

  The exercise filter is not a part of the page flow: it sits in the bottom
  dock of Fitness (below).

  The exercise cards follow the side quest cards: the sets in data order,
  and in each set the exercises in the order of its steps or its list. An
  exercise in no set comes after them, in data order. The exercise filter is one chip for each type, in the order Warm-up,
  Core, Mobility, Strength, Balance. One chip is always pressed, and Warm-up
  is pressed first; there is no chip for all types. The filter sits in the
  bottom dock, the same dock as the Stopwatch on Today and Measure, and the
  dock shows on Fitness, Training and Location, each with its own chips (C37, C40, C41). The chips fit in the dock at 320 and
  375 px with no sideways scroll: below 600 px the Warm-up chip fills the first
  row and the other chips share the rows below it. A press shows that type and jumps to the top of that selection: the page scrolls so that the heading "Exercise entries" sits just under the top bar, also when the chip is already pressed. The focus stays on the chip, and with reduced motion the jump is instant. The page keeps
  room under its footer for the dock. The dock stays at the bottom while the
  climber scrolls. `locked`
  `PROVISIONAL: the heading "Exercise entries" stays above the cards.`
  `PROVISIONAL: the heading "Exercise entries" lands just under the top bar; the focus stays on the chip; the jump is instant with reduced motion.`
- Picture on a card: the app caches the picture files at install, so they show offline. The card loads the picture with it, and a click on the
  picture opens it at full size. The picture is wide, under
  the text, up to the card width. A click on the full size picture or the key
  Escape closes it. `locked`
- Visual details: small muted headings above the side quest cards
  ("Progression sets and ladders") and above the cards ("Exercise entries"),
  and the label "Content gaps" of the gap list. A set card has the look of a
  ladder card, without the line and the points. `locked`

## Gym list

- The gym list is `data/catalog/gyms.json`. It holds facts about gyms only.
  It is a hand-kept file: no script makes it.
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
  links the gym route list of 8a.nu to the gym (`04-track/helpers.md`). A gym has no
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
- Visited filter: for a signed-in climber, the bottom dock of Location holds a
  toggle chip "Visited gyms" with the discipline chips. When it is on, the
  table shows only the visited gyms (see Glossary: Visited gyms), together
  with the discipline filter. Signed out, the chip does not show (C38). When
  the read fails, the chip stays off and unusable and a line under the heading
  "Gyms" says so. `locked`
  `PROVISIONAL: the failure line stands under the heading Gyms.`
- The import mapping of gym ids comes with Track › Import.
- The climbing session uses the name. The other fields stay for later use.
- The Catalog group shows the gym list in the view Location. Location is the
  Catalog view of known places. Its sub section Gyms holds the gym list. The
  view hash is `#location`; `#gyms` stays as an alias. `PROVISIONAL: the hash
  #location and the alias #gyms are defaults of the director.` The sub
  heading "Gyms" sits above the table, in the style
  of the sub headings of other views. `PROVISIONAL: the heading position and
  style are defaults of the director.` Gyms is a table with the
  columns Name, Place and Disciplines. Place reads "<country code>, <city>", for example "NL, Amsterdam", and the code alone without a city. The table fits a 375 px width without a horizontal scroll.
  - A gym with a website has its name as a link that opens in a new tab.
  - The Name and Place headers sort the table, ascending. Name sorts by
    name. Place sorts by country, then by name. The default is Name.
  - The filters sit in the bottom dock of Location, the same dock as Fitness
    (C41). Each discipline that the data holds is a toggle chip. Several chips
    may be on. With none on, every gym shows. With one or more disciplines on,
    a gym shows when it has at least one of them; a gym without disciplines
    does not show. A press changes the table in place and does not scroll the
    page. `locked`
    `PROVISIONAL: no scroll on a chip press.`
    `PROVISIONAL: the toggle chip look, to settle in a tuning round (scenarios/style.md, L21).`
