# Scenarios: track, Routes

Routes show the routes of one date in Session, below the session form
(`concept/04-track/routes.md`). The scenarios are numbered R1 and up. The dates
are fixed, and no check depends on the real date. A "route record" is
`climbers/{uid}/routes/{id}`. The checks name items of the fixtures of `app/tests/fixtures/`
(architecture, P1). The gym of the examples is "Gym A" (`nl-gym-a-city-a`), the gym of the base
location "Location A" of the Basecamp fixture. The real data passes the structure rules only.

## List and form

- **R1** Given Session on a date at a gym location, with no route. Then below the
  session form the heading "Routes" shows, the line "No routes on this date.", and
  a form with the legend "Add route" (no fold, R24), shown under the pressed tab "Add" (I68). The form has, in this order: Kind, Name
  (optional), Grade, Rope, Result, Repeat, Wall (optional), Hold colour
  (optional), Comment (optional), and the button "Add".
- **R2** Given a session form whose location has no gym (a Basecamp location
  without a gym, or none). Then Routes shows "Routes belong to a gym. Pick a gym
  location." and no list and no form. When the climber presses a location with a
  gym, before any save, the list and the form show. Given a date later than the
  current date. Then Routes shows nothing.
- **R3** Given the form at the start. Then Kind has "route" pressed. Grade has the
  number chips 2 to 7 and the letter chips a, a+, b, b+, c and c+, none pressed,
  and no grade value. Rope has top-rope and lead, none pressed. Result has Onsight,
  Flash, Redpoint and Go, none pressed. Repeat is not pressed. A second press on a pressed Grade, Rope or Result chip clears it. Number 6 and
  letter a+ show the grade "6a+", number 4 alone "4", a letter alone nothing. When
  the climber presses "boulder", Rope does not show. Pressing "route" shows it
  again.
- **R4** Given a gym route list of the gym with the walls "Wall C", "Wall 2" and
  "Wall B" in some order. Then Wall shows three chips in name order, none pressed, and
  a second press clears. Given a gym without a list, or a list without a wall.
  Then Wall is a text field. Given a stored route with a wall that no chip offers.
  When the climber loads it, then Wall shows one extra chip, pressed. A save keeps
  the wall. `locked`
- **R5** Given the form. Then Hold colour has the chips yellow, blue, green, pink,
  white, purple, red, black, orange, grey and "More", in this order, whatever
  routes are stored. When the climber presses "More", then mint, pink/white,
  white/yellow and black/white show in its place, after the ten, and the focus is on
  "mint". A second press on a pressed colour clears it. Add, Save and Cancel
  collapse the list. A stored colour that no chip offers shows as one extra chip,
  pressed. A stored "mint" shows the list expanded.

## Add

- **R6** Given the form with the number 6, the letter a+, rope top-rope, result
  flash, the name " Route A ", the wall "Wall C", the colour green, and a
  comment. When the climber presses "Add", then one route record is stored with the
  22 fields and the example of `routes.md`: id `{date}-app-1`, `source` "app",
  `source_id` null, grade "6a+", `rope` "top_rope", `name` "Route A", `wall`
  "Wall C", `wall_chip` null, `colour_chip` "green", the hex colours null, `gym` and
  `gym_slug` of the location that the session form shows (also before its Save),
  `extra` `{project: false, zlaggable_id: null}`, `drills` empty, `tags` empty. The
  status line says "Added.", the route shows last in the list, and the form returns
  to its start. Empty texts are null. A boulder stores a null rope.
