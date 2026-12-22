# Scenarios: live

Read-only checks of the deployed app `https://climbing-inc.web.app` and of the
live Firestore data of `climbing-inc`. Neither check writes. Neither is part of
`npm test`, which stays offline. The scenarios are numbered W1 and up.

## Smoke (signed out)

The check is `app/tests/smoke.check.mjs`, started by `npm run smoke`
(`app/scripts/smoke.mjs`). It saves screenshots of the signed-out Catalog
and of the Basecamp sign-in screen to `agent-work/runs/smoke/` (git-ignored).

- **W1** Given the live site. When the page loads, then `index.html` answers
  200 and references a built asset under `/assets/` that answers 200 as JavaScript
  (not `text/html`, which Hosting returns for a missing path).
- **W2** Given the live site, signed out. When the page shows, then the top
  bar shows the five groups: Basecamp, Plan, Track, Analyse and Catalog.
- **W3** Given the live site, signed out. When Catalog shows Training,
  Fitness and Location, then each view shows content: a skill card, an exercise
  card and a gym row.
- **W4** Given the live site, signed out. When the hash is `#profile`, then
  the page shows "Sign in to see Basecamp." and the button "Sign in with
  Google" (`app-shell.md`, A25).
- **W5** Given the live site, signed out. When the hash is `#setup`, then the
  page shows the same sign-in screen as in W4.
- **W6** Given the live site at 375 px. When Training, Fitness, Location and
  Profile show, then the page has no horizontal scroll.
- **W7** Given no sign-in. When a client reads `climbers` of the live
  Firestore through the REST interface, then the answer is HTTP 403 with the
  status `PERMISSION_DENIED` and the message "Missing or insufficient
  permissions." (the rules' denial; a wrong project gives "Permission denied on
  the service.").

## Live data

The check is `app/scripts/live-data.mjs`, started by
`npm run live-data -- <email>`. It uses the application default credentials.
It exits 1 on any difference.

- **W8** Given the email of a climber who signed in once. When the check reads
  `climbers/{uid}`, then the record exists.
- **W9** Given the record of W8. When the check compares it with
  `data/maintained/basecamp.json`, then the two are deeply equal.
- **W10** Given the deployed Firestore ruleset. When the check compares it
  with `app/firestore.rules`, then the two are equal after trimming.

- **W11** Given the same email. When the check reads `plans/{uid}`, then the
  record exists.
- **W12** Given the record of W11. When the check compares it with
  `data/maintained/plan.json`, then the two are deeply equal.

The check also reports the count of climber records and of plan records.
