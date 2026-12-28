# Scenarios: track

The Track group shows the views of `concept/04-track/`. So far Today, Session, Training and Measure have moved in, and the helpers of Session and Training (`helpers.md`). Session holds the routes of its date, Training the notes of its date. Today shows the planned work of a date and holds its log. The helper Available routes (the former Menu) holds the gym routes. Track is private: signed out, it shows the sign-in
screen (`app-shell.md`, A25). The data of the climber is in Cloud Firestore:
`climbers/{uid}/gymRouteLists/{gym}`, `climbers/{uid}/days/{date}`,
`climbers/{uid}/sessions/{date}` and `climbers/{uid}/measures/{date}`. The scenarios of the helpers are numbered G1 and up (the gym routes) and H1 and up (the dock, Warm-up, the start of Available routes, and Cheat sheet),
the scenarios of Today T1 and up, the scenarios of Session S1 and up, the scenarios of Routes R1 and up, the scenarios of Training N1 and up, the scenarios of Measure M1 and up. The shell
rules V5 (no horizontal scroll at 375 px) and V6 (the dark tokens when the system
asks for dark) hold for Today, Session, Training, Measure and the dialogs of the helpers.

The checks of Today are:

- `app/tests/today-data.check.mjs`: T2 to T8, T14 and T15, the planned work of
  a date from the plan data and the Catalog, without a browser;
- `app/tests/today-log-data.check.mjs`: T18 to T20, T22, T24, T27, T28, T32, T34 and T35,
  the pure model and the order of saves and reads of the log (keys, fields, merge, number parsing), without a
  browser;
- `app/tests/today-view.check.mjs`: T1, T2, T9 to T13, T16 and T52 on a fixture
  page, without sign-in, with fixed dates;
- `app/tests/today-log-view.check.mjs`: T17 to T26, T29 and T32 to T35 on a fixture page
  with a fake store, without sign-in, with fixed dates;
- `app/tests/today-log-rules.check.mjs`: T27 (a key with a dot or a bracket
  in a field path), T30, T31 and T46, the security rules, on the Firestore
  emulator;
- `app/tests/today-added-data.check.mjs`: T38, T39 and T44, the choices and the
  merge of added items, without a browser;
- `app/tests/today-added-view.check.mjs`: T36 to T43, T45, T47 and T49 on a fixture page
  with a fake store, without sign-in, with fixed dates;
- `app/tests/today-store.check.mjs`: T49, the day store (the add, the save of an added key, the
  remove), on the Firestore emulator;
- `app/tests/today-added.check.mjs`: T37, T42 and T43 on the signed-in page, with
  both emulators;
- `app/tests/seed-days.check.mjs`: T48, the seed script of the days, on both
  emulators;
- `app/tests/today.check.mjs`: T1, T9 to T11, T13 and T52 on the signed-in page,
  with both emulators, with the `?today=` hook of the app;
- `app/tests/today-log.check.mjs`: T17, T18, T21, T23, T25 and T26 on the
  signed-in page, with both emulators.

The checks of Session are:

- `app/tests/session-data.check.mjs`: S4, S15, S16 and S14 (the limit), the pure
  model (defaults, the form and the stored shape, the reading of a malformed
  record, the gym groups), without a browser;
- `app/tests/session-view.check.mjs`: S1 to S3, S5 to S16, S19 to S21 on a
  fixture page with a fake store, without sign-in, with fixed dates;
- `app/tests/session-rules.check.mjs`: S17 and S18, the security rules, on the
  Firestore emulator;
- `app/tests/session.check.mjs`: S1, S7, S8, S12, S19 and S20 on the signed-in
  page, with both emulators.

The checks of Routes (`routes.md`) are:

- `app/tests/route-log-data.check.mjs`: R6 to R8, R12, R13 and R19, the pure model
  (the record, the limits, the order, the change of a record, the reading of a
  malformed record), without a browser;
- `app/tests/route-log-view.check.mjs`: R1 to R5, R7 to R19, R21 and R22 on a
  fixture page with fake stores, without sign-in, with fixed dates;
- `app/tests/route-log-rules.check.mjs`: R20, the security rules, on the Firestore
  emulator;
- `app/tests/route-log-store.check.mjs`: R8 (two devices) and the read by date, on the
  Firestore emulator;
- `app/tests/route-log.check.mjs`: R6, R12, R14 and R23 on the signed-in page, with
  both emulators.

The checks of Training (`training.md`) are:

- `app/tests/training-data.check.mjs`: N3, N6, N8, N14 and N15, the pure model (the record, the limits, the
  order, the change of a record, the reading of a malformed record), without a browser;
- `app/tests/training-view.check.mjs`: N1 to N14 and N18 on a fixture page with fake stores, without
  sign-in, with fixed dates;
- `app/tests/training-rules.check.mjs`: N16, the security rules, on the Firestore emulator;
- `app/tests/training-store.check.mjs`: N15 (two devices, the read by date) and N17 (the route delete), on the
  Firestore emulator;
- `app/tests/training.check.mjs`: N19 on the signed-in page, with both emulators.

The checks of Measure (`measure.md`) are:

- `app/tests/measure-data.check.mjs`: M1 to M11, M13, M14 (the wording), M18, M20 (the same form) and M21, the pure model (the rows, the steps and
  units, the form, the refusals, the merge, the order, the reading of a malformed record, the order of saves and reads),
  without a browser;
- `app/tests/measure-view.check.mjs`: M1 to M6, M8, M10 to M15, M18 to M20 and M22 on a fixture page with a fake store, without
  sign-in, with fixed dates;
- `app/tests/measure-rules.check.mjs`: M16, the security rules, on the Firestore emulator;
- `app/tests/measure-store.check.mjs`: M6, M8 to M10, M12 and M13 (the transaction, two devices, the query by date), on the
  Firestore emulator;
- `app/tests/seed-measures.check.mjs`: M17, the seed script of the baseline, on both emulators;
- `app/tests/seed-dev.check.mjs`: the dev seed of `npm run dev` and the place of `data/seed`, on both emulators (`README.md` › Dev seed);
- `app/tests/measure.check.mjs`: M1, M6, M8, M12, M14, M15, M17, M19 and M22 on the signed-in page, with both emulators.

The checks of the helpers (`helpers.md`) are:

- `app/tests/gym-routes-data.check.mjs`: G6 to G7 (the refusals and the
  colour), G16 to G18, G25 and G27, H7 (the start wall), the pure parser, the data rules and the guard of the Track specs, without a
  browser;
- `app/tests/gym-routes-view.check.mjs`: G1 to G3, G7, G9 to G15, G19, H6 and H7 on a fixture
  page, without sign-in;
- `app/tests/gym-routes-rules.check.mjs`: G20 to G24, the security rules, on
  the Firestore emulator;
- `app/tests/gym-routes.check.mjs`: G1, G3 to G6, G8, G19 and G26 on the
  signed-in page, with both emulators;
- `app/tests/cheat-sheet-data.check.mjs`: H11 and H12 (the groups, rows, example, tags and lines of Cheat sheet) on a fixture, without a
  browser;
- `app/tests/helpers.check.mjs`: H1 to H7, H9 to H12 on the signed-in page, with both emulators.

The fixture is `app/tests/fixtures/gym-routes-fixture.json`: a made-up list in
the format of the bookmarklet. No real list is in the repository, because a
real list holds the names of setters.

The scenarios of each view are in one part: `helpers.md` (G1 and up, H1 and up), `today.md` (T1 and up), `session.md` (S1 and up), `routes.md` (R1 and up), `training.md` (N1 and up) and `measure.md` (M1 and up).
