# Scenarios: track, Session

Session shows the form of the climbing session of one date
(`concept/04-track/session.md`). The scenarios are numbered S1 and up. The dates
are fixed, and no check depends on the real date. The expected defaults use the
fixtures of `app/tests/fixtures/` (architecture, P1): the plan `plan/fixture-plan.json`, the
Basecamp record `basecamp/record.json` (Location A holds climbing and the gym A, Location B holds
no climbing) and the six gyms of `track/gyms.json`. The real data passes the structure rules only.
A "session record" is `climbers/{uid}/sessions/{date}`.

## Form

- **S1** Given a signed-in climber on Track. When the climber opens Session, then
  the page has the heading "Session", the date bar and a form with the legend
  "Climbing session" (a collapsible section, S22). The form has, in this order: Location, Focus, Intensity,
  Additions, Feel, Lead confidence, Symptoms, Note (optional), and the button
  "Save". The row of views shows Measure, Today, Session and Training,
  and Session has `aria-current="page"`. Below the form, Routes shows
  (`routes.md`, R1). Session shows no import. `locked`
- **S2** Given the Basecamp fixture. Then Location shows the chip "Location A",
  pressed, and not "Location B", which holds no climbing. Given a
  Basecamp record with two climbing locations, then both show in Basecamp
  order and at most one is pressed. Given a record of one location, then it
  still shows as a group of chips. Given no Basecamp record, then Location has
  no chip, and the select "Other gym" works alone. `locked`
- **S3** Given the gym list of the Catalog and sessions stored for the climber at
  two gyms. Then the select "Other gym" has an empty choice first, then the group
  "Visited gyms" with those two gyms, then the group "More gyms" with the other
  gyms, each group in name order. Without a stored session the group "Visited
  gyms" does not show. When the climber chooses a gym that no Basecamp location
  has, then no Location chip is pressed. When the climber presses a chip, then
  the select shows the empty choice. When the climber chooses the empty choice,
  then the base location is pressed. When the climber chooses the gym of the
  base location ("Location A", `nl-gym-a-city-a`), then the chip of
  the base location is pressed and the select shows the empty choice. At 375 px
  the select stands below the chips; it never overflows.
- **S4** Given a date whose weekday is climbing in the weekly routine, with no
  session. Then Focus is pressed as the focus of the climbing rhythm of that
  weekday in the week of the date, in the fixture plan: Tue 2026-12-22 (week B) technique, Thu
  2026-12-24 (week B) strength, Tue 2026-12-15 (week A) endurance, Sat 2026-12-19
  (week A) projecting. Intensity, Additions, Feel and Lead confidence are empty
  and every symptom is none. Given Mon 2026-12-21, Wed 2026-12-23 or Sun
  2026-12-20, then no Focus is pressed. Given a date before the `from` date of the
  rhythm, then no Focus is pressed. Given no plan record, then no Focus is pressed
  and the form still works.
- **S5** Given the form. Then Focus offers endurance, projecting, strength and
  technique; Intensity offers easy, moderate and hard; Additions offers lead and
  bouldering. A press of another chip of Focus or Intensity moves the pressed
  state to it. A press of the pressed chip clears it. Additions press and clear
  one at a time, in any number. Each chip group has a group name and each chip a
  pressed state, and the focus stays on the chip that the climber used.
- **S6** Given the form. Then Feel and Lead confidence have the values 1 to 5, and
  none is checked. Feel shows "bad" under 1 and "great" under 5. A press on a
  value checks it and a second press on the checked value clears it; the Space
  and Enter keys do the same, and the arrow keys move the choice. The group name
  of each scale is its label. Symptoms has four rows, fingers, ankle, knee and
  fatigue, each a chip group with none, mild and strong, and none pressed. The
  note is a text area with the label "Note (optional)".

## Save and read

- **S7** Given a form. When the climber presses "Save", then the session record of
  the date holds the fields of S15, the section closes, the summary line ends with
  "Saved." and the focus moves to the summary line. "Saved." goes at the next open
  of the section or the next change of the form, and the closed state of the date
  stays when the climber steps away and back. A form with
  only the defaults saves. After a reload the form shows the stored values and
  not the defaults. A note with only white space is stored as null.
- **S8** Given a stored session. When the climber changes the form and saves, then
  the new session replaces the stored one as a whole. A value that the climber
  cleared (a focus, a feel, the note) stays empty after the reload. A date holds
  one session.
- **S9** Given a save that runs. When the climber presses "Save" again, or twice
  fast, then the store gets one save. The button keeps the keyboard focus. A
  value that the climber typed or pressed directly before the press on "Save" is
  in the saved session.
- **S10** Given a save that fails, with the form of its date on the page. Then the
  status line next to "Save" says, in the error style, the message below, and
  the alert at the top stays empty. A new change of the form, or the next "Save",
  clears the message. Given a failed read, then the alert at the top shows its
  message. The message is "Not saved. Check the connection and try again." for a
  lost connection, and "Not saved. Try again later." for any other cause. The input stays in the form, "Save" works again, and
  nothing is written later, also not when the network returns. Given a save that
  fails after the climber stepped to another date, or left Session and came
  back, then the alert at the top shows it, with the date, for example
  "Tue 22 Dec 2026: Not saved. Check the connection and try again.", and the date
  still holds the unsaved input.
- **S11** Given a date. Then the session record is read from the server each time the
  date shows. While it loads, the form shows disabled, and the page does not
  jump when it enables. A failed read shows "The session of this day did not
  load. Try again later." and no form. A read of a date waits until the saves of
  that date have ended. A quick step over several dates never shows the form of
  another date, and a read or a save that ends late never lands in the wrong
  date.
