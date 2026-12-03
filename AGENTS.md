# AGENTS.md

Instructions for anyone (human or agent) changing Compass.

## What this project is

A local-first, all-round student tracker: classes, personal projects, short/long-term
goals, books, health. The primary interface is an assistant that turns a sentence into a
validated action, with a full dashboard behind it.

## Read before editing

1. `specs/constitution.md` — hard rules.
2. `specs/plan.md` — state shape, action contract, module map.
3. The spec for the area you are touching (`specs/00x-*/spec.md`).
4. `specs/tasks.md` — traceability table.

## Hard invariants

- **No dependencies, no build step.** Vanilla ES modules + one CSS file. `python server.py`
  is the whole runtime. Do not add npm, bundlers, frameworks or CDN scripts.
- **All writes go through the reducer.** `app/core/reducer.js` `reduce(state, action)` is
  pure, validates every field, and returns `{ state, summary, error }`. Never mutate state
  from a view or an assistant handler.
- **Escape all user text.** Use the `html` tagged template from `app/core/dom.js`. Raw
  interpolation only for values you produced from fixed vocabularies.
- **Cite requirements.** Any module implementing an FR lists it in a header comment, e.g.
  `// Implements: FR-ACAD-03, FR-ACAD-04`. The checker fails otherwise.
- **The assistant must work with no model.** `interpret()` in `app/assistant/engine.js` is
  the product; `server.py`'s bridge is optional polish. Never make a core feature depend on
  a network call or an API key.
- **Never invent numbers.** Answers and Review copy are computed from state via
  `app/core/selectors.js`.

## Workflow

1. Change the spec (requirement + acceptance criterion) first.
2. Add a task row with `Satisfies: FR-…`.
3. Implement, citing the ID.
4. `python tools/check_specs.py` must print OK.
5. Load the app and check the affected route; no console errors.

## Commands

```bash
python server.py                 # http://localhost:4173 (static + optional AI bridge)
python tools/check_specs.py      # spec ↔ task ↔ code traceability
python -m http.server 4173       # static-only mode
```

## Style

- British-neutral, plain copy. No exclamation marks in product text.
- Dates render as `Thu 4 Dec`; weeks start Monday; store dates as `YYYY-MM-DD`.
- Numbers in the UI carry units.
- Cards use `.card`; the design tokens live at the top of `app/styles.css`. Do not
  hard-code colours in views.

## Where things live

| You want to change | Edit |
| --- | --- |
| What an action means / validation | `app/core/reducer.js` |
| What a screen shows | `app/views/<domain>.js` |
| Derived maths (streaks, due soon, week stats) | `app/core/selectors.js` |
| How a sentence becomes an action | `app/assistant/engine.js`, `nlu.js` |
| Assistant tone / nudges | `app/assistant/insights.js` |
| AI bridge / env vars | `server.py`, `.env.example` |
| Look and feel | `app/styles.css` |
