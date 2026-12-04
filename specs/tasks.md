# Implementation tasks

Every task cites the requirements it satisfies. `tools/check_specs.py` fails the build if a
requirement is missing here or missing from the code. Status reflects `main`.

## T-FOUND — Foundation

- [x] **T-FOUND-01** Versioned `localStorage` store with debounced writes and safe boot.
  Satisfies: FR-FOUND-01, FR-FOUND-11, NFR-FOUND-03, AC-FOUND-01
- [x] **T-FOUND-02** Export/import with shape and version validation.
  Satisfies: FR-FOUND-02, AC-FOUND-02, AC-FOUND-03
- [x] **T-FOUND-03** Labelled sample semester with banner, loaded on demand (the first-run wizard owns seeding since spec 011).
  Satisfies: FR-FOUND-03
- [x] **T-FOUND-04** Hash router, active nav state, Today fallback.
  Satisfies: FR-FOUND-04, AC-FOUND-04
- [x] **T-FOUND-05** Global quick-add dialog (`a` key, header button, Escape/focus handling).
  Satisfies: FR-FOUND-05, AC-FOUND-05
- [x] **T-FOUND-06** Toast system and destructive-action confirmations.
  Satisfies: FR-FOUND-06, AC-FOUND-06
- [x] **T-FOUND-07** Local-date utilities, Monday week start, due-date maths.
  Satisfies: FR-FOUND-07, FR-ACAD-07, AC-FOUND-07, NFR-ACAD-02
- [x] **T-FOUND-08** Keyboard/ARIA pass, visible focus, labelled fields.
  Satisfies: FR-FOUND-08, AC-FOUND-08
- [x] **T-FOUND-09** Responsive shell: sidebar ≥1024px, bottom nav below.
  Satisfies: FR-FOUND-09, NFR-ACAD-01
- [x] **T-FOUND-10** Zero-dependency static runtime with optional stdlib server.
  Satisfies: FR-FOUND-10, NFR-FOUND-01
- [x] **T-FOUND-11** HTML escaping helper used by every view.
  Satisfies: NFR-FOUND-02

## T-ACAD — Academics

- [x] **T-ACAD-01** Course CRUD (code, title, instructor, term, credits, meetings, room, colour, target grade).
  Satisfies: FR-ACAD-01, AC-ACAD-01
- [x] **T-ACAD-02** Course cards with schedule, week study minutes, open work, next due.
  Satisfies: FR-ACAD-02, FR-ACAD-08
- [x] **T-ACAD-03** Assignment CRUD with kind, due date/time, notes and unfiled support.
  Satisfies: FR-ACAD-03, FR-ACAD-06, AC-ACAD-05
- [x] **T-ACAD-04** Assignment grouping: Overdue / Today / This week / Later / Done.
  Satisfies: FR-ACAD-04, AC-ACAD-02, AC-ACAD-03
- [x] **T-ACAD-05** Study logging per course feeding week and term totals.
  Satisfies: FR-ACAD-05, FR-ACAD-08, AC-ACAD-04
- [x] **T-ACAD-06** Shared due-soon selector used by Today, Classes, assistant and Review.
  Satisfies: FR-ACAD-07
- [x] **T-ACAD-07** Week timetable of recurring meetings plus today's classes on Today.
  Satisfies: FR-ACAD-09, AC-ACAD-01
- [x] **T-ACAD-08** Course deletion with confirmation and explicit cascade note.
  Satisfies: FR-ACAD-01, AC-ACAD-06

## T-GOAL — Goals & projects

- [x] **T-GOAL-01** Goal CRUD with horizon, domain, target date, note, status.
  Satisfies: FR-GOAL-01, FR-GOAL-04, FR-GOAL-08
- [x] **T-GOAL-02** Milestones with toggle/delete and derived progress.
  Satisfies: FR-GOAL-02, AC-GOAL-01, AC-GOAL-02
- [x] **T-GOAL-03** Manual progress control for goals without milestones, clamped 0–100.
  Satisfies: FR-GOAL-03, AC-GOAL-03, NFR-GOAL-02
- [x] **T-GOAL-04** Project CRUD with status, next action, target date, link.
  Satisfies: FR-GOAL-05
- [x] **T-GOAL-05** Project time logging with total and last-touched.
  Satisfies: FR-GOAL-06, AC-GOAL-05
- [x] **T-GOAL-06** At-risk selector (≤30 days, <50% progress, active only).
  Satisfies: FR-GOAL-07, AC-GOAL-04, AC-GOAL-06
