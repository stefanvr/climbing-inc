# Plan

The plan says how the climber trains. The app shows the plan read-only. This
file holds the parts that the app has moved in so far: the data of the plan,
Strategy and Program. Schedule and Planning join it when they move in.

## Data

- The plan of one climber is one record in Cloud Firestore (project
  `climbing-inc`). The key of the record is the account of the signed-in
  climber. The record is separate from the Basecamp record.
- Only the signed-in climber reads their own record. Later the coach reads it
  too. The security rules enforce this.
- The source of the record is `data/plan/plan.json`. A local seed script
  writes the record once from this file.
- Each part of the plan is one field of the record. Strategy is the field
  `strategy`.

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

Program says what: it picks the side quests in use, their habits, their set
and their micro exercises, and it holds the test values and the warm-up
routine. Schedule (later) says when. Planning (later) says how: dose, start
and stop. Dependencies go one way: Program never reads Schedule, Planning or
Track. Program may read the Catalog (`data/catalog/fitness-catalog.json`).

- Program is the field `program` of the plan record. It is read-only in the
  app, like the rest of the plan. The security rules stay as they are.
- A side quest is in use when it has habits, a set or micro exercises. The
  view shows only side quests in use.
- A side quest in use names its habits, its set, and its micro exercises.
  - A habit has an id and names its exercise.
  - The set is a side quest set of the Catalog, the set of that side quest.
  - The micro exercises are the exercises that the program picks from the
    set. Each is a step of that set. The data lists them in set order.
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
- Program holds no dose for a habit or a micro exercise, and no `rep_schemes`.
  Doses come with Planning.
- The data keeps the order of the test values, the side quests, the habits,
  the micro exercises and the warm-up items.
