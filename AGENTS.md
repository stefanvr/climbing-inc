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
  while the climber tests it. All other app data carries no review status.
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
- Deploy: the director deploys Hosting (`npm run deploy`) and the Firestore rules of `climbing-inc` after a land, when `npm test` passed on the tree of `main`, and reports each deploy. A recorded pass counts for every commit with the same git tree. The director runs a seed that writes live data only after the user approves that run. `locked`
- Live data: the director may read the live Firestore records and the deployed rules, read-only, to compare them with the repository. `locked`
- Design: `architecture.md` holds the design rules of this project; the general guide is `~/factory/harness/docs/software-design.md`. `locked`
- Other constraints: `open`

## Checks

Which command runs when. `app/scripts/test.mjs` and `README.md` hold the details.

- A builder runs `npm run test:fast` while it works, and the full `npm test` before it reports. `locked`
- The evaluator runs the full `npm test`. `locked`
- Land step 3 and the run on `main` before a deploy run `npm run test:reuse`. It reuses a recorded pass of the same git tree, otherwise it runs the full `npm test`. `locked`

## Worktrees

- Claude Code makes the build worktrees, under `.claude/worktrees/` in the repository. `locked`
- The user inspects a finished build in the worktree `~/projects/climber-inc-wt`. The director moves the work branch there and removes the build worktree. A later build on that branch starts in a new build worktree. The director fast-forwards the work branch in `climber-inc-wt` to the result. `locked`
- Each build worktree links `app/node_modules` to `app/node_modules` of the main checkout; it does not install. A build that changes the dependencies in `app/package.json` stops and reports. `locked`

## Desk

- The personal desk (`~/factory/harness/skills/queue`). A project desk comes later.