- [x] **T-GOAL-07** Optimistic milestone updates.
  Satisfies: NFR-GOAL-01

## T-READ — Reading

- [x] **T-READ-01** Book CRUD with author, total pages, status, rating.
  Satisfies: FR-READ-01, FR-READ-08
- [x] **T-READ-02** Reading logs, page clamping, auto status and finish date.
  Satisfies: FR-READ-02, FR-READ-03, AC-READ-01, AC-READ-02
- [x] **T-READ-03** Notes/quotes with page, newest first, deletable.
  Satisfies: FR-READ-04, AC-READ-04
- [x] **T-READ-04** Shelf filters with counts and progress bars (known and unknown totals).
  Satisfies: FR-READ-05, FR-READ-06, AC-READ-03, AC-READ-05
- [x] **T-READ-05** Weekly pages selector for Today and Review.
  Satisfies: FR-READ-07, NFR-READ-02
- [x] **T-READ-06** Divide-by-zero-safe reading progress.
  Satisfies: NFR-READ-01

## T-HLTH — Health & wellbeing

- [x] **T-HLTH-01** Health logging for workout, sport, meal, sleep, weigh-in.
  Satisfies: FR-HLTH-01, FR-HLTH-06
- [x] **T-HLTH-02** Weekly strip with per-day activity and totals (minutes, sessions, sleep avg, weight).
  Satisfies: FR-HLTH-02, FR-HLTH-05, AC-HLTH-01, AC-HLTH-02, AC-HLTH-04
- [x] **T-HLTH-03** Activity mix bars for the selected week.
  Satisfies: FR-HLTH-03
- [x] **T-HLTH-04** Entry deletion with confirmation and immediate total refresh.
  Satisfies: FR-HLTH-04, AC-HLTH-05
- [x] **T-HLTH-05** Weight latest value and delta vs previous weigh-in.
  Satisfies: FR-HLTH-02, AC-HLTH-03
- [x] **T-HLTH-06** Health rows in the shared streak and Review metrics.
  Satisfies: FR-HLTH-07, NFR-HLTH-02
- [x] **T-HLTH-07** Unit-labelled numbers and descriptive (non-judgemental) meal quality.
  Satisfies: NFR-HLTH-01, NFR-HLTH-03, AC-HLTH-06
- [x] **T-HLTH-08** Food log model and catalog lookup: action `food.log`, local `foodCatalog`, unknown foods rejected.
  Satisfies: FR-HLTH-08, FR-HLTH-09, AC-HLTH-07
- [x] **T-HLTH-09** Daily nutrition totals from food logs (selector, Health view, assistant answer).
  Satisfies: FR-HLTH-10, AC-HLTH-08, AC-HLTH-09

## T-ASST — Assistant

- [x] **T-ASST-01** Chat panel with history, suggested prompts, clear-history.
  Satisfies: FR-ASST-01, FR-ASST-12
- [x] **T-ASST-02** Local intent engine: study, assignments, reading, health, goals, projects.
  Satisfies: FR-ASST-02, FR-ASST-06, AC-ASST-01, AC-ASST-02, AC-ASST-03, AC-ASST-04
- [x] **T-ASST-03** Question answering from computed selectors.
  Satisfies: FR-ASST-03, FR-ASST-07
- [x] **T-ASST-04** Date and duration parsing.
  Satisfies: FR-ASST-04
- [x] **T-ASST-05** Entity resolution and explicit unfiled fallback.
  Satisfies: FR-ASST-05, AC-ASST-05
- [x] **T-ASST-06** Miss handling with example phrasings; zero actions on miss.
  Satisfies: FR-ASST-08, AC-ASST-08
- [x] **T-ASST-07** Optional model bridge with timeout, fallback and source badge.
  Satisfies: FR-ASST-09, FR-ASST-11, AC-ASST-06, AC-ASST-07
- [x] **T-ASST-08** Digest-only payload; server-side credentials.
  Satisfies: FR-ASST-10, NFR-ASST-02
- [x] **T-ASST-09** State-aware suggested prompts.
  Satisfies: FR-ASST-11
- [x] **T-ASST-10** Pure, DOM-free engine with fast parsing.
  Satisfies: NFR-ASST-01, NFR-ASST-04
- [x] **T-ASST-11** Escaped transcript rendering, plain-text replies.
  Satisfies: NFR-ASST-03
- [x] **T-ASST-12** Action rejection reporting for invalid model output.
  Satisfies: FR-ASST-07, AC-ASST-09
