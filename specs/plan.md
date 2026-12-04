# Architecture & plan

**Read with:** `constitution.md`, then the numbered specs.
**Status:** implemented and verified.

## Shape

```
index.html            shell + font/stylesheet wiring
app/main.js           boot, routing, global events, quick-add
app/core/             state: store, reducer, selectors, formatting, dom helpers
app/views/            one module per domain, each exports render()
app/components/       shell chrome, dialogs, assistant panel, onboarding wizard
app/assistant/        local intent engine, NLU, insights
app/data/sample.js   seed data
app/data/nutrition.js built-in food catalog (deterministic nutrition values)
app/core/libraryStore.js IndexedDB blob store for Library files
app/core/libraryExtract.js PDF/image preprocessing and the study-extract call
app/views/library.js  Library route (vault, tags, study guide tabs)
api/study-extract.py Vercel function for POST /api/study-extract
server.py             optional static server + optional model bridge
tools/check_specs.py  spec ↔ tasks ↔ code traceability check
app/components/onboarding.js  first-run four-step wizard (spec 011)
```

No bundler, no framework, no runtime dependencies. Modules load natively, so the only
requirement is a static server (`python server.py`).

## State

One plain object, one `localStorage` key (`compass.state.v1`):

```js
{
  version: 1,
  meta: { createdAt, updatedAt, sample: boolean, onboarded: boolean },
  profile: { name, term, school },
  settings: {
    aiEnabled, aiModel, weekTargets: { studyMinutes, sessions },
    dailyTargets: { sleepHours, studyHours },
    gradingScale: { preset: 'gpa4'|'cgpa10'|'percent', max, entries: [{ min, letter, points }] },
    widgets: { dueSoon, classes, tasks, goals, reading, health, trackers, nudges }
  },
  customTrackers: [{ id, name, unit, type: 'number'|'boolean', dailyTarget, enabled }],
  trackerLogs: [{ id, trackerId, date, value, createdAt }],
  courses: [{
    id, code, title, instructor, term, credits,
    meetingDays: ['Mon','Wed'], startTime, endTime, room, color, targetGrade
  }],
  assignments: [{ id, courseId|null, title, kind, due, dueTime, notes, status,
    weight, score, outOf }],
  projects: [{
    id, title, description, status, nextAction, targetDate, link,
    logMinutes, lastTouchedAt
  }],
  goals: [{
    id, title, horizon: 'short'|'long', domain, targetDate, note,
    status: 'active'|'done'|'paused', milestones: [{ id, title, done }],
    progress: number|null
  }],
  books: [{
    id, title, author, pagesTotal, pagesRead, status, rating,
    startedAt, finishedAt, notes: [{ id, text, page, createdAt }]
  }],
  health: [{ id, date, kind, title, minutes, intensity, quality, value, unit, note }],
  logs: [{ id, date, kind, refId, minutes, pages, note, createdAt }],
  tasks: [{ id, title, domain, linkedEntityId, dueAt, scheduledStart, scheduledEnd,
    priority, status, createdFrom }],
  foodLogs: [{ id, date, foodName, quantity, unit, mealType,
    nutrients: { calories, protein, carbs, fat, fiber, iron, calcium, vitaminD, sodium, potassium },
    isEstimated }],
  foodCatalog: [{ id, name, nutrients }],
  conversation: null | { missing: 'task-domain' | 'task-title' | 'food-name' | 'food-quantity', values: {} },
  chat: [{ id, role, content, at, actions }],
  library: [{ id, title, fileType, courseId, tags, createdAt, extractedText, summary, keyConcepts, formulasOrTerms, flashcards, quiz }],
  flags: { showSampleBanner: boolean }
}
```

`logs` is the single activity stream (study, reading, workout, project). Domain rows stay
authoritative for their own content; `logs` makes weekly maths and streaks one pass.
Health entries are deliberately *not* duplicated into `logs` — kind-tagged health rows are
aggregated directly, so a workout is never double counted.

## Actions

All mutation flows through `reduce(state, action)`. It returns
`{ state, summary, error }`, never throws, and is pure. It rebuilds ids with
`crypto.randomUUID()`-style ids passed in from the caller? No — ids are generated inside
the reducer with a small counter; a model cannot choose ids, so a hostile response cannot
overwrite unrelated rows.

