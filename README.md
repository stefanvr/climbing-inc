# climbing-inc

Progressive web app shell with Google sign-in through Firebase
Authentication. Stack: Vite and TypeScript, no UI framework.

## Layout

- `app/`: the web app (Vite project, tests, scripts, Firebase config). Run
  every command from `app/`. Build outputs and `node_modules/` live there.
- `tools/`: the day bookmarklets for 8a.nu and TopLogger, each with its use doc (`8a-day`, `toplogger-day`). Their checks are in `app/tests/`.
- `data/`: the catalog data, the chat-maintained Basecamp and plan records (`data/maintained/`). The app bundles the catalog; `app/vite.config.ts`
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
  `127.0.0.1:9099`, the Firestore emulator on `127.0.0.1:8080` (ports at offset 0, see Ports).
  The dev server and the preview always use the demo project `demo-climbing-inc`, whatever `.env.local` holds; `.env.local` only feeds the deploy build.
- Preview (hot reload, emulators, dev seed) at `http://localhost:5173` plus the offset of the machine (see Ports):
  `npm run preview:branch` shows the main checkout, `npm run preview:branch <slug>` shows the worktree of `work/<slug>`,
  `npm run preview:branch -- --stop` stops it and frees its ports.
  One preview runs at a time on each machine; a new one stops the one this command started on that machine. The output goes to `app/preview.log` of the main checkout.
- Ports: `npm run dev` and the preview use 5173 (Vite), 9099 (Auth), 8080 (Firestore), 4400 (hub) and 4500 (logging) of `app/firebase.json`.
  Every check run (`npm test`, `test:fast`, `test:reuse`) uses the emulator ports of `app/firebase.test.json` (Auth 9199, Firestore 8180,
  hub 4410, logging 4510) and `vite preview` on 4173 to 4179. A preview and a check run side by side.
  A second machine (another WSL instance on the same host) sets one variable, for example `export CLIMBING_INC_PORT_OFFSET=200`, and every
  port above moves by that number: the preview of that machine is at `http://localhost:5373`. Unset, empty or 0 gives the ports above.
  The value is a whole number from 0 up; the highest port may not pass 65535. Choose an offset that keeps the two machines' ports apart
  (200 does): an offset must not overlap the base ports, and `app/scripts/ports.mjs` rejects one that does and names the port. `app/scripts/ports.mjs` is the only reader of the variable; with an offset it writes the emulator configs to `app/.emulators/` (ignored by git).
  A check run has one port block for each worker (see Commands). Block n moves the check ports (the emulators of `firebase.test.json` and
  `vite preview`) up by 10 times n, on top of the offset; block 0 holds the ports above. A block never holds a dev port, Vite or a base port.
  The run picks its free blocks by itself, from a random start, so two runs on one machine (two agents, two worktrees) run at once on
  different ports. If a port is still busy, the run stops and names the port, the command that finds its program, and the offset variable.
- Whole check (catalog data check, type check, build, emulator, Chromium
  through the app shell, catalog and style scenarios):
  `npm test`
  The emulator checks run in parallel workers. `npm test -- --workers N` sets the number; the default is one worker for every 3 cores, at most 8,
  and `--workers 1` runs the checks one after another. Each worker has its own Auth and Firestore emulators, its own copy of the app
  build and its own port block, so workers share no data and no port. The queue holds the checks longest first (the times of the last runs
  are in `test-timings.json` in the git directory; a check without a time counts as the longest). Each check prints its whole output when it
  ends. Every check runs, also after a failure; the summary lists each failed check and the exit status is 1. Only a full run without a failure
  records the pass. `app/scripts/test.mjs` and `app/scripts/test-worker.mjs` hold the details. The scenarios are in
  `scenarios/app-shell.md`, `scenarios/catalog.md`, `scenarios/track/`, `scenarios/analyse.md` and `scenarios/style.md`. The catalog data
  (`../data/catalog/`) is bundled into the build; `app/scripts/check-catalog.mjs`
  stops `npm run build`, `npm test` and `npm run deploy` when it breaks a rule.

- Quick check while building (no browser, no build; the data, rules, store and seed checks, with the emulators):
  `npm run test:fast`
  It uses the same parallel runner and the same `--workers N`. Both `npm test` and `test:fast` print the time of each step, a summary
  slowest first, and the time of each worker.
  Browser checks other than `app-shell` sign in through a test hook that only the `npm test` build holds (`tests/lib/signin.mjs`, A36).
  Browser checks need no internet: `tests/lib/offline.mjs` stubs the external hosts (`architecture.md` › Checks and layers).
- Reuse a pass: `npm run test:reuse` prints `REUSED` when a full
  `npm test` passed on the same git tree, otherwise it runs `npm test`. A full pass on a clean tree writes
  the record (`scripts/test-reuse.mjs`). Which command runs when: `AGENTS.md` › Checks.

- Basecamp data check (B13 to B17; also part of `npm run build` and `npm test`):
  `node scripts/check-basecamp.mjs`
- Basecamp seed: writes `data/maintained/basecamp.json` as the record of one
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
- Plan seed: writes `data/maintained/plan.json` as the plan record of one climber,
  `plans/{uid}`. It works like the Basecamp seed.
  `node scripts/seed-plan.mjs <email>`
- Days seed (T48): writes the days of `data/seed/track/days.json` (a fixed snapshot file: the day records of the app for 13 Dec and
  15 to 23 Dec 2026) as the day records of one climber, `climbers/{uid}/days/{date}`, as they are, with no mapping. It works like the
  Routes seed below: a day that exists and differs is refused unless `--overwrite` is given. Run it against the emulators first; the run against the
  real project waits for the approval of the user.
  `node scripts/seed-days.mjs <email> [--overwrite]`
