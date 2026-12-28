# Scenarios: analyse

The Analyse group shows numbers of the log (`concept/06-analyse.md`). So far Stats, Effort and Trends have moved in. The scenarios are numbered AN1
and up. AN21 to AN29 and AN31 hold the periods of Stats, and AN42 to AN47 those of Effort. Stats is private: signed out, it shows the sign-in screen (`app-shell.md`, A25). The dates are fixed, and no check depends
on the real date. A "route record" is `climbers/{uid}/routes/{id}`. The checks name the routes of the fixture
`app/tests/lib/stats-fixture.mjs` (architecture, P1): nine records, seven that Stats counts (one of them has no result) and two that it leaves out. The shell
rules V5 (no horizontal scroll at 375 px) and V6 (the dark tokens when the system asks for dark) hold for Stats.
The period scenarios use the fixture dates `PERIOD_ROUTES` and `PERIOD_PLAN` of the same file, and a "today" that the check gives to the code.
The checks are `app/tests/stats-data.check.mjs` (AN1 to AN12, AN21 to AN27, AN30, AN60 to AN62, no browser), `app/tests/stats-store.check.mjs` (AN13, AN27, Firestore
emulator), `app/tests/stats-view.check.mjs` (AN1, AN14 to AN19, AN21, AN23, AN26 to AN28, AN31, AN60 to AN62 on a fixture page) and `app/tests/stats.check.mjs` (AN20, AN29, AN32 in the app).

## Which routes and numbers

- **AN1** Given no route that Stats counts: no route, only boulders, only routes without a rope, or only routes without a grade.
  When Stats shows, then the line "No stats yet. They appear here once routes are logged." shows below the heading, and no chip,
  tile, chart, table or toggle chip. `locked`
- **AN2** Given a boulder, a route without a rope and a route without a grade among the routes. Then Stats leaves them out of
  every number: of the fixture, seven routes count. `locked`
- **AN3** Given the counted routes. Then a route with the result onsight, flash or redpoint is a send. A go is not a send,
  and a route without a result is not a send. A route without a result counts in no tile but Start, and it has no row and no bar.
  Start reads it: in the fixture it is the first route, so Start shows "Feb 2026". Given only a route without a result. Then Start
  shows its month, Ascents logged shows "0", and there is no row. `locked` (user decision 2026-12-22)
- **AN4** Given the fixture. Then the six tiles show in this order, with these values and labels: "Feb 2026" Start; "5a" Highest:
  top-rope; "6a" Highest: lead; "4" Ascents logged; "75%" First sends (3 of 4); "50%" Lead share (2 of 4). `locked`
- **AN5** Given counted routes of 12 Jan 2027 and of 30 Nov 2026, the second a go and a repeat. Then Start shows "Nov 2026".
  `locked`
- **AN6** Given top-rope routes with the grade 6b as a go and 5c+ as a flash, and no lead route. Then Highest: top-rope shows
  "5c+" and Highest: lead shows "–". `locked`
- **AN7** Given three sends, one on lead and two repeats on top-rope. Then First sends shows "33%" with "(1 of 3)" and Lead share shows
  "33%" with "(1 of 3)". Given only a go. Then Ascents logged shows "0", and First sends and Lead share show "–" with
  "(0 of 0)". `locked`
- **AN8** Given the fixture. Then the table has one row for each grade and rope with a route that has a result, easiest grade first, and
  top-rope before lead: 5a TR, 5b Lead, 6a Lead and 6a+ TR. Each row shows its OS, FL, RP, go, sends and first sends. The
  route without a result has no row. `locked` (user decision 2026-12-22)
- **AN9** Given the fixture with the repeats hidden. Then the repeat of 5a is out of the rows, and every tile keeps its value. Given
  only a repeat with the repeats hidden. Then there is no row and the model says that only repeats are logged. `locked`
- **AN10** Given the rows of the table. Then the pyramid has one row for each grade, hardest first, whatever the order of the table. Each side of a row has its
  segments in the order OS, FL, RP, go, without an empty segment, and the number of sends. `locked`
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
  the headings "Ascents by grade and style" and "Table", the table of AN8 with the columns Grade, Rope, OS, FL, RP, Go, Sends and
  First, and the pyramid: the grade rows hardest first, the lead bars left of the middle, the top-rope bars right of it, the
  segments in the colours of the style guide, and the number of sends after each bar. The legend stands above the
  chart, and the two side captions Lead and Top-rope stand in the chart. `locked`
