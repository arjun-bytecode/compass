# Spec 009 — Grades

**Status:** implemented
**Depends on:** 002-academics
**Source files:** `app/core/selectors.js` (grade maths), `app/core/reducer.js`
(validation), `app/views/classes.js` (entry and display)

## Problem

A course stores `targetGrade` — what the student is aiming for — but no score is ever
recorded, so the app can never say what the grade currently is. The student recomputes a
weighted average by hand, and the term GPA, which often decides a scholarship or a
placement, is invisible.

## Users & jobs

- **US-14** As a student, I want to record the score and weight of each marked piece of work once, then see the course grade without a spreadsheet.
- **US-15** As a student, I want to know how much of the course weight is still unmarked, so I read the current grade honestly.
- **US-16** As a student, I want the term GPA to update as grades come in, and to know which classes it leaves out.
- **US-17** As a student, I want each semester's GPA kept apart and a cumulative GPA across the semesters I have stored, so a class from last term cannot quietly change this term's number.

## Functional requirements

| ID | Requirement |
| --- | --- |
| FR-GRADE-01 | Record an optional weight (0–100, the share of the final course grade) on any coursework item. Blank or 0 means the item does not count. |
| FR-GRADE-02 | Record an optional score as points earned out of a maximum on any coursework item; a blank score clears it and a score above the maximum is clamped to the maximum. |
| FR-GRADE-03 | Compute a course's current grade as the weight-weighted mean of its graded items' percentages, Σ(percent × weight) / Σ(weight). Ungraded items never contribute. |
| FR-GRADE-04 | Show, per course, the current percentage, its letter and 4.0 points, the graded weight covered against the weight planned, and the stored target grade. |
| FR-GRADE-05 | Compute a GPA projection for a set of courses as the credit-weighted mean of counted courses' grade points, where a counted course has at least one recorded grade; name the classes and credits left out. |
| FR-GRADE-06 | Map percentages to letters and grade points with one documented scale per workspace, held in `state.settings.gradingScale` (4.0 GPA, 10.0 CGPA or percentage, each with editable cutoffs); the default is the documented 4.0 scale, never a guess. |
| FR-GRADE-07 | A score recorded on an item with no weight is never hidden: the coursework row shows it marked "not counted", the grades table names it as scored without a weight, and the record-a-grade dialog says it is left out until a weight is set. |
| FR-GRADE-08 | Group the grades table by each course's stored term, showing every term's classes, credits and GPA separately. A course with no term is grouped under "No term set" and is never merged into a named term. |
| FR-GRADE-09 | Show a cumulative GPA across every stored term as the credit-weighted mean of all counted courses, stating how many terms and classes it draws on. |

## Acceptance criteria

- **AC-GRADE-01** A 10%-weighted item at 44/50 (88%) and a 30%-weighted item at 38/50 (76%) give the course 79%, not the unweighted mean of 82%.
- **AC-GRADE-02** An item with a weight but no score leaves the current grade unchanged and appears in the remaining weight.
- **AC-GRADE-03** A course with weights but no scores shows "No grades yet", and the term GPA names it as left out.
- **AC-GRADE-04** Clearing a score removes its contribution and returns the weight to remaining.
- **AC-GRADE-05** Two 3-credit classes at 4.0 and 3.3 points give a term GPA of 3.65; a 4-credit class shifts it proportionally.
- **AC-GRADE-06** A weight of 140 is stored as 100, and a score of 60 out of 50 is stored as 50.
- **AC-GRADE-07** A course whose weights add to more than 100 is flagged in the grades table rather than silently normalised.
- **AC-GRADE-08** A score of 18/20 on an item with no weight shows `18/20 · 90%` on its coursework row with a "not counted" note, leaves the course grade and GPA unchanged, and is listed in the grades-table warning.
- **AC-GRADE-09** Opening Record grade on that item says the score is not counted; setting a weight of 10 makes it count and clears the warning everywhere.
- **AC-GRADE-10** Two 3-credit classes at 4.0 and 3.3 in one term, and a 4-credit class at 2.0 in another, give term GPAs of 3.65 and 2.00, and a cumulative GPA of 2.99 over two terms.
- **AC-GRADE-11** A scored course with a blank term appears under "No term set" with its own GPA, is absent from every named term, and still counts in the cumulative GPA.

## Non-functional

- **NFR-GRADE-01** Grade maths is pure and divide-by-zero safe: no grades yields `null`, never `0`, `NaN` or `Infinity`.
- **NFR-GRADE-02** Scores and weights are the only stored values; every percentage, letter, point and GPA is recomputed from state, never persisted.
- **NFR-GRADE-03** Recording a grade is keyboard reachable from the coursework row and the coursework form; the dialog is labelled and prefilled with the item's current values.

## Non-goals

- Predicting final grades, or "what do I need on the final" what-if maths.
- Transcript or LMS import.
- Per-term GPA snapshots: every figure is recomputed from live coursework, so deleting an
  old class changes the cumulative GPA instead of leaving a frozen record behind.
- Per-course or curved grading scales; one workspace scale keeps every number reproducible.
- Replacing an assignment's status with its score: completing and grading stay independent.

## Open questions

- Should the scale be per course? Not in v1: one workspace scale (spec 011) covers the
  common 4.0, 10.0 and percentage systems without a second dimension to reason about.
- Should a finished term's classes be locked once its GPA is known? Not in v1; the
  cumulative figure would then need its own stored history, which the non-goals exclude.
