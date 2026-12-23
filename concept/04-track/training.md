# Training

Training shows the training notes of one date in Track: a card for each note, and
a form to add a manual note. A training note is a record of its own and never sits
in the session record or in a route record. The day import creates the automatic
notes (Automatic notes). The skill status is the Climbing progression of Plan
(`glossary.md`, Climbing progression).

## Scope

- Training belongs to the Track date (`index.md`, Track date) and shows the same
  date bar as Today and Session. A step on one shows the same date on the others.
- The climber logs notes on the current date and on an earlier date. On a later
  date Training shows one line in place of the cards and the form: "Training notes
  can be logged on the current date or an earlier date." `PROVISIONAL: the wording of this line.`
- Training needs a network (`index.md`, Common log rules). A failed add, change or
  delete shows the same messages as Today, Session and Routes, and writes nothing
  later.
- A training note has a date, a text, tags, linked routes and drill chips. The tags
  are skills and drills of the training catalog. The linked routes are logged routes
  of the date of the note. A drill chip is Warmup or Ex.
- A date holds many notes.

## Note cards

- The heading "Training notes" stands above the cards. A card shows for each
  note, in creation order (`created`, then the number at the end of the id), the
  title "Training note", the tags, the drill chips as marks, the linked routes as
  route lines, and the text when it has text. A tag shows the title of its skill
  or drill; a tag that the catalog lacks shows its id.
- A date without a note shows "No training notes on this date."
- A card is collapsed. It has a button "Edit", with a pencil glyph, at the top
  right. The button covers no title, tag, mark or route line.
- "Edit" opens the card into the editor: the fields of the add form with the stored
  values, and the buttons "Save", "Cancel" and "Delete". The focus goes to the Text
  box. Several cards can be open at once. A card that is open with no change collapses
  when the date shows again.
- "Save" writes only the fields that the climber changed. Every other stored value stays,
  also a value that the editor does not show. A good save collapses the card and
  puts the focus on its "Edit" button. "Cancel" collapses the card without a change,
  also with the same focus.
- "Delete" removes the note at once, without a question, after the server confirms.
  The focus goes to the "Edit" button of the next card, else of the previous card,
  else the first control of the add form. A failed delete leaves the card and shows
  "Not deleted. Check the connection and try again." or "Not deleted. Try again
  later." in the card. `PROVISIONAL: the wording of the delete messages.`
- A change of a note that another device deleted stores nothing and says "Not saved.
  This note no longer exists." `PROVISIONAL: the wording of this line.`
- A note that holds no text, no tag and no route is not saved: "Add text, a tag or a
  route first."

## Form

The form has the legend "Add training note" and these groups in this order: Text,
Routes, Drill chip, Skills and Drills, then the button "Add" with a status line.
The editor of a card shows the same groups in the same order. `locked`

- Skills and Drills: one chip for each skill and each drill of the training
  catalog, in catalog order, with the title as text. A chip has the state
  pressed or not. A second press clears it. A tag that the form holds and that no
  chip offers shows as one extra chip in Skills, pressed.
- Routes: one checkbox for each logged route of the date, in the order of the
  route list, with the route line as label. A date without a route shows "No routes
  on this date." A linked route that no longer exists shows nothing, and the next
  save of that note drops it.
- Drill chip: the chips Warmup, Ex and None, one pressed. None is pressed at the
  start. A note holds the chips as a list, none, one or both. The form shows the first
  of the list, and a save writes the list that the climber chose.
- Text: a text box. The text is trimmed. A text over 5000 characters gives a message
  at the field ("The text is too long: 5001 of 5000 characters.") and the button does nothing
  until the text fits.
- A note holds at most 16 tags and at most 50 routes. A further tag or route gives a
  message at the group, and "Add" and "Save" do nothing until the note fits.
- A good add says "Added." in the status line, the new card shows last and collapsed,
  and the form returns to its start without moving the focus. A failed one keeps the
  input and shows its message in the status line next to the button, in the error
  style. A message goes away at the next press or the next change of the form.