- **S12** Given a date later than the current date. Then Session shows no form, no
  save and no read, and the line "A session can be logged on its date or later."
  Given the current date or an earlier one, then the form shows. A later date
  with a stored record still shows no form.
- **S13** Given input in the form (a chip, a scale, the note). When the climber
  steps to another date and back, goes to another view and back, or a render comes
  from another read, then the input is still there and the form says "Not saved
  yet.". After a good save the form does not say it, and the draft is gone. A form
  that equals the stored session or the defaults does not say it. A stored session
  that is saved on another device while the form holds input does not replace the
  input.
- **S14** Given a note over 5000 characters. Then the form says "The note is too long:
  <n> of 5000 characters." at the note and in the status line next to "Save", and "Save" stores nothing. A note of 5000 characters
  saves.

- **S22** Given Session on a date that the form shows on. Then the
  form of the climbing session is a collapsible section with the title "Climbing
  session" in a summary line, and its fields inside. A press on the summary line,
  or Space or Enter on it, opens and closes the section. An earlier date starts
  closed. The current date starts open when its activity is Climbing and closed when it is
  Fitness, Test or No activity, the activity that Today shows for that date (`concept/04-track/today.md`, Parts). A later date follows the same
  rule (S12: a later date shows no form, so only the rule holds there). A plan without a Schedule keeps the section open. The state of a date
  stays while the climber steps to other dates and back. The routes below stay outside the
  section and show in both states (R24).
  `locked`
- **S23** Given Session on the current date, with the section closed. Then the
  summary line shows the focus, the intensity, the feel and the lead confidence of
  the form, such as "Focus technique · Intensity easy · Feel 4 · Lead confidence 3",
  and leaves out a field that is empty. A form with none of the four shows no
  summary text. The summary follows the form (the stored session, the defaults or
  the unsaved input). With the section open, the summary text does not show. The Today view shows no
  such summary. `locked`
- **S24** Given Session on an earlier date, with the section closed. Then the
  summary line shows every field that is not empty: the location (or the gym), the
  focus, the intensity, the additions, the feel, the lead confidence, each symptom
  that is not none, and the note, such as "Location A · Focus technique ·
  Intensity easy · Additions lead · Feel 4 · Lead confidence 3 · Fingers mild ·
  Note: Felt light on the slab." A session with nothing to show gives no summary
  text. Given an earlier date without a stored session, the closed section shows
  the summary text "(no session logged)", and not the focus of the plan. After a
  good Save the summary shows the fields of the stored session and "Saved.". The
  summary text is the decision of the domain module (`-data` check); the
  view shows it. `locked`

## Data and rules

- **S15** Given the model. Then a stored session has exactly the keys `date`,
  `location`, `gym_slug`, `focus`, `intensity`, `additions`, `feel`,
  `lead_confidence`, `symptoms` and `note`. At a Basecamp location, `location` is
  its id and `gym_slug` its `gym` field, or null when it has none. At another
  gym, `location` is null and `gym_slug` the slug of the gym. An empty value is
  null or an empty list. No name is stored. Given a stored location that
  Basecamp lacks, that has no climbing, or no Basecamp record, then the select
  shows the stored gym, no chip is pressed, and a save keeps the location and the
  gym. A stored gym that the gym list lacks shows as one extra option with the slug
  as its text, selected, and a save keeps it. When the climber presses a chip, the
  pair changes to that location and its gym.
- **S16** Given a stored record with a focus out of the list, a feel of 7, a symptoms
  map of the wrong type, additions that are no list, or a value of the wrong
  type. Then the form shows what it can read and the rest as empty, the console
  shows an error, no text says "undefined", and a save replaces the record. A
  stored value that is no object is read as no session.
- **S17** Given the security rules. Then the signed-in owner reads the sessions of the
  climber, creates a session whose key is a valid date and equals `date`, and
  replaces it. Another account and a signed-out visitor read and write nothing.
- **S18** Given a write to a session. Then the rules refuse: a key that is not a date, a
  `date` that differs from the key, a date later than tomorrow in UTC+14, a key
  other than the ten, a missing key, a focus or intensity out of its list, a feel
  or lead confidence that is no whole number from 1 to 5 (0, 6, 2.5, "3"), additions
  that are no list or hold more than 10, symptoms that lack a key, hold another key
  or hold a value out of the list, a note over 5000 characters or that is no text,
  a location over 100 characters, and a delete. A date of the past passes. The
  records `climbers/{uid}` and `plans/{uid}` stay read-only.

## Today and layout

- **S19** Given Today on a date with a climbing activity. Then its row has the link
  "Session", outside the label of the tick. When the climber follows the link,
  then Session shows the same date, also when the climber had stepped to it
  before. A row of fitness, a test and "No activity" have no link. `locked`
- **S20** Given the Track date. When the climber steps to a date on Today and opens
  Session, then Session shows that date; a step on Session shows the same date on
  Today. The date stays when the climber moves between Today, Training and Session.
  When the climber leaves the group Track and comes back, then the view shows the
  current date.
- **S21** Given Session at 375 px and at 320 px, light and dark. Then the page has no
  horizontal scroll (V5), also at 360 px, the dark tokens show with a dark system
  (V6), no label is cut off, every control stays inside the content box of the card, and each button, chip, scale value, select and the text area is at
  least 44 px high. The text of an input is at least 16 px.
