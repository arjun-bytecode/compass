# Spec 003 — Goals & projects

**Status:** implemented
**Depends on:** 001-foundation
**Source files:** `app/views/goals.js`, `app/views/projects.js`, `app/core/selectors.js`

## Problem

Long-term intentions ("get an internship", "run a 10k") decay because they are never
broken into checkable steps, and side projects stall when the next action is unclear.

## Users & jobs

- **US-07** As a student, I want short-term and long-term goals separated so I can act on
  the right horizon.
- **US-08** As a student, I want a goal to show progress from milestones, not vibes.
- **US-09** As a student, I want every project to have one next action so restarting is easy.

## Functional requirements

| ID | Requirement |
| --- | --- |
| FR-GOAL-01 | Create a goal with title, horizon (short ≤ 1 year / long > 1 year), domain (academic, career, health, personal, finance, social), target date, note. |
| FR-GOAL-02 | Goals can hold milestones (add, toggle, delete). Progress is `milestones done / total` when milestones exist. |
| FR-GOAL-03 | A goal without milestones uses manual progress (0–100), editable from the card. |
| FR-GOAL-04 | Goals have status active/done/paused; done goals are visually retired and excluded from risk checks. |
| FR-GOAL-05 | Create and edit projects with title, description, status (idea, active, paused, done), next action, target date, link. |
| FR-GOAL-06 | Log work time against a project; the card shows total logged time and the last time it was touched. |
| FR-GOAL-07 | Mark a goal at risk when it is active, has a target date within 30 days, and progress is below 50%; surface at-risk goals on Today and in Review. |
| FR-GOAL-08 | Delete goals and projects behind a confirmation. |

## Acceptance criteria

- **AC-GOAL-01** A goal with 3 milestones, 1 done, reads 33% and shows `1/3`.
- **AC-GOAL-02** Toggling the third milestone makes progress 100% and offers to mark the goal done.
- **AC-GOAL-03** A goal with no milestones shows a slider; setting 60 persists 60% after reload.
- **AC-GOAL-04** A goal due in 20 days at 20% appears in Today's at-risk area; the same goal at 80% does not.
- **AC-GOAL-05** Logging 90 minutes on "Portfolio site" raises its total to 90 min and updates "last touched" to today.
- **AC-GOAL-06** Completed goals do not appear in the at-risk list.

## Non-functional

- **NFR-GOAL-01** Milestone toggles apply optimistically with no visible lag.
- **NFR-GOAL-02** Progress never displays outside 0–100%.

## Non-goals

Habit recurrence engines, OKR frameworks, shared goals, sub-goals beyond one level,
rewards/gamification beyond streaks in Review.

## Open questions

- Multiple milestone levels (epic → task) are deliberately out of scope; one level keeps
  the card readable.
