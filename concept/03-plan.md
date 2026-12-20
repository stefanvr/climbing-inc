# Plan

The plan says how the climber trains. The app shows the plan read-only. This
file holds the parts that the app has moved in so far: the data of the plan,
Strategy, Schedule and Program. Planning joins it when it moves in.

## Data

- The plan of one climber is one record in Cloud Firestore (project
  `climbing-inc`). The key of the record is the account of the signed-in
  climber. The record is separate from the Basecamp record.
- Only the signed-in climber reads their own record. Later the coach reads it
  too. The security rules enforce this.
- The source of the record is `data/plan/plan.json`. A local seed script
  writes the record once from this file.
- Each part of the plan is one field of the record. Strategy is the field
  `strategy`, Schedule is the field `schedule` and Program is the field
  `program`.

## Strategy

Strategy only describes and guides. No other tab reads a value from it. It has
no review field.

- Theme: the philosophy of the plan, as text.
- Year plan: the year, the year goal and a goal per quarter.
  - A quarter has an id, a label (`YYYY-Qn`) and a list of goals.
  - A goal has an id and a text.
- How it works: a list of the rules that the plan follows. Each rule has an id
  and a text.
- The data keeps the order of the quarters, the goals and the rules.

## Program

Program says what: it picks the side quests in use, their habits and their
set, and it holds the test values and the warm-up routine. Schedule
says when. Planning (later) says how: it picks the step on the ladder of a
set, with start, stop and dose. Dependencies go one way: Program never reads Schedule, Planning or
Track. Program may read the Catalog (`data/catalog/fitness-catalog.json`).

- Program is the field `program` of the plan record. It is read-only in the
  app, like the rest of the plan. The security rules stay as they are.
- A side quest is in use when it has habits or a set. The view shows only
  side quests in use.
- A side quest in use names its habits and its set.
  - A habit has an id and names its exercise.
  - The set is a side quest set of the Catalog, the set of that side quest.
    It is the ladder that Planning picks micro exercises from.
- Program does not pick micro exercises. Planning does, later. The data of a
  side quest holds no `micro_exercises`.
- A test value has an id and a kind: `ladder` or `own`.
  - A ladder test names its side quest. It measures the climber's step on
    that ladder at test time. The unit and the side come from the exercise of
    that step in the Catalog, at Measure (later). So it holds no unit and no
    side.
  - An own measure holds its own unit (reps, seconds or kg) and, when needed,
    its own side: `per_side`, a leg or a hand. It may name a side quest that
    it shows progress for. The set of that side quest is not used for the
    measure. Grip strength (a grip meter, kg per hand) and weight (kg, no
    side quest) are own measures.
- The warm-up routine has a title and a list of items. Each item names an
  exercise of the Catalog. The view shows the suggested dose of that
  exercise. Program holds no warm-up dose.
- Program holds no dose for a habit, and no `rep_schemes`. Doses come with
  Planning.
- The data keeps the order of the test values, the side quests, the habits
  and the warm-up items.

## Schedule

Schedule says when. It shows four parts, read-only: the weekly routine, the
rhythm, the side quest days and the cycle. Dependencies go one way: Schedule
may read Program and the Catalog (`data/catalog/fitness-catalog.json`).
Program never reads Schedule.

- Schedule is the field `schedule` of the plan record. It is read-only in the
  app, like the rest of the plan. The security rules stay as they are.
- Weekly routine: each weekday, Monday to Sunday, has no activity or one
  activity kind: climbing, fitness or test. Test is the re-test. The routine
  holds the kind only: no rope, no title and no dose. The view shows "No
  activity" for a weekday without activity. Monday, no activity; Tuesday,
  climbing; Wednesday, fitness; Thursday, climbing; Friday, test; Saturday,
  climbing; Sunday, fitness.
- Rhythm: one rhythm for each activity type, climbing and fitness. A rhythm
  has the activity type, the date it starts (`from`) and its weeks.
  - A week has a label (A or B) and sessions on weekdays. A session is on a
    weekday that the weekly routine marks with the activity type of the
    rhythm.
  - The climbing rhythm has two weeks, A and B. Week A is an odd ISO week and
    week B is an even ISO week. Each session holds the focus only:
    endurance, technique, projecting or strength.
  - The fitness rhythm has week A only. Each session holds a focus, a free
    text that is not empty and that the view shows as it is, and no dose.
  - A rhythm with only week A runs every week.
  - A rhythm holds no additions, no intensity and no dose.
- Side quest days: for each side quest of Program, the weekdays of its micro
  exercises. A side quest of Program without days has no entry. The view shows
  every side quest of Program, with its habits from Program and its days.
  Schedule holds no dose.
- Cycle: the interval in weeks, the weekday, the exercise that the re-test
  replaces, and the review. The weekday is a weekday that the weekly routine
  marks as test. The exercise is an exercise of the Catalog.
- Schedule owns the when. The Strategy rules `retest-every-4-weeks` and
  `bouldering-optional` stay text. The cycle holds the interval and the day.
  The rhythm holds no bouldering. The Strategy rule keeps bouldering as text,
  without a day.
- The data keeps the order of the weeks, the sessions and the side quests.
  The view shows the weeks in data order and the days in weekday order.
