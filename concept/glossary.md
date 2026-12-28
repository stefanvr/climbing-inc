# Glossary

Project terms, one meaning each. Lock a term before a scenario uses it.

## Roles
| term | meaning | status |
|---|---|---|
| Coach | The person who maintains the catalog and a climber's Basecamp and plan. | locked |
| Climber | The person who follows a plan and logs the training in the app. The app holds the data of several climbers. | locked |

## Basecamp
| term | meaning | status |
|---|---|---|
| Basecamp | Where the climber starts from: the profile and the setup (`concept/02-basecamp.md`). | locked |
| Profile | The climber's own data: the birth date and the health list. | locked |
| Setup | The locations where the climber trains, each with its activities and equipment. | locked |
| Base location | The climbing location of the setup that is the default location of a climbing session. | locked |
| Location | A place where the climber trains, with its activities, equipment and walls. A climbing location links to a gym by its slug. | locked |
| Health item | One injury or condition: its period, treatment, current state and next step. | locked |

## Plan
| term | meaning | status |
|---|---|---|
| Strategy | The theme, the year plan and the rules that the plan follows. | locked |
| Program | What the plan uses, and says what: the test values that measure progress, and the habits and the set of each side quest in use, and the warm-up routine. It never reads Schedule, Planning or Track. | locked |
| Habit | A short exercise of one side quest, done beside the activities. The program picks it. | locked |
| Micro exercise | An exercise from the set of a side quest, done outside an activity. Planning picks it from the set, not the program. | locked |
| Test value | What the climber measures to show progress. A ladder test measures the climber's step on the ladder of its side quest at test time. An own measure has its own unit and side, and may name the side quest it shows progress for. | locked |
| Warm-up routine | The warm-up exercises before an activity, in order. Each shows the suggested dose of its exercise. | locked |
| Schedule | Says when: the weekly routine, the rhythm, the days of the micro exercises of each side quest, and the cycle. It may read Program and the Catalog. Program never reads it. | locked |
| Activity kind | What a weekday holds: climbing, fitness or test. Test is the periodic test of the cycle. A weekday may hold no activity. | locked |
| Weekly routine | The activity kind of each weekday, Monday to Sunday. | locked |
| Focus | What an activity theme is, e.g. for climbing activity: endurance, technique, projecting or strength. | locked |
| Rhythm | What each day of the weekly routine holds in a week A and a week B, for each activity type: a focus. Week A is an odd ISO week; week B is an even ISO week. A rhythm with only week A runs every week. | locked |
| Cycle | The test at a fixed interval on a fixed weekday, the exercise it replaces, and the review after it. | locked |
| Planning | Says how the program is carried out: the dated part of the plan, with the activations (starts, dose changes and stops and their doses), the planning notes, the test entries and the skip entries. It may read Program, Schedule and the Catalog. Program and Schedule never read it in their data; only their views do (`concept/03-plan.md` › Schedule). Read-only in the app. | locked |
| Activation | A dated change of a habit or a micro exercise in Planning: a start, a dose change or a stop. A side quest assignment is made of activations. | locked |
| Start | The activation that turns a habit or a micro exercise on, from its date, with an optional dose. | locked |
| Dose change | The activation that gives an active habit or micro exercise a new dose, from its date. | locked |
| Stop | The activation that turns a habit or a micro exercise off, from its date. | locked |
| Active | A habit or a micro exercise is active from the date of its start up to the day before its stop. Without a stop, it stays active. | locked |
| Dose | How much of an exercise the climber does. The dose of an activation has the number of reps that the log holds, each with its own value, and an optional target per rep in the unit of the exercise. An exercise with several units has an optional edge in millimetres and an optional weight in kg instead of a target. An exercise with several units plans no seconds; the climber logs them. | locked |
| Assignment | Planning assigns a dose to an exercise. There are two kinds: a warm-up assignment and a side quest assignment. | locked |
| Warm-up assignment | A dated dose that Planning assigns to a warm-up item. It is an entry of the list `warmup_doses` (`concept/03-plan.md`, Warm-up assignment). | locked |
| Side quest assignment | The dated doses that Planning assigns to a habit or a micro exercise of a side quest, through its activations: start, dose change and stop. | locked |
| Drill entry | A Planning entry that plans skills and drills of the Training catalog for one week (`concept/03-plan.md`, Drill entries). | locked |
| Progression | The climber's current level in the plan: the Fitness progression and the Climbing progression. An Evaluation changes it. | locked |
| Fitness progression | The climber's current step on the ladder of each side quest: the active micro exercises of the side quest and the active habits whose exercise is a step of that ladder. A habit that is not on the ladder counts for nothing. An Evaluation changes it. Today reads it. | locked |
| Climbing progression | The climber's stage of each skill. | locked |
| Stage | The level of one skill in the Climbing progression: Learning, Refining, Validating, Familiar or Not a current priority. It is a label, not a grade (`concept/03-plan.md`, Progress). | locked |
| Progress | The Plan view that shows the Fitness progression, one card for each ladder, and the Climbing progression, one card for each stage (`concept/03-plan.md`, Progress). | locked |
| Evaluation | The coaching step between Track and Plan. The coach reads Track and Analyse, then updates Plan: the progressions and the planning. It happens in chat now. | locked |
| Planning note | A dated text in Planning, such as a holiday minimum. It explains a deviation; it does not change the schedule. | locked |
| Test entry | A Planning entry of the kind `test`: a test date, one date, with an optional text (`concept/03-plan.md`, Notes, tests and skips). | locked |
| Skip entry | A Planning entry of the kind `skip`: a skipped test, one date, with its reason as text (`concept/03-plan.md`, Notes, tests and skips). | locked |

