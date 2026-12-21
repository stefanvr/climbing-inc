# climbing-inc

Progressive web app shell with Google sign-in through Firebase
Authentication. Stack: Vite and TypeScript, no UI framework.

## Layout

- `app/`: the web app (Vite project, tests, scripts, Firebase config). Run
  every command from `app/`. Build outputs and `node_modules/` live there.
- `data/`: the catalog data, the Basecamp record (`data/basecamp/`) and the plan record (`data/plan/`). The app bundles the catalog; `app/vite.config.ts`
  lets the dev server read it from outside `app/`.
- `concept/`: the concept, `glossary.md` and the decision log `decisions.md`.
- `scenarios/`: the executable specs, one file per area.
- `design/`: design sources: the app icon and the style guide
  (`style-guide.html`, a lookup page; not part of the app build).
- `agent-work/`: this project's roles and the run files of sub-agents.
- `archive/` and `inbox/`: older material and input files.

## Commands

Tools come from the nix devshells. On entering the folder, direnv loads the
devshell `firebase-web` (`.envrc`: `use flake /etc/nixos#firebase-web`). Run each
command from `app/` (`cd app`), plain, without a `nix develop` prefix.

- Dev server with the Auth emulator:
  `npm run dev`
  Open the URL that Vite prints. The Auth emulator listens on
  `127.0.0.1:9099`, the Firestore emulator on `127.0.0.1:8080`.
  The ports are 9099 and 8080 unless a machine sets `CLIMBING_INC_AUTH_PORT` and
  `CLIMBING_INC_FIRESTORE_PORT`. The scripts and checks read them through `app/scripts/emulator-ports.mjs`;
  with a variable set, they start the emulators with a temporary config in `app/.emulators/`. `firebase.json` keeps the defaults.
- Whole check (catalog data check, type check, build, emulator, Chromium
  through the app shell, catalog and style scenarios):
  `npm test`
  The scenarios are in
  `scenarios/app-shell.md`, `scenarios/catalog.md`, `scenarios/track/` and `scenarios/style.md`. The catalog data
  (`../data/catalog/`) is bundled into the build; `app/scripts/check-catalog.mjs`
  stops `npm run build`, `npm test` and `npm run deploy` when it breaks a rule.

- Quick check while building (no browser, no build; the data, rules, store and seed checks, with the emulators):
  `npm run test:fast`
  Both `npm test` and `test:fast` print the time of each step and a summary, slowest first.
  Browser checks other than `app-shell` sign in through a test hook that only the `npm test` build holds (`tests/lib/signin.mjs`, A36).
  Browser checks need no internet: `tests/lib/offline.mjs` stubs the external hosts (`architecture.md` › Checks and layers).
- Reuse a pass: `npm run test:reuse` prints `REUSED` when a full
  `npm test` passed on the same git tree, otherwise it runs `npm test`. A full pass on a clean tree writes
  the record (`scripts/test-reuse.mjs`). Which command runs when: `AGENTS.md` › Checks.

- Basecamp data check (B13 to B17; also part of `npm run build` and `npm test`):
  `node scripts/check-basecamp.mjs`
- Basecamp seed: writes `data/basecamp/basecamp.json` as the record of one
  climber, `climbers/{uid}` in Cloud Firestore. The climber is chosen by the
  email of the Google account; the account must have signed in once. The
  script refuses to run when the data check fails.
  `node scripts/seed-basecamp.mjs <email>`
  It writes to the real project of `.firebaserc` and needs the application
  default credentials: run `gcloud auth application-default login` once. When
  `FIRESTORE_EMULATOR_HOST` and `FIREBASE_AUTH_EMULATOR_HOST` are set, it
  writes to the emulators instead (`npm test` checks this).
- Plan data check (P8 and P9; also part of `npm run build`, `npm test` and `npm run deploy`):
  `node scripts/check-plan.mjs`
- Plan seed: writes `data/plan/plan.json` as the plan record of one climber,
  `plans/{uid}`. It works like the Basecamp seed.
  `node scripts/seed-plan.mjs <email>`
- Days seed (T48): writes the five days of the old app (`data/seed/track/track_daily.json`: 13, 15,
  16, 17 and 18 Dec 2026) as the day records of one climber, `climbers/{uid}/days/{date}`, mapped
  onto the day record with its added items (`app/scripts/days-map.mjs`). It works like the
  Basecamp seed, prints a note for each value that does not map cleanly, and refuses a day that
  exists unless `--overwrite` is given. Run it against the emulators first; the run against the
  real project waits for the approval of the user.
  `node scripts/seed-days.mjs <email> [--overwrite]`
- Measures seed (M17): writes the measures of `data/seed/track/measures.json` (the v1 baseline of 2026-12-14: push-ups 13 on knee-push-ups,
  dead-hang 22 s, slackline-stand left 5 s and right 10 s, weight 91.6 kg) as the measure records of one climber, `climbers/{uid}/measures/{date}`
  (`app/scripts/seed-measures.mjs`). It works like the Basecamp seed. A second run changes nothing, and a measure of a date that
  differs from the seed data is refused unless `--overwrite` is given. Run it against the emulators first; the run against the real
  project waits for the approval of the user.
  `node scripts/seed-measures.mjs <email> [--overwrite]`
