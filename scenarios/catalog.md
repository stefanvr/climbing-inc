# Scenarios: catalog

The Catalog group shows the three views of `concept/01-catalog.md`, from
`data/catalog/`: Training, Fitness and Location. The data is bundled into the app
build. Catalog is public: signed out, its views open directly
(`app-shell.md`, A24). The scenarios are numbered C1 and up. The shell rules
V5 (no horizontal scroll at 375 px) and V6 (the dark tokens when the system
asks for dark) hold for all three views. The check is
`app/tests/catalog.check.mjs`; C11, C22, C33 (work notes), C35 and C36 are
`app/tests/catalog-data.check.mjs`. The checks name items of the fixture
`app/tests/fixtures/catalog/` (architecture, P1); the real data passes the
structure rules only.

## Shell

- **C1** Given the Catalog group. When the page shows it, then the second row
  shows Training, Fitness and Location. Training is the first view of the group.

## Training catalog

- **C2** Given skills. When Training shows, then it lists one card per skill,
  sorted by level: beginner, intermediate, advanced. Skills of one level keep
  the data order. The skill filter (C40) shows the skills of one type.
- **C40** Given Training. When it shows, then a bottom dock (C37) holds the
  single-choice chips Move, Body, Feet and Tactics, in this order, with the chip look
  and pressed state of `style.md` (L5, L10). Move is pressed, and the other
  chips are not, so only the Move skills show. When the climber presses
  another chip, then that chip is pressed (`aria-pressed`), the others are
  not, and only the skills of that type show, sorted as in C2. One chip is
  always pressed: a press on the pressed chip changes nothing but the jump. No
  chip shows all types. The chips show no check mark and are no toggle chips
  (L21). A press, also on the pressed chip, jumps to the top of the skill
  list: the first shown card sits just under the top bar, and the focus stays
  on the chip; with reduced motion the jump is instant. The choice is not
  saved: a new visit starts with Move pressed. `locked`
  `PROVISIONAL: the choice is not saved.`
- **C3** Given a skill. When Training shows, then its card shows the title,
  the type, the level with its grade band, the description, What to look at,
  Common errors, Sources and its drills.
- **C4** Given a source with a URL. When Training shows, then the source title
  is a link to that URL.
- **C5** Given a drill of a skill. When Training shows, then the drill shows
  its title and its short description. When the climber opens it, then it
  shows the complete description on `--holiday` and the check on `--tint`. The
  drill card shows the fold button on the right (`scenarios/style.md`, L13).

## Fitness catalog

- **C6** Given exercises. When Fitness shows, then it shows in this order:
  the intro (C27), the side quest cards (C9, C10),
  the exercise cards of the chosen type (C25), and the footer (C28); the
  exercise filter (C30) sits in the bottom dock, outside this order. Side
  quests holds one card per side quest set. Nothing folds: no part has a
  fold heading.
- **C7** Given an exercise. When Fitness shows, then its card shows the title,
  the type, How, the coaching note, the safety note (C31) and the units. The
  unit line stands right after the type line, or after the suggested dose
  line of a warm-up exercise, and before How. It
  also shows Look at, Common errors and Stop, each only when the exercise has
  it; a card without them shows no label for them. The unit line
  has the label "Log unit" and shows Reps, Seconds, Kg or Edge mm. An
  exercise with several units shows them joined with ", ", with "per leg" or
  "per hand" after them when the exercise is per side. Example: the units
  seconds, edge mm and kg, per hand, show as "Log unit: Seconds, Edge mm, Kg
  per hand"; one unit shows as "Seconds per hand". An exercise without a unit shows no unit line. A warm-up exercise also shows
  its suggested dose. `locked`
- **C13** Given Fitness. When it shows, then its section headings (the
  headings of the ladders and of the exercise filter) are small, muted and uppercase, with no rule above
  them. The view title has no rule above it
  either (`style.md`, L3).
- **C9** Given a side quest set with form ladder. When Fitness shows, then a
  ladder card shows the set title and its exercises in order, on one line of
  points. It shows no done or current step: that is climber data.
- **C10** Given a side quest set with form set. When Fitness shows, then its
  card shows the set title and its exercises as a plain list in data order:
  no step numbers, no arrows, no points on a line. The form levels does not
  exist: a set with it fails the data check (C39). `locked`

- **C24** Given an exercise with the property draft. When Fitness shows, then
  the type line of its card reads the type, " · " and the muted tag "Draft",
  such as "Balance · Draft". An exercise without draft shows no tag. The
  exercises of the Draft rule in `concept/01-catalog.md` carry the tag, and no
  How text starts with "Draft". The tag stays until the climber approves the
  text; the data then drops the property.

- **C25** Given Fitness. When the exercise cards of a type show, then they
  follow the side quest cards: the sets in data order, and in each set the
  exercises in the order of its steps (a ladder) or its exercises (a set).
  An exercise in no set comes after them, in data order. Warm-up exercises
  are in no set, so the Warm-up cards keep the data order.

