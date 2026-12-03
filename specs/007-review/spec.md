# Spec 007 — Weekly review & insights

**Status:** implemented
**Depends on:** 001–005
**Source files:** `app/views/review.js`, `app/assistant/insights.js`, `app/core/selectors.js`

## Problem

A tracker that only accepts data gives nothing back. The student needs a weekly readout
that says what actually happened, in numbers and in one honest paragraph.

## Users & jobs

- **US-19** As a student, I want a Sunday-evening summary of the week I just had.
- **US-20** As a student, I want to see where my hours went, per course and per domain.
- **US-21** As a student, I want the app to point at the one thing slipping.

## Functional requirements

| ID | Requirement |
| --- | --- |
| FR-REV-01 | Select a week (current, previous, or any of the last 12) with a visible date range. |
| FR-REV-02 | Show metrics for the week: study minutes, assignments completed, pages read, workout minutes, sessions, project minutes, and active days. |
| FR-REV-03 | Show per-course study breakdown and a per-domain activity breakdown as proportional bars. |
| FR-REV-04 | Generate a narrative summary from the metrics: strongest area, weakest area and one concrete suggestion, with no invented numbers. |
| FR-REV-05 | List at-risk goals and stalled projects (no activity in 10+ days) for the selected week. |
| FR-REV-06 | Copy the week summary to the clipboard as plain text. |
| FR-REV-07 | Empty weeks render an explicit empty state, not zeros dressed up as insight. |

## Acceptance criteria

- **AC-REV-01** Selecting last week changes every metric and the range label.
- **AC-REV-02** With 90 minutes of study on CS201 and 30 on MATH101, the course bar shows CS201 at 75%.
- **AC-REV-03** The narrative mentions the top course by name and the number of study minutes.
- **AC-REV-04** A week with no logs shows "Nothing logged this week" and hides the bar charts.
- **AC-REV-05** Copy puts a readable multi-line summary on the clipboard and confirms with a toast.
- **AC-REV-06** A project untouched for 12 days appears under "Needs attention".

## Non-functional

- **NFR-REV-01** All aggregations run in one pass per collection; no per-render O(n²).
- **NFR-REV-02** Percentages are rounded consistently and never exceed 100%.

## Non-goals

Predictive forecasting, grade projection, comparison with other students, automatic
weekly emails, PDF reports.

## Open questions

- Whether a "week started on Sunday" preference is worth a setting. Current: Monday,
  documented in Foundation.
