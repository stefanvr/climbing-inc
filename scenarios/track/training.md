# Scenarios: track, Training

Training shows the training notes of one date (`concept/04-track/training.md`). The
scenarios are numbered N1 and up. The dates are fixed, and no check depends on the real
date. A "note record" is `climbers/{uid}/notes/{id}`. The checks name the skills and drills of the
fixture `app/tests/fixtures/track/training-catalog.json` (architecture, P1): the skills "Skill A" to
"Skill C" (TEST-001 to TEST-003) and the drills "Drill A" to "Drill E" (TEST-101 to TEST-105). The
real catalog passes the structure rules only.

## Cards and form

- **N1** Given Training on a date without a note and without a route. Then the date
  bar, the heading "Training notes", the line "No training notes on this date." and below them the chip "Add"
  show, not pressed, and no card shows. A press on "Add" shows the card with the title "Training note", the group Text,
  the groups "Skills and drills" and "Approach" (N32), the button "Save" and a status line. The card has no "Cancel", no
  "Delete", and no group of routes. `locked`, `PROVISIONAL: a press on the pressed chip hides the card (N31).`
- **N2** Given a date later than the current date. Then Training shows the date bar and
  the line "Training notes can be logged on the current date or an earlier date." It shows
  no form and no card, reads nothing and stores nothing.
- **N30** Given Training. When the climber picks a date in the date input of the date bar (T52), then Training shows the notes
  of the picked date, reads them, reports it as the Track date and keeps the focus on the date control. Given a later date, then
  it shows the line of N2. `locked`
- **N31** Given Training on a current or an earlier date. Then the chip "Add" is not pressed at the start and the add card is
  hidden. A press on "Add" presses it, shows the add card and keeps the focus on the chip. A second press unpresses it and hides
  the card; the typed text stays, and "Not saved yet." shows when the card opens again. The choice stays while the view lives,
  also across a step to another date. A new show of the view starts with the chip not pressed. The chip is a pill, at least 44 px
  high. `PROVISIONAL: a press on the pressed chip unpresses it and hides the card.`
- **N3** Given the add card on a date with the text " Note text A ". When the climber
  presses "Save", then one note record is stored with the fields of
  `training.md`: id `{date}-app-1`, text "Note text A", tags [], routes [],
  `skill` null, `origin` "app" and chips [] (no skill, drill or approach pressed; N33 stores them). `created`
  is an ISO time. The add card hides, the chip "Add" is unpressed, the new note shows last in the list,
  collapsed, and the card is at its start when it opens again. The focus goes to the chip "Add". A
  second note gets the number 2.
- **N4** Given a stored note with tags, a route, the chip Warmup and a text. Then its card
  is collapsed and shows the title "Training note", the titles of its tags, the mark
  "Warmup", the route line and the text. It has no text box and no Save. Its
  button "Edit" is at least 44 px high and wide and covers no title, tag, mark or route line,
  at 375 px and at 1200 px. A note without text shows no text. A tag that the catalog lacks
  shows its id. Notes show in the order of `created`.
- **N5** Given the card of N4. When the climber presses "Edit", then the card shows the
  editor with the Text box, "Save", "Cancel" and "Delete", and no group of routes (a manual note shows the groups of N34),
  and the focus is on the Text box. Another card can be open at the same time.
  When the climber changes the text and presses "Cancel", then the card is collapsed, the stored note
  is unchanged and the focus is on "Edit". When the climber changes the text and presses "Save", then the
  record keeps `id`, `created`, `date`, `origin`, `skill`, `tags`, `routes` and `chips` (when the climber did not touch the chips), stores the new
  text, the card is collapsed and shows it, and the focus is on "Edit". `locked`,
  `PROVISIONAL: the editor keeps the stored routes, tags and chips.`
- **N6** Given a stored note with a text "Keep  " (trailing space), a tag that the catalog lacks,
  a route that no longer exists and the chips ["warmup", "ex"]. When the climber changes the
  text of the editor and saves, then the tags, the routes (the route that no longer exists too) and
  the chips stay as stored. When the climber opens the editor and saves with no change, then the text with
  its trailing space stays.
