# Session

Session answers one question: what did the climbing of this date feel like? It
shows the form of the climbing session of one date. It is the view `#session` in
the group Track, directly after Today in the row of views (Measure, Today,
Session, Training). `locked`

A climbing session is the climbing of one date. A date has at most one climbing
session. A session has a location, a focus, an intensity, additions, a feel, a
lead confidence, symptoms and a note. Its routes are records of their own
(`routes.md`) and never sit in the session record.

- Session shows the Track date (`index.md`, Track date) with the same date bar as
  Today.
- Session reads the Basecamp record (the locations), the plan record (the
  focus of a date) and the gym list of the Catalog. Plan and Basecamp never read
  Session. Session reads and writes the session record of the date.
- The climber logs a session on today and on an earlier date. On a later date
  Session shows no form, and one line: "A session can be logged on its date or
  later." `PROVISIONAL: the wording of this line.`

## Form

The form has the legend "Climbing session" and these fields, in this order:
Location, Focus, Intensity, Additions, Feel, Lead confidence, Symptoms, Note
(optional), and the button "Save".

- Location: one chip for each Basecamp location whose activities hold climbing,
  in the order of Basecamp. The base location is pressed on a date without a
  session. At most one chip is pressed. A list of one location still shows as a
  group of chips.
- Other gym: a select on the line of the Location chips when the width allows,
  and below them on a narrow screen. It has an empty choice first, then two
  groups: "Visited gyms" and "More gyms". Each group lists gyms of the gym list
  of the Catalog by name. The visited gyms are the gyms of the sessions that this
  app stores for the climber, and the gyms of the routes that it stores
  (`routes.md`, Visited gyms). The form does not wait for this read. A group
  without a gym does not show. A gym that has
  a Basecamp location (the field `gym` of the location) is that location: when
  the climber chooses it, the chip of the location is pressed and the select
  shows the empty choice.
- When the climber chooses a gym, no Location chip is pressed. When the climber
  presses a Location chip, the select shows the empty choice. When the climber
  chooses the empty choice, the base location is pressed.
- Without a Basecamp record, or without a location with climbing, the form works
  with the select only.
- The location and the gym of a session are a pair. A save keeps both as stored
  while the climber leaves Location and the select alone. This also holds for a
  stored location that Basecamp lacks, or that has no climbing now, and when the
  Basecamp record is missing. When no Location chip is pressed, the select shows
  the stored gym. A stored gym that the gym list lacks shows as one extra option
  with the slug as its text, selected.
- Focus: endurance, projecting, strength and technique. Intensity: easy,
  moderate and hard. Additions: lead and bouldering, a fixed list, in this order.
  `PROVISIONAL: the fixed list, because the plan holds no additions now.`
  The climber presses a chip of Focus or Intensity to choose it and presses it
  again to clear it. At most one chip of each of these two groups is pressed.
  Any number of Additions is pressed.
- Feel and Lead confidence are scales from 1 to 5. Feel shows "bad" under 1 and
  "great" under 5. Lead confidence stays optional also with the addition lead.
  Both start empty. The climber clears a value by choosing it again, with the
  mouse, a touch, or the Space or Enter key.
- Symptoms: four rows: fingers, ankle, knee and fatigue. Each row is a group of
  chips: none, mild and strong. None is pressed on a date without a session.
- Note: free text, at most 5000 characters. The form says so in plain words when
  the text is longer ("The note is too long: 5001 of 5000 characters."), and Save
  does nothing until the note fits. The message shows at the note and in the
  status line next to "Save".

### Collapse and summary

- The form is a collapsible section. Its summary line holds the title "Climbing
  session"; the fields are inside. A press on the summary line opens and closes
  the section. The Routes below stay outside it. The summary line shows the fold
  button on the right (`scenarios/style.md`, L13).
- An earlier date starts closed. The current date and a later date start open
  when the activity of the date is Climbing, and closed when it is Fitness, Test
  or No activity. The activity is the one that Today's Activity row shows
  (`today.md`, Parts: the weekly routine and the test dates). A later date shows
  no form (S12). The state of a date stays while the view lives. `locked`
  `PROVISIONAL: a plan without a Schedule cannot tell the activity; the section then starts open.`
- On the current date, a closed section shows a short summary after the title:
  the focus, the intensity, the feel and the lead confidence, each with its label.
- On an earlier date, a closed section shows every field that is not empty:
  location (or gym), focus, intensity, additions, feel, lead confidence, each
  symptom that is not none, and the note.
- On an earlier date without a stored session, a closed section shows the text
  "(no session logged)" and not the defaults of the plan. A stored session shows
  its fields as above, also a stored session with no field to show: it shows no
  text. `PROVISIONAL: a stored session with no fields shows no text.` The text
  stays until a good Save stores the session; the summary then shows the fields
  and "Saved.", never "(no session logged)" with "Saved.". `locked`
  `PROVISIONAL: unsaved input on such a date keeps "(no session logged)" until a
  good Save; while the session of an earlier date loads, the summary shows no
  text.`
