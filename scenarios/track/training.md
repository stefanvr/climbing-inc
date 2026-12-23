# Scenarios: track, Training

Training shows the training notes of one date (`concept/04-track/training.md`). The
scenarios are numbered N1 and up. The dates are fixed, and no check depends on the real
date. A "note record" is `climbers/{uid}/notes/{id}`. The checks name the skills and drills of the
fixture `app/tests/fixtures/track/training-catalog.json` (architecture, P1): the skills "Skill A" to
"Skill C" (TEST-001 to TEST-003) and the drills "Drill A" to "Drill E" (TEST-101 to TEST-105). The
real catalog passes the structure rules only.

## Cards and form

- **N1** Given Training on a date without a note and without a route. Then the date
  bar, the heading "Training notes", the line "No training notes on this date." and a
  form with the legend "Add training note" show. The form has, in this order, the groups
  Text, Routes, Drill chip, Skills and Drills, and the button "Add". Skills has one chip for each
  skill and Drills one for each drill, in catalog order, none pressed. Routes shows "No routes on this date."
  Drill chip has Warmup, Ex and None, with None pressed. `locked`
- **N2** Given a date later than the current date. Then Training shows the date bar and
  the line "Training notes can be logged on the current date or an earlier date." It shows
  no form and no card, reads nothing and stores nothing.
- **N3** Given the form on a date with two routes, with TEST-001 and TEST-104 pressed, the
  first route checked, the chip Ex pressed and the text " Note text A ". When the climber
  presses "Add", then one note record is stored with the fields and the example of
  `training.md`: id `{date}-app-1`, text "Note text A", tags ["TEST-001", "TEST-104"],
  routes with the id of that route, `skill` null, `origin` "app" and chips ["ex"]. `created`
  is an ISO time. The status line says "Added.", the card shows last in the list,
  collapsed, and the form returns to its start. The focus stays on the button "Add". A
  second note gets the number 2.
- **N4** Given a stored note with tags, a route, the chip Warmup and a text. Then its card
  is collapsed and shows the title "Training note", the titles of its tags, the mark
  "Warmup", the route line and the text. It has no text box, no checkbox and no Save. Its
  button "Edit" is at least 44 px high and wide and covers no title, tag, mark or route line,
  at 375 px and at 1200 px. A note without text shows no text. A tag that the catalog lacks
  shows its id. Notes show in the order of `created`.
- **N5** Given the card of N4. When the climber presses "Edit", then the card shows the
  editor with the stored values, plus "Save", "Cancel" and "Delete", and the focus is on
  the Text box. Another card can be open at the same time. When the climber changes the text
  and presses "Cancel", then the card is collapsed, the stored note is unchanged and the
  focus is on "Edit". When the climber removes a tag, adds another, unchecks the route,
  presses Warmup and None in turn, changes the text and presses "Save", then the record keeps
  `id`, `created`, `date`, `origin` and `skill`, stores the new values, the card is
  collapsed and shows them, and the focus is on "Edit".
- **N6** Given a stored note with a text "Keep  " (trailing space), a tag that the catalog lacks,
  a route that no longer exists and the chips ["warmup", "ex"]. When the climber changes only the
  text of the editor and saves, then the tags and the chips stay as stored and the route that
  no longer exists is dropped. When the climber presses a drill chip, the tag that the catalog
  lacks shows as one extra chip, pressed, and a save keeps it. When the climber changes only the
  tags and saves, then the text with its trailing space stays.
- **N7** Given a stored note. When the climber presses "Delete", then the note leaves the list
  and the store after the server confirms, without a question. The focus goes to the "Edit" button
  of the next card, else of the previous card, else the first control of the add form (the Text box). Given a
  failed delete. Then the card stays and "Not deleted. Try again later." shows in the card. `locked`