- Measures seed (M17): writes the measures of `data/seed/track/measures.json` (a fixed snapshot file; the baseline of 2026-12-14) as the measure records of one climber, `climbers/{uid}/measures/{date}`
  (`app/scripts/seed-measures.mjs`). It works like the Basecamp seed. A second run changes nothing, and a measure of a date that
  differs from the seed data is refused unless `--overwrite` is given. Run it against the emulators first; the run against the real
  project waits for the approval of the user.
  `node scripts/seed-measures.mjs <email> [--overwrite]`
- Import history (I1 to I50, `concept/05-import.md`): turns the raw route history into `data/seed/track/routes-history.json`, the routes dated before
  2026-12-12. It reads `data/import/` only: `raw/` (the stripped HAR capture of the 8a.nu ascent list and the TopLogger "all" file of v1) and
  `mapping/` (`8a.json`, `toplogger.json`, `8a-classify.csv`, `exercises.json`, `comment-tags.json`). The script is a Node port of the v1
  normalize and route steps. It stops and writes nothing on a gym that the mapping lacks, a raw file of the wrong shape or a route that the
  security rules refuse, and prints a line for each wall, colour, exercise or comment tag that it lacks. A second run gives the same bytes.
  `npm test` fails when the committed `routes-history.json` differs from the script output. The day files of the bookmarklets are real outputs in
  `data/samples/logged/`; the script does not read them, and a check reads them as day data (I67).
  `node scripts/import-history.mjs`
- Day import (I54 to I68, `concept/05-import.md`, Day import): the tab "Import" of the route logging card on Session > Routes reads the day data that the bookmarklets of `tools/` copy, shows a preview, and saves the ticked routes through the route store. It reads the mapping files of `data/import/mapping/` (bundled into the app), and the seed script shares its mapping rules (`app/src/route-import.ts`).
- Snapshot: the routes from 2026-12-12 on (`routes.json`), the sessions, days, measures and notes in `data/seed/track` are fixed files, like a
  backup. No script generates them.
- Routes, sessions and notes seed (I9, I45, I49, I50): write those files as the route records `climbers/{uid}/routes/{id}`, the session
  records `climbers/{uid}/sessions/{date}` and the note records `climbers/{uid}/notes/{id}` of one climber. The route seed loads
  `routes-history.json` and `routes.json` together; an id that is in both stops it, it writes nothing and names the id. They work like the
  Measures seed. Run them against the emulators first; the run against the real project waits for the approval of the user.
  `node scripts/seed-routes.mjs <email> [--overwrite]`, `node scripts/seed-sessions.mjs <email> [--overwrite]` and `node scripts/seed-notes.mjs <email> [--overwrite]`
- Notes seed (I50): the notes are built, not stored as a file. `data/seed/track/notes-source.json` holds the historic notes; `seed-notes.mjs` writes
  one automatic note for each date of `routes.json` (13, 15, 17, 19 and 22 Dec) with the app's own rule, and the texts of that date's historic
  notes as its text, joined with a blank line. A historic note is not written as a record. `PROVISIONAL: the history dates before 12 Dec get no automatic note.`
- Dev seed (`app/tests/seed-dev.check.mjs`): `data/seed/` holds all data that is seeded until the live release (`data/seed/track/`: the days,
  the measures and the historic notes). `npm run dev` starts the Auth and Firestore emulators of the demo project, runs `app/scripts/seed-dev.mjs`, then
  starts vite. The seed creates the account `dev-climber@example.com` in the Auth emulator and links it to Google sign-in: choose "Dev Climber" in the emulator sign-in window. In dev, the app reaches the emulators on the host name of the page (`localhost` or `127.0.0.1`), so the sign-in frame stays same-site with the page. The account has the fixed uid `dev-climber`, so a sign-in that the browser kept from an earlier start still reads the data after a restart. It writes its basecamp, plan, days, measures, routes, sessions and notes
  by the seed scripts above. It refuses to run unless both emulator hosts are set, so it never writes to live Firebase. The emulators keep
  no data between starts (no import or export), so each start begins from the seed.
- Go-live clean (I73): `app/scripts/clean-live.mjs` deletes all data of one climber: the record `climbers/{uid}`, every collection below it
  (days, sessions, routes, notes, measures, gymRouteLists and any other, also nested ones) and `plans/{uid}`. Without `--yes` it prints the number
  of documents of each collection and deletes nothing. With `--yes` it writes a full backup first (one JSON file for each collection, plus `climber.json`,
  `plan.json` and `manifest.json`) to `~/climbing-inc-backups/<UTC time>/` or the folder of `--backup-dir`, outside the repository, reads the files back,
  compares their counts and only then deletes. A failed or mismatched backup stops the run with nothing deleted. A timestamp in the backup is
  `{"__timestamp": "<ISO time>"}`. The gym route lists are in the backup but the seeds do not write them back. Run it against the emulators first; the run
  against the real project waits for the approval of the user.
  `node scripts/clean-live.mjs <email> [--backup-dir <folder>] [--yes]`
- Go-live compare (I74): `app/scripts/compare-live.mjs` reads and never writes. For each area (basecamp, plan, days, measures, sessions, routes,
  notes, gym route lists) it prints the counts in the repository and in the database, the ids only in the repository, the ids only in the database and
  the ids that differ, with the fields. It exits 1 on a difference in a seeded area. The gym route lists are not seeded and count for no difference.
  The seed content itself is checked by I75 (`app/tests/seed-content.check.mjs`). It uses the same emulator or real-project rule as the seeds; the run against the real project needs the approval of the user.
  `node scripts/compare-live.mjs <email>`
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
  `data/maintained/basecamp.json`, `data/maintained/plan.json` and `app/firestore.rules`. It exits 1 on a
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
