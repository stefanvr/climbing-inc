# Track

Track holds what the climber does and uses in a session. So far four views have
moved in: Today, with its log, Session, with the routes of its date, Training, with the notes of its date, and Measure, with the test values of its date. Session and Training hold the dock of helpers.

The parts of this document, one for each view:

- `today.md`: Today, the planned work of one date and its log, and the day record.
- `session.md`: Session, the form of the climbing session of one date.
- `routes.md`: Routes, the route list and the route form below the session form.
- `helpers.md`: the dock of helpers on Session and Training, and its helpers Warm-up, Available routes (the gym routes) and Cheat sheet (the words of a route comment).
- `training.md`: Training, the training notes of one date: the note cards and the form of a manual note.
- `measure.md`: Measure, the test values of one date: the entry form, the history of the measures and the measure record.

The stopwatch (below) belongs to Today and Measure together. The dock of helpers belongs to Session and Training together (`helpers.md`).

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
  keeps the current date. A value with a year before 1000, such as a half-typed year, also keeps the current date. `PROVISIONAL: the announcement and the focus after a pick, and the empty pick, are director defaults.`
- The Track date starts as the current date. It stays when the climber goes to
  another view of Track. Leaving the group Track sets it back to the current
  date.
- The browsed date, the focus, and a half-typed value with its cursor survive a
  render that comes from another read.
- Today, Session, Training and Measure show the same date bar. A step on one shows the same date
  on the others.
- The date bar stays in view below the top bar while the page scrolls. `locked`

## Stopwatch

The stopwatch times a hold. Today and Measure show it; no other view does (Session and Training show the dock of helpers, `helpers.md`). The scenarios are T54 to T57, T60 and T61 in
`scenarios/track/today.md`; Measure points to them (M24).

- A dock, a bar fixed at the bottom of the page, holds the button "Stopwatch" and the line of the last copy. The stopwatch dock shows on
  Today and on Measure, in each state of the view, also when the view shows "No Plan data yet." or a line of Program.
- The button opens the modal dialog "Stopwatch". The page behind it is inert. The dialog shows the time in big digits (m:ss,
  "0:00" at the start), the seconds below it ("0 s"), the buttons "Start" and "Close", and the hint "Starts after 5 seconds.
  Close copies the seconds." Each opening starts at 0:00.
- Start gives a lead-in of 5 s: the digits count 5, 4, 3, 2, 1 and the line below reads "Get ready". The button Stop is disabled
  during the lead-in. Then the time counts up in m:ss and the line shows "<n> s".
- Stop freezes the time. Then the dialog offers "Restart" and "−1 s". Restart starts a new lead-in and a new count from 0. "−1 s"
  takes one second off the stopped time and stops at 0 (the button is then disabled).
- Close, and Esc in the same way, copies the seconds of a stopped time to the clipboard as a plain number ("45") and closes the
  dialog. The dock shows "Copied <n> s" for a few seconds, or "<n> s (copy failed)" when copying fails.
  A few seconds is 6 s.
- Close, and Esc, without a stopped time (not started, in the lead-in, or running) copies nothing, discards the time and the dock
  shows no line.
- A line that is still on show when the dock hides is gone when the dock shows again.
- The screen stays on while the stopwatch runs, where the browser allows it. A browser without that feature runs the stopwatch
  with no error. The browser drops the lock when the tab hides: the stopwatch requests it again when the tab shows again while it runs.
- The stopwatch writes nothing to the database and does not lock the date bar. The climber types the seconds into a field: Close
  fills no field, on Measure too (`decisions.md`).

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
