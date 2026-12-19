# Plan

The plan says how the climber trains. The app shows the plan read-only. This
file holds the parts that the app has moved in so far: the data of the plan
and Strategy. Schedule, Program and Planning join it when they move in.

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