- Import history (I1 to I19, `concept/05-import.md`): turns the v1 inputs of `data/import/v1/` into the seed data
  `data/seed/track/routes.json` (the 8a.nu and TopLogger routes) and `data/seed/track/sessions.json` (the 4 old-app sessions).
  It stops and writes nothing on a gym that the v1 mapping lacks, and prints a line for each wall or colour that it lacks. Run it again
  after a change of the inputs; `npm test` fails when the committed seed data is stale.
  `node scripts/import-history.mjs`
- Routes seed and sessions seed (I9, I16): write those files as the route records `climbers/{uid}/routes/{id}` and the session
  records `climbers/{uid}/sessions/{date}` of one climber. They work like the Measures seed. Run them against the emulators first; the run
  against the real project waits for the approval of the user.
  `node scripts/seed-routes.mjs <email> [--overwrite]` and `node scripts/seed-sessions.mjs <email> [--overwrite]`
- Dev seed (`app/tests/seed-dev.check.mjs`): `data/seed/` holds all data that is seeded until the live release (`data/seed/track/`: the days
  and the measures of the old app). `npm run dev` starts the Auth and Firestore emulators of the demo project, runs `app/scripts/seed-dev.mjs`, then
  starts vite. The seed creates the account `dev-climber@example.com` in the Auth emulator (sign in with it) and writes its basecamp, plan, days, measures, routes and sessions
  by the seed scripts above. It refuses to run unless both emulator hosts are set, so it never writes to live Firebase. The emulators keep
  no data between starts (no import or export), so each start begins from the seed.
- Security rules (`app/firestore.rules`, B18 to B20, P11 to P13, G20 to G24, T30, T31 and M16): deploy them after each change to the rules, as part of the deploy order below, with
  `firebase deploy --only firestore:rules --project climbing-inc`.
  `npm run deploy` deploys Hosting only.
- Live smoke check (W1 to W7, `scenarios/live.md`): a signed-out, read-only
  check of `https://climbing-inc.web.app` in headless Chromium. It saves
  screenshots to `agent-work/runs/smoke/` (git-ignored). `npm test` does not
  run it, so `npm test` stays offline.
  `npm run smoke`
- Live data check (W8 to W12, `scenarios/live.md`): reads the Basecamp and plan records
  of one climber and the deployed Firestore rules, and compares them with
  `data/basecamp/basecamp.json`, `data/plan/plan.json` and `app/firestore.rules`. It exits 1 on a
  difference and never writes. It needs the application default credentials
  (`gcloud auth application-default login`).
  `npm run live-data -- <email>`
- Deploy order after a land: `npm run test:reuse` on `main`, the rules deploy
  (`firebase deploy --only firestore:rules --project climbing-inc`),
  `npm run deploy`, then `npm run smoke`.

## Switch to a real Firebase project

The real project id is `climbing-inc`. The app uses the demo project
`demo-climbing-inc` and the Auth emulator until then.

1. Create a web app in the Firebase console and enable Google sign-in.
2. Put its web config in `.env.local` (git-ignored):
   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
   `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
3. A production build (`npx vite build`) then uses the real project. The
   emulator connects only in the dev server, or when
   `VITE_AUTH_EMULATOR_HOST` is set.
4. Deploy with one command (type check, production build, Firebase Hosting):
   `npm run deploy`
   The command refuses when `VITE_FIREBASE_PROJECT_ID` (environment or
   `.env.local`) is missing or differs from the default project of
   `.firebaserc`. It ignores `VITE_AUTH_EMULATOR_HOST`. `firebase.json`
   serves `dist/` as a single-page app. Log in first with `firebase login`.
5. Check the deploy command without a deploy (a stub replaces `firebase`):
   `node tests/deploy.check.mjs`

## Sign-in by redirect

The button sends the page to the Google sign-in and back
(`signInWithRedirect`); `getRedirectResult` handles the return. An
installed PWA on a phone handles a popup badly.

Browsers that block third-party storage need one of the options in
[Best practices for using signInWithRedirect](https://firebase.google.com/docs/auth/web/redirect-best-practices).
This app uses option 1: the app's own domain is the `authDomain`. Hosting
serves the app at `https://climbing-inc.web.app`. Two steps for the user:

1. Set `VITE_FIREBASE_AUTH_DOMAIN=climbing-inc.web.app` in `.env.local`.
   No code change is needed.
2. In the Google Cloud console, add
   `https://climbing-inc.web.app/__/auth/handler` as an authorized redirect
   URI of the OAuth web client. Confirm that `climbing-inc.web.app` is in
   the Firebase console list of authorized domains.

After both steps, build and deploy again (`npm run deploy`). The build reads
the auth domain from `.env.local`.

Hosting serves `/__/auth/handler`. The service worker leaves `/__/` paths
out of its navigation fallback (`navigateFallbackDenylist` in
`vite.config.ts`); A16 checks this.
