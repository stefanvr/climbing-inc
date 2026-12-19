# Scenarios: plan

The Plan group shows the views of `concept/03-plan.md`, read-only. So far only
Strategy has moved in. The data of a climber is one record in Cloud Firestore,
from `data/plan/plan.json`. Plan is private: signed out, it shows the sign-in
screen (`app-shell.md`, A25). The scenarios are numbered P1 and up. The shell
rules V5 (no horizontal scroll at 375 px) and V6 (the dark tokens when the
system asks for dark) hold for Strategy. The checks use the Firestore emulator.
The checks are `app/tests/plan.check.mjs` (views),
`app/tests/plan-data.check.mjs` (P8 to P10), `app/tests/plan-rules.check.mjs`
(P11 to P13) and `app/tests/seed-plan.check.mjs` (P14).

## Shell

- **P1** Given the Plan group. When the page shows it, then the second row
  shows Strategy, Schedule, Program and Planning. Strategy is the first view
  of the group. The current view link has `aria-current="page"`. The hash
  `#plan` opens Strategy.

## Strategy

- **P2** Given the strategy. When Strategy shows, then the view has the
  heading "Strategy", the sub-heading "Theme" with the theme text, then the
  sub-heading "Year plan (<year>)" with the year from the data.
- **P3** Given the year plan. When Strategy shows, then the year plan has one
  bold line "Year:" with the year goal, then one bold line per quarter, in
  data order. Each quarter line starts with its label ("Q1:", "Q2:" and so
  on) and holds the texts of all goals of that quarter, joined by a space.
- **P4** Given the rules of "How it works". When Strategy shows, then the
  sub-heading "How it works" has a list of the rules, in data order.
- **P5** Given a signed-in user who has no plan record yet. When Strategy
  shows, then the page shows "No Strategy data yet." and no theme, year plan
  or rules.
- **P6** Given a signed-in user and a plan record that the seed script wrote.
  When Strategy shows, then it shows that record, and the page has no control
  that changes it.
- **P7** Given a signed-in user on the Plan views Schedule, Program and
  Planning. When the view shows, then it shows the placeholder
  "<View> comes in a later version." (`app-shell.md`, A10).

## Data

- **P8** Given `data/plan/plan.json`. When the data check reads it, then the
  strategy has a theme, a year plan with a year, a year goal and at least one
  quarter, and at least one rule. The check fails when one is missing.
- **P9** Given the quarters, the goals and the rules. Then each has an id and
  a text, each quarter has a label and at least one goal, and the ids are
  unique within their list. The check fails when an id is missing or repeats.
- **P10** Given the data check finds an error. When `npm test`, `npm run
  build` or `npm run deploy` runs, then the run stops before the build.
- **P14** Given `data/plan/plan.json` and the email of an account that signed
  in once. When the seed script runs with that email, then it writes the record
  under the uid of that account in `plans`, and no other record. It exits 1
  and writes nothing when the data check fails, when the email has no account,
  or when the email is missing.

## Access

- **P11** Given two signed-in accounts, each with a plan record. When one
  account reads its own record, then the read succeeds. When it reads the
  record of the other account, then the security rules refuse the read.
- **P12** Given a signed-out visitor. When the visitor reads a plan record,
  then the security rules refuse the read.
- **P13** Given a signed-in climber. When the climber writes a plan record
  from the app, then the security rules refuse the write. Only the seed script
  writes.
