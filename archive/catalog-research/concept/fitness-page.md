# Fitness Catalogue page

A third page, next to the plan page (`page.md`) and the Training Catalogue
(`catalogue-page.md`). It takes over the content of the Exercises view of the
plan page (`page.md` › Exercises). Each item has a status: `given`,
`proposed`, `open` or `locked`.

- Title and h1: "Fitness Catalogue". `locked` (user decision 2026-12-12)
- The page has one view and no top navigation bar. `locked` (user decision
  2026-12-12)
- Look: the design tokens, fonts, hero, light and dark modes, 44 px targets
  and 880 px column of the Training Catalogue. `locked` (user decision
  2026-12-12)
- Under the title, a button "← Plan" opens the plan page in a new tab, as on
  the Training Catalogue. `locked` (user decision 2026-12-12)
- The page is static. It needs no database and no capability. Its text is
  word for word from the files in `catalogue/`. `locked` (user decision
  2026-12-12)
- The sections, each with a level-3 heading, in this order. `proposed`
  `PROVISIONAL: order chosen by the director, the order of the old Exercises view`
  1. "Warm-up routine". `locked`
  2. "Side quest ladders". `locked`
  3. "Fitness". `locked`
  4. "Progression". `locked`
- There is no "Climbing" section. `locked` (user decision 2026-12-12)
- "Warm-up routine" shows `catalogue/warm-up.md` as a table, like the
  warm-up table on the plan page (`page.md` › Exercises), inside a `.scroll`
  wrapper. `locked` (user decision 2026-12-12)
  - Three columns: the name, the dose, the how-line. Each item of the
    catalogue splits at " — " into these three, word for word. 13 rows, in
    the order of the catalogue. There is no `<ol>`. `locked`
  - The column headers are "Exercise", "Dose" and "How". There is no number
    column. `proposed`
    `PROVISIONAL: headers and the missing number column are the director's defaults`
  - The closing line "Then: easy routes with Warm-up silent feet." stays
    under the table as a paragraph, without a number. `proposed`
    `PROVISIONAL: the place of the closing line is the director's default`
  - The "How" column wraps. The page body never scrolls sideways; a narrow
    phone scrolls the table inside its `.scroll` box. `proposed`
- "Side quest ladders" shows each ladder of `catalogue/ladders.md` as a card
  in a grid, as the plan page does (`page.md` › Exercises › Side quest
  ladders), without progress indication. The page is static: the cards are
  fixed HTML. `locked` (user decision 2026-12-12)
  - The grid, the card, the title with its divider, and the vertical step
    list with a line and a dot per step copy the style of the plan page.
    `locked`
  - Every step has the same plain dot and line and normal text. There is no
    current, done or in-rotation state: no tick, no ring, no bold, no
    `aria-current`. `locked`
  - The steps show the full names of `catalogue/ladders.md`, in order.
    `locked`
  - A proposed step shows after the agreed steps, greyed, with the label
    "proposed". `locked`
  - A later milestone shows muted under the steps of its card as "Later
    milestone: <name> (readiness <state>)". `locked`
  - A side quest with no ladder shows a one-step card: its first exercise
    (for example "fingerboard") as the single step, with a plain dot and no
    line. The line "no ladder yet" and its label "open" do not show.
    `proposed`
    `PROVISIONAL: director default, mirrors the plan page`
- "Fitness" shows every entry of `catalogue/fitness.md` as a card with the
  id `ex-<slug>`, every field and the status marks, as the Exercises view
  does (`page.md` › Exercises). `locked` (user decision 2026-12-12)
- "Progression" shows `catalogue/progression.md` and the shared principles of
  `catalogue/ladders.md`, as the Exercises view does (`page.md` ›
  Exercises). `locked` (user decision 2026-12-12)
