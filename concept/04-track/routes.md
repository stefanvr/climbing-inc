# Routes

The routes of a date show in Session, below the session form: a route list, and
a form to add, change and delete a logged route. A logged route is one route or
boulder that the climber climbed on a date. It is a record of its own and
never sits in the session record.

- Routes belong to the date that Session shows (`index.md`, Track date). The
  climber logs routes on the current date and on an earlier date. On a later
  date Routes shows nothing.
- Routes are independent of the session record. A route can be added before
  the session is saved. "Save" of the session form stores no route, and a route
  button stores no session. Neither touches the input of the other.
- Routes need a network (`index.md`, Common log rules). A failed save, change or
  delete shows the same messages as Today and Session, and writes nothing later.
- Routes read the gym of the session form (the location that the form shows,
  also before its "Save"), the gym list of the Catalog (names) and the gym route
  list of that gym (walls).
- Routes belong to a gym. When the location of the session form has no gym,
  Routes shows one line in place of the list and the form: "Routes belong to a
  gym. Pick a gym location."

## Route list

- The list has the heading "Routes" and shows the routes of the date in the order
  of adding: the number at the end of the id, as a number (10 comes after 9). A
  route without such a number comes after them, in id order.
- A line shows a dot for the result (and a filled dot for lead), the grade and the
  rope ("6a+ top-rope", "5c boulder", "6b lead"), a repeat sign for a repeat, and
  a second line with the name, the wall and the hold colour, joined with " · ". The hold colour shows as a colour dot only, at the place
  of the colour word: the swatch of the hold colour chips (a pair such as "white/yellow" is a split dot). The colour name is the accessible name
  ("Hold colour: green") and the title of the dot. Training and the import preview rows show the same line. A route with hex colours and no colour chip shows the hex as text in that place ("#FF0000"; with a second hex "#FF0000/#FFFFFF"; a second hex alone "#FFFFFF"), with no dot.
  `PROVISIONAL: the hex as plain text; a colour with no swatch keeps its
  colour word; the " · " before the dot stays as before the word.`
  The comment shows only as a note (below). A route without a result has the dot "no
  result". A line has two buttons: the text of the line, which loads the route into
  the form, and "Delete".
- The note of a route is the one rule of `05-import.md` (Day import): its comment without the tags when that text is no drill comment,
  and the text of each "Note:" line, also in a drill comment. A comment typed in the form counts as an imported one. A line with a note
  shows it as a line under the name line of the text (line 2), in the text colour (not muted), left of "Delete"; it wraps to at most
  two lines with an ellipsis, and its full text is its title. A drill comment without a "Note:" line shows nothing on the line. Only the
  list of Session › Routes shows the note. `PROVISIONAL: the two-line limit; a comment typed in the form counts as a note.`
- The scores CL (confidence lead) and FFL (fall fear lead) are the tags `lead_confidence` and `fall_fear` of the stored route
  (`05-import.md`). A score shows as a small chip in a middle column between the text of the line (left) and "Delete" (right), right-aligned:
  "CL 3", then "FFL 2" (CL on top), with the accessible names "fall fear lead 2" and "confidence lead 3". A tag that is no whole number from 1 to 5 shows no
  chip. A line with no score has no middle column and keeps its layout. Only the list of Session › Routes shows the chips on this line;
  the line of the automatic training note shows them too (`training.md`). `PROVISIONAL: the chip look is the look of the marks Warmup and Ex.`
- A date without a route shows "No routes on this date."
- The list comes from the server by a query on `date`, each time a date shows.
  A read waits until the saves of that date have ended. The list changes only after
  the server confirms an add, a change or a delete.
- A failed read shows "The routes of this day did not load. Try again later." in
  the alert at the top of Session, and as a plain line (no alert role, so that a
  screen reader announces it once) in place of the list and the form. When the
  session read failed too, the alert shows both messages. The session form still
  works, and a failed read of the session leaves the routes working. A late read
  never lands in another date and never writes the alert for another date.

## Import

Below the list stands a row of two chips, "Add" and "Import", as in L10: a switch between two panels of the route logging card.
At the start (each show of the view) neither chip is pressed, and only the two chips show. "Add" shows the form (`## Form`) at once, with
no fold inside the tab; "Import" shows the paste box of the day import and hides the form. A press on the pressed chip unpresses it and
hides its panel. The choice stays while the view lives. A press on a route line, to change the route, presses "Add". A saved import
returns to no chip pressed. `../05-import.md`, Day import, owns every rule of the paste box. `locked`,
`PROVISIONAL: at the start no form shows; a press on the pressed chip unpresses it; a saved import returns to no chip pressed.`