- A summary leaves out an empty field. An open section shows no summary. The
  domain module decides the summary text; the view shows it. After a good
  Save the closed summary line ends with "Saved." (Save). `locked`

### Defaults

- Only the focus has a default from the plan: the focus of the climbing rhythm on
  a weekday whose activity kind is climbing, in the week A or B of the date, as
  Today shows its focus. A date without planned climbing has no focus pressed.
  A focus that the form does not offer is not pressed.
- Intensity and additions start empty: the plan does not hold them.
- A stored session of the date shows its own values, not the defaults.

## Save

- "Save" stores the session of the date. After a good save the section closes
  (the stored closed state of that date, so it stays closed when the climber steps
  away and back), the summary line ends with "Saved." after the summary text, and
  the keyboard focus moves to the summary line. A live region in the summary line
  announces "Saved." once. "Saved." goes at the next open of the section or the
  next change of the form. A failed save keeps the section open (below). A
  form with only the defaults saves. A new save replaces the session of that
  date as a whole: a value that the climber cleared stays empty.
- The button does nothing a second time while a save runs.
- The save needs a network (`index.md`, Common log rules). A failed save keeps
  the input of the climber and writes nothing later. While the form of that date
  is on the page, its message shows in the status line next to "Save", in the
  error style, and the alert at the top stays empty, so that a screen reader
  announces it once. The alert at the top shows a failure that has no form of
  its date on the page (the climber stepped to another date, or left the view
  and came back), with the date, and a failed read. The message goes away at
  the next "Save" or the next change of the form.
- Session reads the session record from the server each time a date shows. While
  it loads, the form shows disabled. After a failed read Session says "The session
  of this day did not load. Try again later." and shows no form, so that nothing
  overwrites a session that the app did not read. A late read or save never lands
  in another date.

### Unsaved input

- The input of a date is kept in memory until the climber saves it or the app
  closes. A step to another date, another view or a render from another read does
  not lose it. A form with input that differs from the stored session (or from
  the defaults) says "Not saved yet." `PROVISIONAL: the wording of this line.`
- The note comes back when the climber returns to the date. A failed save keeps
  the input.
- When the stored session of the date is not the one that the form started from
  (another device saved), the form shows the input of the climber, and the next
  save replaces the stored session.

## Session record

- One session is one document, in the data of the climber, with the date as its
  key: `climbers/{uid}/sessions/{YYYY-MM-DD}`. The record of a date exists after
  the first save.
- The fields, all present on each save: `date`, `location` (the id of the
  Basecamp location, or null for another gym), `gym_slug` (the slug of the gym:
  the field `gym` of the Basecamp location, or the slug of the chosen gym, or
  null), `focus`, `intensity` (a text of the list, or null), `additions` (a list of
  texts), `feel` and `lead_confidence` (a whole number from 1 to 5, or null),
  `symptoms` (a map with `fingers`, `ankle`, `knee` and `fatigue`, each `none`,
  `mild` or `strong`) and `note` (a text, or null). The record stores ids, not
  names. An empty value is null, or an empty list. A note that holds only
  white space is null.
- The routes of a date are records of their own (`routes.md`) and never sit in
  this document. "Save" of the session form stores no route.
- The security rules let only the signed-in owner read, create and update a
  session. They check that the key is a valid date, that `date` equals the key,
  that the date is not later than tomorrow in the time zone UTC+14, that the
  keys are exactly the ten above, and the values that a rule can check: focus and
  intensity from their lists or null, feel and lead confidence a whole number
  from 1 to 5 or null, additions a list of at most 10, symptoms a map with the
  four keys and known values, location and gym slug a text of at most 100
  characters or null, and note a text of at most 5000 characters or null.
  Nothing is deleted. The app keeps the same limits and shows a message.
- A stored record that the app never writes (a value out of its list, a wrong
  type) does not lock the date. Session shows what it can read, shows the rest
  as empty, and writes a console error. The next save replaces the record.

Example (fixture items):

```
climbers/{uid}/sessions/2026-12-22
{ date: "2026-12-22", location: "location-a", gym_slug: "nl-gym-a-city-a",
  focus: "technique", intensity: "easy", additions: ["lead"], feel: 4,
  lead_confidence: 3,
  symptoms: { fingers: "mild", ankle: "none", knee: "none", fatigue: "none" },
  note: "Felt light on the slab." }
```

## States

- While the plan record or the Basecamp record loads, Session shows its heading
  only, as the Plan views do. A failed or missing record gives no default focus
  or no Location chip. The form still works.
- Session has no horizontal scroll at 375 px and at 320 px, in light and in dark.
  Every control stays inside the content box of the card of the form, at 320, 360
  and 375 px.
- A chip group and a feel scale have a group name and a state, work by keyboard,
  and keep the keyboard focus on the control that the climber used. Each control
  is at least 44 px high.
