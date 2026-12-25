# Training

Training shows the training notes of one date in Track: a card for each note, and
a form to add a manual note with text, skills, drills and approaches. A training note is a record of its own and never sits
in the session record or in a route record. The day import creates the automatic
note of its date (Automatic notes). The climber assigns skills, drills and approaches to a manual note
(Form); the assignment of routes is not part of the app yet (backlog #113). The skill status is the Climbing progression of Plan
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
- A training note has a date, a text, tags, linked routes and approaches. The tags
  are skills and drills of the training catalog. The linked routes are logged routes
  of the date of the note. An approach is Warmup or Ex (`glossary.md`, Approach). The record
  stores the approaches in `chips`.
- A date holds many manual notes and at most one automatic note.

## Note cards

- The heading "Training notes" stands above the cards. A card shows for each
  note, in creation order (`created`, then the number at the end of the id), the
  title "Training note", the tags, the approaches as marks, the linked routes as
  route lines, and the text when it has text. A tag shows the title of its skill
  or drill; a tag that the catalog lacks shows its id. The card of an automatic note
  differs (Automatic notes).
- A date without a note shows "No training notes on this date."
- A card is collapsed. It has a button "Edit", with a pencil glyph, at the top
  right. The button covers no title, tag, mark or route line.
- "Edit" opens the card into the editor: the Text box with the stored text, and the
  buttons "Save", "Cancel" and "Delete". The focus goes to the Text box. The editor of
  an automatic note shows the Text box only. The editor of a manual note shows the same inputs as the add form (Form),
  preset from the stored note. Several cards can be open at
  once. A card that is open with no change collapses when the date shows again.
- "Save" writes only what the climber changed: the text, the tags or the approaches. Every other stored value stays
  (routes, and the tags and approaches of an automatic note), also a value that the editor does not show, such as a tag that the catalog lacks. `PROVISIONAL: a stored
  manual note keeps its routes on save, also a route that no longer exists; a tag that the catalog lacks stays in the note on save.` A good save collapses the card and
  puts the focus on its "Edit" button. "Cancel" collapses the card without a change,
  also with the same focus.
- "Delete" removes the note at once, without a question, after the server confirms.
  The focus goes to the "Edit" button of the next card, else of the previous card,
  else the chip "Add". A failed delete leaves the card and shows
  "Not deleted. Check the connection and try again." or "Not deleted. Try again
  later." in the card. `PROVISIONAL: the wording of the delete messages.`
- A change of a note that another device deleted stores nothing and says "Not saved.
  This note no longer exists." `PROVISIONAL: the wording of this line.`
- A note that holds no text, no tag and no route is not saved: "Add text first." An approach alone does not count.
  `PROVISIONAL: the wording of this line; an approach alone is no content.`

## Form

Under the cards and the empty line stands the chip "Add" (a pill, 44 px high, as the chip "Add" of Session ›
Routes). At each show of the view it is not pressed and no card shows. A press presses it and shows the add card; a
second press unpresses it and hides the card. The choice stays while the view lives, also across a date step. A
press keeps the focus on the chip. `PROVISIONAL: a press on the pressed chip unpresses it and hides the card.`

The add card has the title "Training note", the group Text, the group "Skills and drills", the group "Approach", then the
button "Save" with a status line. It has no "Cancel" and no "Delete". Hiding the card keeps the typed text, the tags and the
approaches, and "Not saved yet." shows when it opens again. It has no group for routes (backlog #113). A manual note that the
form adds has no route. `locked` (2026-12-25, `decisions.md`), `PROVISIONAL: the group labels "Skills and drills" and "Approach".`
The editor of a manual note has the same groups (Note cards).

- Skills and drills: toggle chips (`scenarios/style.md`, L21), one for each skill and each drill of the training catalog.
  The chips are in groups by skill, in catalog order: the chip of a skill, and on the row under it the chips of the drills
  that the skill lists, in catalog order. A drill that no skill lists comes last, in a row of its own. `PROVISIONAL: the place of a drill that no skill lists.` A drill that two skills list shows in both rows, with the same state. A skill chip has a solid outline and a drill chip a dashed outline, as the chips of a
  route line (Automatic notes). Each chip toggles only itself: a drill and its skill are independent. A chip is pressed
  when the note holds its tag.
- Approach: the toggle chips "Warmup" and "Ex", in this order (`glossary.md`, Approach). A chip is pressed when the note holds
  the approach.

- Text: a text box. The text is trimmed. A text over 5000 characters gives a message
  at the field ("The text is too long: 5001 of 5000 characters.") and the button does nothing
  until the text fits.
- A note holds at most 16 tags (the rules). A "Save" of a form that would hold more, counting the pressed chips and the stored tags that the
  catalog lacks, stores nothing and sends nothing; the status line next to the button says "A note holds at most 16 skills and drills. Release one
  first." in the error style. The input stays. `locked` (2026-12-25), `PROVISIONAL: the wording of the line.` The editor of a manual note
  says it in its own status line.
- A good Save hides the add card and unpresses the chip. The new card shows last and collapsed, the card is at its
  start when it opens again, and the focus goes to the chip. A failed one keeps the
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

Saving a day import (`05-import.md`, Day import) creates or extends the automatic note of its date. `locked`
(2026-12-23, `decisions.md`), except where a line says `PROVISIONAL`.

- A date holds at most one automatic note, one for the session of the date. It lists every route of the date that an
  import saved, also a route without a drill. A later import adds its routes to it; its text stays. A route that the
  add form of Routes logged is not in it. `PROVISIONAL: the note lists the routes that an import saved.`
- The automatic note holds the id `<date>-auto`, `origin` "auto", `skill` null, `text` "" at the start, `routes`: the
  saved routes in the order of the import, `tags`: the union of the drills of those routes and the skills of those
  drills (the skill of a drill is the skill of the training catalog that lists it), in catalog order, and `chips`: the
  union of the approaches of those routes. The note keeps at most 16 tags (the limit of the rules); a further tag is not in the note, and the
  route lines still show their chips. `PROVISIONAL: the id, the union of tags and chips, skill null, and the cut at 16 tags.`
- The approach of a route is Warmup for the prefix `Warmup:` or `Warm-up:` of its comment, Ex for the prefix `Ex:`, else
  none. `PROVISIONAL: "Warm-up:" gives Warmup.` The drills of a route come from its comment and the mapping
  (`05-import.md`); the mapping entries "free" and "fast" name no drill, and "fast" stays in the comment. The comments CL and FFL stay on the route.
- The climber edits only the text of an automatic note. Its editor shows the Text box with "Save", "Cancel" and
  "Delete". "Delete" works as for a manual note. A manual note has the full editor (Note cards).
- The card of an automatic note has the title "Training note" and the mark "Automatic", and no skill, drill or approach chips
  at note level. Under the title it shows one route line for each linked route, in the order of `routes`, then the text
  when it has text. The notes show in the order of `created`. `PROVISIONAL: the title "Training note"; the order rule (an
  automatic note has no number in its id and comes after the manual notes of the same created); the mark "Automatic"
  and its place.`
- A route line of the automatic note (layout A) has these lines, from the route record (`drills`, `comment`) and the
  training catalog:
  1. The result dot, the grade and the rope as in Session, and the approach of the route (Warmup or Ex) as a mark at the
     right end of the same line. A route with no approach has no mark.
  2. The name, wall and colour of the route, as in Session (the colour is a colour dot, `routes.md`).
  3. The skill chips of the route's drills, then its drill chips, in catalog order. A skill chip has a solid outline, as a
     tag; a drill chip has a dashed outline. A route with no drill has no line 3.
  The scores FFL and CL of the route (`routes.md`) show as chips, right-aligned at the right end of line 2, under the approach mark: "FFL 2",
  then "CL 3" (the Session route line has CL first), with the look, labels and accessible names of the Session route line. A route with no name, wall or colour shows the chips on a
  line of their own, at the right.
  4. Below line 3, the note of the route (`05-import.md`, Day import) in the text colour (not muted), at most two lines with an ellipsis, its
     full text as the title. A route with no note has no line 4; a route with neither a valid score nor a note keeps its layout.
  The line shows no raw comment; only the note shows. `locked` (2026-12-23, line 4: user), `PROVISIONAL: the two-line limit.`
- A route whose approach is Warmup or Ex but whose drills the mapping does not know shows the mark and no chips.
- Only a route that the date did not hold before the save adds to the note. A re-import of a route that the
  date holds adds nothing, so after the climber deletes the automatic note, a re-import of the same routes
  creates no new note. A new route creates or extends the note, also after a delete.
  `PROVISIONAL: not yet confirmed by the user.`
- The add card and a change of a route create no note and change no note. `PROVISIONAL: not yet confirmed by the user.`
- A deleted route leaves each note that links it, an automatic note too (Deleted routes), and an automatic note with
  no route and no text goes. `PROVISIONAL: the rule of the deleted route applies to an automatic note, not yet
  confirmed by the user.`
- The note is written after the routes of the save. A failed note write says so in the result line of the import
  (`05-import.md`, Day import); the routes stay saved, and "Rebuild notes" repairs the note. `PROVISIONAL: the failure line.`
- The app stores the automatic note; it does not derive it each time Training shows. `locked` (2026-12-23)

### Rebuild notes

- Training shows the icon button "Rebuild notes" at the right end of the row of the heading "Training notes", for the date that
  shows. A later date shows none. The icon is ↻; the accessible name and the title are "Rebuild notes". The status line shows
  under the heading row, and shows nothing while it has no text. The button is at least 44 px high and wide, and the heading
  keeps its room at 375 px. `locked` (2026-12-23), `PROVISIONAL: the icon ↻; the status line under the heading row.`
- A press reads the routes and the notes of the date from the server and parses every route again from its raw
  `comment`, with the current mapping and the current catalog, as the import does (`05-import.md`, Day import). The
  automatic note of the date then lists every route of the date, in the order of the route list, with the tags and chips of
  the new parse; its text stays. A deleted automatic note comes back when the date holds a route. `locked` (2026-12-23),
  `PROVISIONAL: the rebuild lists every route of the date, also one that the add card logged.`
- A date without a route has no automatic note: the rebuild removes it when it has no text; with text it stays with its text, no routes, no tags
  and no chips. `locked` (the goes), `PROVISIONAL: the note with text stays.`
- An automatic note with another id than `<date>-auto` (for example a note for one skill) goes when it has no text, and with text it stays
  as it is. `PROVISIONAL: the rule for such a note.`
- The rebuild also writes the new `drills` and `tags` into the route records whose parse differs, so that the route and
  the note agree. `PROVISIONAL: the routes change too.`
- The rebuild touches no manual note. A press does nothing while an add, a change, a delete or a rebuild runs for the
  date. The status line says "Rebuilt." after a good run, and "Not rebuilt. Check the connection and try again." or
  "Not rebuilt. Try again later." after a failed one; then the cards stay as they were. `PROVISIONAL: the wording.`
- The rebuild is the way to re-parse after a new mapping entry or a corrected comment, and to repair a failed note
  write of an import.

## Unsaved input

- The input of the add card and of each open card stays in memory by date until it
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
  and drills of the training catalog, skills first, each in catalog order; a save of the form writes them in this order), `routes`
  (ids of routes of the same date, in the order of the route list), `created` (the time
  of the first save, an ISO time, never changed), `skill` (null; the automatic note has no skill),
  `origin` ("app" for a manual note, "auto" for an automatic note) and `chips` (a list
  of "warmup" and "ex", in this order; the form writes the pressed approaches). `id` is the id of the document and `date` is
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
