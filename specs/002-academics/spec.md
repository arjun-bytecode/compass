# Spec 002 — Academics (classes & coursework)

**Status:** implemented
**Depends on:** 001-foundation
**Source files:** `app/views/classes.js`, `app/core/selectors.js`, `app/core/reducer.js`

## Problem

Assignments are scattered across syllabi and the LMS. The student needs to see, per
course, what is due next, how much time they have put in, and what their week looks like.

## Users & jobs

- **US-04** As a student, I want to see everything due this week in one ordered list.
- **US-05** As a student, I want study time attributed to the course it belonged to.
- **US-06** As a student, I want to add a class in seconds and fix details later.

## Functional requirements

| ID | Requirement |
| --- | --- |
| FR-ACAD-01 | Create, edit and delete a course with code, title, instructor, term, credits, meeting days, start/end time, room, colour and target grade. |
| FR-ACAD-02 | Each course card shows its meeting schedule, study minutes this week, open assignment count and the next due item. |
| FR-ACAD-03 | Create, edit, complete and delete an assignment with course (or unfiled), title, kind (homework, essay, exam, quiz, project, reading), due date, optional due time, notes. |
| FR-ACAD-04 | Group assignments into Overdue, Today, This week, Later and Done; sort ascending by due date within groups. |
| FR-ACAD-05 | Log a study session (course, minutes, date, optional note) from the app or the assistant. |
| FR-ACAD-06 | Allow assignments with no course; show them in an explicit "Unfiled" group rather than dropping them. |
| FR-ACAD-07 | Compute every "due soon" surface from one selector so Today, Classes, the assistant and Review agree. |
| FR-ACAD-08 | Show per-course study totals for the current week and for the whole term. |
| FR-ACAD-09 | Show a week timetable of recurring class meetings (day + start/end), including today's classes on Today. |

## Acceptance criteria

- **AC-ACAD-01** Adding a course with meeting days Monday/Wednesday renders both meetings in the timetable.
- **AC-ACAD-02** Assignments due yesterday and unfinished appear under Overdue, never under This week.
- **AC-ACAD-03** An assignment completed today appears under Done with a strikethrough and leaves the due-soon count.
- **AC-ACAD-04** Logging 45 minutes for CS201 raises CS201's week total by 45 and the global study total by 45.
- **AC-ACAD-05** An assignment with no matching course shows under "Unfiled" and still sorts by date.
- **AC-ACAD-06** Deleting a course requires confirmation and removes its assignments only after confirmation says so.

## Non-functional

- **NFR-ACAD-01** Timetable handles up to 8 courses × 4 meetings without layout breakage.
- **NFR-ACAD-02** Due-date maths uses local dates and tolerates assignments with no time set.

## Non-goals

Transcript import, LMS sync, grade prediction forecasts, recurring assignment generation.
Recorded grades, weighted course grades and the term GPA projection moved to spec 009
when `targetGrade` gained a recorded counterpart.

## Open questions

- Should an incomplete course's assignments keep their course label after deletion?
  Current decision: deleting a course deletes its assignments and says so in the dialog.
