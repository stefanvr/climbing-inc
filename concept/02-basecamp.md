# Basecamp

Basecamp is where the climber starts from: the climber's own profile and the
setup of the places where the climber trains. The app shows Basecamp
read-only.

## Data

- The data of one climber is one record in Cloud Firestore (project
  `climbing-inc`). The key of the record is the account of the signed-in
  climber.
- Only the signed-in climber reads their own record. Later the coach reads it
  too. The security rules enforce this.
- The source of the record is `data/maintained/basecamp.json`. A local seed
  script writes the record once from this file.

## Profile

- Birth date. The age is derived from it.
- Health: a list, newest first.
  - Each health item has a name, a period, a treatment, a current state and a
    next step.
  - The period has a start and an optional end. A period without an end is
    still active.
  - A start or an end is a month (`YYYY-MM`).
  - A period that starts and ends in one month shows as "Mon YYYY".
  - Health is optional.
- The account block (`scenarios/app-shell.md`, A9) shows first, above the
  profile. The account block, the age and the health timeline are cards.
  `PROVISIONAL: wording`

## Setup

- A list of locations, under one header "Locations". `PROVISIONAL: wording`
- One climbing location is the base location: the default location of a
  climbing session.
- Each location has a name, its activities and its equipment.
  - Activities: climbing, fitness.
  - Each location has at least one activity.
  - Equipment is optional: a list of names.
  - Walls are optional: a list of wall names, for a climbing location.
  - A climbing location has a gym: the slug of a gym in the gym list. The gym
    maps that gym to this location.
  - A location without a gym is not a climbing location. Its only activity is
    fitness.
  - Each slug links to at most one location.
  - The base location is a climbing location.
