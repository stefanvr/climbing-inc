# Scenarios: basecamp

The Basecamp group shows the Profile and Setup views of
`concept/02-basecamp.md`, read-only. The data of a climber is one record in
Cloud Firestore, from `data/maintained/basecamp.json`. Basecamp is private: signed
out, it shows the sign-in screen (`app-shell.md`, A25). The scenarios are
numbered B1 and up. The shell rules V5 (no horizontal scroll at 375 px) and V6
(the dark tokens when the system asks for dark) hold for both views. The
checks use the Firestore emulator. They name items of the fixture
`app/tests/fixtures/basecamp/` (architecture, P1); the real record passes the
structure rules only. The checks are `app/tests/basecamp.check.mjs`
(views, B1 to B12, B23 and B24), `app/tests/basecamp-data.check.mjs` (B13 to B17 and B22),
`app/tests/basecamp-rules.check.mjs` (B18 to B20) and
`app/tests/seed-basecamp.check.mjs` (B21).

## Shell

- **B1** Given the Basecamp group. When the page shows it, then the second row
  shows Profile and Setup. Profile is the first view of the group. The current
  view link has `aria-current="page"`.

## Profile

- **B2** Given a birth date. When Profile shows, then it shows the age in
  whole years on the current date. Example: the birth date 1990-06-15 gives 36 on 2026-12-15 and 35 on
  2026-06-14. `locked`
- **B3** Given health items. When Profile shows, then a health timeline lists
  them newest first, by start month. Each has the header "period · name", and
  the lines Treatment, Current state and Next step. The timeline sits under
  the heading "Health", styled as the Fitness section headings (`catalog.md`,
  C13). The timeline sits inside a card (B23). Without health items, neither
  the heading nor the timeline shows.
- **B4** Given a health item with start 2026-04 and end 2026-09. When Profile
  shows, then the period reads "Apr – Sep 2026". When start and end fall in
  different years, both years show: "Nov 2025 – Feb 2026".
- **B5** Given a health item with start and end in one month, such as 2026-04
  and 2026-04. When Profile shows, then the period reads "Apr 2026".
- **B6** Given a health item without an end. When Profile shows, then the
  period shows it as active.
- **B7** Given a signed-in user on Profile. When the page shows it, then the
  account block ("Signed in as <display name>", the email, the button "Sign
  out"; `app-shell.md`, A9) shows first, under the heading "User", above the
  age and the health list (B23). `locked`
- **B8** Given a signed-in user who has no Basecamp record yet. When Basecamp
  shows, then the page shows "No Basecamp data yet."

- **B23** Given a signed-in user on Profile. When Profile shows, then the
  account block is the first card below the title (the
  catalogue card of `style.md`, L1). The age and the health timeline each sit
  in a card of their own. Each card has a heading above it, styled as the
  Fitness section headings (`catalog.md`, C13): "User" above the account
  block, "Details" above the age card, "Health" above the timeline card, in
  this order. `locked`

## Setup

- **B9** Given locations. When Setup shows, then it lists each location: the
  bold name, then the line Activities, the label Equipment over a bullet list
  with one item per equipment name, and the line Walls. Labels are muted.
- **B24** Given locations. When Setup shows, then one header "Locations",
  styled as the Fitness section headings (`catalog.md`, C13), stands above one
  card (B23) that holds the list of all locations. Each location shows its
  name as bold text, with no heading of its own.
  Without a Basecamp record the header does not show. `locked`
- **B10** Given a location without equipment or walls. When Setup shows, then
  that label and its content do not show.
- **B11** Given the base location. When Setup shows, then that location
  carries a mark.

## Data

- **B12** Given a signed-in user and a Basecamp record that the seed script
  wrote. When Basecamp shows, then it shows that record, and the page has no
  control that changes it.
- **B13** Given `data/maintained/basecamp.json`. When the data check reads it,
  then every location and every health item has an id, and the base location
  refers to a location by id. The check fails when a reference points to no
  record, when a location has no activity, or when the base location has no
  climbing activity.
- **B14** Given a location with the activity climbing. Then it has a gym
  that is the slug of a gym in `data/catalog/gyms.json`. The check fails when
  the gym is missing or is no slug of the gym list.
- **B15** Given a location without a gym. Then its only activity is fitness.
  The check fails when it has the activity climbing.
- **B16** Given the locations. Then each gym slug appears in at most one
  location. The check fails when a slug repeats.
- **B17** Given the base location. Then it has a gym. The check fails when the
  base location has no gym.
- **B21** Given `data/maintained/basecamp.json` and the email of an account that signed in once. When the seed script runs with that email, then it writes the record under the uid of that account, and no other record. It exits 1 and writes nothing when the data check fails, when the email has no account, or when the email is missing.
- **B22** Given the specs and scenarios of Basecamp (`concept/02-basecamp.md` and `scenarios/basecamp.md`). Then none names an item of `data/maintained/basecamp.json` or of the gym list: a location id or name, a health item id or name, the birth date, or the name, slug or `slug8a` of a gym. A scenario that needs such an item names an item of the fixture `app/tests/fixtures/basecamp/`. The check reads the names from the data at run time, with the same rule for what counts as a name as C36. `locked`

## Access

- **B18** Given two signed-in accounts, each with a Basecamp record. When one
  account reads its own record, then the read succeeds. When it reads the
  record of the other account, then the security rules refuse the read.
- **B19** Given a signed-out visitor. When the visitor reads a Basecamp record,
  then the security rules refuse the read.
- **B20** Given a signed-in climber. When the climber writes a Basecamp record
  from the app, then the security rules refuse the write. Only the seed script
  writes.
