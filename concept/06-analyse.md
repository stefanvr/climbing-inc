# Analyse

Analyse turns the logged work into numbers. It reads Track and Planning and writes nothing. So far three views have
moved in: Stats, Effort and Trends, in this order. All three use the period chips and the period picker of Periods, with one shared choice.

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
- The button "Hide go" stands in the legend of the chart, as its last item, at the right end (the place where "Hide repeats" stood before it moved into the dock),
  and it is small (the look of the button of that time, `ghost mini`). It hides the go results in the chart only: the bars have no go segment, and a grade with only go results has no row in the chart.
  The tiles and the table keep every go, and the number after a bar does not change, because a go is no send. The caption switches with the state: "Hide go" while the goes show in
  the chart, "Show go" while they are hidden; the button is pressed (`aria-pressed`) while the goes are hidden. It combines with "Hide repeats": both may be pressed. When the chart
  keeps no bar, it says "No sends to show." and the table keeps its rows. `locked` (user decision in review, backlog #116: the caption and the look of the old button). `PROVISIONAL: the combination with "Hide repeats" and the line "No sends to show." are director defaults.`
- The choice of "Hide go" stays on the device of the climber (the browser storage, no database). It holds across the periods, the views of Analyse and a reload, and it does not
  reset when the climber leaves Stats. A stored value that is missing or not readable means not pressed; storage that is blocked keeps nothing.
  `PROVISIONAL: the choice is kept per device.`
- The table has the columns Grade, Rope, OS, FL, RP, Go, Sends and First, and one row for each grade and rope with at least one
  logged route that has a result. Rope shows "TR" or "Lead". The rows go from the easiest grade to the hardest, and top-rope comes before lead within
  a grade. The pyramid keeps the hardest grade on top. Sends is the number of sends of the row, and First the number of first sends.
  A row counts a go in Go only. A route without a result has no row.

### Fit to the phone

- The chart, the table, the chips and the period picker fit 375 px and 320 px with no sideways scroll. The chart is drawn as wide as its box, and its text keeps its
  size. The table keeps all eight columns; a header cell breaks over lines when the space is short.

### Out of this step

- Boulders do not count.
- Stats shows no historical numbers of an earlier log. The cards of the side quests are the view Effort.

## Periods

A row of chips in the bottom dock picks the period. The same chips and the same period picker serve the three views of Analyse, Stats, Effort and Trends, and one choice is
shared: the period that the climber picks on one view shows on the other (see "The shared choice" below). On Stats every number follows the period: the
tiles, the pyramid and the table count only the routes of the period. Start is the first counted route in the period. On Effort the share of each card follows it (see Effort).

- The chips are, in this order: "All time", "Cycle", "Quarter" and "Year". One chip is pressed (the group is
  named "Period"); a chip is never unpressed, as on Fitness. On a narrow screen (up to 599 px) the chip "All time" reads "All" and
  the chip "Quarter" reads "Q"; the accessible name stays "All time" and "Quarter". Up to 599 px the chips have narrow padding, as on Fitness: from 360 px wide the five chips (the four periods and Hide repeats) stand in one row, and below 360 px they may take two rows. Analyse opens on Cycle, showing the current cycle, on both views. A press of a chip shows the current period of that chip; the step of an earlier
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

### The shared choice

- The chip and the step (‹ ›) are one choice for the group Analyse. A period that the climber picks on one view shows on the other two. The
  choice stays while the climber moves between the views of Analyse. When the climber leaves Analyse for any view outside the group, the choice
  resets to the current cycle. `locked` (user decision, backlog #114)
- The toggle chip "Hide repeats" belongs to Stats only. It is not on Effort or Trends, and their docks hold the four period chips only. Its own
  choice stays as before: it lasts until the climber leaves Stats.
- The period picker of Effort and Trends has the look, the place and the behaviour of the one of Stats: 44 px high, in view below the top bar while the page scrolls, the label
  announced when it changes, Next disabled at the current period.
- The period logic is one module that the views use: the bounds, the labels and the limits of the steps. Stats differs from Effort and Trends only in the first day
  that Previous allows (see the first period of Effort); Trends uses the rule of Effort. `PROVISIONAL: on Effort, Previous stops at the first period that holds a planned item: the first planned day is the date of the first start entry of the activations of Planning.`

## Effort

Effort shows one card for each side quest of Program. It reads the plan record (Program, Schedule and
Planning), the Fitness Catalog and the day records of the chosen period (`04-track/today.md`, Day record), and never writes. The trends of the test values
are the view Trends. `locked`
`PROVISIONAL: the view name "Effort", its hash "#effort", the status words "good", "fair", "low", "very low" and "no data".`
`PROVISIONAL: while the read runs, Effort shows its view title only.`

- The view is the second view of the group Analyse, after Stats. It shows the view title "Effort" and the period picker, and below them the cards of
  the side quests of Program, in the order of Program. A side quest with no habit and no set also has a card.
- The card header reads "<quest name> — <current step name>". The quest name is the title of the side quest set, in bold. The dash is muted.
  The step name is in the status colour and semibold. The card shows no percentage and no badge. After the header text, a hidden text gives
  the status in words for a screen reader: "good", "fair", "low", "very low" or "no data".
- The current step is the step of the side quest that is active in Planning on the last day of the period (`03-plan.md`, Schedule, Side quest days; the
  started exercises of a set, or the current step of a ladder). Its name is the Catalog title of the active step; several active
  steps join with ", ", in the order of the ladder for a ladder and in data order for a set. An active step is an active micro exercise, and, for a ladder, an active habit of the side quest whose exercise is a step of that ladder: the habit counts as the step (`03-plan.md`, Program). A habit whose exercise is not on the ladder counts for nothing, and a set (form "set") has no habit step. For the current period the last day is today; for an earlier period it is the last day of that period. The steps of the side quest are the steps of its set, in data order (`steps`, else `exercises`).
  `PROVISIONAL: a side quest of a set with no active micro exercise shows the set title as the step name and fills no segment; a side quest with habits and no set has one step, named by the title of its side quest, and one filled segment.`
- Under the header, a numbered bar has one segment for each step. The segments up to and including the current step carry the status
  colour with a contrasting number. With several active exercises the current step is the last of them in the set. The later segments
  are light grey with a grey number. A side quest with one step shows one segment. The bar shows no ring and no other mark.
- The status follows the share of the planned items that the climber ticked. The window is the chosen period (see Periods), which replaces the
  14 days of the first version. The current period runs up to and including today; an earlier period runs from its first to its last day, and a later day than today never counts. The
  planned items of a day are the habits and the micro exercises that the plan plans on that day (Today, `04-track/today.md`). An item that
  the climber added and the plan did not plan never counts. A tick is a day record whose item has `done: true`. The share is the
  ticked items of the side quest divided by its planned items, as a whole percent (rounded). A day without a record has no tick.
  `PROVISIONAL: the percent is rounded to a whole number before the limits apply.`
- The limits: 90 and above is green ("good"), 50 to 89 is yellow ("fair"), 11 to 49 is orange ("low"), and 10 and below is red ("very low").
  A side quest with no planned item in the period has the status "no data": a grey card with the bar in neutral grey. A period with nothing planned shows grey cards.
- The colours are tokens of `style.css`: green is `--ok`, yellow `--caution`, orange `--alert-orange`, red `--danger`. Each has a light
  and a dark value, and the step text reaches 4.5 to 1 on the card. In light mode the yellow step text uses the text colour
  (`--caution-ink`), because no yellow reaches 4.5 to 1 as text on the card; the filled yellow segments are bright yellow with dark numbers.
- The cards stand in a grid: one column on a phone, columns of at least 260 px, a gap of 14 px. The view fits 375 px and 320 px with no
  sideways scroll.
- While the reads run, Effort shows its heading only. A plan record without Program, Schedule or Planning shows the line
  "No Plan data yet.". A failed read shows the line "The effort did not load. Try again later."
  `PROVISIONAL: the wording of the failure line.`
- The period of Effort uses the chips, the picker and the cycle bounds of Periods (the test dates of Planning). The day that a period starts is the later of its first
  day and the first planned day; All time counts from the first planned day up to today. Previous is disabled at the first period that holds a planned item.
  `PROVISIONAL: Analyse opens on Cycle on both views; All time on Effort counts from the first planned day (the date of the first start entry of the activations) up to today; a period with nothing planned shows grey "no data" cards.`
- Effort reads only the day records of the dates of the chosen period that lie up to today.
- Each card has an information button (i), one for each card, at the right end of the header. It shows the numbers that the colour and the bar of the card come from, for the chosen period. The button has the look of the information button of Today (an outlined circle with the mark "i", no shadow, tinted on hover). It is 44 px high and wide, has the accessible name "Numbers of <quest name>", and does not change the hidden status text of the header.
  `PROVISIONAL: the information button, its place at the right end of the card header, its name "Numbers of <quest name>" and its 44 px size are defaults of the director (backlog #117).`
- The button opens a modal dialog in the look of the helper dialogs (`04-track/helpers.md`, Dock): the title is the quest name, the page behind is inert, and the button "Close" and Esc close it. The dialog shows, in this order:
  1. the period: "<first day> to <last day>", the first and the last counted day, as the dates of the period of the card (the later of the first day of the period and the first planned day; never past today);
  2. the share: "<ticked> of <planned> planned items ticked (<percent>%)" and the status word; with no planned item "No planned item in this period." and "no data";
  3. the limits in one line: "90% and above good, 50–89% fair, 11–49% low, 10% and below very low.";
  4. a table with one row for each planned item (a habit or a micro exercise) of the side quest in the period, in the order of Program and of the set, with the columns Item (the Catalog title), Ticked and Planned;
  5. the current step: "Current step: <step name>, step <n> of <total>, active on <last day of the period>".
  `PROVISIONAL: the content, the order and the wording of the dialog; with no counted day the period line reads "No day in this period."; with no step started the step line reads "Current step: <step name>, no step started, <total> steps, on <last day of the period>".`
- The numbers of the dialog come from the same domain function that gives the card its status and its step, so the dialog and the card never disagree. The dialog only reads: it writes nothing and adds no read beyond what Effort reads.

## Trends

Trends is the third view of Analyse, after Effort. It shows one line chart for each test value of Program, in the order of Program, over the measures of the chosen
period (see Periods). It reads the plan record (Program and Planning) and the measures of the period (`04-track/measure.md`, Measure record), and never writes. `locked` (user decision 2026-12-26, backlog #30)
`PROVISIONAL: the view name "Trends", its hash "#trends", the line "No value in this period.", the form of the chart (a small chart with no axis and no axis label) and the dates of its first and last point under it.`

- The view has the heading "Trends" (the view title, as on Stats and Effort) and no second heading. The period picker stands above the charts and the dock holds the four period chips, as on Effort. The choice is the shared choice of Analyse.
- Previous stops at the first period that holds a planned day, the rule of Effort (the first planned day is the date of the first start entry of the activations of Planning). All time has no first day: it shows every measure up to today.
  `PROVISIONAL: Previous stops at the first period that holds a planned day, as on Effort; a period with no measure keeps its charts with the line "No value in this period.".`
- A chart has a title: the name of the side quest of the test value, which is the title of its side quest set and the name on the card of Effort. After the name, in brackets, comes the exercise used: for a ladder test the
  Catalog title of the step of the latest measure of the chosen period; for an own test value its unit. Examples: "Pull-up (Dead hang)", "Balance (Slackline standing)", "Grip strength (kg)". A test value with no side quest, or whose side quest set the Catalog lacks, shows
  its label in place of the name, with the unit in brackets for an own test value ("Weight (kg)"). Under the title, one line gives the latest value of the period: the number and the unit, with no step (the title holds it). Then the chart draws the values of the
  period as a line with a dot for each measure, the oldest on the left. The dates of the first and the last dot stand under the chart.
  `PROVISIONAL: the exercise in brackets is the step of the latest measure of the period; a ladder test with no measure in the period shows the name with no brackets; an own test value shows its unit also with no measure.`
- A ladder test shows its step: a dashed vertical line stands between two dots when the step of the later measure differs from the step of the earlier one. Its hover
  text names the new step, so the earlier steps of the period stay visible. A test with the same step on both dots, and an own test value, have no dashed line. This is the rule of the earlier page.
- A test value with a left and a right side draws two lines in one chart, one for each side, and the latest line shows one value for each side with the
  word "Left" or "Right" and a swatch of the colour of its line. A test value with one side has no side word.
  `PROVISIONAL: a test value with two sides draws two lines in one chart, in the accent colour (left) and in the warning colour (right).`
- A test value with no measure in the period keeps its chart: the title and the line "No value in this period." and no line. A test value with one measure in the period shows one dot, no line.
- Trends reads the plan record once and the measures of the period with one range query on `date` (Measure record), up to today. It reads no day record. A Program with no test value shows the line "No test values in Program." and reads no measure.
  `PROVISIONAL: the line "No test values in Program.".`
  A plan record without Program, Schedule or Planning shows the line "No Plan data yet.". A failed read shows the line "The trends did not load. Try again later."; while the reads run, Trends shows its heading only.
  `PROVISIONAL: the wording of the failure line.`
- The chart is an SVG that fits its box; no text stands inside it. The colours are the tokens of `style.css` (`--accent`, `--warn`, `--muted`). The charts stand in a grid (`.spark-grid`) of columns of at least 240 px.