- **AN15** Given Stats with a repeat. When the climber presses the toggle chip "Hide repeats" in the dock, then the repeat leaves the chart and the table, the
  chip keeps its label "Hide repeats" and is pressed (`aria-pressed`), the tiles keep their values, and the keyboard focus stays on the chip. A second press
  brings the repeat back and the chip is not pressed. The view reads the routes once. The text "Show repeats" shows nowhere. `locked`
- **AN16** Given only a repeat. When the climber presses "Hide repeats", then the chart says "Only repeats are logged so far." in
  place of the drawing, and the table has no row. `locked`
- **AN17** Given a read that has not ended. Then the view shows its heading and no stats. Given a read that fails. Then the line "The
  stats did not load. Try again later." shows and no stats. A render that comes from another read gives the same nodes back, with the
  choice of the toggle chip. `locked`
- **AN18** Given a page 1100 px wide. Then the tiles show 3 in a row. Given a page 375 px wide. Then they show 2 in a row, filled
  by column: the first three tiles stand in the left column. `locked`
- **AN19** Given a page 375 or 320 px wide, in light and in dark. Then the page has no horizontal scroll, the chips (in the dock) and the period picker stay inside
  the page with controls at least 44 px high, and neither the chart box nor the table box scrolls: no element is wider than its box (`concept/06-analyse.md`, Fit to the phone). The pyramid scales to its
  box, however many routes a side holds. The dark tokens show in dark, and the toggle chip "Hide repeats" is at least 44 px high. `locked` (user
  decision 2026-12-22)

## App

- **AN20** Given a signed-in climber. Then the group Analyse holds one view, Stats, and `#analyse` opens it. A climber without a
  logged route sees the line of AN1. A climber with the routes of the fixture on several dates sees the tiles, the chart and the table
  of AN14. The toggle chip of AN15 works, and the choice goes when the climber leaves the view. The period picker of AN21 shows. A route logged later shows when the
  view opens again. `locked`

## Periods

The fixture dates are in `app/tests/lib/stats-fixture.mjs`: nine routes from 3 Nov 2025 to 21 Dec 2026, a plan record with tests on 20 Apr,
7 Sep and 14 Dec 2026, a skip, a note and a test on 4 Jan 2027, and "today" 22 Dec 2026. The rules are in `concept/06-analyse.md` › Periods.

