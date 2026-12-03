# Spec 006 — The assistant

**Status:** implemented
**Depends on:** 001–005, 008
**Source files:** `app/assistant/engine.js`, `app/assistant/nlu.js`,
`app/assistant/insights.js`, `app/components/assistant.js`, `server.py`

## Problem

A tracker that requires forms is a tracker you stop opening. The primary interface has
to be a sentence: "studied 2h for CS201", "read 30 pages of Dune", "gym 45 min".

## Model

Two layers behind one interface:

1. **Local intent engine** (always on, deterministic) parses a sentence into validated
actions plus a reply. No network, no key, no variance.
2. **Optional model bridge** (`POST /api/assistant`, only when the operator configures a
key) receives the same message and a compact state digest, and returns the same action
JSON. Any failure — missing key, timeout, bad JSON, rejected action — falls back to 1.

The UI always states which layer answered.

## Users & jobs

- **US-16** As a student, I want to capture a thing in one sentence without choosing a form.
- **US-17** As a student, I want to ask "what's due this week?" and get my real data.
- **US-18** As a student without an API key, I want the assistant to still work.
- **US-23** As a student, I want the chat to continue a task when I answer a follow-up
  (which class, what to name, what quantity).
- **US-24** As a student, I want proposed actions shown as confirmation cards with a
  one-click confirm before they are written.
- **US-25** As a student, I want the assistant's advice computed from my live data
  across all tabs.

## Functional requirements

| ID | Requirement |
| --- | --- |
| FR-ASST-01 | Persistent chat panel (drawer on desktop, sheet on mobile) with history, suggested prompts and a clear-history action. |
| FR-ASST-02 | Local engine supports creating and logging for every domain: study, assignment create/complete, reading, health, goals, milestones, projects, tasks (spec 008), food logs (spec 005). |
| FR-ASST-03 | Local engine answers questions about due work, study totals, reading progress, health summary, goal risk and streaks from computed data. |
| FR-ASST-04 | Parse relative dates (today, tomorrow, weekdays, next week, in N days, month-name dates) and durations (45 min, 1.5 h, an hour). |
| FR-ASST-05 | Resolve entities by quoted name, course code or fuzzy token match. If nothing matches, create an unfiled item and say so in the reply. |
| FR-ASST-06 | Emit only actions from the shared action contract; every action is validated by the reducer before it is applied. |
| FR-ASST-07 | Report applied actions as chips under the reply; rejected actions are reported, never silently dropped. |
| FR-ASST-08 | When no intent matches, explain what was not understood and show two or three example phrasings. |
| FR-ASST-09 | Optional bridge: same action contract, `response_format: json_object`, bounded history, 20s timeout, and fallback to the local engine on any error. |
| FR-ASST-10 | The model receives only a digest (names, dates, counts) — never the full store — and only when the bridge is enabled. |
| FR-ASST-11 | Suggested prompts adapt to state (for example, an assignment due tomorrow yields a "log study for it" prompt). |
| FR-ASST-12 | Assistant history is capped (last 60 messages) and persisted with the rest of the state. |
| FR-ASST-13 | One-step undo of the last assistant-logged action: the drawer shows an Undo control on the reply that applied it, and activating it restores the store (data and transcript) to the state before that turn. |
| FR-ASST-14 | Multi-turn conversation: when an intent is missing a detail (task title, or food name or quantity), the engine stores the pending clarification in `state.conversation` and continues the intended action when the next message supplies the missing detail. Task domain is never asked for; it defaults to classes (FR-TASKS-04). |
| FR-ASST-15 | Actions proposed by the assistant are shown as confirmation cards with a one-click Confirm before they are written to the store; until confirmed, no action is applied. |
| FR-ASST-16 | The assistant has read access to the live state across all tabs and answers advice computed from selectors (due tasks, daily nutrition totals, reading pace against book goals, gym days against calorie totals). |

## Action contract (v1)

```json
{"type":"study.log","courseId":"c1","minutes":90,"date":"2026-12-03","note":"optional"}
{"type":"assignment.create","courseId":"c1","title":"Problem set 4","kind":"homework","due":"2026-12-05","dueTime":"15:00"}
{"type":"assignment.complete","id":"a3"}
{"type":"book.log","bookId":"b2","pages":30,"minutes":25}
{"type":"book.create","title":"Dune","author":"Frank Herbert","pagesTotal":412}
{"type":"health.log","kind":"workout","title":"Gym","minutes":45,"intensity":"hard"}
{"type":"goal.create","title":"Run a 10k","horizon":"short","domain":"health","targetDate":"2027-03-01"}
{"type":"goal.progress","id":"g1","progress":60}
{"type":"goal.milestone.toggle","goalId":"g1","milestoneId":"m2"}
{"type":"project.create","title":"Portfolio site","nextAction":"Design the landing hero"}
{"type":"project.log","projectId":"p1","minutes":90}
{"type":"task.create","title":"Finish report","domain":"classes","dueAt":"2026-12-04","status":"pending","createdFrom":"chat"}
{"type":"task.complete","id":"t1"}
{"type":"food.log","date":"2026-12-03","foodName":"apple","quantity":2,"unit":"g","mealType":"snack"}
```

## Acceptance criteria

- **AC-ASST-01** "studied 2h for CS201" logging 120 minutes against CS201, with a chip reading `+120 min · CS201`.
- **AC-ASST-02** "read 30 pages of Dune" adds 30 pages, and "gym 45 min" adds a workout with 45 minutes.
- **AC-ASST-03** "what's due this week" lists the same assignments, in the same order, as the Classes view.
- **AC-ASST-04** "exam next friday" creates an exam dated the coming Friday under a matched course, or unfiled with an explicit note.
- **AC-ASST-05** "how am I doing" answers with computed streak and weekly numbers, not generic encouragement.
- **AC-ASST-06** With the bridge disabled, the badge reads "Local engine" and no network request is made for any message.
- **AC-ASST-07** With a broken bridge (500/timeout), the reply still arrives via the local engine and the badge says so.
- **AC-ASST-08** An unparseable message ("asdkjh") produces guidance and zero actions.
- **AC-ASST-09** A model action with an unknown course id is rejected by validation and reported in the reply chips.
- **AC-ASST-10** After a successful assistant turn, an Undo control appears on that reply; activating it reverts every action from that turn and removes the turn from the transcript, and is then unavailable until the next assistant turn.
- **AC-ASST-11** "schedule task: Finish report by friday" proposes a task.create action for a task due Friday; confirming the card writes it, and the task appears in Today and the Classes tab.
- **AC-ASST-12** A message that is only a follow-up ("Finish the lab report" after "schedule task by friday", or "2" after "log apples") continues the pending clarification from the previous turn into the intended task.create or food.log action instead of starting a new intent.

## Non-functional

- **NFR-ASST-01** Parsing is synchronous and under 20ms for a typical sentence.
- **NFR-ASST-02** No key, token or raw store is ever written to the browser or logs.
- **NFR-ASST-03** Replies are plain text; user text is escaped in the transcript.
- **NFR-ASST-04** The engine is testable without a DOM: `interpret(message, state, now)` is pure.

## Non-goals

Voice input, image/OCR capture, autonomous background agents, reminders beyond the
task fields.

## Open questions

- A two-turn clarification (follow-up chaining) is now in scope as FR-ASST-14 and
  FR-ASST-12; the bounded form remembers only the single pending detail.