- **N8** Given a form without text, tag and route. When the climber presses "Add", then nothing
  is stored and the status line says "Add text, a tag or a route first." Given a text of 5001
  characters. Then a message names the length ("The text is too long: 5001 of 5000
  characters.") at the field and nothing is stored; 5000 stores. Given 17 tags or 51 routes, as the
  pure model checks them, the model gives a message and stores nothing.
- **N9** Given a failed add (no connection, or another cause). Then the status line at the button
  says "Not saved. Check the connection and try again." or "Not saved. Try again later." in the
  error style, the alert at the top stays empty, the input stays, nothing is stored later and
  the message is inside the view at 375 px after the press. The next press works. A failed
  save in an open card shows its message in that card, in the same way.
- **N10** Given two presses on "Add" in a row, before the server answers. Then one note is stored
  and the button keeps the focus. A press on "Edit", "Save", "Cancel" or "Delete" while an add
  runs does nothing. A text typed or set directly before the press, with no input event, is
  stored by "Add" and by "Save". A step to another date during a save does not end the guard.
- **N11** Given a failed read of the notes, or of the routes. Then the alert at the top shows "The
  training notes of this day did not load. Try again later."; the same line stands in place of the
  cards and the form without the alert role. A late read of an older date writes no alert and
  shows nothing. A read waits for a save of the same date. The read is a query on the date from the
  server.
- **N12** Given input in the add form and in an open card. When the climber steps to another
  date and back, leaves the view and comes back, or the page renders after another read, then the
  input is still there and the form and the card show "Not saved yet." A good add or save clears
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

The automatic notes come from a saved day import (`concept/04-track/training.md`, Automatic notes). The fixture catalog gives
TEST-001 the drills TEST-101 and TEST-102, TEST-002 the drill TEST-102, and TEST-003 the drills TEST-103 and TEST-104.

- **N20** Given saved routes with drills and chips. Then the domain gives one automatic note for each skill that lists one of their
  drills, with the id `<date>-auto-<skill>`, origin "auto", the skill, the tags (the skill, then its drills of those routes, in catalog
  order), the routes that carry one of those drills, in the order of the import, the chips of their comments (Warmup, Ex or both, in
  this order), the text "" and the nine keys. A route without a drill adds no note. Given a stored note of the same skill and date.
  Then the new routes, drills and chips join it, a route and a drill that it holds stay once, and its text, `created`, `skill` and
  `origin` stay. A second merge of the same routes changes nothing. A note of another date and a manual note are not touched. `locked`
- **N21** Given an automatic note and a manual note on a date. Then both cards show, in the order of `created`, and the card of the
  automatic note has the mark "Automatic" after its chips. "Edit" opens an editor with the Text box, "Save", "Cancel" and "Delete",
  and no group of routes, chips, skills or drills. "Save" writes the text and keeps the tags, routes and chips; "Delete" removes the
  note as for a manual note. `locked`, `PROVISIONAL: the mark and its place; the editor with the Text box only.`
- **N22** Given a stored automatic note and the note store. When a merge runs on its id, then the transaction reads the stored
  document and writes the merged record; with no stored document it writes the new record. The rules accept both. A merge on
  a date and a skill of a deleted note writes a new note. `locked`

- **N23** Given routes with raw comments, the stored `drills` and `tags` of each, the notes of a date (manual, automatic, an automatic note
  with text and one without) and the mapping and catalog of the fixture. Then the rebuild plan parses every comment again (drills, chip,
  tags). It writes each automatic note of a skill that appears with the routes, drills and chips of the new parse, in the order of the
  route list, and keeps its text. It writes a new note for a skill that has none (also one that the climber deleted). A note whose
  skill no longer appears is deleted when it has no text, and with text it is written with its skill tag only and no routes or
  chips. A manual note gets no step. A route whose parse differs from its stored `drills` or `tags` gets a patch; a route that
  agrees gets none. The note record of a write keeps `text`, `created`, `skill` and `origin`, and a second write of the same step gives the same record. `locked`,
  `PROVISIONAL: the note with text keeps its skill tag only; the routes change too.`
- **N24** Given Training on a date with routes and notes. Then the button "Rebuild notes" shows after the cards and before the form, 44 px
  high; a later date shows none. A press with a changed mapping makes the cards show the new routes, drills and chips, keeps the text,
  says "Rebuilt." and writes the new `drills` and `tags` into the route records. A failed rebuild says "Not rebuilt. Try again later."
  and leaves the cards. A press does nothing while a run goes. At 375 px the page has no horizontal scroll. `locked`,
  `PROVISIONAL: the place, the look and the wording.`
- **N25** Given an automatic note that links routes with and without a comment. Then its card shows under each route its raw comment, as
  typed (line breaks kept), and nothing for a route without a comment; a manual note card shows none. `locked`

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
  the form and of an open card is inside its card, and every button, chip and checkbox is at least 44 px high.
  A chip group has a group name and a state, and works by keyboard. Every failure message of N9 is in the view
  at 375 px.
- **N19** Given a signed-in climber with both emulators. When the climber adds, changes and deletes a note, then
  each stored document matches, and the note is still there after a reload of the page. When the climber deletes a
  route in Session, then the note that linked it no longer links it. A failed add without a connection stores
  nothing and shows its message.