- A press does nothing while an add, a change or a delete runs for the date that
  shows. A step to another date does not end the guard of a run for the old date. A
  value typed or set directly before the press counts, also with no input event.

## Reads

- The cards come from the server by a query on `date`, each time a date shows. A
  read of the notes waits until the saves of that date have ended, and so does the
  read of the routes of that date, which comes first. The list changes only after
  the server confirms an add, a change or a delete.
- A failed read of the notes or of the routes shows "The training notes of this day
  did not load. Try again later." in the alert at the top, and as a plain line (no
  alert role) in place of the cards and the form. A late read never lands in
  another date and never writes the alert for another date.
- While the notes load, Training shows its heading only.
- A stored note that the app never writes (a text that is no text, a chip out of its
  list, a tag that is no text, a missing key) does not lock the date. The card shows
  what the app can read, shows the rest as empty, and writes one console error for the
  note. A change keeps the values that the app cannot read. A value that is no object
  is no note.
- Notes of both origins show, in the same order (`created`, then the number at the end of the id; an
  automatic note has no number and comes after the manual notes of the same `created`).

## Automatic notes

Saving a day import (`05-import.md`, Day import) creates the automatic notes of its date. `locked`
(2026-12-23, `decisions.md`), except where a line says `PROVISIONAL`.

- One automatic note for each skill of the drills of the saved routes. The skill of a drill is the skill
  of the training catalog that lists it. A route without a drill adds nothing: the mapping entries "free"
  and "fast" name no drill, and "fast" stays in the comment of the route. The comments CL and FFL stay on
  the route, not in the note.
- A date holds at most one automatic note for each skill. A later import adds its routes, drills and chips
  to that note.
- An automatic note holds the skill in `skill`, `origin` "auto", the id `<date>-auto-<skill id>`, and the
  tags: the skill and its drills of the saved routes, in catalog order. Its `routes` are the saved routes
  that carry one of its drills, in the order of the import. Its `chips` are Warmup for the prefix
  `Warmup:` or `Warm-up:` of the comment of such a route and Ex for the prefix `Ex:`; the note holds each
  chip that one of its routes gives. `PROVISIONAL: "Warm-up:" gives Warmup.` It starts with the text "".
- The climber edits only the text of an automatic note. Its editor shows the Text box with "Save",
  "Cancel" and "Delete", and no group of routes, chips, skills or drills. "Delete" works as for a manual note.
- The card of an automatic note has the title "Training note" and the mark "Automatic" after its chips. Under each
  linked route it shows the raw comment of that route, as typed, and nothing for a route without a comment. The notes
  show in the order of `created`. `PROVISIONAL: the title "Training note" for an automatic note; the order rule (an
  automatic note has no number in its id and comes after the manual notes of the same created); the mark "Automatic"
  and its place; the editor with the Text box only.`
- Only a route that the date did not hold before the save adds to a note. A re-import of a route that the
  date holds adds nothing, so after the climber deletes an automatic note, a re-import of the same routes
  creates no new note. A new route creates or extends the note of its skill, also after a delete.
  `PROVISIONAL: not yet confirmed by the user.`
- The add form and a change of a route create no note and change no note. `PROVISIONAL: not yet confirmed by the user.`
- A deleted route leaves each note that links it, an automatic note too (Deleted routes), and an automatic note with
  no route and no text goes. `PROVISIONAL: the rule of the deleted route applies to an automatic note, not yet
  confirmed by the user.`
- The notes are written after the routes of the save, one write for each skill. A failed note write says
  so in the result line of the import (`05-import.md`, Day import); the routes stay saved, and "Rebuild notes"
  repairs the notes. `PROVISIONAL: the failure line.`
- The app stores the automatic notes; it does not derive them each time Training shows. `locked` (2026-12-23)

### Rebuild notes

- Training shows the button "Rebuild notes" for the date that shows, with a status line next to it, after the cards and
  before the form. A later date shows neither. `PROVISIONAL: the place and the look of the button, and the status line.`
- A press reads the routes and the notes of the date from the server and parses every route again from its raw
  `comment`, with the current mapping and the current catalog, as the import does (`05-import.md`, Day import). Each
  automatic note of the date then holds the routes, drills and chips of the new parse; its text stays. A deleted
  automatic note comes back when its routes still give it. `locked` (2026-12-23)