## Form

The form has the legend "Add route", and these fields in this order: Kind, Name
(optional), Grade, Rope, Result, Repeat, Wall (optional), Hold colour
(optional), Comment (optional), and the button "Add" with a status line.

The heading "Routes" and the list of the routes of the date always show. The form
is no fold: it has no summary line, and its fields show at once whenever the form
shows (`## Import`: the tab "Add" shows it). A press on a route line, to change the
route, shows the form with the route. Add, Save and Cancel leave it as it is. `locked`

- Kind: the chips "route" and "boulder". Route is pressed. A boulder has no rope: Rope
  does not show for a boulder and the stored rope is null.
- Grade: a number row (2, 3, 4, 5, 6, 7) and a letter row (a, a+, b, b+, c, c+),
  one chip pressed at most in each row, pressed again clears it. The form shows
  the one grade that the rows form ("6a+", "4"). A letter alone is no grade. Without a
  number the grade value shows nothing.
- Rope: top-rope and lead. Result: Onsight, Flash, Redpoint and Go, as
  `.chips.results`. At most one chip of Rope and one of Result is pressed, and a
  second press clears it. None is pressed at the start.
- Repeat: one chip, off at the start. The form has no field for tries: the climber logs each go as its own route.
- Name and Wall: text of at most 200 characters. Comment: text of at most 1000
  characters. A longer text gives a message at the field ("The name is too long: 201
  of 200 characters."), and the button does nothing until the text fits.
- Wall: chips with the walls of the gym route list of the gym of the form (Track
  › Available routes, the field `wall` of its gym routes), each wall once, in name order. At
  most one chip is pressed, and a second press clears it. When the gym has no
  list, or the list holds no wall, Wall is typed text. A stored wall that no chip
  offers shows as one extra chip, pressed. `PROVISIONAL: the name order of the
  wall chips.`
- Hold colour: a fixed list of chips in this order: yellow, blue, green, pink,
  white, purple, red, black, orange, grey, then the chip "More". "More" gives way to
  mint, pink/white, white/yellow and black/white, and the focus moves to the first
  of them. A chip shows a swatch of its colour. At most one chip is pressed, and a
  second press clears it. A stored hold colour that no chip offers shows as one
  extra chip, pressed, after the ten. A stored colour of the four after "More" shows
  the list expanded. The list does not depend on the logged routes.
- "Add" needs a grade number: without one it says "Choose a grade." and stores
  nothing. A press does nothing while an add, a change or a delete runs for the date
  that shows; a step to another date does not end the guard of a run for the old date.
  A value typed or set directly before the press counts, also with no input event.
- A good add says "Added." in the status line, and the form returns to its
  start. A failed one keeps the input and shows its message in the status line next to
  the button, in the error style. A message goes away at the next press or the next
  change of the form.

## Change and delete

- The text of a route line loads the route into the form. The button reads
  "Save", a button "Cancel" shows, and the status line is empty. The wall chips
  are the chips of the gym of that route. The route keeps its id, its date, its
  source and its gym.
- "Save" writes only the fields that the climber changed. Every other stored
  value stays, also a value that the form does not show or cannot read. A good
  save says "Saved.", puts the route back in its place in the list, and returns the
  form to its start. "Cancel" returns the form to its start without a change, and
  the focus goes to the line that the form held.
- "Delete" removes the route at once, without a question, after the server
  confirms. The focus goes to the next line, else the previous line, else the first
  Kind chip. A failed delete leaves the route in the list and shows "Not deleted.
  Check the connection and try again." or "Not deleted. Try again later." in the
  line of that route. `PROVISIONAL: the wording of the delete messages.`
  Deleting the route that the form holds returns the form to its start.
- The delete of a route also takes the route out of each training note of its date
  that links it, in the same transaction (`training.md`, Deleted routes). A note
  that then has no routes and no text is deleted in that transaction. When one of
  the writes fails, the route stays and so do the notes. A note that the app cannot
  write back (a stored value out of its limits, or a missing key) stays as it is and keeps the dead
  route id.
- A change of a route that another device deleted stores nothing and says "Not saved.
  This route no longer exists." `PROVISIONAL: the wording of this line.`

## Unsaved input

- The input of the form stays in memory by date until it is stored or the app
  closes, also a change in progress. A change keeps with its input the row that it
  started from, and compares against that row: a field that the climber did not touch
  stays as the server holds it, also after another device changed it meanwhile. A step to another date, another view or a
  render from another read does not lose it. A route that is gone when the date shows
  again turns the change into an add.
- A failure after the climber left the date shows later in the alert at the top,
  with the date, and says that it is about a route ("Fri 25 Dec 2026, route: Not saved.
  Try again later.").

## Route record

- One route is one document: `climbers/{uid}/routes/{id}`. The id is
  `{date}-app-{n}`: the date, "app", and one more than the highest number of the
  stored routes of that date that the app knows, or the next free number when
  that id exists. The app creates the document in a transaction that reads the id,
  so that two devices never write the same route.
- The stored result is "go", not "attempt". The rules refuse a stored "attempt", and the app does not read it as "go".
- The fields, all present: `id`, `date`, `source` ("app"), `source_id` (null),
  `kind` (route or boulder), `grade` (a text such as "6a+"), `rope` (top_rope or
  lead, null for a boulder or none), `result` (onsight, flash, redpoint,
  go or null), `repeat` (a boolean), `name`, `wall`, `colour`,
  `colour2`, `comment`, `gym` (the name of the gym), `gym_slug`, `extra`
  (`{project: false, zlaggable_id: null}`), `wall_chip`, `colour_chip`,
  `colour2_chip`, `drills` (an empty list) and `tags` (an empty map). That is 22 keys. A record has no `tries`: a route is one go, and the
  climber logs each go as its own route. The app does not read or write a stored `tries`; a change of a route that holds it drops it.
  `PROVISIONAL: a record that holds tries stays valid until migrate-tries.mjs ran on live (I79); a later item removes the optional key from the rules.`
  Meaning of the keys that the text above and below does not state: `id` is the id of
  the document; `date` is the date of the route; `source` names where the record
  came from and `source_id` is the id of the route in that source; `name` is the name of the route; `comment` is the free text of the route;
  `gym_slug` is the slug of the gym; `extra` holds the fields that the app does not
  use; `drills` and `tags` hold the drills and the tags that an import derives from a
  comment.
- `wall` holds the pressed wall chip or the typed text, and `wall_chip` is null.
  `colour_chip` holds the hold colour, and the hex fields `colour` and `colour2`
  are null. An empty text is null. Texts are trimmed.
- `gym_slug` and `gym` of a new route come from the gym of the session form. A
  change keeps both.
- The security rules let only the signed-in owner read, create, update and
  delete a route. They check that the keys are the 22 above (and, until the migration ran, `tries` as an optional key: a whole number from 1 to 999), that `date` is
  a valid date that is not later than tomorrow in the time zone UTC+14 and that the
  id starts with it, kind, rope and result from their lists or null (kind not
  null), a boulder without a rope, a grade of the form `^[2-7]([abc]\+?)?$`, a
  boolean repeat, name and wall of at most 200
  characters, a comment of at most 1000, and a gym slug that is a text of 1 to 100
  characters. An update keeps `date` and `source`. The app keeps the same limits and
  shows a message.
- A stored route that the app never writes (a value out of its list, a wrong type) does
  not lock the date. Routes shows what it can read, shows the rest as empty, and writes
  one console error for the route. A change keeps the values that it cannot read.

Example (fixture items):

```
climbers/{uid}/routes/2026-12-22-app-1
{ id: "2026-12-22-app-1", date: "2026-12-22", source: "app", source_id: null,
  kind: "route", grade: "6a+", rope: "top_rope", result: "flash", repeat: false,
  name: "Route A", wall: "Wall F", colour: null, colour2: null,
  comment: null, gym: "Gym A", gym_slug: "nl-gym-a-city-a",
  extra: { project: false, zlaggable_id: null }, wall_chip: null,
  colour_chip: "green", colour2_chip: null, drills: [], tags: {} }
```

## Visited gyms

The select "Other gym" of Session lists as visited the gyms of the stored sessions
and of the stored routes. One read answers it for each run of the app. The session
form does not wait for it: the groups fill when the read ends, and the input, the
choice and the focus stay.

## States

- While the routes load, or while the session form has not shown its location,
  Routes shows its heading only.
- A control is at least 44 px high. Every control stays inside the card of the
  form at 375, 360 and 320 px, and the page has no horizontal scroll, in light and
  in dark.
- A tick box inside a label row counts as the row: the row is at least 44 px high; the box may be smaller. `locked`
- A chip group has a group name and a state, and works by keyboard. A control that
  the climber used keeps the keyboard focus, except where this part names a move.
