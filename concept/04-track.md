# Track

Track holds what the climber does and uses in a session. So far one view has
moved in: Menu, with one fold, Gym routes. Measure, Today, Session and
Training stay empty.

## Menu

Menu answers one question: what can the climber do in this session? The
climber scans it before or during a session. It will hold three folds: Warm-up,
Skills and drills, and Gym routes. Only Gym routes has moved in; Menu shows
no placeholder for the others.

- Menu is the view `#menu` in the group Track. It stands directly after Today.
  Track still opens on Today.
- The fold Gym routes starts open. Nothing saves its state.
- The climber's own data holds the gym route lists. The climber imports them;
  the app never writes the other records.

## Gym routes

A gym route is one route or boulder that is on the wall of a gym now. A gym
route list is all gym routes of one gym, from one import. The word "route"
alone is not a gym route: in v1 it means a logged climb.

### Import

- The climber runs a bookmarklet on 8a.nu. It puts a JSON text on the
  clipboard. The climber pastes the text into the import control of the fold.
- Each import replaces the whole list of that gym. The list of another gym
  stays.
- The text is untrusted. The app reads it as data and shows every text as
  text, never as HTML. A colour is valid only as `#RRGGBB`.
- The gym of the text is the 8a.nu slug. The Catalog links it: a gym of
  `data/catalog/gyms.json` has the optional field `slug8a`. The list stores
  the slug of the Catalog gym.
- The app refuses an import with a message in plain words, and the stored list
  stays, when:
  - the text is not JSON;
  - the text is not a list of the bookmarklet (source `8a.nu`, a gym, an
    import date, `missing` and a list of rows);
  - the Catalog links no gym to the 8a.nu slug;
  - `missing` is not empty: 8a.nu gave no ropes or no boulders;
  - the list has no rows, or more than 400;
  - a row is invalid: the message names its place in the list;
  - a date does not exist (30 Feb, hour 24), in the import date or in a row;
  - the import date is more than one day after now: a wrong clock on the
    device that ran the bookmarklet must not lock a gym, because no import
    with an earlier date could replace that list. The check takes the clock
    as an argument; the `?today=` hook of the app is not used for it;
  - the stored list would hold more than 800 kB of text. The limit stays below
    the 1 MiB of a document, so that very long texts get their own reason and
    are never a failed write;
  - the import date is older than the date of the stored list of that gym.
- A failed write shows a message that names the cause that the app knows. A
  lost connection says "Check the connection and try again." A newer stored
  list says that a newer list is stored. Any other failure says that the list
  was not saved and names no cause. A good import shows the new counts in the
  status line above the list, closes the import control, brings the status
  line and the list into view, and puts the keyboard focus on the summary line
  of the list. A refused import and a failed write show their alert in the
  import control, where the climber pressed, and keep it in view.
- The write fails without a server, and then writes nothing: it never waits
  in a queue that lands later. A read that cannot reach the server is a failed
  read, not an empty list.

### Stored data

- One list is one document, in the data of the climber, with the key of the
  gym: `climbers/{uid}/gymRouteLists/{gym}`. The security rules let only the
  signed-in owner read and write it. The records `climbers/{uid}` and
  `plans/{uid}` stay read-only for clients.
- A list has `source` (`8a.nu`), `gym` (the slug of the Catalog gym),
  `extracted_at` (the import date, from the text) and `gym_routes`.
  `extracted_at` has one form: whole seconds and `Z`, for example
  `2026-12-19T17:50:11Z`. The parser cuts fractions of a second. The rules
  and the app compare the date as a text, and that order is the order of time.
- A gym route has `id` (the 8a.nu id), `kind` (`rope` or `boulder`), `name`,
  `grade`, `sector`, `wall`, `colour`, `colour2`, `card_label`, `set_at`,
  `expires_at` and `height`. A value that 8a.nu does not give is `null`.
- The app never stores or shows the name of a setter.
- The rules check the keys and types of the list, the form of `extracted_at`,
  and keep the number of gym routes between 1 and 400. A list of 176 gym routes is about 43 kB, far below
  the 1 MiB limit of a document. The rules cannot check each row; the app does,
  and the list is the owner's own.

### View

- The fold shows the gym name, the date of the list, and the number of shown
  ropes and boulders. With more than one list, a choice by gym comes first.
- The top of the fold is short, because a real list has more than a hundred
  gym routes and a phone shows few: the filters take two lines, and the first
  gym routes show on the first screen. The kind (Ropes, Boulders) is two
  chips. The wall and the maximum grade are two select fields side by side,
  the wall first. The wall has the choice "All". Every wall name of IVY fits
  at 375 px and at 320 px.
- Without a list the import control stands on top and open. With a list it
  stands below the list and starts closed.
- A render that comes from another read (the record or the plan ends after
  Menu shows) keeps what the climber sees: the pasted text, the filters, the
  state of the import control and the result of an import that ended. Leaving
  Menu and coming back may keep or reset the filters. An import that ends
  after a render still shows its result.
- A gym route past its end date is hidden from the day after its end date. It
  stays in the stored data.
- Filters: the kind (ropes or boulders), the wall, and the maximum grade. The
  walls and grades are those of the shown gym routes of the kind. A switch of
  the kind sets the wall and the grade back to "All" and "Any". Ropes use
  French grades and boulders use Font grades; both sort by the grade order
  (4a < 4b < 4c < 5a < 5a+; 5 < 5+ < 6A < 6A+). The rows keep the order of the
  import. A choice of a filter keeps the keyboard focus on that control. When
  the filters match nothing, the list says "No gym routes match the filters."
- A closed row is for a quick scan: the colour swatch, the card label, the
  name, the grade and the wall. An open row shows the set date, the end date,
  the height, the sector and the second colour. It shows a link only when the
  data has one; the data has none yet.
- Colour never carries information alone: each swatch has a text alternative
  with the colour name.
- Without a list the fold says "No gym route list yet." and shows the import
  control with a short help text.
- The view shows no climbing result: no "Not sent", no best result and no log
  count. The log is not in the app yet.