- An automatic note whose skill no longer appears goes when it has no text. With text it stays with its text and its
  skill tag, with no routes, no drills and no chips. `locked` (the goes), `PROVISIONAL: the note with text stays
  with its skill tag only.`
- The rebuild also writes the new `drills` and `tags` into the route records whose parse differs, so that the route and
  the note agree. Nothing else in the app reads `drills` and `tags` of a route. `PROVISIONAL: the routes change too.`
- The rebuild touches no manual note. A press does nothing while an add, a change, a delete or a rebuild runs for the
  date. The status line says "Rebuilt." after a good run, and "Not rebuilt. Check the connection and try again." or
  "Not rebuilt. Try again later." after a failed one; then the cards stay as they were. `PROVISIONAL: the wording.`
- The rebuild is the way to re-parse after a new mapping entry or a corrected comment, and to repair a failed note
  write of an import.

## Unsaved input

- The input of the add form and of each open card stays in memory by date until it
  is stored or the app closes. It survives a step to another date, another view, and a
  render from another read. A form or a card with input that differs from its start
  shows "Not saved yet."
- A change keeps with its input the note that it started from, and compares against
  that note: a field that the climber did not touch stays as the server holds it,
  also after another device changed it meanwhile. A note that is gone when the date
  shows again drops its input. `PROVISIONAL: the input of a deleted note is dropped.`
- A good add or save clears the input that it stored. Input that the climber typed during the
  save stays.
- A failure after the climber left the date shows later in the alert at the top, with
  the date ("Fri 25 Dec 2026, training note: Not saved. Try again later.").

## Note record

- One note is one document: `climbers/{uid}/notes/{id}`. The id of a manual note is
  `{date}-app-{n}`: the date, "app", and one more than the highest number of the
  manual notes of that date that the app knows, or the next free number when that id
  exists. The app creates the document in a transaction that reads the id, so that
  two devices never write the same note.
- The fields, all present: `id`, `date`, `text` ("" when empty), `tags` (ids of skills
  and drills of the training catalog, skills first, each in catalog order), `routes`
  (ids of routes of the same date, in the order of the route list), `created` (the time
  of the first save, an ISO time, never changed), `skill` (null for a manual note),
  `origin` ("app" for a manual note, "auto" for an automatic note) and `chips` (a list
  of "warmup" and "ex", in this order). `id` is the id of the document and `date` is
  the date of the note.
- The security rules let only the signed-in owner read, create, update and delete a
  note. They check that the keys are exactly the nine above, that `date` is a valid date
  that is not later than tomorrow in the time zone UTC+14 and that the id starts with
  it and a dash, that `id` equals the key, origin "app" or "auto", a text of at most
  5000 characters, at most 16 tags that are texts of 1 to 20 characters, at most 50 routes,
  chips from the list, and a `created` of the form of an ISO time. An update keeps `date`,
  `origin`, `skill` and `created`. The rules cannot read the catalog: the app checks that
  each tag is an id of the catalog and that each route exists.

Example (fixture items):

```
climbers/{uid}/notes/2026-12-22-app-1
{ id: "2026-12-22-app-1", date: "2026-12-22", text: "Note text A", tags: ["TEST-001", "TEST-104"],
  routes: ["2026-12-22-app-1"], created: "2026-12-22T18:30:12.345Z", skill: null, origin: "app",
  chips: ["ex"] }
```

## Deleted routes

When the climber deletes a route in Session, the route leaves each note of its date
that links it, in the same transaction as the delete (`routes.md`, Change and delete).
A note that then has no routes and no text goes.

## States

- A control is at least 44 px high and wide. Every control stays inside its card at 375,
  360 and 320 px, and the page has no horizontal scroll, in light and in dark.
- A chip group has a group name and a state, and works by keyboard. A control that the
  climber used keeps the keyboard focus, except where this part names a move.
- A failure message stands where the climber looks: in the status line next to the
  pressed button, or in the card.
