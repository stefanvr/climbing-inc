# Training Catalogue page

A second page, next to the plan page (`page.md`). Each item has a status:
`given`, `proposed`, `open` or `locked`.

- Title and h1: "Training Catalogue". `locked`
- The page has one view and no top navigation bar. `locked`
- Look: the design tokens, fonts and hero of the plan page, in light and dark.
  `locked`
- Under the title, one line: "No techniques yet. Each technique moves in
  after its walk-through evaluation." The line shows only when
  `techniques.json` holds no technique. `locked`
- Under the title, a button "← Plan" opens the plan page. `proposed`
  `PROVISIONAL: label chosen by the director`
- The plan page opens the catalogue with the "Training Catalogue →" button
  on its Exercises view (`page.md` › Exercises). `locked` (user decision
  2026-12-12)
- Data model: techniques and drills are separate records in two files,
  served beside the page and fetched by relative URL: `techniques.json` and
  `drills.json`. A drill has its own id and links to many techniques. A
  technique lists the ids of its drills in order. `locked`
- Drill ids have the form DRILL-nnn. `PROVISIONAL: ids chosen by the director`
- A drill has the fields id, title, short, long (sentences), check and status.
  The fields long and check each carry their own status. `locked`
- If the data files do not load, the page shows one line that the catalogue
  data did not load. `proposed`
  `PROVISIONAL: behaviour chosen by the director`
- Every technique entry uses this format: the technique card, the entry layout
  and the drill card below. `locked`
- Each technique shows as one card: from the name to the source note, with a
  border and the surface background, on the page background. `locked`
- Entry layout of a technique, in this order. `locked`
  1. The name as heading, and the category as a small label.
  2. The stage line.
  3. The description, as plain text.
  4. Section "What to look at": the look-at lines as plain bullets.
  5. Section "Drills": one line "title: short" per drill, with the title in
     bold. A tap or click opens the drill in place as a card. The card has two
     sections: a grey description section with the long sentences as plain
     bullets, and a teal check section with the line "Check: <check>". The
     drill is closed by default and works with keyboard and screen reader.
  6. Section "Common errors": plain bullets.
  7. Section "Sources", at the bottom: each source as a link that opens in a
     new tab, then the source note.
- The entry shows no source marks, no next steps, no aliases and no "Your
  input". `locked`
- A field with status proposed shows the small label "proposed" next to it and
  looks greyed, as in the Exercises view of the plan page. Inside a drill card
  both sections carry a colour, so a proposed field shows the label only, with
  no greyed text. `locked`
- Colours of the drill card: the grey section uses the token `--holiday`, the
  teal section uses the token `--tint`. `locked`
- Glance goal: with all drills closed, one look reads the stage, the look-at
  lines, the drill titles and the errors. The detail sits in the drill cards.
  `locked`