- **C27** Given Fitness. When it shows, then the first part is the intro: the
  title as the visible heading of the view (the hero title of the data, with the look of a section heading, `style.md` L17), then the tagline and the
  how-to-use list, one item for
  each point of the data. It shows no tracking notes and no items to resolve
  (C33).
- **C28** Given Fitness. When it shows, then the footer text of the catalog is
  the last part of the view, after the exercise cards; the fixed dock (C37) is no part of the order.
- **C29** Given a warm-up exercise with content gaps. When its card shows, then
  the card lists each gap in the amber warn style, under the label "Content
  gaps". A card without gaps shows no list. No other card has gaps. The intro
  shows no gaps. The Fitness data holds no content gap now; the field stays
  supported. `locked`
- **C30** Given Fitness. When it shows, then the exercise filter sits in the
  bottom dock (C37) with one chip for each type in the order Warm-up,
  Core, Mobility, Strength, Balance. Warm-up is pressed, and the cards of
  Warm-up show, all open. When the climber presses another chip, then that chip
  is pressed, the others are not, and only the cards of that type show. The
  state is not saved. One chip is always pressed, Warm-up is
  pressed first, and no chip shows all types. `locked`
- **C37** Given Fitness. When it shows, then the exercise filter (C30) is the
  content of the bottom dock, fixed at the bottom of the screen at 320, 375 and
  1280 px, and no part of the filter sticks under the top bar. The chips are
  at least 44 px high, have the chip look and pressed state of L10, and show their full text with no sideways scroll at 320 and 375 px. Below 600 px the Warm-up chip fills the
  first row and the other chips share the rows below it.
  The dock stays at the bottom while the climber scrolls, and the end of the
  view stays clear of the dock. A press on a chip changes the type and jumps to the
  top of that selection: the heading "Exercise entries" sits just under the top bar (visible, not behind it) and the focus stays on the chip. The same holds for a press on the chip that is already pressed; with reduced motion the jump is instant. Training (C40) has its own dock with the same look, place and single-choice chips; Location (C41) has its own dock with the same look and
  place and toggle chips. The choice is still not saved (C30). `locked`
  `PROVISIONAL: the heading "Exercise entries" lands just under the top bar; the focus stays on the chip; the jump is instant with reduced motion.`
- **C31** Given an exercise. When its card shows, then it shows the coaching
  note under the label "Coaching note" and the safety note under the label
  "Safety note". The safety note shows in a box with a solid red line and a reddish
  background, in the form of the note of the planning week. Every card shows
  both notes. `locked`
- **C32** Given an exercise with a picture. When its card shows, then the
  card loads the picture file with the card and gives it the alt text of the
  data. When the climber clicks the picture, then it opens at full size. When
  the climber clicks the full size picture or presses Escape, then it closes.
  A picture with a caption shows it. An exercise without a
  picture shows none. The picture is wide, under the text, up to the card width.
  `locked`
- **C34** Given a production build. Then the service worker precaches the WebP
  file of every exercise picture with the app, so the pictures show offline.
  `locked`
- **C33** Given Fitness. When it shows, then it shows no tracking notes and no
  items to resolve, and the data holds neither. Work notes are allowed only in
  an exercise with the property draft. `locked`
- **C35** Given the Fitness catalog data. Then no text of it holds the word
  PT, physio or coach. The field name `coaching_note` is not text.
  `locked`

## Data

- **C11** Given `data/catalog/`. When the build step reads it, then it stops
  with a message when:
  - an id repeats within a catalog;
  - a skill names a drill that does not exist;
  - a side quest step names an exercise that does not exist;
  - a warm-up exercise has no suggested dose, or another exercise has one;
  - an exercise other than a warm-up has content gaps;
  - a picture has no WebP file or no alt text;
  - the Fitness catalog holds tracking notes or items to resolve, or a hero
    eyebrow;
  - a text of the Fitness catalog holds the word PT, physio or coach (C35);
  - an exercise without the property draft holds a work note (C33). A
    coaching note or safety note that holds the word "draft" or "missing
    source" is a work note.
  - a skill type, level or exercise type is not in the concept;
  - a gym breaks a rule of `gyms.json` (see Gyms, C22).

  The rules on the program data (a test value, a habit, a set or a warm-up
  item names something that does not exist) are `plan.md`, P20 to P22.
  The checks of the unit and the side of an exercise come with Track.

- **C36** Given the specs and scenarios of the Catalog area
  (`concept/01-catalog.md`, `scenarios/catalog.md` and G25 of
  `scenarios/track/helpers.md`). Then none names an item of the content data of
  `data/catalog/`: the id or title of an exercise, a skill, a drill or a side
  quest set, the hero title, or the name, slug or `slug8a` of a gym. A
  scenario that needs such an item names an item of the fixture
  `app/tests/fixtures/catalog/`. The check reads the names from the data at run
  time. A name counts when it holds a space, a hyphen or a digit, or has at
  least nine letters; a gym name counts from three letters. A shorter single
  word, such as "Plank" or "Core", is a common word, not an item.
  `locked`