- [x] **T-ASST-13** One-step undo of the last assistant turn: snapshot before the turn, undo control on the applied reply, restore on activation.
  Satisfies: FR-ASST-13, AC-ASST-10
- [x] **T-ASST-14** Multi-turn clarification context (`state.conversation`) and follow-up continuation.
  Satisfies: FR-ASST-14, AC-ASST-12
- [x] **T-ASST-15** Confirmation cards for assistant-proposed actions (one-click Confirm).
  Satisfies: FR-ASST-15, AC-ASST-11
- [x] **T-ASST-16** Assistant read access to live state for advice across tabs.
  Satisfies: FR-ASST-16

## T-TASKS — Tasks

- [x] **T-TASKS-01** Unified task entity and `task.create` action (id, title, domain, linkedEntityId, dueAt, scheduledStart, scheduledEnd, priority, status, createdFrom).
  Satisfies: FR-TASKS-01, FR-TASKS-02
- [x] **T-TASKS-02** `task.complete` status transition; done tasks leave due-soon lists.
  Satisfies: FR-TASKS-03, AC-TASKS-03
- [x] **T-TASKS-03** Chat intent "schedule task: X by Y" parsing into task.create (domain inference, relative date resolution, time slots).
  Satisfies: FR-TASKS-04, AC-TASKS-01, AC-TASKS-02
- [x] **T-TASKS-04** Task surfacing in Today (Due soon) and domain tabs.
  Satisfies: FR-TASKS-05, AC-TASKS-01
- [x] **T-TASKS-05** Task id generation rule (NFR-TASKS-01).
  Satisfies: NFR-TASKS-01

## T-REV — Weekly review

- [x] **T-REV-01** Week selector (last 12 weeks) with visible range.
  Satisfies: FR-REV-01, AC-REV-01
- [x] **T-REV-02** Metric tiles for all domains plus active days.
  Satisfies: FR-REV-02
- [x] **T-REV-03** Per-course and per-domain proportional bars.
  Satisfies: FR-REV-03, AC-REV-02
- [x] **T-REV-04** Narrative summary from metrics only.
  Satisfies: FR-REV-04, AC-REV-03
- [x] **T-REV-05** At-risk goals and stalled projects list.
  Satisfies: FR-REV-05, AC-REV-06
- [x] **T-REV-06** Copy week summary as text with toast confirmation.
  Satisfies: FR-REV-06, AC-REV-05
- [x] **T-REV-07** Explicit empty state for weeks with no activity.
  Satisfies: FR-REV-07, AC-REV-04
- [x] **T-REV-08** Single-pass aggregation and bounded percentages.
  Satisfies: NFR-REV-01, NFR-REV-02

## T-GRADE — Grades

- [x] **T-GRADE-01** Optional weight (0–100) and score/outOf on coursework, validated and clamped in the reducer; a blank score clears it.
  Satisfies: FR-GRADE-01, FR-GRADE-02, AC-GRADE-06
- [x] **T-GRADE-02** Weighted course grade selector with graded and remaining weight; ungraded items never contribute.
  Satisfies: FR-GRADE-03, AC-GRADE-01, AC-GRADE-02, AC-GRADE-04
- [x] **T-GRADE-03** Percentage → letter → points mapping read from `state.settings.gradingScale`, defaulting to the documented 4.0 scale.
  Satisfies: FR-GRADE-06, AC-GRADE-05
- [x] **T-GRADE-04** Course-card grade facts and a term grades table with covered weight, target grade and an over-100% weight warning.
  Satisfies: FR-GRADE-04, AC-GRADE-03, AC-GRADE-07
- [x] **T-GRADE-05** Term GPA projection over counted courses, naming the classes and credits left out.
  Satisfies: FR-GRADE-05, AC-GRADE-03, AC-GRADE-05
- [x] **T-GRADE-06** Record-a-grade dialog from a coursework row, plus grade fields in the coursework form.
  Satisfies: FR-GRADE-02, NFR-GRADE-03
- [x] **T-GRADE-07** Import normalisation of weight, score and outOf so a pasted backup cannot store strings or out-of-range values.
  Satisfies: FR-GRADE-01, FR-GRADE-02, NFR-GRADE-02
- [x] **T-GRADE-08** Show a score that has no weight on its coursework row, name it in the grades table, and warn in the record-a-grade dialog until a weight is set.
  Satisfies: FR-GRADE-07, AC-GRADE-08, AC-GRADE-09