## Catalog
| term | meaning | status |
|---|---|---|
| Training catalog | The catalog of climbing skills and their drills (`concept/01-catalog.md`). | locked |
| Side quest set | The exercises of one side quest. A ladder is exercises of rising difficulty to master, in order. A set is a group of exercises, with no order. | locked |
| Fitness catalog | The catalog of fitness exercises and the side quest sets. | locked |
| Skill | A climbing technique with a type, a level and a skill level check. | locked |
| Drill | A climbing practice task that trains a skill, with a check. | locked |
| Side quest | A line of fitness work beside climbing, such as balance, core or push-up. | locked |
| Exercise | A fitness exercise with a type, how to do it and when to stop. | locked |
| Unit | What a value counts: reps, seconds, kg or edge mm. An exercise may log several units. An exercise without a unit has no value. A test value keeps one unit. | locked |
| Per side | A property of an exercise or a test value with one value for each side, left and right. The side is a leg or a hand. | locked |
| Draft | An optional property of an exercise that the climber still tests, or whose text the climber has not approved. The exercise card shows it (`concept/01-catalog.md`). | locked |
| Gym list | All known climbing gyms, each with a stable id: its slug (`concept/01-catalog.md`). | locked |
| Slug | The stable id of a gym in the gym list. | locked |
| Location (Catalog view) | The Catalog view of known places, with the sub section Gyms. A Basecamp location links to a gym of that view by its slug. | locked |