- **R7** Given a form without a grade number. When the climber presses "Add", then
  nothing is stored and the status line says "Choose a grade." Given a name of 201 characters, a wall of 201 or a comment of
  1001. Then a message names the length ("The name is too long: 201 of 200
  characters.") and nothing is stored; 200, 200 and 1000 store.
- **R8** Given routes with the ids `{date}-app-2`, `-app-9` and `-app-10`. Then the
  list shows them in the order 2, 9, 10. A new route gets the number 11. Given
  two devices that add a route to the same date in parallel, then the two routes
  have two different ids and both exist.
- **R9** Given Session with a route list and a session that is not saved. When the
  climber presses "Add", then no session record is stored and the session input is
  still there. When the climber presses the "Save" of the session form, then no route
  is stored and the route input is still there. A route can be added on a date
  without a session.
- **R10** Given a press of "Add" twice in a row, before the server answers. Then one
  route is stored. The button keeps the keyboard focus. A press on a Delete button or on
  a route line while the add runs does nothing. A text typed or set directly before
  the press, with no input event, is stored by Add and by Save. A date step during a
  save does not end the guard: a second press during a save of the new date stores
  nothing twice.
- **R11** Given a failed add (no connection, or another cause). Then the status line
  at the button says "Not saved. Check the connection and try again." or "Not saved.
  Try again later." in the error style, the alert at the top stays empty, the
  input stays, nothing is stored later, and the message is inside the view at 375
  px after the press. The next press works.

## Change and delete

- **R12** Given a stored route. When the climber presses its line, then the form
  holds its values, the button reads "Save", the button "Cancel" shows and the wall
  chips are those of the gym of the route. When the climber changes the result and
  presses "Save", then the record keeps its id, `date`, `source`, `gym`, `gym_slug`
  and every field that the climber did not change (also a name with trailing
  space, the hex colours and `extra` of the record), the list shows the route at the
  same place, the status line says "Saved." and the form returns to its start. "Cancel"
  returns the form to its start, stores nothing and puts the focus on the line.
- **R13** Given a stored route and a session form with another location. When the
  climber changes the route, then its gym and gym slug stay as stored.
- **R14** Given a stored route. When the climber presses "Delete", then the route
  leaves the list and the store after the server confirms, without a question. The
  focus goes to the next line, else the previous line, else the first Kind chip.
  Given a failed delete. Then the route stays in the list and the message "Not
  deleted. Try again later." shows in its line. Given a delete of the route that the
  form holds. Then the form returns to its start.
- **R15** Given a change of a route that another device deleted. Then nothing is
  stored and the status line says "Not saved. This route no longer exists."

## Reads and unsaved input

- **R16** Given a failed read of the routes. Then the alert at the top of Session
  shows "The routes of this day did not load. Try again later."; the same line stands
  in place of the list and the form without the alert role; the session form works.
  When the session read failed too, the alert shows both messages. A late failed read
  of an older date writes no alert. Given a failed read of the session. Then the routes still show
  and work, with the gym of the default location. A late read or a late save never
  lands in another date after a quick step over several dates. A read waits for a
  save of the same date.
- **R17** Given input in the route form and a change in progress. When the climber
  steps to another date and back, leaves the view and comes back, or the page
  renders after another read, then the input is still there, also the loaded route of
  a change. A stored route that another device deleted turns the change into an
  add. A field that another device changed meanwhile stays as the server holds it when
  the climber saves a change that a draft restored. A good add or save clears the input of that date.
- **R18** Given a save that fails after the climber stepped to another date or left
  the view. Then the alert at the top shows the failure with the date and the word
  "route" ("Fri 25 Dec 2026, route: Not saved. Try again later."), also in the next
  view, and the input of the route stays.
- **R19** Given a stored route with data that the app never writes (a rope "kayak", a
  grade 17, a missing key). Then the date shows what can be read, the
  rest as empty, never "undefined", one console error for the route, and the other
  routes and the form work. A change that does not touch the field keeps the stored
  value.

## Rules and gyms

- **R20** The security rules let the owner read, create, update and delete a route of
  the climber and nobody else. They refuse a key that is not a date, a date that
  differs from the id prefix, a date far in the future, an extra key, a missing key,
  a kind, rope or result out of its list, a null kind, a boulder with a rope, a grade
  out of the pattern, a repeat that is no boolean, a
  name or wall of 201 characters, a comment of 1001 characters, an empty gym slug and
  a gym slug of 101 characters. They pass the limits (200, 200, 1000, a null rope for a boulder). A tries value of 0, 1000, 2.5 or a text is refused when the key is present. An update that changes the date or the source is
  refused.
- **R21** Given sessions and routes stored for the climber. Then the group "Visited
  gyms" of the select "Other gym" lists the gyms of both. The session form shows at
  once, before the read of the visited gyms ends. When the read ends, the groups fill
  and the pressed chip, the chosen gym, the typed note and the focus stay.
- **R24** Given Session on a date at a gym location. Then the heading "Routes" and
  the list of the routes of the date show at all times. The form with the legend
  "Add route" is no fold: it has no summary line and no button "Add route", and its
  fields show at once whenever the form shows (the tab "Add" of I68 shows or hides
  the whole form). When the climber presses a route line to change it, the form
  shows the route. Add, Save and Cancel leave the form as it is. `locked`

- **R25** Given routes of the date whose comments are a text, a drill comment (`Ex:`), tags only, and none. Then the line of
  a text comment shows the note as a line of its text, under the name line, in the text colour, at most two lines, with the full
  text as its title; the other lines show no note and keep their layout. At 375 px the page has no horizontal scroll.
  `locked`, `PROVISIONAL: the two-line limit; a comment typed in the form counts as a note.`
- **R26** Given routes of the date with the tags `lead_confidence` 3 and `fall_fear` 2 and a note; with a score and no note; with
  `lead_confidence` 6 or 2.5 (no chip); with no score. Then the first line shows the chips "CL 3" and "FFL 2", in that order (CL on top), right-aligned in
  a middle column between the text and "Delete", and its note stays in its text; the second line shows the chips only; the third shows
  no chip for the bad value; the last has no column and keeps its layout. The chips have the accessible names "fall fear lead 2" and
  "confidence lead 3". At 375 px the page has no horizontal scroll and the text of the line keeps its width. `locked`,
  `PROVISIONAL: the chip look is the look of the marks.`
- **R27** Given routes of the date whose comments are a drill comment with a "Note:" line, a plain comment with a "Note:" line, a drill comment
  with an empty "Note:" line, and a drill comment with tags only. Then the first line shows the text of its Note: line as the note line of its text; the second shows its plain text and its Note: line, joined with a space; the others show no column. `locked`
- **R28** Given routes of the date with the hold colour green, white/yellow, a colour with no swatch, and no colour. Then line 2 of the route
  line shows the hold colour as a colour dot in place of the word: a 14 px dot for green, a split dot for white/yellow; the dot has the accessible
  name "Hold colour: green" and the title "green"; the colour with no swatch keeps its word; no colour shows no dot. The Training route line and the
  import preview rows show the same. At 375 px the page has no horizontal scroll. `locked`,
  `PROVISIONAL: a colour with no swatch keeps its word; the " · " before the dot stays.`
- **R29** Given routes of the date with a hex colour and no colour chip, with two hex colours and no chip, with only a second hex colour and no chip, and with a hex colour and a chip.
  Then line 2 shows the hex as text in place of the colour ("#FF0000"; "#FF0000/#FFFFFF"; the second alone "#FFFFFF"), with no dot; the route with a chip keeps the dot of R28.
  The form of such a route has no colour chip pressed. At 375 px the page has no horizontal scroll. `locked`,
  `PROVISIONAL: the hex as plain text, no dot.`

- **R30** Given a stored route with the result "go". Then the date shows it as "go": the dot, the result chip "Go" in the change form, the Stats
  table and the gym route Best pill. The rules accept the result "go" and refuse "attempt". The app does not read a stored "attempt" as "go":
  the reader treats it as an invalid result (the result is empty and the console names the key).
- **R31** Given a stored route that holds a `tries` value. Then the date shows it with no bad key and no console error, the form has no field for
  tries, and a change of the route writes the record without `tries`. A new route is stored without `tries` (22 keys, R6).
- **R32** Given a route record without `tries`. Then the rules accept it. Until `migrate-tries.mjs` ran on live (I79), they also accept a record with
  `tries` from 1 to 999 and refuse a `tries` that is 0, 1000, 2.5, a text or null. `PROVISIONAL: the optional key leaves the rules in a later item, after the migration ran.`

## Layout

- **R22** At 375, 360 and 320 px, in light and in dark, the page has no horizontal
  scroll, every control of the route form is inside the card, and every button, chip
  and field of Routes is at least 44 px high. A chip group has a group name and a
  state, and the groups work by keyboard.
- **R23** Given a signed-in climber with both emulators. When the climber adds, loads,
  changes and deletes a route, then each stored document matches, and the route is
  still there after a reload of the page.
