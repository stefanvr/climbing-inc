# toplogger-day

`tools/toplogger-day.js` copies the climbs of one date, or of every day before today, from TopLogger to the clipboard as day data. It runs as a bookmarklet on a signed-in `app.toplogger.nu` tab. The app reads the output in the paste box of Track › Session › Routes (button "Import"); the repository data stays unchanged.

Terms: a *try log* is one TopLogger record of one try on one climb on one date (`climbLogs`). *Day data* is the JSON of one date (`concept/glossary.md`).

## Use

1. Open https://app.toplogger.nu in the browser and sign in.
2. Click the bookmarklet (see Bookmarklet).
3. Enter the date (YYYY-MM-DD), or `all`. The prompt shows today. Cancel stops the script.
4. A message says how much was copied. Paste the clipboard where it is needed.

PROVISIONAL: prompt wording `Date of the climbs (YYYY-MM-DD), or all:`.

If the clipboard is blocked, an overlay shows the JSON with a Copy button. PROVISIONAL: overlay wording (`Copy`, `Copied`, `Close`).

## Messages

- One date: `<n> routes and <b> boulders of <date> copied.` (PROVISIONAL: wording; the shape gives it).
- `all`: `<d> days copied.` (PROVISIONAL: wording; the shape gives it).
- Not a date: `Not a date: <text>`. PROVISIONAL: wording.
- Expired token, rejected token (HTTP 401, or the GraphQL code `UNAUTHENTICATED`), or no stored login: `Sign in to TopLogger again, then retry.` Nothing is copied. PROVISIONAL: wording.
- Any other failure: `TopLogger fetch failed: <reason>`. Nothing is copied. PROVISIONAL: wording.

## Auth

- The login lives in the tab. The script reads `localStorage` key `tl-auth`, JSON path `access.token`, and sends it as `Authorization: Bearer <token>`. (Verified by the probe, 13 Dec.)
- The access token lives about 10 minutes (observed). The app renews it while it is open. The script does not renew it.
- The output never holds the token or the user id. The check asserts this.

## Requests

All requests are `POST /graphql` with an array body of one operation, `credentials: include`.

1. `userMe { id }` gives the user id.
2. `climbDaysPaginated(userId, totalTriesMin: 1, pagination: {page, perPage: 50})` with `statsAtDate` and `gym { id name }` lists the days. The script reads pages until the total is reached.
3. For each wanted day: `climbLogs(gymId, userId, climbedAtDate, climbType)` once with `route` and once with `boulder`. The field list is a subset of the query that the TopLogger app sends. The script reads page 1 and then further pages until the total is reached. Inference: the `page` field of `pagination` selects the page in `climbLogs`; no day had more than one page yet.

A day has one gym. A date with two gyms has two days; the script merges their rows into one list for that date, and each row keeps its `gym`.

## Output

One date:

```
{"source":"toplogger","date":"YYYY-MM-DD","routes":[...],"boulders":[...]}
```

`all`: every day before the run date (strictly earlier than today), newest first, one entry per date:

```
{"source":"toplogger","before":"YYYY-MM-DD","days":[{"date","routes","boulders"}]}
```

A route and a boulder have the same fields, in this order:

```
{"source":"toplogger","climbId","gym","gymId","name","grade","gradeValue",
 "rope","lead","result","tickType","tries","repeat","foreknowledge",
 "wall","wall_raw","colour","colour_raw","colour2","colour2_raw",
 "comment","kind","exercise"}
```

## Mapping rules

- One row per climb per date, in order of the first try log of that climb. `tries` is the number of try logs of the climb on that date. (User decision Q2.)
- Try logs with `climb.climbType` `boulder` go to `boulders`; all others go to `routes`.
- `result`, from the try logs of the climb: a log with `ticked` true and `tickType` 3 gives `OS`, 2 gives `FL`, 1 gives `RP`. The best log wins: OS above FL above RP. No ticked log gives `attempt`, also when `topped` is true. A ticked log with another `tickType` gives `null`. `tickType` of the row is the `tickType` of the best log, or 0.
  - Verified: `tickType` 0 is not topped, 2 is flash, 3 is onsight. Inference: 1 is redpoint (it appears only on boulders at Beest Boulders; on 13 Aug a boulder had a failed try, then `tickType` 1). Inference: `topped` true with `ticked` false is an attempt.
- `lead` is the `lead` mark of the best log; with no ticked log, of the last log. `rope` is `lead` for true and `TR` for false, except on a boulder: a boulder has no rope, so `rope` is `null` and `lead` stays the raw mark. (User decision Q3.)
- `repeat` is true when a ticked log has `tickIndex` above 0. Inference: no TopLogger day holds a repeat yet, so this is not proven.
- `grade` is the text from this table, `gradeValue` the number. A value off the table gives `grade` `null`. One table for all gyms:

| value | grade | value | grade | value | grade |
|---|---|---|---|---|---|
| 300 | 3 | 567 | 5c | 700 | 7a |
| 333 | 3+ | 583 | 5c+ | 717 | 7a+ |
| 400 | 4 | 600 | 6a | 733 | 7b |
| 433 | 4+ | 617 | 6a+ | 750 | 7b+ |
| 500 | 5a | 633 | 6b | 767 | 7c |
| 517 | 5a+ | 650 | 6b+ | 783 | 7c+ |
| 533 | 5b | 667 | 6c | 800 | 8a |
| 550 | 5b+ | 683 | 6c+ | | |

- `name` is the climb name. `gym` and `gymId` come from the climb's gym.
- Rule: `wall` stays `null`, because the wall chips of the app come from the 8a.nu wall ids. `wall_raw` is the raw `wall.nameLoc`.
- `colour_raw` and `colour2_raw` are the raw hex values. `colour` and `colour2` are the same values in upper case with 6 digits (`#e60000ff` gives `#E60000`). A value of another form stays as it is. No hold colour gives `null`. The app maps the colour with `data/import/mapping/toplogger.json`.
- `comment` is the trimmed `comments` of the best log, or of the first log that has one; empty gives `null`. `kind` and `exercise` follow the rule of `tools/8a-day.md`: a comment that starts with `Warmup:`, `Warm-up:` or `Ex:` (case-insensitive, spaces around the colon allowed) gives `kind` `warmup` or `ex`; `exercise` is the trimmed text after the colon, or `null`. Other comments give `null` for both.
- `foreknowledge` is the raw value of the best log.

## Bookmarklet

Generate the one-line bookmarklet from the file. Run this in the repository root:

```
node -e "const fs=require('fs');const s=fs.readFileSync('tools/toplogger-day.js','utf8').split('\n').filter(l=>!l.trim().startsWith('//')).join('\n');console.log('javascript:'+encodeURIComponent('(()=>{'+s+'})()'))"
```

Create a bookmark in the browser. Paste the printed line as its URL. Open a signed-in TopLogger tab and click the bookmark. Do not commit the generated line.

- Not verified: nobody has run the bookmarklet on app.toplogger.nu yet. The check covers the mapping and the run with a fake fetch and fake storage only.
- Not verified: the trimmed `climbLogs` query and the `climbDays` query against the live API.
- Inference: a strict Content Security Policy may block a bookmarklet. Use the console paste then.

## Check

`node tests/toplogger-day.check.mjs`, run from `app/`, checks the mapping against `app/tests/fixtures/day/toplogger-climblogs-sample.json` (the 11 Dec 2026 try logs, only the fields the script reads, no user id and no token) and runs `main` with a fake fetch and fake storage. It is part of `npm run test:fast` and `npm test`.
