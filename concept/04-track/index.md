# Track

Track holds what the climber does and uses in a session. So far five views have
moved in: Today, with its log, Menu, with one fold, Gym routes, Session, with the routes of its date, Training, with the notes of its date, and Measure, with the test values of its date.

The parts of this document, one for each view:

- `today.md`: Today, the planned work of one date and its log, and the day record.
- `session.md`: Session, the form of the climbing session of one date.
- `routes.md`: Routes, the route list and the route form below the session form.
- `menu.md`: Menu, with the fold Gym routes.
- `training.md`: Training, the training notes of one date: the note cards and the form of a manual note.
- `measure.md`: Measure, the test values of one date: the entry form, the history of the measures and the measure record.

## Track date

Today, Session, Training and Measure each show one date. The four views share one browsed date, the
Track date. The date bar sets it.

- The date bar shows the date as "Sun 20 Dec 2026", with a button "Previous
  day", a button "Next day" and a button "Today". "Today" returns to the
  current date. A button keeps the keyboard focus after it is used.
- A press on the date opens the native date picker of the device. The picked
  date becomes the Track date and shows on all four views. The climber can go
  to any date, past or future. The date control has the accessible name "Choose a date".
- After a press of one of the three buttons, or after a pick, a live region
  announces the new date, for a screen reader. The focus stays on the pressed
  button, or on the date control after a pick. A pick that clears the value
  keeps the current date. `PROVISIONAL: the announcement and the focus after a pick, and the empty pick, are director defaults.`
- The Track date starts as the current date. It stays when the climber goes to
  another view of Track. Leaving the group Track sets it back to the current
  date.
- The browsed date, the focus, and a half-typed value with its cursor survive a
  render that comes from another read.
- Today, Session, Training and Measure show the same date bar. A step on one shows the same date
  on the others.

## Common log rules

They hold for the log of Today, the form of Session, Routes, Training and Measure.

- The log needs a network. A save without a server fails, shows a message in
  plain words, and writes nothing later: it never waits in a queue. A lost
  connection says "Not saved. Check the connection and try again." Any other
  cause says "Not saved. Try again later." Offline logging comes later.
- A view reads its record from the server each time a date shows, and a read
  waits until the saves of that date have ended, good or failed. The order
  lives in the store of the signed-in user, not in the view.
- A save that fails after the climber left the date, or left the view and came
  back, still shows its alert, with the date ("Fri 25 Dec 2026: Not saved. ...").