- [x] **T-GRADE-09** Grades table split into one block per stored term, each with its own credits, counted classes and GPA, plus a "No term set" group.
  Satisfies: FR-GRADE-08, AC-GRADE-10, AC-GRADE-11
- [x] **T-GRADE-10** Cumulative GPA across every term, stating the terms and classes it covers.
  Satisfies: FR-GRADE-09, AC-GRADE-10

## T-LIB — Library

- [x] **T-LIB-01** Library upload zone (drag-and-drop, file picker, clipboard paste).
  Satisfies: FR-LIB-01, AC-LIB-01
- [x] **T-LIB-02** Library item tagging (title, optional course, custom tags) with reducer validation.
  Satisfies: FR-LIB-02, AC-LIB-02
- [x] **T-LIB-03** IndexedDB blob store (database `compass_library_blobs`) plus state metadata via library actions.
  Satisfies: FR-LIB-03, AC-LIB-03
- [x] **T-LIB-04** Image preprocessing (max 1600 px on the longest edge, JPEG quality 0.8, each payload under 500 KB).
  Satisfies: FR-LIB-04, AC-LIB-04
- [x] **T-LIB-05** PDF text extraction via pdf.js and first-page rendering for scanned PDFs.
  Satisfies: FR-LIB-05, AC-LIB-05
- [x] **T-LIB-06** POST /api/study-extract (local server route and Vercel function) with multimodal AI call and strict JSON response.
  Satisfies: FR-LIB-06, AC-LIB-06
- [x] **T-LIB-07** No-key fallback: save the item with its raw text or image and show the note.
  Satisfies: FR-LIB-07, AC-LIB-07
- [x] **T-LIB-08** Library grid with search, filters, original preview and study guide tabs.
  Satisfies: FR-LIB-08, AC-LIB-08
- [x] **T-LIB-09** Item deletion removes the metadata row and the stored blob.
  Satisfies: FR-LIB-09, AC-LIB-09
- [x] **T-LIB-10** Export/import of library metadata via Settings.
  Satisfies: FR-LIB-10, AC-LIB-10
- [x] **T-LIB-11** Assistant digest of library notes and "Ask AI about this" per item.
  Satisfies: FR-LIB-11, AC-LIB-11

## T-WORK — Workspace & onboarding

- [x] **T-WORK-01** Four-step onboarding wizard opened on first run, with a skip path and no sample write.
  Satisfies: FR-WORK-01, AC-WORK-01, NFR-WORK-01
- [x] **T-WORK-02** Profile step: name, school, term, daily sleep and study targets, plus a one-click demo workspace.
  Satisfies: FR-WORK-02, AC-WORK-03
- [x] **T-WORK-03** Grading-scale presets (4.0, 10.0, percentage) with editable cutoffs and points, validated in the reducer.
  Satisfies: FR-WORK-03, AC-WORK-04, AC-WORK-05, AC-WORK-06, AC-WORK-12, NFR-WORK-02
- [x] **T-WORK-04** Course step: quick-add rows with code, title, credits and colour, saved in one action.
  Satisfies: FR-WORK-04, FR-WORK-06, AC-WORK-02
- [x] **T-WORK-05** Tracker step: built-in module toggles and up to two custom trackers.
  Satisfies: FR-WORK-05, FR-WORK-09, FR-WORK-10
- [x] **T-WORK-06** Grading scale and course archive wired through every GPA, card, picker and assistant context.
  Satisfies: FR-WORK-07, FR-WORK-08, AC-WORK-07, AC-WORK-08, NFR-WORK-04
- [x] **T-WORK-07** Settings workspace card: widget toggles, tracker CRUD, re-run setup, and export/import of the whole workspace.
  Satisfies: FR-WORK-10, FR-WORK-13, AC-WORK-09, AC-WORK-11, NFR-WORK-03
- [x] **T-WORK-08** Custom tracker logging from Today and the assistant, with digest and action reference for the model bridge.
  Satisfies: FR-WORK-11, FR-WORK-12, AC-WORK-10

## Open follow-ups (not built, intentionally)

These are recorded so they are not mistaken for defects:

- Bounded multi-turn clarification in the assistant (Spec 006, FR-ASST-14).
- Multi-device sync and conflict handling (Spec 001 open question).
- Calendar (`.ics`) import and reminder notifications — out of scope for v1.
- Grade prediction and what-if maths, and per-course grading scales — see spec 009
  non-goals. A workspace-wide scale is built (spec 011).
