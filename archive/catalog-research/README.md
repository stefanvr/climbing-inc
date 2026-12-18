# Catalog research archive

Reference input from climber-inc, copied on 2026-12-18. It is not a rule.
The concept, the glossary, the scenarios and `data/catalog` own the rules of
training-inc. When this archive and those documents disagree, they win.

The app build, the checks and the deploy do not read this folder. The folder
lies outside `app/src`, the TypeScript include list is `["src", "vite.config.ts"]`,
Vite bundles only imported files, and Firebase Hosting serves `dist/`.

## Sources

All paths are in `~/projects/climber-inc`. The sha is the last commit that
changed the file there (climber-inc HEAD at copy time: `e38d4c9`).

| archive file | climber-inc path | sha |
|---|---|---|
| technique-index/entries.json | planner/research/technique-index/entries.json | 85826f9 |
| technique-index/build.py | planner/research/technique-index/build.py | 85826f9 |
| technique-index/check.py | planner/research/technique-index/check.py | 85826f9 |
| technique-index/template.html | planner/research/technique-index/template.html | 85826f9 |
| technique-index/cards.json | planner/research/technique-index/cards.json | 85826f9 |
| catalogue/progression.md | catalogue/progression.md | a73d92f |
| catalogue/ladders.md | catalogue/ladders.md | 22bb5b0 |
| catalogue/warm-up.md | catalogue/warm-up.md | d56133c |
| catalogue/index.md | catalogue/index.md | d56133c |
| catalogue/fitness.md | catalogue/fitness.md | 71a8d03 |
| concept/catalog.md | planner/concept/catalog.md | dfae4ac |
| concept/catalogue-page.md | catalogue-page.md | 71d984f |
| concept/fitness-page.md | fitness-page.md | a72c908 |
| data/warmup_routines.json | planner/data/curated/fitness-catalog.json, key `warmup_routines` (value unchanged) | dfae4ac |
| drafts/climbing-catalogue-shape.md | drafts/climbing-catalogue-shape.md (redacted) | 8958126 |
| drafts/beginner-walkthrough.md | drafts/beginner-walkthrough.md (redacted) | 1a86d0b |

Every file is an unchanged copy, with three exceptions.
`data/warmup_routines.json` is the extract of one key. The two files in
`drafts/` lack the personal health details of the source: the knee question
and its references.

## Technique index page

`technique-index/index.html` is generated and git-ignored. To rebuild and check
it, run in `technique-index/`:

```
python3 build.py
python3 check.py
```

## Stays in climber-inc

These items are not copied. Read them in place.

- `inbox/MovementForClimbers` and `inbox/TrainingProgram`: third-party PDFs.
- `training-ideas.md`: the climber's own plan and notes (personal).
- `planner/research/climbing-catalogue/my-climbing-state.html`: personal state.
- `planner/research/technique-index/extract.py` and `open_points.py`: one-off
  scripts that built `entries.json` from run files in climber-inc.

## Known conflicts and notes

- `catalogue/index.md` says "An entry names no sources". `concept/01-catalog.md`
  in training-inc gives skills Sources. The concept wins.
- Note (analyst finding F2): climber-inc `page/drills.json` holds the lock state
  of each drill check (`check_status`). The training-inc drills have no such
  field. The user decides whether to restore it. Nothing in `data/` changed.
