# Architecture

The design rules of this project. The general guide is
`~/factory/harness/docs/software-design.md`. A rule here wins over the guide
for the same concern. Each item has a status: `given`, `proposed`, `open` or
`locked`.

## Principles

- P1. Specs and checks do not depend on the content data (catalog, Basecamp, plan, seed). A spec covers the structure and the layout, and names no content item. A scenario names items of a small spec fixture, and its check runs on that fixture. The real content data passes the structure checks only. `locked`

## Layers of the code

Each area of `app/src/` has up to three modules. `<area>` is the area name.

| module | layer | holds |
|---|---|---|
| `<area>.ts` | domain | pure functions and the types of the area: rules, selection, order, error messages. No DOM, no Firebase. |
| `<area>-store.ts` | adapter | reads and writes Cloud Firestore for the area. Holds no display rule. |
| `<area>-view.ts` | view | renders DOM from a model and wires the events. Calls the domain and the store. |

- A domain module imports no store module and no view module. Record types
  live in domain modules. `layers-data.check.mjs` proves the view rule. `proposed`
- A view calls the domain for every decision that a scenario states: order,
  selection, filter, default, message. `proposed`
- Shared modules: `routes.ts` (hash routes, public views), `keep-focus.ts`
  (focus after a redraw), `date-bar.ts` (shared date), `firebase.ts`
  (initialisation), `ordered-store.ts` (queue of writes), `signin-error.ts`
  (sign-in messages), `update.ts` (the update bar; it uses the DOM),
  `main.ts` (the shell that assembles the views). `proposed`
- The architecture checks of `app/tests/layers-data.check.mjs` have the IDs
  AR1 to AR3. `proposed`
  - AR1. No domain module imports a view module.
  - AR2. `isLaterDate` of `plan-logic.ts` is true only for a date after today.
  - AR3. The five date views call `isLaterDate` and hold no copy of its rule.
  - `PROVISIONAL: until DC2.` The check file still prints these as L1 to L3.
    Slice DC2 renames them. Until then, L1 to L3 in that file are not the
    scenarios L1 to L3 of `scenarios/style.md`.
- Not every area has all three modules. An area gets a module when it has
  content for it. `proposed`

## Checks and layers

A check file is `app/tests/<name>.check.mjs`. The suffix of the name states
the layer that the file proves. `app/scripts/test-lib.mjs` lists the files and
marks the ones that start a browser. `AGENTS.md` › Checks says which command
runs when; this document does not repeat it.

| check | layer | runs in |
|---|---|---|
| `<area>-data` | domain: bundles the domain module and calls it | node, no browser |
| `<area>-rules` | security rules of `app/firestore.rules` | Firestore emulator |
| `<area>-store` | the store against the real emulator | Firestore emulator |
| `seed-<name>` | a seed script against the emulator | Firestore emulator |
| `real-today` | domain: bundles the domain code and calls it | node, no browser |
| `emulator-ports`, `preview`, `test-reuse` | one script of `app/scripts/`, without its tools | node, no browser |
| `icons`, `demo-env` | the production build in `dist/` | node, after `vite build` |
| `deploy` | `npm run deploy`, with a stub `firebase` on `PATH` | node, outside `npm test` |
| `<area>-view` | one view on a fixture page, with a fake store | Chromium on a bundled page |
| `<area>`, `app-shell`, `app-update`, `style` | the whole app: `vite preview`, Auth and Firestore emulators | Chromium |

- `-data`, `-rules`, `-store` and `seed-` checks start no browser. They run
  in `npm run test:fast` and in `npm test`, and so do `real-today`,
  `emulator-ports`, `preview` and `test-reuse`. `icons` and `demo-env` run
  only in `npm test`, after the build. `proposed`