## Track
| term | meaning | status |
|---|---|---|
| Helper | A tool that opens in a dialog over the page, from a button in the bottom dock of Session and Training: Warm-up, Available routes and Cheat sheet (`concept/04-track/helpers.md`). | locked |
| Cheat sheet | The helper that lists what the climber can write in a route comment: the words of the mapping with their drills, the tags and the note line (`concept/04-track/helpers.md`). | locked |
| Available routes | The helper that shows the gym routes of the gyms of the climber, with the import of the gym route lists (`concept/04-track/helpers.md`). | locked |
| Gym route | One route or boulder that is on the wall of a gym now. It is not a logged climb. | locked |
| Gym route list | All gym routes of one gym, from one import. | locked |
| Today | The Track view that shows the planned work of one date: the activity, the habits and the micro exercises. It holds the log of the date (`concept/04-track/today.md`). | locked |
| Day record | The document of one date in the data of the climber, `climbers/{uid}/days/{date}`: the ticks and values of that day, by item (`concept/04-track/today.md`, Day record). | locked |
| Training session | The training of one date, with its training notes. The app shows the short view label "Training". | locked |
| Climbing session | The climbing of one date: its location, focus, intensity, additions, feel, lead confidence, symptoms and note. A date has at most one (`concept/04-track/session.md`). The app shows the short view label "Session". | locked |
| Logged route | One route or boulder that the climber climbed on a date, with its result. It is a record of its own, `climbers/{uid}/routes/{id}` (`concept/04-track/routes.md`). It is not a Gym route. | locked |
| Training note | A dated text of the climber with tags (skills and drills of the training catalog), linked logged routes and approaches. It is a record of its own, `climbers/{uid}/notes/{id}` (`concept/04-track/training.md`). A manual note has origin "app"; an automatic note has origin "auto" and comes from a saved day import, one for each date. | locked |
| Approach | How the climber did the drills of a route: Warmup or Ex, from the prefix of the route comment (`concept/05-import.md`). A training note stores the approaches in its field `chips`. It was called the drill chip. | locked |
| Visited gyms | The gyms of the climbing sessions and of the logged routes that the app stores for the climber. Session lists them as the group "Visited gyms" of its gym select (`concept/04-track/session.md`, `concept/04-track/routes.md`). | locked |
| Day data | The JSON of one date that a day bookmarklet copies from 8a.nu or TopLogger: the source, the date and its rows, one row for each route or boulder (`tools/8a-day.md`, `tools/toplogger-day.md`). | proposed |
| Track date | The date that Today, Session, Training and Measure share. It stays inside the group Track and starts as the current date (`concept/04-track/index.md`). | locked |
| Measure | One test day in Track: the results of the test values of Program on one date, at most one measure for each date (`concept/04-track/measure.md`). | locked |
| Seed data | Data in `data/seed` that a seed script writes into the data of the climber, until the live release. It also serves local testing (`concept/05-import.md`). | locked |
| Classification | The result that the climber picks for an imported top-rope route: os, fl, rp or go (onsight, flash, redpoint, go) (`concept/05-import.md`, Result of a route). | locked |
| Day file | The output of a bookmarklet that logs one day of 8a.nu or TopLogger: `{source, date, rows}`. It is a sample output; Import does not read it (`concept/05-import.md`, Folders). | locked |
| Test date | A date with a `test` entry of Planning. Today shows the test as the activity of that date. | locked |
| CL (confidence lead) | A score from 1 to 5 for the confidence while lead climbing a route. It is the tag `lead_confidence` of the route and shows as the chip "CL 3" on the saved route line (`concept/04-track/routes.md`). | locked |
| FFL (fall fear lead) | A score from 1 to 5 for the fear of the fall while lead climbing a route. It is the tag `fall_fear` of the route and shows as the chip "FFL 2" on the saved route line (`concept/04-track/routes.md`). | locked |

## Analyse
| term | meaning | status |
|---|---|---|
| Analyse | The group of views that turn the logged routes into numbers. So far it holds Stats, Effort and Trends (`concept/06-analyse.md`). | locked |
| Stats | The Analyse view with six tiles, the pyramid chart and a table of the logged routes of a period: the current cycle on opening (`concept/06-analyse.md`). | locked |
| Effort | The Analyse view with one card for each side quest of Program: the current step, a bar of its steps and a status colour from the share of planned items ticked in the chosen period (`concept/06-analyse.md`). | locked |
| Trends | The Analyse view with one line chart for each test value of Program over the measures of the chosen period, with a dashed line where a ladder step changed (`concept/06-analyse.md`). The name is a director default (PROVISIONAL, `concept/06-analyse.md`, Trends). | proposed |
| Send | A logged route with the result onsight, flash or redpoint (`concept/06-analyse.md`, Which routes count). | locked |
| Repeat | A logged route that the climber marked as a repeat (`concept/06-analyse.md`, Which routes count). | locked |
| First send | A send that is not a repeat (`concept/06-analyse.md`, Which routes count). | locked |
| Lead share | The lead sends as a share of all sends (`concept/06-analyse.md`, Which routes count). | locked |
| Pyramid chart | The chart "Ascents by grade and style": one row for each grade, hardest on top, lead bars left and top-rope bars right (`design/style-guide.html`, Grade pyramid chart). | locked |
