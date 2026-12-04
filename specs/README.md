# Spec-driven workflow

Compass is built spec-first. This folder is the source of truth; `app/` is one
implementation of it. If you are changing behaviour, change the spec in the same commit.

## Read order

1. [`constitution.md`](constitution.md) — the rules that outrank convenience.
2. [`plan.md`](plan.md) — architecture, data model, actions, decisions.
3. The domain specs, in dependency order:
   [001 foundation](001-foundation/spec.md) →
   [002 academics](002-academics/spec.md) →
   [003 goals & projects](003-goals-projects/spec.md) →
   [004 reading](004-reading/spec.md) →
   [005 health](005-health/spec.md) →
   [006 assistant](006-assistant/spec.md) →
   [007 review](007-review/spec.md) →
   [008 tasks](008-tasks/spec.md) →
   [009 grades](009-grades/spec.md) →
   [010 library](010-library/spec.md)
4. [`tasks.md`](tasks.md) — the work breakdown with requirement traceability.

## The loop

```text
idea
 └─► spec.md    problem, user stories, FR-*, AC-*, non-goals
      └─► plan.md   data + action + module changes (only if architecture moves)
           └─► tasks.md   T-* rows citing FR-*
                └─► code   cites FR-* in a comment
                     └─► check_specs.py
                          └─► browser verification
```

1. **Specify.** Write the requirement ID and an acceptance criterion a stranger could
   test. If you cannot write the criterion, the requirement is not ready.
2. **Decide.** Only touch `plan.md` when the shape changes: a new collection, a new
   action family, a new module, a new dependency. Record the why.
3. **Task.** Add a `T-*` row with `Satisfies: FR-…`. Tasks are vertical slices, not layers.
4. **Implement.** Cite the FR in the module that implements it. Prefer editing existing
   files.
5. **Verify.** `python tools/check_specs.py`, then exercise the affected route in the
   browser. A requirement is done when its AC passes, not when the code exists.

## ID rules

| Prefix | Meaning |
| --- | --- |
| `FR-<AREA>-<nn>` | Functional requirement. Areas: `FOUND`, `ACAD`, `GOAL`, `READ`, `HLTH`, `ASST`, `REV`, `TASKS`, `GRADE`, `LIB`. |
| `AC-<AREA>-<nn>` | Acceptance criterion. Must be observable from the UI or a pure function. |
| `NFR-<AREA>-<nn>` | Non-functional constraint. |
| `T-<AREA>-<nn>` | Implementation task. |
| `US-<nn>` | User story. |

IDs are append-only. Never renumber; if a requirement is dropped, mark it struck through
and say why. That keeps old commits and discussions interpretable.

## Amending a spec

1. Add a row to the Decisions log below with the date and reason.
2. Update the requirement table and its acceptance criteria.
3. Update `tasks.md` (new task rows, do not delete finished ones).
4. Update code citations and run the check.

## Decisions log

| Date | Decision | Why |
| --- | --- |
| 2026-12-03 | v1 implemented without a framework or build step. | The target machine has no Node runtime; the specs only require a static server. |
| 2026-12-03 | Assistant defaults to a deterministic local engine; model bridge is opt-in. | The app must work with no key, and answers must come from stored data. |
| 2026-12-03 | Single activity `logs` stream alongside domain rows. | Weekly maths and streaks need one ordered stream; avoids five copies of the same reducer. |
| 2026-12-03 | Calorie/macro counting added to the health spec; the source is a local food catalog, not an external database. | The app is offline-first (no runtime dependencies, no network without the opt-in model bridge), so nutrition values come from a deterministic built-in catalog. |
| 2026-12-03 | Task entity and chat-driven task scheduling specified in spec 008. | The chat must create tasks ("schedule task: X by Friday") that surface in Today and their domain tab; no task concept existed before. |
| 2026-12-03 | Multi-turn clarification and confirmation cards are in scope for the assistant. | The chat must help with advices by remembering missing details and confirming proposed writes before they reach the store. |
| 2026-12-04 | Grades are grouped by each course's stored term, with a cumulative GPA across terms; per-term GPA snapshots stay out of scope. | Every course already stores a term, so one blended "term GPA" was wrong as soon as a student held more than one semester in the store. |
| 2026-12-03 | Recorded grades, weighted course grades and a term GPA projection are specified in spec 009; grade prediction stays a non-goal. | A stored target grade with no recorded score cannot answer "what am I on?". Weights and scores live on the coursework row, and every grade is recomputed from state on a single fixed scale, so no forecast is invented. |
| 2026-12-04 | The Library is spec 010 (area LIB) and stores raw file blobs in IndexedDB; metadata lives in state through reducer actions. | File blobs exceed the localStorage quota, and the spec-checker only knows the declared areas. |
| 2026-12-04 | The only third-party script is the pinned pdf.js CDN module (spec 010). | PDFs need text extraction and scanned-page rendering; the constitution's no-CDN-script rule is amended by this decision log. |

## What the checker proves (and does not)

`tools/check_specs.py` proves that every functional requirement is declared once, has a
task, and is cited by code. It cannot prove the code is correct — that is what the
acceptance criteria and the browser pass are for.