- Every check that starts a browser runs only in `npm test`. `proposed`
- A browser check starts Chromium through `app/tests/lib/offline.mjs`. It answers external hosts with a stub and fails on an unstubbed external request. `locked`
- A browser check other than `app-shell` signs in through the test hook (`app/tests/lib/signin.mjs`). `app-shell` proves the Google sign-in screen. The hook exists only in the build that `npm test` makes (A36). `locked`
- A check run uses its own ports: the emulator ports of `app/firebase.test.json` and `vite preview` on 4173 to 4179. `npm run dev` and the preview keep 5173 and the ports of `app/firebase.json`, so both run side by side. The variable `CLIMBING_INC_PORT_OFFSET` of a machine shifts every one of these ports by the same number; `app/scripts/ports.mjs` is the only reader, and no script or check holds a port of its own. `locked`
- `scripts/check-*.mjs` and `scripts/*-rules.mjs` hold the data rules of the
  JSON files in `data/`. They run before the build. `proposed`
- `smoke.check.mjs` and `scripts/live-data.mjs` prove the live site. They are
  outside `npm test`. `proposed`

## Scenarios and layers

The guide holds the general rule.

- A check names the scenario ID that it proves. `locked`
- A check runs at the lowest layer that proves the scenario truthfully. A
  domain decision is checked in a `-data` check, not through the browser.
  `locked`
- When a scenario moves down, one wiring check per view stays at the browser
  layer. It proves that the view calls the domain and shows the result.
  `locked`
- Layout, the keyboard, focus and the round trip through the store stay at the
  browser layer. `proposed`

## Departures

Known places where the code departs from the guide. The user picks a code
slice later. Each item is `open`. Lines are from the working tree at commit
`a5c7adf`.

1. Domain decisions in render code. Guide rule: a decision lives in a pure
   function. No check can call these without a browser.
   - `gym-routes-view.ts:78` default kind; `:112-118` wall list, grade
     order and filter.
   - `plan-view.ts:55` `warmupDoseOn` (private); `:81` side quests in use;
     `:103` `dayList` (private); `:170-220` in `renderPlanning`: event labels
     (`:177-183`), date order (`:199`), week start dates (`:200`), drill group
     (`:206`) and "this week" (`:217`).
   - `basecamp-view.ts:16` `today()` reads the clock, not passed in; `:48`
     newest-first sort; `:62-66` base-location mark in `renderSetup`.
   - `catalog-view.ts:50-53` level sort in `renderTraining`. The Fitness card
     order and the type filter are in the domain: `ladderOrder` and
     `exercisesOfType` in `catalog.ts`.
   - `today-view.ts:95` Session link for climbing only; `:203`, `:214` and
     `:232` the rule when a "Not saved" problem clears or retries.
   - `session-view.ts:88` and `:176` an empty location chip selects the base
     location and its gym.
   - `route-log-view.ts:159` and `:252` a boulder clears the rope (the rule
     `ropeOf` of `route-log.ts` exists); `:312` rows sort by number (`byNumber`
     of `route-log.ts` exists).
   - `gym-view.ts:25-28` `visibleGyms`: discipline filter, visited filter and
     the country or name sort, in a view module. `disciplinesOf` (`:18`) too.
2. `app/scripts/days-map.mjs:9-23` copies `WEEKDAYS`, `weekdayOf` and
   `activeItems` of `plan-logic.ts` (`:6`, `:14`, `:52`). Guide rule: one
   rule, one place.
3. Scenario IDs proven at two layers (the same assertion in a `-data` check
   and in a view or full check). Guide rule: the lowest truthful layer.
   - G6, G10
   - R6, R7, R8, R12, R13, R19
   - S4, S7, S14, S15, S16, S19
   - T2, T6, T18, T19, T20, T22, T24, T35, T37, T38, T39, T41, T43
   - N3, N6, N8, N14
   - Scenario rules V5 (no horizontal scroll at 375 px) and V6 (dark tokens)
     run in six checks: `basecamp`, `catalog`, `gym-routes-view`,
     `measure-view`, `plan` and `planning-view`.
