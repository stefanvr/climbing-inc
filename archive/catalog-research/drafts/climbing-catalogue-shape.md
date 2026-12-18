# Climbing catalogue: shape (start)

A start on the climbing category of the exercise catalogue. Night run of
2026-12-06, shaper role. Everything here is `given` or `proposed`. Nothing is
`locked`. The user decides each item; section 6 holds the questions.

Source marks on each cue: **[U]** the user's input in the inbox, **[R]** the
inbox reference text (written by an assistant in the user's conversation),
**[S]** shaper proposal. Inbox pointers use the form `file › ID`. Files:
`index` = index.html, `lib` = reference-library.html, `state` =
my-climbing-state.html, all in `inbox/climbing_catalogue/` (main checkout).

## 1. Capture: what the inbox gives

All items `given`. The user's own words stay in quotes.

| # | item | pointer |
|---|---|---|
| G1 | Two pages: a Reference Library (knowledge) and My Climbing State (personal). State entries point to library entries by stable ID; the library never points back. | `index` › Architecture rule |
| G2 | Three kinds of information, kept apart: reference information, "state by me", recommendations. A recommendation becomes a goal or state only when the user adopts it. | `index` › Three kinds |
| G3 | Library groups: movement principles, footwork, body positioning and balance, climbing techniques, wall angles and styles, route reading. | `lib` › section headings |
| G4 | Movement sequence: "feet, turn/hip, reach"; look at the feet; the hand moves only after the hip is stable. | `lib` › MOV-001 |
| G5 | Three-point balance, the free hand relaxed, reach after balance is found. | `lib` › MOV-002, BODY-001 |
| G6 | "long arms exercise". | `lib` › MOV-003 |
| G7 | "silent feel" (footwork). | `lib` › FOOT-001 |
| G8 | "watch you feet". | `lib` › FOOT-002 |
| G9 | Three-second hover: the same three-point exercise, the hand hovers 3 s above the next hold. | `lib` › BODY-002 |
| G10 | Hip rotation is part of "turn/hip"; whether it happens naturally is "something to check". | `lib` › BODY-003 |
| G11 | Used regularly: rock-over, deadpoint, outside flag, lock-off. | `lib` › TECH-001…004 |
| G12 | Used sometimes: drop knee; heel hook, mostly "overhand". | `lib` › TECH-005, TECH-006 |
| G13 | Inside flag: not used. Dyno: "not used; somewhat excluded and no wish to do it". | `lib` › TECH-007, TECH-010 |
| G14 | Not yet listed by the user: foot swap, smearing, backstep, cross-through. | `lib` › FOOT-003, FOOT-004, TECH-008, TECH-009 |
| G15 | Wall angles slab, vertical, overhang as distinct terrain categories. | `lib` › WALL-001…003 |
| G16 | Traversing interests the user; the gym's boulder and spray walls seem too hard or unsuitable; a Kilter Board is there. | `lib` › STYLE-001 |
| G17 | Status labels: Familiar, Validating, Refining, Learning, Not a current priority. "Working labels, not grades." | `state` › Status vocabulary |
| G18 | Approach: validate familiar techniques first, then refine, then expand. "Not a beginner syllabus." | `state` › Current development approach |
| G19 | Session fit: Tuesday one main technique on comfortable routes; Thursday apply familiar skills on lead, no technical test on every climb; Saturday observe which techniques solve moves. | `state` › Fit with the 2027 training plan |
| G20 | Cycle: select, validate, decide, practise, review. | `state` › Progression cycle |
| G21 | "Proficiency has not been independently observed or verified." | `index` footer, `state` › Update log |
| G22 | Source: the PDF "How to Maximize Your First Year of Climbing" informed the categories; no page quotes. | `lib` › Sources and provenance |

Also `given` from the project: the user may become a trainer (WORK.md item
text). The review asks to tell apart "techniques you cannot yet perform" and
"techniques you can perform but don't consistently use"
(`reviews/2026-12-06-expert-assessment.md` › 11).

## 2. Conflicts

| K | conflict | sources | options | recommendation |
|---|---|---|---|---|
| K1 | The inbox splits a library from a state page. The locked rules know one entry type with a fixed field list; personal state has no field. | G1, G2 vs `catalogue/index.md` › Rules (`locked`) | A: add a state field to each entry (unlock the field list). B: entries keep the locked fields; the user's state lives in a separate state file that points one way to the entries. C: take over the inbox model whole (library plus state page), unlock the rules. | B. It keeps the locked rules and matches G1. |
| K2 | The library names sources and labels each statement by origin. The locked rule says "An entry stands alone. It names no sources." The cue rule names the coach manual and the director as cue sources; the inbox cues come from a conversation assistant and a PDF not yet read here. | G2, G22 vs `catalogue/index.md` › Rules | A: source marks only in this draft; a locked entry carries none. B: keep the marks in locked entries (unlock the rule). C: keep a separate provenance list next to the catalogue. | A. |
| K3 | The inbox keys entries by IDs (MOV-001 …). The locked field list has no ID; fitness entries use the name. | G1 vs `catalogue/index.md`, `catalogue/fitness.md` | A: the ID goes into the entry heading ("FOOT-001 · Silent feet"). B: the name is the key; the IDs live only in the state file as a cross-reference. C: drop the IDs. | A. One stable key for the state links, and no new field. |
| K4 | Climbing entries have no side quest: a side quest is a track outside climbing. | glossary › side quest vs the locked field list | A: "Side quest: none". B: use the field for the group (footwork, balance …). | A. B would give the term a second meaning. |
| K5 | No test exists for a climbing technique. C1 tests are fitness tests. A climbing track on the page is deferred. | field "test it feeds" vs `training-ideas.md` › C1, `decisions.md` (climbing track, deferred) | A: "Test: none yet". B: point to the single-try success rate on 6a (`plan.md` › Q1) where the entry feeds route reading. C: a new observation in the session log. | A now, B for MOV-001 and FOOT-002 only. |
| K7 | The item text asks to "assess the user's own level per technique"; review › 11 asks to assess "current ability". The inbox gives only the user's own state, not an assessment. | WORK.md item text, review › 11 vs G17, G21 | A: state by the user only. B: add an observed level later, from a coach or a filmed climb. | A now; B as a later slice when an observer exists. |
| K8 | At the gym: no exercises besides the warm-up; short gym exercises are deferred. A drill must not become an extra exercise. | `training-ideas.md` › Context, `decisions.md` (short exercises at the gym) | — | Each climbing "how" line describes a way to climb a route, not a separate exercise. All drafts below do so. |
| K9 | The item text groups techniques by hand, foot and balance. The inbox groups them in six sections (G3). | WORK.md item text vs G3 | A: inbox groups. B: hand, foot, balance. | A (newer, the user's own material). Cheap to change; not asked. |

Note, not a conflict: the inbox session table (G19) names Tuesday technique,
Thursday lead, Saturday projecting. The locked rotation C7 puts technique on
Tuesday of week B and Thursday of week A. Section 5 follows C7.

## 3. Proposed entry format for climbing

The locked fields, mapped to climbing. Status: `proposed`.

| locked field | climbing meaning | example |
|---|---|---|
| name | The technique or drill, in English; the user's word in quotes where it differs. Under K3-A, the ID leads the heading. | FOOT-001 · Silent feet |
| category | climbing, plus the group from G3 | climbing (footwork) |
| side quest | none (K4) | none |
| how | One line: how to climb a route with this focus. Never a separate exercise (K8). | Climb an easy route … |
| what to look at | 2–4 cues | Quiet contact |
| common faults | 2–3 faults | Foot tapped twice |
| ladder | Steps of terrain and difficulty: easy to harder holds; slab, vertical, overhang; top-rope, then lead. | big holds > small edges > lead |
| stop signs | Pain rules | Knee pain: stop … |
| test | K5 | none yet |

Where the user's state lives, per K1 option:

- **A:** one extra line in each entry: "State by the user: … (label)".
- **B (recommended):** a file `catalogue/climbing-state.md`. One row per entry:
  ID, state by the user, label (G17), date, next step if the user adopts one.
  Entries never point to it.
- **C:** two files that mirror the inbox: `climbing-library.md` with sources,
  `climbing-state.md`; the locked rules change.

Mapping to review › 11, `proposed` [S]: Learning means "not yet possible".
Validating and Refining mean "possible, not used consistently". Familiar means
"used; consistency not checked". These need different session use (section 5).

## 4. Draft entries

Status of every entry: `proposed`. Format: K1-B, K3-A, K4-A, K5-A. General
stop rule in each entry [S]: pain in the ankle or the knee ends the drill for
that session.

### 4a. Movement principles

**MOV-001 · Feet, hip, reach** (user: "feet, turn/hip, reach")
- Category: climbing (movement). Side quest: none. Test: none yet (K5-B: single-try rate).
- How: On an easy route, set the feet, then turn the hip, then reach. [U]
- Look at: eyes on the foot until it lands [U]; the hand moves only after the hip is stable [U]; the position is under control before the reach [R].
- Faults: the hand reaches before the feet are set [S]; a pause forced where the move needs flow [R]; a hip turn forced on every move [R].
- Ladder: slab > vertical > overhang; top-rope, then lead [S].
- Stop: general rule [S].

**MOV-003 · Long arms** (user: "long arms exercise")
- Category: climbing (movement). Side quest: none. Test: none yet.
- How: On an easy vertical route, hang on long arms between moves; let the legs push. [R][S]
- Look at: the arms relax where the position allows [R]; feet or hips move before the arms pull [R]; a bent arm only where the move needs it [R].
- Faults: a pull before the feet move [R]; straight arms forced on every move [R]; hips far from the wall [S].
- Ladder: vertical, big holds > vertical, smaller holds > slight overhang [S].
- Stop: elbow or shoulder pain; general rule [S].

### 4b. Footwork

**FOOT-001 · Silent feet** (user: "silent feel")
- Category: climbing (footwork). Side quest: none. Test: none yet.
- How: Climb an easy route; place each foot once and quietly, with no tap or shuffle. [R]
- Look at: no sound at contact [R]; one placement per hold [R]; full, safe contact, not a light touch [R].
- Faults: a slow tiptoe with poor contact [S]; a second placement to correct the first [S]; eyes away before the foot lands [S].
- Ladder: big footholds > small edges > slab > on lead [S].
- Stop: ankle stiffness that blocks a placement: choose bigger holds; general rule [S].

**FOOT-002 · Watch your feet** (user: "watch you feet")
- Category: climbing (footwork). Side quest: none. Test: none yet (K5-B: single-try rate).
- How: On an easy route, watch each foot until it lands, then look up to plan the next move. [R]
- Look at: the foot lands where you intended [R]; the eyes move on only after contact [R].
- Faults: eyes on the next handhold while the foot searches [S]; the eyes stay on the feet and the plan is lost [S].
- Ladder: with silent feet on the same route > small footholds > on lead [S].
- Stop: general rule [S].

### 4c. Body positioning and balance

**BODY-001 · Three-point balance**
- Category: climbing (balance). Side quest: none. Test: none yet.
- How: On easy terrain, keep three points on, let the free hand go loose, reach only when balanced. [U]
- Look at: the free hand loose [U]; the centre of mass over the feet [R]; the reach comes after balance [U].
- Faults: the free hand still grips [S]; the body swings open when the hand lets go [S]; points counted, balance not felt [R].
- Ladder: three-point balance > three-second hover > steeper terrain [U][S].
- Stop: general rule [S].

**BODY-002 · Three-second hover**
- Category: climbing (balance). Side quest: none. Test: none yet.
- How: As three-point balance, but the hand hovers 3 s above the next hold before it takes it. [U]
- Look at: the hand still above the hold [S]; the body quiet during the hover [S]; breathing goes on [S].
- Faults: a hover on a hold too hard for the pause [R]; a grab before 3 s [S]; breath held [S].
- Ladder: 1 s > 3 s; jugs > smaller holds; vertical > slight overhang [S].
- Stop: shorten or drop the pause at strain [R]; general rule [S].

**BODY-003 · Hip rotation**
- Category: climbing (balance). Side quest: none. Test: none yet.
- How: On an easy vertical route, turn the hip to the wall where the turn makes the reach longer. [U][R]
- Look at: the hip closer to the wall after the turn [R]; the turn comes only where it helps [R].
- Faults: square to the wall on every move [S]; a turn forced on a straight-up move [R]; the turn before the feet are set [S].
- Ladder: vertical > overhang; then backstep and drop knee [R][S].
- Stop: a twist felt in the knee of the standing leg: stop the turn; general rule [S].

### 4d. Climbing techniques

**TECH-001 · Rock-over**
- Category: climbing (technique). Side quest: none. Test: none yet.
- How: Put a foot on a high hold, move the weight over it, and stand up on that leg. [R]
- Look at: weight onto the foot step by step [R]; the body moves over the foot [R]; the legs lift, the arms guide [R].
- Faults: a pull with the arms [R]; hips away from the wall [S]; a jerk up [S].
- Ladder: knee height > hip height > higher; slab > vertical [S].
- Stop: knee pain in the deep bend under full weight: lower the foothold or stop; ankle stiffness in the high step: same [S].

**TECH-002 · Deadpoint**
- Category: climbing (technique). Side quest: none. Test: none yet.
- How: On a comfortable move, use a small body swing and catch the hold when the body stops. [R]
- Look at: the hand meets the hold at the top of the swing [R]; the feet stay on [S]; a soft catch [S].
- Faults: every reach a maximum throw [R]; the feet cut loose [S]; a late catch [S].
- Ladder: a short reach > a longer reach > smaller target hold [S].
- Stop: finger or shoulder pain; in bouldering, no dynamic moves at first (review › 5); general rule [S].

**TECH-003 · Outside flag**
- Category: climbing (technique). Side quest: none. Test: none yet.
- How: Put the free leg out to the side as a counterweight where the body would swing open. [R]
- Look at: the swing stops [R]; the flag comes where it helps, not by habit [R].
- Faults: a flag on the wrong side [S]; a flag where a foothold would do [S].
- Ladder: outside flag > inside flag (TECH-007) > back flag [R].
- Stop: general rule [S].

**TECH-004 · Lock-off**
- Category: climbing (technique). Side quest: none. Test: none yet.
- How: Hold a bent arm still while the other hand reaches. [R]
- Look at: a lock-off only where feet or hips cannot take the load [R]; the shoulder down [S].
- Faults: a lock-off by default instead of better feet [R]; a raised shoulder [S].
- Ladder: about 90° on jugs > deeper > smaller holds [S].
- Stop: elbow or shoulder pain; general rule [S].

**TECH-005 · Drop knee**
- Category: climbing (technique). Side quest: none. Test: none yet.
- How: Turn one knee in and down, bring the hip to the wall, and push on that foot. [R]
- Look at: the hip close to the wall [R]; a shallow position first [R]; no pain in the knee [R].
- Faults: a deep position forced [R]; the foot slips on a poor hold during the turn [S].
- Ladder: shallow > medium; vertical > overhang [S].
- Stop: any knee pain or twist feeling: no drop knee for that session [S].

**TECH-006 · Heel hook** (user: mostly "overhand"; meaning open, Q4)
- Category: climbing (technique). Side quest: none. Test: none yet.
- How: Put the heel on a hold and pull with the back of the leg to hold or move the body. [R][S]
- Look at: the placement on the hold [R]; the direction of the pull [R].
- Faults: the heel rests without a pull and slips [S]; the heel placed too high to pull [S].
- Ladder: a big hold at hip height > smaller holds > steeper terrain [S].
- Stop: pain in or behind the knee, or a hamstring cramp: stop [S].

### 4e. State by the user

From `state` › Initial state register. These are the user's own statements,
not an assessed level (K7). The labels came from the inbox page as
"provisional status".

| ID | entry | state by the user | label in the inbox |
|---|---|---|---|
| MOV-001, BODY-003 | Feet, hip, reach; hip rotation | "feet → turn/hip → reach, with the hand moving after the hip is stable" | Validating |
| MOV-003 | Long arms | "I suspect I may still pull too early"; wants to check whether the turn comes naturally | Validating |
| FOOT-001, FOOT-002 | Silent feet; watch your feet | "remembered footwork exercises from the last year" | Validating |
| BODY-001, BODY-002 | Three-point balance; hover | "I know both exercise variations" | Familiar / refining |
| TECH-001…004 | Rock-over, deadpoint, outside flag, lock-off | "Used regularly" | Familiar |
| TECH-005 | Drop knee | "Used sometimes" | Refining |
| TECH-006 | Heel hook | "Used sometimes, mostly described as 'overhand'" | Refining |

Inference [S]: all 13 entries are "possible, consistency not checked"
(review › 11). None is "not yet possible". The first slice therefore checks
use, and teaches nothing new.

## 5. Entries per session

Status `proposed` [S], unless marked. Rule from the inbox: one main technique
per session, on comfortable routes [R] (G19). Rotation: `training-ideas.md` ›
C7 (`locked`).

| session (C7) | focus, intensity | fitting entries | use |
|---|---|---|---|
| Tue, week A (top-rope) | endurance + single-try, moderate | FOOT-001, FOOT-002, MOV-003; single-try: MOV-001 | One cue for all laps. Read the route with MOV-001 in mind (C8). |
| Thu, week A (lead) | technique + lead, easy | MOV-001, FOOT-002, TECH-003 | Familiar skills on familiar routes; no technical test on every climb [R]. |
| Tue, week B (top-rope) | technique, easy | BODY-001, BODY-002, BODY-003, MOV-003, FOOT-001; TECH-005 shallow | The main slot for a drill. One entry per session. |
| Thu, week B (lead) | strength + lead, moderate | TECH-004, TECH-001 | Apply; check lock-offs at the clips. |
| Sat, A and B | projecting, hard | TECH-001…006 | Observe which technique solves a move [R]; no drill required. |
| Sat, week A | bouldering add-on (optional) | BODY-001, FOOT-001 | Low problems, climb down. No deadpoint, deep drop knee or heel hook at first (review › 5; `plan.md` › Q1). |
| Monthly review | — | all | The user updates the state file and picks the next entry [R]. |

## 6. Open questions

**Q1. Where does your own state per technique live? (K1)**
A: a state line inside each entry. B: a separate state file that points to
the entries; the entries keep the locked fields. C: the inbox model whole: a
library with sources and a state page; the locked rules change.
Recommendation: B.

**Q2. Do locked climbing entries show where each cue comes from? (K2)**
A: no; the marks stay in this draft.
B: yes, a mark per cue (unlocks "names no sources"). C: a separate
provenance list. Recommendation: A.

**Q3. Do climbing entries keep the inbox IDs (such as FOOT-001)? (K3)**
A: yes, in the heading: "FOOT-001 · Silent feet". B: only in the state file.
C: no IDs. Recommendation: A.

**Q4. You wrote that you use the heel hook mostly "overhand". What do you mean?**
A: on overhanging terrain ("overhang"). B: the heel above or next to the
hand. C: something else (your words). Recommendation: tell which; the entry
keeps your word in quotes until then.

**Q6. What does the "test" field say for a climbing technique? (K5)**
A: "none yet". B: "none yet", except feet-hip-reach and watch-your-feet,
which feed the single-try success rate on 6a. C: a new note per session in
the log. Recommendation: B.

**Q7. Do your five status labels become project terms?**
Labels: Familiar, Validating, Refining, Learning, Not a current priority.
A: yes, as written, in the glossary. B: fewer labels (your choice).
C: no labels; free text only. Recommendation: A.

**Q8. What goes into the first locked set?**
A: the 13 entries in section 4 only. B: also inside flag, foot swap,
smearing, backstep, cross-through. C: also wall angles, traversing and route
reading, as context entries. Dyno stays out in all options, by your wish.
Recommendation: A.

## 7. Next steps

Proposed order; the smallest try comes first.

1. The user answers Q1–Q3 (format).
2. Lock one entry as a try: FOOT-001 Silent feet. Climb it in the next
   technique session (Tuesday of week B). The user adds one state line.
3. After the try, lock the other 12 entries, with the answers to Q4, Q6, Q7.
4. Add the state file (Q1-B) and the glossary terms (Q7, plus "technique"
   and "drill" if the user wants them).
5. The page shows the climbing entries in the Exercises view (locked rule): a
   builder slice, after step 3.
6. Later: the second set (Q8-B, Q8-C), and cues from the coach manual once
   the user points at the PDFs.
