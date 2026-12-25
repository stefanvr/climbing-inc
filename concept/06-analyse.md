# Analyse

Analyse turns the logged routes into numbers. It reads Track and Planning (the test dates) and writes nothing. So far one view has
moved in: Stats. Progress markers come later.

## Stats

Stats shows the numbers of the logged routes of the signed-in climber (`04-track/routes.md`, Route record), for the chosen period (see Periods). It
reads the whole collection of routes and the plan record, and never writes. The page is read-only.

### Which routes count

- A route counts when it is a route, not a boulder, and has a grade and a rope. A boulder, a route without a rope and a route
  without a grade are left out of every number, tile, chart and table.
- A send is a route with the result onsight, flash or redpoint. A go is not a send. A route logged without a result is not a
  send either. Such a route counts in no number, bar or row. One exception: Start reads it, because Start is the first logged route.
- A first send is a send that is not a repeat. A repeat is a route that the climber marked as a repeat.
- A lead send is a send on the rope lead. The lead share is the lead sends as a share of all sends.
- Grades go in French order: a number, then a, a+, b, b+, c, c+. So "4" is easier than "4a", and "6a+" is easier than "6b".

### Empty

- With no counted route at all, Stats shows the line "No stats yet. They appear here once routes are logged." and nothing else: no chips, no dock and no period picker. A period without a route is a different case (see Periods).
- While the routes load, Stats shows its heading only. When the read of the routes or of the plan record fails, Stats shows the line "The stats did not load. Try
  again later."

### Tiles

Six tiles show in this order. Three show in a row, and two on the phone, filled by column: the first three tiles stand in the left
column. A tile has a value and a label. All tiles count the routes of the period, repeats included.

| label | value |
|---|---|
| Start | the month and year of the first counted route of the period, a go, a repeat and a route without a result included ("Feb 2026") |
| Highest: top-rope | the hardest grade of a top-rope send, or "–" |
| Highest: lead | the hardest grade of a lead send, or "–" |
| Ascents logged | the number of sends |
| First sends (x of y) | the first sends as a whole percent of the sends; x is the first sends and y the sends |
| Lead share (x of y) | the lead sends as a whole percent of the sends; x is the lead sends and y the sends |

When y is 0, the two percent values show "–".

### Chart and table

- The chart "Ascents by grade and style" is a pyramid (`design/style-guide.html`, Grade pyramid chart): one row for each grade
  with a counted route, the hardest on top. Lead bars run left from the middle and top-rope bars run right. Each bar is stacked from
  the middle outward: onsight (OS), flash (FL), redpoint (RP), go. A bar has no empty segment. The number after a bar counts
  the sends of that bar. The legend stands above the chart.
- The toggle chip "Hide repeats" takes the repeats out of the chart and the table. Its label stays "Hide repeats"; the chip is
  pressed (`aria-pressed`) while the repeats are hidden. It stands in the bottom dock (see Periods). The
  tiles keep all routes. The choice lasts until the climber leaves the view. When only repeats are logged and they are hidden, the
  chart says "Only repeats are logged so far." and the table has no rows.
- The table has the columns Grade, Rope, OS, FL, RP, Go, Sends and First, and one row for each grade and rope with at least one
  logged route that has a result. Rope shows "TR" or "Lead". The rows go from the easiest grade to the hardest, and top-rope comes before lead within
  a grade. The pyramid keeps the hardest grade on top. Sends is the number of sends of the row, and First the number of first sends.
  A row counts a go in Go only. A route without a result has no row.

### Fit to the phone

- The chart, the table, the chips and the period picker fit 375 px and 320 px with no sideways scroll. The chart is drawn as wide as its box, and its text keeps its
  size. The table keeps all eight columns; a header cell breaks over lines when the space is short.

### Out of this step

- Boulders do not count.
- Stats shows no historical numbers of an earlier log and no progress markers.

## Periods

A row of chips in the bottom dock picks the period. Every number follows it: the tiles, the pyramid and the table count only the
routes of the period. Start is the first counted route in the period.

- The chips are, in this order: "All time", "Cycle", "Quarter" and "Year". One chip is pressed (the group is
  named "Period"); a chip is never unpressed, as on Fitness. On a narrow screen (up to 599 px) the chip "All time" reads "All" and
  the chip "Quarter" reads "Q"; the accessible name stays "All time" and "Quarter". Up to 599 px the chips have narrow padding, as on Fitness: from 360 px wide the five chips (the four periods and Hide repeats) stand in one row, and below 360 px they may take two rows. Stats opens on Cycle, showing the current cycle. The choice is not kept: when the climber leaves Stats and
  comes back, Stats opens on the current cycle again. A press of a chip shows the current period of that chip; the step of an earlier
  chip is not kept.
- Cycle, Quarter and Year have the period picker at the top of the view, above the tiles: the button "Previous period" (‹), the label
  of the period, and the button "Next period" (›), in the look of the date bar (`design/style-guide.html`, Date bar). The label is
  announced when it changes. "All time" has no picker.
- The period chips are the content of the bottom dock, the same dock as the exercise filter of Fitness (`01-catalog.md`, Fitness):
  fixed at the bottom of the screen, the chips at least 44 px high, with the chip look and the pressed state of the style
  guide. The toggle chip "Hide repeats" is the last chip of the dock, after "Year". It is an on/off toggle (toggle chip look,
  `scenarios/style.md`, L21), not a part of the one-of group "Period". The dock shows it while the period has a counted route. The dock stays at the bottom while the page scrolls, and the end of the view stays clear of the dock. The dock shows when the
  view shows the chips. `locked`
  `PROVISIONAL: a press on a chip changes the period in place and does not scroll the page.`
- The period picker is 44 px high, as high as the chips. It stays in view below the top bar while the page scrolls, as the date bar does
  (`04-track/index.md`, Track date). `locked`
- Next is disabled at the current period. Previous is disabled at the first period with a logged route: no period that starts
  before the first counted route has a ‹ step.
- All time has no bounds, and counts a route without a date. A route without a date belongs to no other period.
- Quarter and Year are calendar periods. A year runs from 1 January up to 31 December, also for the current year. The label of a quarter is "Q4 2026"; the label of a year is "2026".
- A test entry of Planning is a test date (`03-plan.md`, Planning › Notes, tests and skips); a skip and a note are not. A test
  after today starts no cycle yet. A cycle runs from a test date up to the day before the next test date; the day of a test is the
  first day of the new cycle. The current cycle runs from the latest test date up to today.
- Before the first test date, the cycle starts at the first counted route. With no test date, the one cycle runs from the first
  counted route up to today.
- The label of a cycle shows its dates as day and month: "15 Dec – 11 Jan".
- A period without a counted route shows the line "No routes in this period." in place of the tiles, the chart, the table and
  the chip "Hide repeats"; the period chips and the period picker stay.
- The chip "Hide repeats" works inside the period, and its choice stays when the period changes.
- Analyse reads the plan record (`plans/{uid}`, the field `planning`) only for the test dates. The rules of Firestore let the owner
  read it; they do not change.
- The chips and the period picker fit 375 px and 320 px (see Fit to the phone).