- **N7** Given a stored note. When the climber presses "Delete", then the note leaves the list
  and the store after the server confirms, without a question. The focus goes to the "Edit" button
  of the next card, else of the previous card, else the chip "Add". Given a
  failed delete. Then the card stays and "Not deleted. Try again later." shows in the card. `locked`
- **N8** Given the add card without text. When the climber presses "Save", then nothing
  is stored and the status line says "Add text first." Given a text of 5001
  characters. Then a message names the length ("The text is too long: 5001 of 5000
  characters.") at the field and nothing is stored; 5000 stores. Given 17 tags or 51 routes, as the
  pure model checks them, the model gives a message and stores nothing. `PROVISIONAL: the wording of the first line.`
- **N9** Given a failed Save of the add card (no connection, or another cause). Then the status line at the button
  says "Not saved. Check the connection and try again." or "Not saved. Try again later." in the
  error style, the alert at the top stays empty, the input stays, nothing is stored later and
  the message is inside the view at 375 px after the press. The next press works. A failed
  save in an open card shows its message in that card, in the same way.
- **N10** Given two presses on "Save" of the add card in a row, before the server answers. Then one note is stored
  and the button keeps the focus. A press on "Edit", "Save", "Cancel" or "Delete" while an add
  runs does nothing. A text typed or set directly before the press, with no input event, is
  stored by the "Save" of the add card and by the "Save" of a note card. A step to another date during a save does not end the guard.
- **N11** Given a failed read of the notes, or of the routes. Then the alert at the top shows "The
  training notes of this day did not load. Try again later."; the same line stands in place of the
  cards and the form without the alert role. A late read of an older date writes no alert and
  shows nothing. A read waits for a save of the same date. The read is a query on the date from the
  server.
- **N12** Given input in the add card, also while it is hidden, and in an open card. When the climber steps to another
  date and back, leaves the view and comes back, or the page renders after another read, then the
  input is still there and the add card (when it shows) and the card show "Not saved yet." A good add or save clears
  the input that it stored. A restored change compares against the note that it started from:
  a field that another device changed meanwhile, and that the climber did not touch, stays as the
  server holds it. A note that another device deleted drops its input, and a save of a change of
  it stores nothing and says "Not saved. This note no longer exists."
- **N13** Given a save that fails after the climber stepped to another date or left the view. Then the
  alert at the top shows the failure with the date and the words "training note" ("Fri 25 Dec 2026,
  training note: Not saved. Try again later."), also in the next view, and the input stays.
- **N14** Given a stored note with data that the app never writes (a text that is a number, a chip
  "kayak", a tag that is a number, a missing key) and a stored value that is no object. Then the
  date shows what can be read, the rest as empty, never "undefined", one console error for the note,
  and the other notes and the form work. A change that does not touch the field keeps the stored value.

## Record and rules

- **N15** The note record has exactly the nine keys id, date, text, tags, routes, created, skill,
  origin and chips. Three devices that add a note to the same date at the same time get three ids and
  three notes. A deleted number below the highest is not reused. The read by date gives the notes of
  that date only. A change keeps `created`; a change of a deleted note rejects with the code
  "note-gone" and writes nothing.
- **N16** The security rules let the owner read, create, update and delete a note of the climber and
  nobody else. They refuse a date that is no date, a date that differs from the id prefix, a date far
  in the future, an extra key, a missing key, an origin out of its list, a text of 5001 characters, 17 tags,
  a tag that is no text or has 21 characters, 51 routes, a chip out of its list, a text that is no text, and a `created` that is no ISO time. They pass the
  limits (5000, 16, 50). An update that changes the date, the origin, the skill or `created` is refused.

## Automatic notes

The automatic note comes from a saved day import (`concept/04-track/training.md`, Automatic notes). The fixture catalog gives
TEST-001 the drills TEST-101 and TEST-102, TEST-002 the drill TEST-102, and TEST-003 the drills TEST-103 and TEST-104.

- **N20** Given saved routes with drills and approaches. Then the domain gives one automatic note for the date, with the id
  `<date>-auto`, origin "auto", `skill` null, the routes (every saved route, also one without a drill, in the order of the import),
  the tags (the drills of those routes and the skills that list them, in catalog order, at most 16), the approaches of their comments
  (Warmup, Ex or both, in this order, as chips), the text "" and the nine keys. Given no route, then the domain gives no note. Given a stored
  note of the same date. Then the new routes, tags and chips join it, a route and a tag that it holds stay once, and its text, `created`, `skill`
  and `origin` stay. A second merge of the same routes changes nothing. A note of another date and a manual note are not touched. `locked`,
  `PROVISIONAL: the id, the union of tags and chips, skill null, the cut at 16 tags.`
- **N21** Given an automatic note and a manual note on a date. Then both cards show, in the order of `created`. The card of the
  automatic note has the title "Training note" and the mark "Automatic", and no tag and no approach mark at note level. "Edit" opens
  an editor with the Text box, "Save", "Cancel" and "Delete", and no group of routes, approach, skills or drills. "Save" writes the text and
  keeps the tags, routes and chips; "Delete" removes the note as for a manual note. `locked`, `PROVISIONAL: the mark and its place.`
- **N22** Given a stored automatic note and the note store. When a merge runs on its id, then the transaction reads the stored
  document and writes the merged record; with no stored document it writes the new record. The rules accept both. A merge on
  the date of a deleted note writes a new note. `locked`
- **N23** Given routes with raw comments, the stored `drills` and `tags` of each, the notes of a date (manual, an automatic note
  `<date>-auto` with text, one without, an automatic note for one skill with another id) and the mapping and catalog of the
  fixture. Then the rebuild plan parses every comment again (drills, approach, tags). It writes the note `<date>-auto` with every route of
  the date, in the order of the route list, the tags and chips of the new parse, and keeps its text; it writes a new note when the date
  has none (also one that the climber deleted). A date without a route: the note is deleted when it has no text, and with text it is
  written with no routes, tags or chips. A note with another id is deleted when it has no text and gets no step with text. A manual note gets no step. A route
  whose parse differs from its stored `drills` or `tags` gets a patch; a route that agrees gets none. The note record of a write keeps
  `text`, `created`, `skill` and `origin`, and a second write of the same step gives the same record. `locked`,
  `PROVISIONAL: the note with text stays; the routes change too; the rule for a note with another id.`
- **N24** Given Training on a date with routes and notes. Then the icon button "Rebuild notes" (accessible name and title "Rebuild notes",
  glyph ↻) shows in the row of the heading "Training notes", right of the heading, 44 px high and wide, and does not cover the heading text;
  a later date shows none. A press with a changed mapping makes the card show the new routes, tags and chips, keeps the text,
  says "Rebuilt." in the status line under the heading row and writes the new `drills` and `tags` into the route records. A failed rebuild
  says "Not rebuilt. Try again later." and leaves the cards. A press does nothing while a run goes. At 375 px the page has no
  horizontal scroll. `locked`, `PROVISIONAL: the glyph, the status line under the heading row and the wording.`
- **N25** Given an automatic note that links routes with and without a comment. Then its route lines show no raw comment (the note and the scores
  show as line 4, N28); a manual note card shows no comment either. `locked`
- **N26** Given an automatic note that links four routes: one with the comment "Warmup: <a drill>", one with "Ex: <two drills>", one with a
  plain comment and one with no comment, and the route records with their `drills`. Then each route line has: line 1 the result dot, the grade
  and the rope, and the mark Warmup or Ex at the right end of the same line (none for a route with no approach); line 2 the name, wall and
  colour; line 3 the skill chips of the drills of the route, then its drill chips (each skill and drill once, in catalog order; the skill chip has a solid
  outline, the drill chip a dashed outline), and no line 3 for a route with no drill; line 4 only for a note (N28). The card holds no tag and no
  approach mark at note level. At 375 px, in light and dark, the page has no horizontal scroll and no line sticks out of the card. `locked`,
  `PROVISIONAL: the look of the lines.`
- **N27** Given a manual note stored with tags, routes and chips. Then its card shows them as in N4, and its editor shows the Text box and the groups of
  N32, with its tags and approaches pressed (N34). "Save" with no change to the chips keeps its routes, tags and chips. Given an automatic
  note, then its editor shows the Text box only (N35). `locked`
- **N28** Given an automatic note that links routes with the scores `lead_confidence` 3 and `fall_fear` 2 and a drill comment with a "Note:" line; with a
  long plain comment; with a score and no note. Then each route line shows the chips "FFL 2" and "CL 3" (the labels and accessible names of R26),
  in that order, right-aligned at the right end of line 2, under the approach mark; and its note as line 4 below the chips line, in the
  text colour, at most two lines with an ellipsis, with the full text as the title; the note line holds no chip. A line with a score and no note
  shows the chips only. At 375 px, in light and dark, the page has no horizontal scroll. `locked`, `PROVISIONAL: the two-line limit.`
- **N29** Given an automatic note that links routes with no note and no valid score (a drill comment, tags only, no comment). Then their route lines
  have no line 4 and keep their layout. `locked`

## Tags and approaches of a manual note

- **N32** Given the add card. Then the group "Skills and drills" shows one toggle chip (L21) for each skill and each drill of the training catalog, in
  groups by skill in catalog order: the chip of a skill, and on the row under it the chips of the drills that the skill lists, in catalog
  order. A skill chip has a solid outline and a drill chip a dashed outline. The group "Approach" shows the toggle chips "Warmup" and "Ex", in this
  order. No chip is pressed at the start. The card has no group of routes. At 375 px, in light and dark, the page has no horizontal scroll
  and every chip is at least 44 px high. `locked` (2026-12-25), `PROVISIONAL: the group labels "Skills and drills" and "Approach".`
- **N33** Given the add card with no text, and the chips of a drill, of a skill and of Ex and Warmup pressed in any order. When the climber presses
  "Save", then the stored note has `tags` with the pressed skills first and the pressed drills after them, each in catalog order, and `chips`
  ["warmup", "ex"], whatever the order of the presses. A note with a tag and no text is stored. A note with an approach and no text is not
  stored: "Add text first." `locked`, `PROVISIONAL: an approach alone is no content.`
- **N34** Given a manual note stored with tags and chips. When the climber presses "Edit", then the editor shows the Text box, the group "Skills and drills" and the group
  "Approach", with the chips of the stored tags and approaches pressed. When the climber changes the chips and saves, then the record stores the new
  `tags` and `chips` in the order of N33, keeps `routes`, `id`, `created`, `date`, `origin` and `skill`, and the card shows them. A tag that the catalog lacks stays in
  `tags`. "Cancel" keeps the stored note. A change of a chip only shows "Not saved yet." `locked`, `PROVISIONAL: a tag that the catalog lacks stays on save.`
- **N35** Given an automatic note. When the climber presses "Edit", then the editor shows the Text box only, with no chip. `locked`
- **N36** Given the add card. When the climber presses the chip of a drill, then only that chip is pressed and the chip of its skill stays as it was; when the climber
  presses the chip of a skill, then the chips of its drills stay as they were. A second press unpresses the chip. `locked`
- **N37** Given the editor of a manual note that stores 9 tags that the catalog lacks, with 8 catalog chips pressed (17 tags). When the climber presses "Save",
  then nothing is sent or stored, the status line of the card says "A note holds at most 16 skills and drills. Release one first." in the error
  style, and the card stays open with its input. When the climber releases a chip, then the message goes, and "Save" stores 16 tags. The add card with
  8 chips pressed saves. `locked` (2026-12-25), `PROVISIONAL: the wording of the line.`

## Deleted routes

- **N17** Given two notes on a date that link the route A and the route B, a third note that links only A
  and has no text, and a note on another date that links the id of A. When the climber deletes the route A in
  Session, then in the same transaction the route A leaves the two first notes, the third note goes, and the
  note of the other date stays. When the climber then deletes the route B, then the first note stays with no
  routes when it has text, and the second note goes when it has no text. Given a failed delete. Then the route
  and the notes stay as they were. A note that the app cannot write back (a text of 5001 characters) keeps the dead
  route id and the route is still deleted.

## Layout and the signed-in page

- **N18** At 375, 360 and 320 px, in light and in dark, the page has no horizontal scroll, every control of
  the form and of an open card is inside its card, and every button is at least 44 px high.
  Every failure message of N9 is in the view
  at 375 px.
- **N19** Given a signed-in climber with both emulators. When the climber adds, changes and deletes a note, then
  each stored document matches, and the note is still there after a reload of the page. When the climber deletes a
  route in Session, then the note that linked it no longer links it. A failed add without a connection stores
  nothing and shows its message.
