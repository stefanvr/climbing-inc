# toplogger-day

`tools/toplogger-day.js` copies the climbs of one date from TopLogger to the clipboard as day data. It runs as a bookmarklet on a signed-in `app.toplogger.nu` tab. The app reads the output in the paste box of the tab "Import" on the route logging card of Track › Session.

Terms: a *try log* is one TopLogger record of one try on one climb on one date (`climbLogs`). *Day data* is the JSON of one date (`concept/glossary.md`).

## Use

1. Open https://app.toplogger.nu in the browser and sign in.
2. Click the bookmarklet (see Bookmarklet).
3. Enter the date (YYYY-MM-DD). The prompt shows today. Cancel stops the script.
4. A message says how much was copied. Open Track › Session, press the tab "Import" on the route logging card, paste the clipboard into the box and press "Read".

PROVISIONAL: prompt wording `Date of the climbs (YYYY-MM-DD):`.

If the clipboard is blocked, an overlay shows the JSON with a Copy button. PROVISIONAL: overlay wording (`Copy`, `Copied`, `Close`).

## Messages

- Copied: `<n> climbs of <date> copied; <k> without result.` PROVISIONAL: wording.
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

```
{"source":"toplogger","date":"YYYY-MM-DD","rows":[
  {"date","source","source_id","kind","grade","rope","result","repeat","tries",
   "name","wall","colour","colour2","comment","gym","gym_id",
   "extra":{"grade_value","tick_type","foreknowledge"}}]}
```

A route and a boulder have the same fields. `source` is `toplogger`. `kind` is `route` or `boulder`.

## Mapping rules

- One row per climb per date, in order of the first try log of that climb. `tries` is the number of try logs of the climb on that date. The day import ignores it, but refuses a day file with a climb of more than 1 try (`concept/05-import.md`, Day import). `source_id` is the climb id.
- Try logs with `climb.climbType` `boulder` give `kind` `boulder`; all others give `route`. Routes and boulders share one list.
- `result`, from the try logs of the climb: a log with `ticked` true and `tickType` 3 gives `onsight`, 2 gives `flash`, 1 gives `redpoint`. The best log wins: onsight above flash above redpoint. No ticked log gives `attempt`, also when `topped` is true. A ticked log with another `tickType` gives `null`. `extra.tick_type` is the `tickType` of the best log, or 0.
  - Verified: `tickType` 0 is not topped, 2 is flash, 3 is onsight. Inference: 1 is redpoint (it appears only on boulders at Beest Boulders; on 13 Aug a boulder had a failed try, then `tickType` 1). Inference: `topped` true with `ticked` false is an attempt.
- `rope` is `lead` when the `lead` mark of the best log is true, and `top_rope` when it is false; with no ticked log the last log counts. A boulder has no rope: `rope` is `null`.
- `repeat` is true when a ticked log has `tickIndex` above 0. Inference: no TopLogger day holds a repeat yet, so this is not proven.
- `grade` is the text from this table, `extra.grade_value` the number. A value off the table gives `grade` `null`. One table for all gyms:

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

- `name` is the climb name. `gym` and `gym_id` come from the climb's gym; the app finds the gym with `gym_id`.
- `wall` is the raw `wall.nameLoc`. The app shows it as it is, with no wall chip.
- `colour` and `colour2` are the hold colours in upper case with 6 digits (`#e60000ff` gives `#E60000`). Another text is upper-cased. No hold colour gives `null`. The app maps the colour with `data/import/mapping/toplogger.json`.
- `comment` is the `comments` text of the best log, or of the first log that has a non-blank one, as the site gives it, not trimmed or changed; none gives `null`. The script reads no `Warmup:` or `Ex:` prefix and no tag; the app parses the comment.
- `extra.foreknowledge` is the raw value of the best log.

## Bookmarklet

Generate the one-line bookmarklet from the file. Run this in the repository root:

```
node -e "const fs=require('fs');const s=fs.readFileSync('tools/toplogger-day.js','utf8').split('\n').filter(l=>!l.trim().startsWith('//')).join('\n');console.log('javascript:'+encodeURIComponent('(()=>{'+s+'})()'))"
```

Create a bookmark in the browser. Paste the printed line as its URL. Open a signed-in TopLogger tab and click the bookmark. Do not commit the generated line.

- The check covers the mapping and the run with a fake fetch and fake storage. `data/samples/logged/2026-12-11-toplogger.json` is a real output.
- Inference: a strict Content Security Policy may block a bookmarklet. Use the console paste then.

## Check

`node tests/toplogger-day.check.mjs`, run from `app/`, checks the rows against `app/tests/fixtures/day/toplogger-climblogs-sample.json` (the 11 Dec 2026 try logs, only the fields the script reads, no user id and no token) and runs `main` with a fake fetch and fake storage. It is part of `npm run test:fast` and `npm test`.
