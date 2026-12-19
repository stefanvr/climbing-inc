# Decision log

Options for the project that the user rejected or deferred. Read this log
before you propose a change. A deferred row names the condition to revisit it.

| date | option | status | reason, or condition to revisit |
|---|---|---|---|
| 2026-12-18 | Drill lock state from climber-inc (`check_status`, `long_status`, `status`) in the catalog data or the Catalog view | rejected | Content is decided when it moves into the app (`AGENTS.md` › Purpose). |
| 2026-12-19 | The Catalog group does not show the gym list (v1) | rejected | The user wants a Gyms view, which may grow a map later. |
| 2026-12-19 | Personal gym fields (visited, bucket list, rating, last visit, notes) in the gym list | rejected | The gym list holds facts only. The personal part belongs to Track (visited gyms). |
| 2026-12-19 | Strategy in the Basecamp record, or bundled in the public build | rejected | The user chose an own plan record per climber in Cloud Firestore. Schedule, Program and Planning join it later. |
| 2026-12-19 | A review field in Strategy | rejected | Strategy is only a description, so it needs no review. |
| 2026-12-19 | A data link from Strategy to Side quest (domain map "guides") | rejected | Strategy is a description on which Program, Schedule and Planning are built. The domain map shows "guides" as an arrow to a frame around them. |
| 2026-12-19 | The v1 build check T67 (no rule `track-single-try-rate-6a` in Strategy) | rejected | It guards one old rule id. The four rules that moved in do not include it. |
| 2026-12-19 | One owner for the re-test and bouldering rules (Strategy text or the Schedule cycle) | deferred | Revisit when Schedule moves in. Until then Strategy holds all four rules as text, and holds no values that other tabs read. |
