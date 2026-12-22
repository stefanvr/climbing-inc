# Analyse

Analyse turns the logged routes into numbers. It reads Track and writes nothing. So far one view has moved in: Stats.
Progress markers and periods come later.

## Stats

Stats shows the numbers of the logged routes of the signed-in climber (`04-track/routes.md`, Route record), for all dates. It
reads the whole collection of routes and never writes. The page is read-only.

### Which routes count

- A route counts when it is a route, not a boulder, and has a grade and a rope. A boulder, a route without a rope and a route
  without a grade are left out of every number, tile, chart and table.
- A send is a route with the result onsight, flash or redpoint. An attempt is not a send. A route logged without a result is not a
  send either. Such a route counts in no number, bar or row. One exception: Start reads it, because Start is the first logged route.
- A first send is a send that is not a repeat. A repeat is a route that the climber marked as a repeat.
- A lead send is a send on the rope lead. The lead share is the lead sends as a share of all sends.
- Grades go in French order: a number, then a, a+, b, b+, c, c+. So "4" is easier than "4a", and "6a+" is easier than "6b".

### Empty

- With no counted route, Stats shows the line "No stats yet. They appear here once routes are logged." and nothing else.
- While the routes load, Stats shows its heading only. When the read fails, Stats shows the line "The stats did not load. Try
  again later."

### Tiles

Six tiles show in this order. Three show in a row, and two on the phone, filled by column: the first three tiles stand in the left
column. A tile has a value and a label. All tiles count all routes, repeats included.

| label | value |
|---|---|
| Start | the month and year of the first counted route, an attempt, a repeat and a route without a result included ("Feb 2026") |
| Highest: top-rope | the hardest grade of a top-rope send, or "–" |
| Highest: lead | the hardest grade of a lead send, or "–" |
| Ascents logged | the number of sends |
| First sends (x of y) | the first sends as a whole percent of the sends; x is the first sends and y the sends |
| Lead share (x of y) | the lead sends as a whole percent of the sends; x is the lead sends and y the sends |

When y is 0, the two percent values show "–".

### Chart and table

- The chart "Ascents by grade and style" is a pyramid (`design/style-guide.html`, Grade pyramid chart): one row for each grade
  with a counted route, the hardest on top. Lead bars run left from the middle and top-rope bars run right. Each bar is stacked from
  the middle outward: onsight (OS), flash (FL), redpoint (RP), attempts. A bar has no empty segment. The number after a bar counts
  the sends of that bar. The legend stands above the chart.
- The button "Hide repeats" takes the repeats out of the chart and the table, and reads "Show repeats" while they are hidden. The
  tiles keep all routes. The choice lasts until the climber leaves the view. When only repeats are logged and they are hidden, the
  chart says "Only repeats are logged so far." and the table has no rows.
- The table has the columns Grade, Rope, OS, FL, RP, Att., Sends and First, and one row for each grade and rope with at least one
  logged route that has a result. Rope shows "TR" or "Lead". The rows go from the easiest grade to the hardest, and top-rope comes before lead within
  a grade. The pyramid keeps the hardest grade on top. Sends is the number of sends of the row, and First the number of first sends.
  A row counts an attempt in Att. only. A route without a result has no row.

### Fit to the phone

- The chart and the table fit 375 px and 320 px with no sideways scroll. The chart is drawn as wide as its box, and its text keeps its
  size. The table keeps all eight columns; a header cell breaks over lines when the space is short.

### Out of this step

- Boulders do not count.
- Stats shows no historical numbers of an earlier log and no progress markers.
- Stats covers all time: the climber picks no period.
