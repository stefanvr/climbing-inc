# Scenarios: style

The look of the app is Elevated Airy. The lookup page is
`design/style-guide.html`; the stylesheet is `app/src/style.css`. The
scenarios are numbered L1 and up. Each one holds in the light and the dark
theme. The check is `app/tests/style.check.mjs`. It reads the computed styles
of the built app (signed out) and of the fixture page
`app/tests/fixtures/style-fixture.html`, which shows the elements that no view
renders yet.

- **L1** Given a card (a skill or exercise card, a drill, a side quest card,
  a fieldset, a table on the page, a tick list, a chart, an add panel, a date
  field, a stat tile, a health card, a sparkline, a step box, a note box, a
  result list). Then it has no border, a radius of 18px and a soft shadow
  (`0 6px 20px`, black at 6%).
- **L2** Given the top bar, with a menu or without (the signed-out start
  bar is the same). Then it is flush with the top and the side edges of the window:
  top 0, the full width, no margin, no gap, no border and square corners, with a
  shadow. Its content keeps the 856px column, and the padding adds the device
  safe-area insets (`env(safe-area-inset-top)` above, the side insets at the
  sides). It stays at the top of the window when the page scrolls (A18).
- **L3** Given a view title (`h1.view-title`) of any view. Then it is hidden from view: it takes no space, and a screen reader still reads it. Focus still moves to it when the view changes (A21). Exception: Fitness shows its hero title as a visible h1, with no `view-title` class (`catalog.md`, C27).
- **L4** Given an input, a select or a textarea. Then it has no border, a
  radius of 12px, and a 1px inset ring in `--muted`. An unpressed chip and an
  unchecked feel cell have the same ring. The ring shows in both themes.
- **L5** Given a pressed single-choice chip (`aria-pressed="true"`, not a toggle chip, L21). Then it has the fill
  `--accent-fill` with the text `--on-accent`, a shadow in `--accent-fill`, no
  border, no ring and no check mark (no `::before` or `::after` content). The text of the chip is its label.
- **L6** Given a button or a chip. Then it is a pill (radius 999px) with no
  border. A button has a shadow in `--accent-fill`; a ghost button has a soft
  black shadow.
- **L7** Given a fieldset with a legend. Then the legend is inside the card:
  below the card's top padding, above the first field, not on the card edge. It
  has the look of a card title (L18).
- **L8** Given a table inside a card. Then its box is flat: no radius, no
  shadow and no fill. Its rows keep the hairline between them. Given a table
  directly on the page. Then its box has the card surface (L1).
- **L9** Given a hold colour chip. Then the colour dot before the name is 14px
  and round; a pair of colours shows a split dot. (The hex values are a rule of
  the style guide, not a check.)
- **L10** Given a row of chips with one pressed (a switch between two panels of
  one area). When the user presses the other chip, then it is the only pressed
  chip, its panel shows and the other panel is hidden.
- **L11** Given an empty block or a notice. Then it keeps a 1px inset line,
  because the line carries its meaning: `--muted` at 60% for empty, `--warn` for
  a notice.
- **L12** Given an alert (a failed sign-in). Then it is a card surface (L1) with a
  1px inset line in `--danger`, because the line carries its meaning. The update bar
  (`app-shell.md`, A35) has the same surface with a 1px inset line in `--accent`.
- **L13** Given a tag (`.tag`, `.mark`, a tag chip, a date in the test list),
  the fold button of a tick row, a health meter cell, a
  link button or a mini button. Then it is a pill (radius 999px). A link button has
  the shadow of a button. A fold card (a drill card of the Catalog, a gym route row and
  the gym import panel of Available routes, the Session card, the Measure card) shows the fold button of Today on
  the right: a round outline of 44 px with a chevron, down when closed, up when open.
  A fold section (the heading "History" of Planning) has the same button on the right of
  its heading line; its cards stand below the heading on the page, not inside a card.
  In the light look the open details of a gym route take the card surface.
- **L14** Given a week block, a banner, a note, a tail, the dock or the stopwatch dialog.
  Then it keeps the line of the style guide: a 1px `--line` border on the week
  block and the dialog, a 1px `--muted` border on the banner, a 4px `--tr` left border on the note, a 1px border on the
  tail, the `--shell` fill with a 1px rule above on the dock.
  A stat tile shows its figure (26px) on its own line above its caption.
- **L15** Given any view below the top bar. Then its first visible element starts 12px below the bottom of the top bar. `PROVISIONAL: the 12px.`
- **L16** Given a table in any view. When the space is short, then a column
  name (a header cell) breaks over lines. No header cell holds its text on one
  line. The wording of the headers does not change. Example: at 375 px, the
  column names of a table with long names stand on two lines and the table
  stays inside its box. `locked`
- **L17** Given a section heading: a heading that stands on the page above its
  cards (a direct heading of a view, Session > Routes, Training notes, the
  Stats headings, Available routes, Measure > Log and History, Planning > Current and History, and the Fitness hero title, which stays the visible h1 of its view). Then it is 16px, weight 600, in the
  display font, uppercase, in `--muted`, with no rule above or below it. One
  rule makes this look. `locked`
- **L18** Given a card title: a heading that stands inside a card (a skill card,
  a training note card, an exercise card, a side quest card, a week card, the
  summary lines of the Climbing session fold and the Measure fold, the legends Training note (the add card) and
  Import day data, and the Stopwatch dialog title). Then it is 18px, weight 600,
  in the display font, normal case, in `--fg`. The side quest card keeps its
  rule below its title. `PROVISIONAL: the Stopwatch dialog title takes the
  card title look; the director chose this default.` Table header cells, the
  names of list rows (a drill, a gym route, the import panel summary) and the
  hidden view titles keep their own looks. `locked`
- **L19** Given a sub-heading inside a card (What to look at, Common errors,
  Drills). Then it is 14px, weight 600, normal case, in `--muted`. `locked`
- **L20** Given a section heading and a card title in one view. Then both
  kinds stay: Session shows Climbing session as a card title inside its fold
  card, and Routes as a section heading above its cards. `locked`
- **L21** Given a toggle chip (`.chip.toggle`): a chip in a row where several chips may be on (the Catalog filter of Location). Then it has the shape, size and ring of a chip (L4, L6). When it is on (`aria-pressed="true"`), it has the accent fill of L5 and shows a check mark before its label, from `::before` with the content "✓". An off toggle chip shows no check mark. The label text stays the text of the chip. The check mark is not part of the accessible name: the name of a toggle chip is its label only, and `aria-pressed` gives the state. A disabled toggle chip shows at 50% opacity. A single-choice chip (L5, L10) never shows a check mark, so the climber sees at once that several toggle chips may be on. `locked`
  `PROVISIONAL: the toggle chip look, to settle in a tuning round: the check mark before the label.`
  `PROVISIONAL: a disabled toggle chip shows at 50% opacity, as other disabled buttons.`
