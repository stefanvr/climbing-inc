# 8a-day

`tools/8a-day.js` copies the gym route ascents of one date from 8a.nu to the clipboard as compact JSON. The app reads that JSON in the paste box of Track › Session › Routes (button "Import"). The copied JSON is day data (`concept/glossary.md`).

## Use in the console

1. Open https://www.8a.nu in the browser and sign in.
2. Open the DevTools console (F12).
3. Paste the whole content of `tools/8a-day.js` and press Enter. If the browser asks for permission to paste, allow it.
4. Enter the date (YYYY-MM-DD). The prompt shows today. Cancel stops the script.
5. A message says "<n> routes of <date> copied; <k> top-rope without result." Paste the clipboard into the paste box of the app.

If the clipboard is blocked, a prompt shows the JSON. Copy it from there. If the fetch fails (for example HTTP 401 or 403), a message shows the status. Sign in again and retry.

The script reads only the newest 50 ascents (page 0, no paging), projects included. A date older than those 50 ascents returns no routes.

## Output

```
{"source":"8a.nu","date":"YYYY-MM-DD","routes":[
  {"ascentId","grade","rope","result","repeat","name","wall","colour","tries",
   "comment","gym","sector","colour2","setAt","rating","recommended",
   "project","kind","exercise","wallId"}]}
```

- `type` os, f, rp: `rope` is `lead`; `result` is `OS`, `FL`, `RP`.
- `type` tr: `rope` is `TR`. A repeat gets `result` `RP`. A first top-rope send gets `result` `null`; the climber fills it in in the app.
- `grade` is the API grade in lower case. `name` (the API `zlaggableName`; at some gyms it equals the gym name), `wall`, `colour`, `tries` are the raw API values.
- Extra fields, raw API values: `comment` (trimmed; empty becomes `null`), `gym` (`cragName`), `sector` (`gym_sector_name`), `colour2` (`color_2`), `setAt` (`set_at`), `rating`, `recommended` (boolean).
- `project` (boolean, raw): the query uses `includeProjects=true`, so project ascents (attempts) appear. A project ascent gets `result` `attempt`, also when it is a repeat. `rope` still follows `type`. `tries` stays raw.
- `kind` and `exercise`: a comment that starts with `Warmup:`, `Warm-up:` or `Ex:` (case-insensitive, spaces around the colon allowed) gives `kind` `warmup` or `ex`. `exercise` is the trimmed text after the colon, or `null` when empty. Other comments give `null` for both. `comment` stays raw. The script does not map exercises to drills; readers use `exercises.json` in `data/import/mapping/`.

- `wallId` (raw `wall_id`): readers look up the wall in `walls` of `data/import/mapping/8a.json` by this id.

## Bookmarklet

Generate the one-line bookmarklet from the file. Run this in the repository root:

```
node -e "const fs=require('fs');const s=fs.readFileSync('tools/8a-day.js','utf8').split('\n').filter(l=>!l.trim().startsWith('//')).join('\n');console.log('javascript:'+encodeURIComponent('(()=>{'+s+'})()'))"
```

Create a bookmark in the browser. Paste the printed line as its URL. Open a signed-in 8a.nu tab and click the bookmark.

- Not verified: nobody has run the bookmarklet on 8a.nu yet. The console paste is not verified on 8a.nu either; the check only covers the mapping code.
- Inference: Firefox, and other browsers, may block a bookmarklet when the page has a strict Content Security Policy. Use the console paste then.

## Check

`node tests/8a-day.check.mjs`, run from `app/`, checks the mapping and the date filter against `app/tests/fixtures/day/8a-ascents-sample.json`. It is part of `npm run test:fast` and `npm test`.
