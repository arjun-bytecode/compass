# Spec 011 — Workspace & onboarding

**Status:** implemented
**Depends on:** 001-foundation, 002-academics, 009-grades
**Source files:** `app/components/onboarding.js` (wizard), `app/core/reducer.js`
(validation), `app/core/selectors.js` (grading scale and tracker maths),
`app/views/settings.js` (customisation), `app/views/today.js` (widgets),
`app/assistant/engine.js` and `app/assistant/llm.js` (tracker logging), `server.py`
(model action reference)

## Problem

Compass opens on a sample semester with a name the student did not choose. The 4.0
scale is fixed in code, so a student on a 10-point CGPA or a percentage system reads a
number that is not theirs, and there is no way to say which parts of the dashboard they
care about. Custom habits (LeetCode problems, protein grams) have nowhere to live.

## Users & jobs

- **US-18** As a new student, I want to describe my own term in four short steps, so the app is mine before I log anything.
- **US-19** As an evaluator, I want one click to load a filled workspace, so I can see the product without a setup wizard.
- **US-20** As a student on a CGPA or percentage system, I want the grade maths to use my scale, so the GPA I see is the one my college will print.
- **US-21** As a student, I want to hide the dashboard cards I do not use and add my own trackers, so the page reflects my week.
- **US-22** As a student, I want to log a custom tracker from the assistant in plain words, so I never open a form for a two-second entry.

## Functional requirements

| ID | Requirement |
| --- | --- |
| FR-WORK-01 | On first run, when no profile has been saved, open a four-step onboarding wizard (profile and term, grading scale, courses, trackers) instead of seeding the sample semester. |
| FR-WORK-02 | Step 1 captures student name (required), school (optional), term name, and daily sleep and study hour targets, and offers a one-click "Load demo workspace" that seeds the labelled sample semester. |
| FR-WORK-03 | Step 2 offers the presets 4.0 GPA, 10.0 CGPA and Percentage, each with editable minimum-percentage cutoffs and grade points, saved to `state.settings.gradingScale`. |
| FR-WORK-04 | Step 3 lets the student add any number of courses with code, title, credits and colour tag, or skip and add them later. |
| FR-WORK-05 | Step 4 lets the student choose built-in dashboard modules and add up to two custom trackers (name, unit, number or boolean type, daily target). |
| FR-WORK-06 | Completing the wizard writes the profile, settings, courses and trackers in one validated action and marks the workspace as set up; Settings offers "Re-run setup" which reopens the wizard without deleting data. |
| FR-WORK-07 | Every GPA figure (course points, term GPA, cumulative GPA) is computed from the saved grading scale; on the percentage preset the aggregate is the credit-weighted average percentage. |
| FR-WORK-08 | Courses can be added, edited, archived and deleted, with credits and coursework weights editable; archived courses leave the timetable and course cards but stay in the grade tables, and every course list (Library picker, assistant digest) reflects changes immediately. |
| FR-WORK-09 | `state.settings.widgets` stores a boolean per dashboard module, and Today renders only the enabled modules; Settings toggles them. |
| FR-WORK-10 | `state.customTrackers` stores `{ id, name, unit, type: 'number' \\| 'boolean', dailyTarget, enabled }`; the student can create, rename, retarget, toggle and delete trackers in Settings, and log a value for one from Today. |
| FR-WORK-11 | `state.trackerLogs` stores `{ id, trackerId, date, value, createdAt }`; the reducer rejects a log for an unknown or disabled tracker and clamps values to ≥ 0. |
| FR-WORK-12 | The assistant digest includes active custom trackers and their totals, and the local engine turns "solved 3 LeetCode problems" or "hit 120g protein" into a `tracker.log` action for the matching tracker; the model bridge receives the same trackers in its digest and action reference. |
| FR-WORK-13 | Export writes the whole workspace, including settings, grading scale, widgets, custom trackers and tracker logs, as one JSON file, and import restores all of it. |

## Acceptance criteria

- **AC-WORK-01** With empty storage, the app opens the wizard and no sample data is written; closing the tab before finishing leaves no profile.
- **AC-WORK-02** Completing the wizard with name, term, 10.0 CGPA, two courses and one tracker saves all of it, and a reload shows the same values with no wizard.
- **AC-WORK-03** "Load demo workspace" fills the sample semester and marks it as the sample.
- **AC-WORK-04** On the 10.0 scale, two 3-credit courses at 9.0 and 8.0 points give a term GPA of 8.50; the same courses on the 4.0 scale give 3.65 only when their points map to 4.0 and 3.3.
- **AC-WORK-05** Switching the preset to Percentage shows a credit-weighted average percentage and labels the figure as a percentage, not a GPA.
- **AC-WORK-06** Editing a cutoff on the scale changes the letter and points of a course whose percentage sits between the old and new cutoff.
- **AC-WORK-07** Archiving a course removes it from the timetable and course cards, keeps its grades in the term table, and removes it from the Library course picker.
- **AC-WORK-08** Disabling the Health widget removes that card from Today and leaves the Health route untouched.
- **AC-WORK-09** A custom tracker created in Settings appears on Today, and logging 3 problems stores a `trackerLogs` row of 3 that survives a reload.
- **AC-WORK-10** "solved 3 LeetCode problems" logs 3 to the LeetCode tracker and replies with the new total; an unknown tracker name produces a clarifying reply and no action.
- **AC-WORK-11** Export then import restores the profile, grading scale, widget toggles, courses, custom trackers and their logs.
- **AC-WORK-12** An import with an unknown grading preset falls back to the default scale instead of breaking the grade view.

## Non-functional

- **NFR-WORK-01** The wizard is keyboard reachable, labelled, and fits a 360px viewport; Escape closes it without writing anything.
- **NFR-WORK-02** Grading scale entries are validated: cutoff 0–100, points 0–100, at most 30 rows, sorted by cutoff descending; a malformed scale falls back to the default.
- **NFR-WORK-03** Tracker names are escaped everywhere they render and are unique ignoring case.
- **NFR-WORK-04** Every figure on the dashboard still comes from `selectors.js`; no view computes its own total.

## Non-goals

- Accounts, sync or multi-device merge.
- Per-course grading scales (one scale per workspace), curved scales, or grade prediction.
- Custom tracker history charts beyond this week's totals.
- Renaming or reordering the built-in routes.

## Open questions

- Should archived courses drop out of the cumulative GPA? Not in v1: an archived class is
  still part of the transcript.
