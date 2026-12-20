# Scenarios: track

The Track group shows the views of `concept/04-track/`. So far Today and Menu
have moved in. Today shows the planned work of a date and holds its log. Menu
has one fold: Gym routes. Track is private: signed out, it shows the sign-in
screen (`app-shell.md`, A25). The data of the climber is in Cloud Firestore:
`climbers/{uid}/gymRouteLists/{gym}` and `climbers/{uid}/days/{date}`. The
scenarios of Menu are numbered G1 and up, the scenarios of Today T1 and up. The shell rules V5
(no horizontal scroll at 375 px) and V6 (the dark tokens when the system asks
for dark) hold for Today and Menu.

The checks of Today are:

- `app/tests/today-data.check.mjs`: T2 to T8, T14 and T15, the planned work of
  a date from the plan data and the Catalog, without a browser;
- `app/tests/today-log-data.check.mjs`: T18 to T20, T22, T24, T27, T28, T32, T34 and T35,
  the pure model and the order of saves and reads of the log (keys, fields, merge, number parsing), without a
  browser;
- `app/tests/today-view.check.mjs`: T1, T2, T9 to T13 and T16 on a fixture
  page, without sign-in, with fixed dates;
- `app/tests/today-log-view.check.mjs`: T17 to T26, T29 and T32 to T35 on a fixture page
  with a fake store, without sign-in, with fixed dates;
- `app/tests/today-log-rules.check.mjs`: T27 (a key with a dot or a bracket
  in a field path), T30 and T31, the security rules, on the Firestore
  emulator;
- `app/tests/today.check.mjs`: T1, T9 to T11 and T13 on the signed-in page,
  with both emulators, with the `?today=` hook of the app;
- `app/tests/today-log.check.mjs`: T17, T18, T21, T23, T25 and T26 on the
  signed-in page, with both emulators.

The checks of Menu are:

- `app/tests/gym-routes-data.check.mjs`: G6 to G7 (the refusals and the
  colour), G16 to G18 and G25, the pure parser and the data rules, without a
  browser;
- `app/tests/gym-routes-view.check.mjs`: G2, G7, G9 to G15 and G19 on a fixture
  page, without sign-in;
- `app/tests/gym-routes-rules.check.mjs`: G20 to G24, the security rules, on
  the Firestore emulator;
- `app/tests/gym-routes.check.mjs`: G1, G3 to G6, G8, G19 and G26 on the
  signed-in page, with both emulators.

The fixture is `app/tests/fixtures/gym-routes-fixture.json`: a made-up list in
the format of the bookmarklet. No real list is in the repository, because a
real list holds the names of setters.

The scenarios of each view are in one part: `menu.md` (G1 and up) and `today.md` (T1 and up).