- **AN21** Given Stats with routes. When it shows, then four chips stand in a group named "Period": All time, Cycle, Quarter and Year. Up to 599 px
  wide, the chips read "All", "Cycle", "Q" and "Year", and the accessible names stay "All time", "Cycle", "Quarter" and "Year"; from 600 px they read in full.
  Cycle is pressed and shows the current cycle, with its label, and the tiles, the chart and the table count only the
  routes of that cycle. All time has no period picker; Cycle, Quarter and Year have one. `locked` (user decision, backlog #26; Year to date
  goes, backlog #82)
- **AN22** Given the test dates of the fixture. Then the cycles follow the rule of `concept/06-analyse.md` › Periods: the current cycle is
  14 Dec to 22 Dec 2026 ("14 Dec – 22 Dec"), the one before it 7 Sep to 13 Dec, and the one before that 20 Apr to 6 Sep. A route on 7 Sep
  is in the cycle that starts that day. The skip, the note and the test of 4 Jan 2027 start no cycle. `locked` (user decision, backlog #26)
- **AN23** Given a test date after the first route. Then the cycle before it starts at the first counted route: 3 Nov to 19 Apr. Given
  no test date. Then one cycle runs from the first counted route up to today. Given no plan record. Then the same. `locked` (user
  decision 2026-12-23)
- **AN24** Given today, 22 Dec 2026. Then the calendar periods follow the rule of `concept/06-analyse.md` › Periods: Quarter is "Q4 2026",
  the one before it "Q3 2026", and a year back from a quarter "Q4 2025"; Year is "2026" and runs from 1 Jan 2026 to 31 Dec 2026. Given today,
  1 Jan 2027. Then Year is "2027" and counts the routes of that day only; given today, 31 Dec 2026, Year counts the routes from 1 Jan 2026 to 31 Dec 2026.
  There is no period kind "Year to date". `locked` (user decision, backlog #26; Year to date goes, backlog #82)
- **AN25** Given the arrows and the fixture. Then the limits of `concept/06-analyse.md` › Periods hold: next is disabled at the current
  period; previous is disabled at 3 Nov to 19 Apr for the cycle, at Q4 2025 for the quarter and at 2025 for the year. `locked` (user decision, backlog #26; the previous limit 2026-12-23)
- **AN26** Given a period. Then the tiles, the chart and the table count only its routes, Start is its first counted route, and
  Hide repeats works inside it. A route without a date is in All time only. Given a period with no counted route. Then the line "No
  routes in this period." shows in place of the tiles, the chart, the table and the chip "Hide repeats", and the period chips and the arrows stay.
  `locked` (user decision, backlog #26; the empty-period line 2026-12-23)
- **AN27** Given the plan record. Then the test dates follow `concept/06-analyse.md` › Periods; a record that is no map, entries that are no list
  and a test without a date give none, and a date that two tests share counts once. The store reads `plans/{uid}` from the server, and gives null
  when there is none. Given a read of the plan record that fails. Then Stats shows the line "The stats did not load. Try again later." `locked`
- **AN28** Given the view. When the climber presses a chip, then it is pressed, the others are not, and it shows its current period. A press on the pressed chip
  keeps it pressed. When the climber presses
  Previous or Next, then the label and the numbers change, a repeat choice of Hide repeats stays, the label is announced, and the keyboard
  focus stays on the pressed arrow; when that arrow becomes disabled, the focus moves to the other arrow. The view reads the routes and
  the plan record once. `locked`
- **AN29** Given a signed-in climber with routes and a plan record with test entries. When Stats opens, then it shows the current cycle.
  A chip and the arrows change the period, and next is disabled at the current one. When the climber leaves Analyse (a view outside the group) and comes back, then
  Stats opens on the current cycle again; the shared choice of AN43 replaces the earlier rule "the choice is not kept when the climber leaves Stats". `locked` (changed by backlog #114)
- **AN30** Given a stored route with the result "go". Then Stats counts it as a go: the table and the pyramid show it in Go.

## The dock and the picker

- **AN31** Given Stats with routes, at 320, 360, 375 and 1280 px. Then the period chips and the chip "Hide repeats" are the content of the bottom dock: the dock is fixed at the
  bottom of the screen, the chips are at least 44 px high, stay inside the dock and show their full text with no sideways scroll, and no chip
  sticks under the top bar. The dock stays at the bottom while the page scrolls, and the end of the view stays clear of the dock. A press on a
  chip changes the period and does not scroll the page. The dock has the markup and the classes of the dock of Fitness (C37): a div with the class dock holding one row of chips. The row holds the group "Period" and, after it,
  the toggle chip "Hide repeats" (backlog #107): it is the last chip of the dock, a toggle that is not in the group, at least 44 px high, and it also fits at 320 and 375 px. At 360 and 375 px all five chips stand in one row, with Hide repeats pressed or not; at 320 px they may take two rows. Given a view with
  no routes. Then no dock shows. `locked` (user decision, backlog #100; user decision 2026-12-25, backlog #107)
  `PROVISIONAL: a press on a chip does not scroll the page.`
- **AN32** Given Stats on the chip Cycle, Quarter or Year, and a page that scrolls. When the climber scrolls, then the period picker stays in
  view 12 px below the bottom of the top bar and above the scrolled content. Given All time. Then no period picker shows. `locked` (backlog #83)

## Effort

The scenarios AN33 to AN47 and AN56 to AN59 hold the view Effort (`concept/06-analyse.md`, Effort). The checks are `app/tests/effort-data.check.mjs` (AN33 to AN38, AN43 to AN46, AN57 to AN59, no
browser), `app/tests/effort-store.check.mjs` (AN39, Firestore emulator), `app/tests/effort-view.check.mjs` (AN33, AN34, AN36 to AN38, AN40, AN42 to AN47, AN56 to AN59 on a fixture page) and
`app/tests/stats.check.mjs` (AN41 and the shared choice of AN43 in the app). They use the plan and Catalog fixtures (`app/tests/lib/plan-fixture.mjs`, architecture P1) and a fixed "today".

- **AN33** Given a plan record with several side quests in Program. Then Effort has one card for each side quest, in the order of Program, also a side
  quest that has habits and no set. The cards follow the period picker directly: Effort shows no heading above them but its view title. `locked`
- **AN34** Given a side quest with a ladder and an active micro exercise on the last day of the period (today for the current period; AN45 for an earlier one). Then the header reads "<set title> — <title of the active exercise>", and the
  bar has one segment for each step of the set, numbered from 1; the segments up to and including the active step are filled and the later
  segments are not. Given a set with two active exercises. Then the step name joins the titles with ", " in data order and the fill reaches the last
  active step of the set. Given a ladder and a habit of its side quest that is active on that day and whose exercise is a step of the ladder. Then the habit counts as that
  step: it joins the step name and fills the bar like a micro exercise, and the steps stand in the order of the ladder. A habit whose exercise is not on the ladder, a habit
  that is not active, and a habit of a set (form "set") count for nothing. Given a side quest with one step. Then the bar has one segment. A card shows no percentage, no badge and no ring on a segment. `locked`
  `PROVISIONAL: a set with no active exercise shows the set title as the step name and no filled segment; a side quest with habits and no set shows one filled segment named by the title of the side quest.`
- **AN35** Given day records of the chosen period. Then the share counts the planned habits and micro exercises of the side quest that the plan plans on each day
  of the period, and the planned items that are ticked. The period replaces the 14 days of the first version (changed by backlog #114; the scenarios AN44 and AN45 hold the periods). A day outside the period counts for nothing. An item that the plan
  does not plan on a day, an item that the climber added (key with `added:`) and an activity row count for no side quest. A day without a record plans its items and ticks none. `locked`
- **AN36** Given the share of a side quest, as a whole percent. Then 100 and 90 give "good", 89 and 50 give "fair", 49 and 11 give "low", and 10 and 0 give "very low". The card
  has the class of its status, and after the header the hidden text "good", "fair", "low" or "very low". `locked`
  `PROVISIONAL: the percent is rounded to a whole number before the limits apply; the status words.`
- **AN37** Given a side quest with no planned item in the period. Then its status is "no data": the card is grey, its hidden text reads "no data", and the filled
  segments of its bar are neutral grey. `locked`
- **AN38** Given a plan record that lacks Program, Schedule or Planning. Then Effort shows the line "No Plan data yet." and no card. Given a read that fails. Then it shows the line "The effort did not load. Try again
  later." and no card. Given a read that has not ended. Then it shows its view title only. `locked`
  `PROVISIONAL: the wording of the failure line.`
- **AN39** Given a climber with day records on several dates and a plan record. When the store reads, then it gives the plan record and the day records of the dates asked,
  from the server, a missing day as null, and nothing of another climber. The store has no write. The read needs no change of the security rules and no index. `locked`
- **AN40** Given Effort at 375 and 320 px, in light and in dark, with cards of several statuses. Then the page has no horizontal scroll. The cards stand in one column
  on a phone, in a grid of columns of at least 260 px with a gap of 14 px, and the dark tokens show in dark. The status colours come from the tokens `--ok`, `--caution`,
  `--alert-orange` and `--danger`; the step text of a card reaches 4.5 to 1 on the card, in light and in dark, and the yellow step text uses the text colour in light. `locked`
- **AN41** Given a signed-in climber. Then the group Analyse holds the views Stats, Effort and Trends, in this order. `#effort` opens Effort with the heading "Effort" and the
  view link has `aria-current="page"`. `locked`
  `PROVISIONAL: the view name and the hash.`
- **AN42** Given Effort with a plan record. Then four chips stand in the group "Period" in the bottom dock, in the order and with the names of AN21, and no other chip: there is no "Hide repeats". Effort opens on Cycle, showing the
  current cycle with its label. All time has no period picker; Cycle, Quarter and Year have one, directly above the cards. Given a plan record without Program, Schedule or Planning. Then no dock and no picker show. `locked` (backlog #114)
- **AN43** Given the shared choice. When the climber picks Quarter and steps back once on Stats and opens Effort, then Effort shows Quarter and the same label; a step on Effort shows on Stats when the climber goes back. A press of a chip
  or an arrow changes the choice on whichever view the climber is on. When the climber leaves Analyse for any other view and comes back, then the choice is the current cycle again, on both views. The choice of "Hide repeats" is not part of it. `locked` (backlog #114)
- **AN44** Given a period of the chips. Then the share of a side quest counts the planned items and the ticks of every day of the period, up to today: for the current cycle from the latest test date up to today, for a quarter and a year their calendar days up to today, and for All time from
  the first planned day up to today. The limits of AN36, the counting of planned items only and the grey card of AN37 stay as they are. `locked` (backlog #114)
  `PROVISIONAL: the first planned day is the date of the first start entry of the activations of Planning.`
- **AN45** Given an earlier period. Then the header and the bar show the step that Planning has active on the last day of that period, and the share counts the days of that period only. Given the current period. Then they show today's step. `locked` (backlog #114)
- **AN46** Given Effort. Then Next is disabled at the current period, and Previous is disabled at the first period that holds a planned item: no period that ends before the first planned day has a ‹ step. A period with nothing planned shows grey "no data" cards. The cycle bounds are the ones of AN22 and AN23, with the first planned day in place of the first route. `locked` (backlog #114)
  `PROVISIONAL: Previous stops at the first period that holds a planned item; a period with nothing planned shows grey cards.`
- **AN47** Given Effort with cycle, quarter or year, at 375 and 320 px, in light and in dark. Then the period picker is 44 px high, stays 12 px below the bottom of the top bar while the page scrolls, announces its label when it changes, and the dock has the markup of AN31 with the four chips at least 44 px high.
  The page has no horizontal scroll. Effort reads only the day records of the dates of the period up to today. `locked` (backlog #114)
- **AN56** Given Effort with cards. Then each card has one information button at the right end of its header, 44 px high and wide, with the accessible name "Numbers of <quest name>". The button has the look of the information button of Today. The hidden status text of the header is unchanged. A press opens a modal dialog titled with the quest name; the button "Close" and Esc close it. `locked` (backlog #117)
  `PROVISIONAL: the button, its place, its name and its size.`
- **AN57** Given the dialog of a card with planned items. Then it shows, in this order: the first and the last counted day of the period; "<ticked> of <planned> planned items ticked (<percent>%)" and the status word; the line "90% and above good, 50–89% fair, 11–49% low, 10% and below very low."; a table with one row for each planned item of the side quest (the Catalog title, ticked, planned) in the order of Program and of the set; and "Current step: <step name>, step <n> of <total>, active on <last day of the period>". The ticked and planned counts of the rows add up to the numbers of the share line. `locked` (backlog #117)
  `PROVISIONAL: the wording and the order of the dialog.`
- **AN58** Given a side quest with no planned item in the period. Then the dialog shows "No planned item in this period." and the status word "no data", and the table has no row. Given a period with no counted day. Then the period line reads "No day in this period.". `locked` (backlog #117)
  `PROVISIONAL: the wording of the period line.`
- **AN59** Given a card and its dialog, for any period. Then the share and the status word of the dialog are those of the card (its colour class and hidden text), and the step of the dialog is the step of the card: the dialog and the card never disagree. The dialog adds no read: opening it reads nothing and writes nothing. `locked` (backlog #117)

## Trends

The scenarios AN48 to AN55 hold the view Trends (`concept/06-analyse.md`, Trends; backlog #30; the user moved it from Effort to a view of its own on 2026-12-26). The checks are `app/tests/trends-data.check.mjs` (AN48 to AN51, no
browser), `app/tests/trends-store.check.mjs` (AN52, Firestore emulator), `app/tests/trends-view.check.mjs` (AN48 to AN51, AN53 to AN55 on a fixture page) and `app/tests/stats.check.mjs` (AN41 and AN54 in the app). They use a Program with the test values
of `app/tests/lib/effort-fixture.mjs`: a ladder with steps, a ladder with a step that has two sides, and an own value.

- **AN48** Given a Program with three test values and measures in the chosen period. Then Trends shows one chart for each test value, in the order of Program, under the heading "Trends" and no second heading. A chart has the title (the name of the side quest of the test value, the title of its set; in brackets the Catalog title of the step of the latest measure of the period for a ladder test, the unit for an own
  test value; the label of the test value when it has no side quest or its set is not in the Catalog, as "Weight (kg)"), the line of the latest value of the period (number and unit, no step), a line with a dot for each measure, the oldest on the left, and the dates of the first and the last dot. `locked` (backlog #30)
  `PROVISIONAL: the form of the chart; the exercise in brackets is the step of the latest measure of the period.`
- **AN49** Given a ladder test whose step changes between two measures. Then a dashed vertical line stands between the two dots, and its hover text names the new step. Given two measures with the same step, or an own test value. Then no dashed line stands. `locked` (backlog #30)
- **AN50** Given measures inside and outside the chosen period. Then each chart shows the measures of the period only: a measure on the first and on the last day of the period counts, a day outside does not. When the climber changes the chip or steps the period,
  the charts show the new period and the dates asked from the store are those of the new period; All time asks with no first date. A test value with no measure in the period keeps its chart with its name (no brackets for a ladder test, since no exercise is known; the unit for an own test value), the line "No value in this period." and no line; a test value with one measure shows one dot and no line. `locked` (backlog #30)
  `PROVISIONAL: the line "No value in this period.".`
- **AN51** Given a test value with a left and a right result. Then one chart draws two lines, and the latest line shows "Left" and "Right" with one value each, as "Left: 12 seconds" and a swatch of the colour of each line. A test value with one side shows no side word. A stored result that the app cannot read is left out of the chart. `locked` (backlog #30)
  `PROVISIONAL: the two lines use the accent and the warning colour.`
- **AN52** Given a climber with measures on several dates. When the store reads the measures of a range, then it gives the stored measures with a date from the first to the last date of the range, from the server, and nothing of another climber; without a first date it reads up to the last date, without a last date from
  the first. The store reads the plan record too, and has no write. The read needs no change of the security rules and no index. `locked` (backlog #30)
- **AN53** Given Trends with test values, at 375 and 320 px, in light and in dark. Then the page has no horizontal scroll, the charts stand in one column on a phone, the dark tokens show in dark, and the SVG holds no text. The period picker is 44 px high and the dock holds four chips (AN47). `locked` (backlog #30)
- **AN54** Given a signed-in climber. Then `#trends` opens Trends with the heading "Trends", the view link has `aria-current="page"`, and the dock holds the four period chips and no "Hide repeats". Given the shared choice. When the climber picks Quarter on Trends and goes to Stats or Effort, then that view shows Quarter,
  and a period picked there shows on Trends. When the climber leaves Analyse and comes back, the choice is the current cycle again. `locked` (backlog #30)
  `PROVISIONAL: the view name and the hash; Trends opens on Cycle.`
- **AN55** Given a plan record that lacks Program, Schedule or Planning. Then Trends shows the line "No Plan data yet." and no chart, no dock and no picker. Given a Program with no test value. Then Trends shows the line "No test values in Program.", reads no measure, and the picker and dock stay.
  Given a failed read of the plan record or of the measures. Then Trends shows the line "The trends did not load. Try again later." and no chart. Given a read that has not ended. Then it shows its heading only. `locked` (backlog #30)
  `PROVISIONAL: the line "No test values in Program."; the wording of the failure line.`

## Hide go

- **AN60** Given Stats with the fixture. Then the last item of the legend is the small button "Hide go" (class `ghost mini`), not pressed, and the dock holds no such button. When the climber presses it, then the caption reads "Show go", the button is pressed (`aria-pressed`),
  the chart has no go segment and no row of a grade with only go results (6a+), the tiles keep their values, the table keeps every row with its Go numbers, the number after each bar stays,
  and the keyboard focus stays on the button. A second press brings the goes back and the caption reads "Hide go". The text "Diagram only" shows nowhere. `locked` (backlog #116)
- **AN61** Given only go results in the period. When the climber presses "Hide go", then the chart says "No sends to show." in place of the drawing and the table keeps its rows. Given "Hide go" and "Hide repeats" both pressed.
  Then the chart has neither the goes nor the repeats, and the table has no repeat. `PROVISIONAL: the line and the combination are director defaults.`
- **AN62** Given "Hide go" pressed (caption "Show go"). Then the device keeps the choice in the browser storage under the key `climbing-inc.statsDiagramOnly`, and the button is pressed again after another period, another tab of Analyse and a reload. A
  missing, empty or unreadable stored value, and a blocked storage, mean not pressed. A second press removes the choice. `PROVISIONAL: the key and the per-device scope are director defaults.`
