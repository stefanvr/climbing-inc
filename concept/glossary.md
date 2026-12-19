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
| Schedule | Says when: the weekly routine, the rhythm, the days of the micro exercises of each side quest, and the cycle. It may read Program and the Catalog. Program never reads it. | proposed |
| Activity kind | What a weekday holds: climbing, fitness or test. Test is the re-test. A weekday may hold no activity. | proposed |
| Weekly routine | The activity kind of each weekday, Monday to Sunday. | proposed |
| Climbing focus | What a climbing session trains: endurance, technique, projecting or strength. | proposed |
| Rhythm | What each day of the weekly routine holds in a week A and a week B, for each activity type. The climbing rhythm holds a climbing focus; the fitness rhythm holds a session title. Week A is an odd ISO week; week B is an even ISO week. A rhythm with only week A runs every week. | proposed |
| Cycle | The re-test at a fixed interval on a fixed weekday, the exercise it replaces, and the review after it. | proposed |

## Catalog
| term | meaning | status |
|---|---|---|
| Training catalog | The catalog of climbing skills and their drills (`concept/01-catalog.md`). | locked |
| Fitness catalog | The catalog of fitness exercises and the side quest sets. | locked |
| Skill | A climbing technique with a type, a level and a skill level check. | locked |
| Drill | A climbing practice task that trains a skill, with a check. | locked |
| Side quest | A line of fitness work beside climbing, such as balance, core or push-up. | locked |
| Exercise | A fitness exercise with a type, how to do it and when to stop. | locked |
| Unit | What a value of an exercise or a test value counts: reps, seconds or kg. An exercise without a unit has no value. | locked |
| Per side | A property of an exercise or a test value with one value for each side, left and right. The side is a leg or a hand. | locked |
| Gym list | All known climbing gyms, each with a stable id: its slug (`concept/01-catalog.md`). | locked |
| Slug | The stable id of a gym in the gym list. | locked |
