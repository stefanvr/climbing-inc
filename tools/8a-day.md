# 8a-day

`tools/8a-day.js` copies the gym route ascents of one date from 8a.nu to the clipboard as day data (`concept/glossary.md`). The app reads that JSON in the paste box of the tab "Import" on the route logging card of Track › Session.

## Use in the console

1. Open https://www.8a.nu in the browser and sign in.
2. Open the DevTools console (F12).
3. Paste the whole content of `tools/8a-day.js` and press Enter. If the browser asks for permission to paste, allow it.
4. Enter the date (YYYY-MM-DD). The prompt shows today. Cancel stops the script.
5. A message says "<n> routes of <date> copied; <k> without result." Open Track › Session, press the tab "Import" on the route logging card, paste the clipboard into the box and press "Read".

If the clipboard is blocked, a prompt shows the JSON. Copy it from there. If the fetch fails (for example HTTP 401 or 403), a message shows the status. Sign in again and retry.

The script reads the ascents of the user `USER_SLUG`, a constant at the top of the file. It reads only the newest 50 ascents (page 0, no paging), projects included. A date older than those 50 ascents returns no rows.

## Output

```
{"source":"8a.nu","date":"YYYY-MM-DD","rows":[
  {"date","source","source_id","kind","grade","rope","result","repeat","tries",
   "name","wall","colour","colour2","comment","gym","gym_id",
   "extra":{"sector","set_at","rating","recommended","project","wall_id","zlaggable_id"}}]}
```

The rows hold the ascents of that date, the newest ascent id first.

- `source` is `8a.nu`, `kind` is `route`, `source_id` is the ascent id as text.
- `type` os, f, rp, go gives `result` `onsight`, `flash`, `redpoint`, `attempt`. `rope` is `lead`.
- `type` tr: `rope` is `top_rope`. A repeat gets `result` `redpoint`. A first top-rope send gets `result` `null`; the climber picks it in the app.
- A project ascent gets `result` `attempt`, also when it is a repeat. `rope` still follows `type`. `extra.project` is true.
- `grade` is the API grade in lower case. `repeat` is a boolean. `tries` is the raw value, or `null`. The day import ignores it, but refuses a day file with an ascent of more than 1 try (`concept/05-import.md`, Day import).
- `name` is the API `zlaggableName`; it is `null` when it equals the gym name. `wall` is `wall_name`.
- `colour` and `colour2` are `color_1` and `color_2` in upper case, or `null`.
- `comment` is the comment text as the site gives it, not trimmed or changed; a blank comment gives `null`. The script reads no `Warmup:` or `Ex:` prefix and no tag; the app parses the comment.
- `gym` is `cragName`. `gym_id` is `cragSlug`; the app finds the gym with it.
- `extra.wall_id` is the raw `wall_id`; the app looks up the wall chip with it. The other `extra` values are raw API values.

## Bookmarklet

Generate the one-line bookmarklet from the file. Run this in the repository root:

```
node -e "const fs=require('fs');const s=fs.readFileSync('tools/8a-day.js','utf8').split('\n').filter(l=>!l.trim().startsWith('//')).join('\n');console.log('javascript:'+encodeURIComponent('(()=>{'+s+'})()'))"
```

Create a bookmark in the browser. Paste the printed line as its URL. Open a signed-in 8a.nu tab and click the bookmark.

- Inference: Firefox, and other browsers, may block a bookmarklet when the page has a strict Content Security Policy. Use the console paste then.

## Check

`node tests/8a-day.check.mjs`, run from `app/`, checks the rows and the date filter against `app/tests/fixtures/day/8a-ascents-sample.json`. It is part of `npm run test:fast` and `npm test`. The files in `data/samples/logged/` are real outputs of the bookmarklets; `app/tests/route-import-samples.check.mjs` reads them as day data (I67).