Validation is grouped by action family:

- unknown `type` → rejected
- `library.add` requires a non-empty id, title and fileType; courseId must match an existing course; tags is a list of strings
- `library.update` requires a known id and valid study guide fields (summary, keyConcepts, formulasOrTerms, flashcards, quiz)
- `library.remove` deletes a Library item
- `course.create` requires a non-empty code and title
- `assignment.create` requires a title and a valid `kind`; `due` must match `YYYY-MM-DD`;
  `weight` is clamped to 0–100 and a blank score is stored as `null`, so no score is
  ever invented; `score` is clamped to `outOf`
- `health.log` requires a known `kind` and a title; numbers are clamped to ≥ 0
- `goal.progress` clamps 0–100
- `book.log` clamps pages to `pagesTotal` when set
- `task.create` requires a title; domain must be one of classes, projects, goals, books, health or resolved from a linked entity; scheduledStart and scheduledEnd must be given together
- `task.complete` sets status to done; done tasks are excluded from due-soon lists
- `food.log` requires a known food from the local `foodCatalog`; unknown foods are rejected
- `chat.setContext` stores a pending clarification in `state.conversation`
- any `refId` that does not resolve → rejected with a readable message

The same reducer runs in the browser and (for the bridge) never on the server; the browser
is the only writer. `server.py` is a proxy and static host, not a database.

## Why these decisions

| Decision | Why |
| --- | --- |
| Vanilla ES modules over React | No Node runtime exists on the target machine; a personal tracker does not need a build step. Re-render cost is trivial at this data size. |
| `localStorage` over SQLite/IndexedDB | Single user, single device, human-readable exports, zero setup. Under 2MB for years of use. |
| One reducer for UI + assistant | Guarantees a model cannot bypass validation, and makes every mutation auditable as a chip. |
| Local intent engine first | The product must work with no API key and no network; a model is optional polish. |
| `due` as date + optional `dueTime` | Avoids timezone drift for homework due dates, which are calendar facts, not instants. |
| Separate `logs` stream | Weekly review and streaks need one ordered stream; deriving it from five collections would duplicate maths in five places. |
| Grades on the assignment row (`weight`, `score`, `outOf`) | A grade is a property of marked work. A separate collection would need its own CRUD, cascade and assistant wording for no gain, and every derived number stays in `selectors.js` so no percentage is ever stored. |
| `tasks`, `foodLogs`, `foodCatalog` and `conversation` | Task entity (spec 008), nutrition from a local catalog (spec 005) and bounded multi-turn chat (spec 006) each need their own collection; no cross-collection copying. |

## Rendering model

`render(state, route)` returns an HTML string. Each view owns its markup and uses
`data-act` attributes for events; `main.js` delegates clicks and submits once at the
document level. State changes call `emit()` → persist → re-render the active view. Dialogs
are native `<dialog>` elements created on demand so focus management comes free.

Escaping: `html` tagged template escapes interpolations unless wrapped in `raw()`. Views
never concatenate user text outside it.

## Assistant

```
message ──► llm.ask() ──(bridge configured? ok?)──► { reply, actions }
   └────────────► engine.interpret() ──────────────► { reply, actions }
                                                      │
                              reducer validation ◄────┘
                                      │
                              applied chips + toast
```

`engine.interpret` order: normalise → question? → domain keyword routing → entity match →
date/duration extraction → action + reply. Confidence below threshold produces guidance,
not a guessed write.

## Verification

- `python tools/check_specs.py` — every FR has a task and at least one code citation.
- `python server.py` then a browser pass over all eight routes, the assistant with and
  without the bridge, export/import, and a 360px viewport.
- No build step exists, so "compiles" means "loads without console errors" — checked
  explicitly, since a typo in a module path fails only at runtime.

## Risks

- **Local-only data** is lost when browser storage is cleared. Mitigation: one-click
  export, import, and a Settings reminder. Documented, not hidden.
- **Deterministic NLU** will not match free-form phrasing as well as a model. Mitigation:
  a model bridge, explicit misses, and suggested phrasings.
- **Single-file reducer growth.** All actions live in one module on purpose; if it passes
  ~600 lines, split by domain while keeping the single `reduce` entry point.
