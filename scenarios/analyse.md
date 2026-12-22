# Scenarios: analyse

The Analyse group shows numbers of the log (`concept/06-analyse.md`). So far Stats has moved in. The scenarios are numbered AN1
and up. Stats is private: signed out, it shows the sign-in screen (`app-shell.md`, A25). The dates are fixed, and no check depends
on the real date. A "route record" is `climbers/{uid}/routes/{id}`. The checks name the routes of the fixture
`app/tests/lib/stats-fixture.mjs` (architecture, P1): nine records, seven that Stats counts (one of them has no result) and two that it leaves out. The shell
rules V5 (no horizontal scroll at 375 px) and V6 (the dark tokens when the system asks for dark) hold for Stats.
The checks are `app/tests/stats-data.check.mjs` (AN1 to AN12, no browser), `app/tests/stats-store.check.mjs` (AN13, Firestore
emulator), `app/tests/stats-view.check.mjs` (AN1, AN14 to AN19 on a fixture page) and `app/tests/stats.check.mjs` (AN20 in the app).

## Which routes and numbers

- **AN1** Given no route that Stats counts: no route, only boulders, only routes without a rope, or only routes without a grade.
  When Stats shows, then the line "No stats yet. They appear here once routes are logged." shows below the heading, and no tile,
  chart, table or button. `locked`
- **AN2** Given a boulder, a route without a rope and a route without a grade among the routes. Then Stats leaves them out of
  every number: of the fixture, seven routes count. `locked`
- **AN3** Given the counted routes. Then a route with the result onsight, flash or redpoint is a send. An attempt is not a send,
  and a route without a result is not a send. A route without a result counts in no tile but Start, and it has no row and no bar.
  Start reads it: in the fixture it is the first route, so Start shows "Feb 2026". Given only a route without a result. Then Start
  shows its month, Ascents logged shows "0", and there is no row. `locked` (user decision 2026-12-22)
- **AN4** Given the fixture. Then the six tiles show in this order, with these values and labels: "Feb 2026" Start; "5a" Highest:
  top-rope; "6a" Highest: lead; "4" Ascents logged; "75%" First sends (3 of 4); "50%" Lead share (2 of 4). `locked`
- **AN5** Given counted routes of 12 Jan 2027 and of 30 Nov 2026, the second an attempt and a repeat. Then Start shows "Nov 2026".
  `locked`
- **AN6** Given top-rope routes with the grade 6b as an attempt and 5c+ as a flash, and no lead route. Then Highest: top-rope shows
  "5c+" and Highest: lead shows "–". `locked`
- **AN7** Given three sends, one on lead and two repeats on top-rope. Then First sends shows "33%" with "(1 of 3)" and Lead share shows
  "33%" with "(1 of 3)". Given only an attempt. Then Ascents logged shows "0", and First sends and Lead share show "–" with
  "(0 of 0)". `locked`
- **AN8** Given the fixture. Then the table has one row for each grade and rope with a route that has a result, easiest grade first, and
  top-rope before lead: 5a TR, 5b Lead, 6a Lead and 6a+ TR. Each row shows its OS, FL, RP, attempts, sends and first sends. The
  route without a result has no row. `locked` (user decision 2026-12-22)
- **AN9** Given the fixture with the repeats hidden. Then the repeat of 5a is out of the rows, and every tile keeps its value. Given
  only a repeat with the repeats hidden. Then there is no row and the model says that only repeats are logged. `locked`
- **AN10** Given the rows of the table. Then the pyramid has one row for each grade, hardest first, whatever the order of the table. Each side of a row has its
  segments in the order OS, FL, RP, attempts, without an empty segment, and the number of sends. `locked`
- **AN11** Given grades. Then they sort as 2, 3, 4, 4a, 4a+, 4b, 4c+, 5c, 6a, 6a+, 6b+, 6c, 7. `locked`
- **AN12** Given a stored route that the app never writes (a value out of its list, a record that is no map, a date that is no date).
  Then Stats reads what it can: a bad value is empty, the route stays out when it then has no grade or rope, the console shows one
  error for the route, and a record without a date is counted and does not set Start. `locked`

## Read

- **AN13** Given a climber with routes on several dates. When the store reads, then it gives every route of that climber, from the
  server, and no route of another climber. The store has no write. The read needs no change of the security rules and no index.
  `locked`

## View

- **AN14** Given the routes of the store. When Stats shows, then the view shows what the domain works out: the six tiles of AN4,
  the headings "Ascents by grade and style" and "Table", the table of AN8 with the columns Grade, Rope, OS, FL, RP, Att., Sends and
  First, and the pyramid: the grade rows hardest first, the lead bars left of the middle, the top-rope bars right of it, the
  segments in the colours of the style guide, and the number of sends after each bar. The legend and the button stand above the
  chart, and the two side captions Lead and Top-rope stand in the chart. `locked`
- **AN15** Given Stats with a repeat. When the climber presses "Hide repeats", then the repeat leaves the chart and the table, the
  button reads "Show repeats" and is pressed, the tiles keep their values, and the keyboard focus stays on the button. A second press
  brings the repeat back. The view reads the routes once. `locked`
- **AN16** Given only a repeat. When the climber presses "Hide repeats", then the chart says "Only repeats are logged so far." in
  place of the drawing, and the table has no row. `locked`
- **AN17** Given a read that has not ended. Then the view shows its heading and no stats. Given a read that fails. Then the line "The
  stats did not load. Try again later." shows and no stats. A render that comes from another read gives the same nodes back, with the
  choice of the button. `locked`
- **AN18** Given a page 1100 px wide. Then the tiles show 3 in a row. Given a page 375 px wide. Then they show 2 in a row, filled
  by column: the first three tiles stand in the left column. `locked`
- **AN19** Given a page 375 or 320 px wide, in light and in dark. Then the page has no horizontal scroll, and neither the chart box
  nor the table box scrolls: no element is wider than its box. The pyramid is drawn as wide as its box, at scale 1, so that the grade
  labels and the counts keep their size (12 px) and the bars take the width that is left. The table keeps its eight columns with
  their names (Grade, Rope, OS, FL, RP, Att., Sends, First); a header cell may break over lines (`style.md`, L16). The dark tokens
  show in dark, and the button is at least 32 px high. `locked` (user decision 2026-12-22)

## App

- **AN20** Given a signed-in climber. Then the group Analyse holds one view, Stats, and `#analyse` opens it. A climber without a
  logged route sees the line of AN1. A climber with the routes of the fixture on several dates sees the tiles, the chart and the table
  of AN14. The button of AN15 works, and the choice goes when the climber leaves the view. A route logged later shows when the
  view opens again. `locked`
