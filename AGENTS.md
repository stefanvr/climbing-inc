# climbing-inc

The project layer. The personal layer applies unless a rule here overrides it.
Each item has a status: `given`, `proposed`, `open` or `locked`.

## Purpose

- A Firebase progressive web app for climbing and fitness training. It
  carries the product of `~/projects/climber-inc-poc` forward. `given`
- The app grows concept by concept from the training-inc proof of concept
  (the final copy of the experiment). Then the needed material of climber-inc
  moves in. `given`
- Content is decided when it moves into the app. An exercise may be a draft
  while the climber tests it. Only the content gaps of a warm-up exercise are a second
  review mark, next to Draft; all other app data carries no review status.
  `given`
- More purpose: `open`

## Roles

The active roles, one line each. Library roles are in
`~/factory/harness/roles/`; this project's own roles are in `agent-work/roles/`.

- `open`

`agent-work/` holds this project's roles and the run files. A sub-agent
writes its run file to `agent-work/runs/<job>.md`; git ignores `runs/`.

## Constraints

- Stack: Vite and TypeScript. `locked`
- Per-climber data: Cloud Firestore. The checks run against the Firestore
  emulator. `locked`
- Firebase: the project `climbing-inc`, created by the user. `locked`
- Names: the project, the Firebase project and the GitHub repository are
  `climbing-inc`; only the local folder is `climber-inc`. `locked`
- Sign-in: Google sign-in through Firebase Authentication. `locked`
- Deploy: the director deploys Hosting (`npm run deploy`) and the Firestore rules of `climbing-inc` after a land, when `npm test` passed on the tree of `main` (a tweak-only land: when `npm run test:fast` and `npm run build` passed on it), and reports each deploy. A recorded pass counts for every commit with the same git tree. The director runs a seed that writes live data only after the user approves that run. `locked`
- Live data: the director may read the live Firestore records and the deployed rules, read-only, to compare them with the repository. `locked`
- Design: `architecture.md` holds the design rules of this project; the general guide is `~/factory/harness/docs/software-design.md`. `locked`
- Other constraints: `open`

## Checks

Which command runs when. `app/scripts/test.mjs` and `README.md` hold the details.

- A builder runs `npm run test:fast` and the checks of the area it touched. It runs no full `npm test`. `locked`
- The evaluator runs the full `npm test`, once for each change. The land reuses that pass. `locked`
- Land step 3 and the run on `main` before a deploy run `npm run test:reuse`. It reuses a recorded pass of the same git tree, otherwise it runs the full `npm test`. `locked`
- A land of a tweak-only change runs `npm run test:fast` and `npm run build` in place of `npm run test:reuse`. A tweak-only change holds CSS values or wording only: no logic, scripts or rules. `locked`
- A sweep collects small corrections to work that already landed on `main`, on one branch `work/<slug>`. The user starts one with "sweep". It stays open until the user says "land". The live preview (`npm run preview:branch <slug>`, see › Preview) stays open on it while the user works with it. `locked`
- A sweep may hold CSS values, wording and small logic fixes. The director edits CSS values and wording itself (`~/factory/harness/skills/tune`). One builder stays open for the whole sweep and makes the logic fixes. `locked`
- The full `npm test` runs once, at the land of a sweep. The evaluator checks all fixes of the sweep once, before that land. One deploy follows (› Constraints › Deploy). `locked`
- A correction that needs a decision of the user, a new spec scenario, a change of the Firestore rules or a change of dependencies leaves the sweep and takes the normal build route. `locked`

## Worktrees

- Claude Code makes the build worktrees, under `.claude/worktrees/` in the repository. `locked`
- The user inspects a finished build in its build worktree. The build worktree stays until the land removes it. A later build on that branch continues in the same build worktree. `locked`
- Each build worktree links `app/node_modules` to `app/node_modules` of the main checkout; it does not install. A build that changes the dependencies in `app/package.json` stops and reports. `locked`

## Preview

- The live preview and the branch review preview is `npm run preview:branch [slug]`, run from `app/`. Without a slug it shows `main`; with a slug it shows the worktree of `work/<slug>`. `locked`
- The director starts the preview and gives the user the URL. `locked`
- One preview runs at a time on each machine, at `http://localhost:5173` plus the machine's `CLIMBING_INC_PORT_OFFSET` (offset 0: 5173). A new preview stops the one before it on that machine. `locked`
- The user looks at the preview in the Windows browser only. `locked`

## Desk

- The project desk is https://claude.ai/artifact/9Ly1LnikSHL3cYeigSnPEE . It
  holds the work state and the backlog of this project. Its rules are in
  `~/factory/harness/pages/desk/` and `~/factory/harness/skills/queue`. The
  main desk serves `~/factory` only. `locked`

## Backlog

- The backlog and the next slice live in the project desk. The user picks the
  slice items on the page or names them in chat. `locked`
- `WORK.md` holds only handover notes, one for each item in flight. It is the
  work state only where the desk is out of reach. `locked`