## Location

Location is the Catalog view of known places (`concept/01-catalog.md`). Its
sub section Gyms holds the gym list; C14 to C21 and C38 describe Gyms. The view hash
is `#location`; `#gyms` is an alias (like `#plan` and `#analyse`).
`PROVISIONAL: the hash #location, the alias #gyms, and the sub heading "Gyms"
above the filter and the table, styled like other sub headings, are defaults of
the director.`

- **C26** Given the Catalog group. When the climber opens `#location` or the
  alias `#gyms`, then the page shows the view Location: the hidden page title
  "Location", then the sub heading "Gyms", then the table, then the dock with
  the filter chips (C41). Both hashes mark Location as the current view.

- **C14** Given the gym list. When Location shows, then it shows a table with the
  columns Name, Place and Disciplines, and one row per gym. Place shows the
  two-letter country code, a comma and the city: "NL, Amsterdam"; a gym
  without a city shows the code only: "NL". Disciplines show as text joined by ", ". A gym
  without a city or disciplines shows empty cells. There is no website column.
- **C15** Given a gym with a website. When Location shows, then its name is a link
  to the website that opens in a new tab (`rel` has `noopener`). A gym without
  a website shows its name as plain text.
- **C16** Given Gyms (in Location) at the start. When it shows, then the rows are sorted by
  name, ascending, without regard to case. The Name header carries the mark
  ▴ and `aria-sort="ascending"`. The Name and Place headers are buttons.
- **C17** Given Gyms (in Location). When the climber activates the Place header, then the
  rows are sorted by country, then by name within a country, and the mark and
  `aria-sort` move to Place. When the climber activates Name, then the rows
  sort by name again.
- **C18** Given Gyms (in Location) at the start. When it shows, then the bottom dock
  (C41) holds a toggle chip for each discipline that the data holds, in the
  order of the data, none is on, and every gym shows.
- **C19** Given Gyms (in Location). When the climber presses one or more discipline chips, then they are on and a
  gym shows when it has at least one of them. The sort stays as it was. A
  press changes the table in place and does not scroll the page.
  `PROVISIONAL: no scroll on a chip press.`
- **C20** Given a gym without disciplines. When one or more disciplines are
  on, then the gym does not show. When none is on, it shows again.
- **C21** Given Location at 375 px. When it shows, then the page has no horizontal
  scroll, and the gym table has none either: its three columns fit the width.
  The table stays in a scroll container as a guard. Location is public like
  the other Catalog views.
- **C38** Given Gyms (in Location) and a signed-in climber. When it shows, then a
  toggle chip "Visited gyms" sits in the bottom dock (C41) with the discipline chips, off, and
  every gym shows. The chip waits for the read of the visited gyms: the gyms
  of the climber's stored sessions and stored routes, and cannot be pressed until the read ends. When the climber presses
  it, then it is on and only the visited gyms show, together with the discipline filter, and
  the sort stays. When the climber presses it again, then it is off and every gym shows again. When
  the read fails, then the chip stays off and unusable and a message on a line under the heading "Gyms" says that the visited
  gyms could not be read. `PROVISIONAL: the failure line stands under the heading Gyms.` Signed out, Location shows no such chip: the Catalog
  is public and the visited gyms are personal. `locked`
- **C41** Given Location. When it shows, then the discipline chips (C18) and
  the chip "Visited gyms" (C38) are the content of the bottom dock, fixed at
  the bottom of the screen at 320, 375 and 1280 px, with the chip height, the
  look and the room under the end of the page of the Fitness dock (C37), and
  no sideways scroll. The sub heading "Gyms" and the table stand in the page. `locked`
- **C22** Given `data/catalog/gyms.json`. When the build step reads it, then it
  stops with a message when:
  - a gym has no slug, name or country, or a slug repeats;
  - a slug is not in lower case, does not start with the lower-case country
    and a hyphen, or ends with a hyphen;
  - a country is not two capital letters;
  - a name or city is present and empty, a lat or lon is not a number, a
    discipline is not a list of texts that are not empty, hasOutdoorWall is
    not true or false, a website does not start with `https://`, or a `slug8a`
    is not a text of lower-case letters, digits and hyphens, or repeats;
  - a gym has a field that the concept does not list, such as a personal field
    (visited, bucketList, rating, lastVisit, notes).

- **C39** Given the Fitness catalog data. Then the form of each side quest
  set is `ladder` or `set`. A ladder lists `steps` and no `exercises`; a set
  lists `exercises` and no `steps`. Each listed id is an exercise of the
  catalog. A set holds at least one exercise that no Planning activation
  starts (the unused example, which the Catalog does not mark). `locked`

## Removed scenarios

- **C8** Removed. The warm-up routine is program data, not catalog data.
- **C12** Removed. The Program view shows `program.json`.
- **C23** Removed. The Fitness view has no folds; the exercise filter (C30)
  and the view order (C6) replace the fold rule.
