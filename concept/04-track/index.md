# Track

Track holds what the climber does and uses in a session. So far two views have
moved in: Today, with its log, and Menu, with one fold, Gym routes. Measure,
Session and Training stay empty.

The parts of this document, one for each view:

- `today.md`: Today, the planned work of one date and its log, and the day record.
- `menu.md`: Menu, with the fold Gym routes.

## Track date

Today shows one date at a time. The date bar sets it.

- The date bar shows the date as "Sun 20 Dec 2026", with a button "Previous
  day", a button "Next day" and a button "Today". "Today" returns to the
  current date. A button keeps the keyboard focus after it is used.
- After a press of one of the three buttons a live region announces the new
  date, for a screen reader. The focus stays on the pressed button.
- The date bar has no date picker. The climber can go to any date, past or
  future.
- The browsed date, the focus, and a half-typed value with its cursor survive a
  render that comes from another read. Leaving Today and coming back starts on
  the current date.

## Common log rules

- The log needs a network. A save without a server fails, shows a message in
  plain words, and writes nothing later: it never waits in a queue. A lost
  connection says "Not saved. Check the connection and try again." Any other
  cause says "Not saved. Try again later." A failed tick goes back to the
  stored state. A typed value stays in its field, marked "Not saved", so that
  the climber can try again. A retry is an action of the climber: Enter, or a
  changed text. Leaving the field does not save again. A row with several
  fields shows each message on its own line, with the name of its field, for
  example "Left, rep 2: Not saved". Offline logging comes later.
