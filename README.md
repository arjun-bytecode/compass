# Compass

A local-first tracker for student life, driven by a sentence. Classes, projects,
short- and long-term goals, books and health live in one store; you say what
happened ("studied 45 min for CS201", "gym 40 min hard", "read 30 pages of
Sapiens") and the assistant turns it into a validated action.

The assistant works with **no model, no key and no network**. Its intent engine is
the product; the optional Python bridge is polish on top.

- **No dependencies, no build step.** Vanilla ES modules, one CSS file, one
  stdlib-only Python server.
- **All writes go through the reducer** (`app/core/reducer.js`), which validates
  every field and returns a summary the assistant shows back to you.
- **Everything is derived** from state via `app/core/selectors.js`, so no number
  in the UI is hand-typed.

## Run it

```bash
python server.py                 # http://127.0.0.1:4173
```

That is the whole install. The server adds an optional AI bridge if a key is set;
otherwise it prints `Assistant bridge: off (local engine)` and everything still
works.

Static-only alternative (no bridge at all):

```bash
python -m http.server 4173
```

## Screens

| Route | Shows |
| --- | --- |
| Today | What is due, what is next, this week's numbers, nudges |
| Classes | Courses, timetable, assignments, study log per course |
| Projects | Active work, next actions, last touched, logged sessions |
| Goals | Short- and long-term goals, milestones, progress, at-risk flags |
| Books | Shelf by status, page progress, reading log, streak |
| Health | Workouts, sport, meals, sleep, weigh-ins, weekly activity |
| Review | Weekly and term retrospectives computed from state |
| Settings | Profile, term dates, sample data, export/import/reset |

## The assistant

Type a sentence in the composer on Today (or press the spark button anywhere).
Examples that work with no model:

```
studied 45 min for CS201
gym 40 min hard, felt good
read 30 pages of Sapiens
essay due friday for ENGL105 "Close reading"
new goal: run 5k in under 25 min by march
project: portfolio site, next action: write the about page
mark the physics problem set done
how much did I study this week?
```

Ambiguous input gets a clarifying question rather than a guess. Anything that
maps to an action is previewed before it is committed.

## Optional AI bridge

Add a key and the same drawer will ask a model for a reply, then run the actions
it returns through the same reducer — the model can propose, never bypass
validation.

```bash
cp .env.example .env      # then set AI_API_KEY
python server.py
```

`AI_API_KEY` (or `OPENAI_API_KEY`), `AI_BASE_URL` and `AI_MODEL` are read from the
environment or `.env`. The key never reaches the browser and is never logged. A
digest of state (ids, titles, dates, counts) is sent — not your notes.

## Deploy to Vercel

The project is deployable to Vercel with no build step:

- `vercel.json` sets the framework to `null` and the output directory to the
  project root, so `index.html` and `app/` are served as static files.
- `api/ai-status.py` and `api/assistant.py` are Vercel file-based Python
  functions; each defines a `handler` that reuses `server.Handler`, and
  `server.py` is included in each function bundle via `includeFiles`.
  The routes stay `/api/ai-status` (GET) and `/api/assistant` (POST).

Deploy with the Vercel CLI:

```bash
vercel          # or: vercel --prod
```

Set the bridge variables on the Vercel project: `AI_API_KEY` (or
`OPENAI_API_KEY`), `AI_BASE_URL` (default `https://freebuff.com/api/v1/paid`)
and `AI_MODEL` (default `gemini-3.5-flash-lite`). Without a key the deployed app still
works: the bridge reports `available: false` and the assistant uses the local
engine.

## Spec-driven workflow

The specs are the source of truth; code cites them.

1. `specs/constitution.md` — hard rules.
2. `specs/plan.md` — state shape, action contract, module map.
3. `specs/00x-*/spec.md` — one spec per domain, each with requirements (FR-…) and
   acceptance criteria.
4. `specs/tasks.md` — every task names the requirement it satisfies.
5. Every module header cites the requirements it implements, e.g.
   `// Implements: FR-ACAD-03, FR-ACAD-04`.

Check the chain:

```bash
python tools/check_specs.py
```

It fails if a requirement has no task, no acceptance criterion, or no module
citing it.

## Layout

```
index.html              shell
app/main.js             router + render loop
app/core/               store, reducer, selectors, formatting, dom, icons
app/assistant/          nlu (parsing), engine (intents), insights (nudges), llm (bridge client)
app/views/              one module per screen
app/components/         ui primitives, dialog, assistant drawer
app/styles.css          design tokens + all styling
app/data/sample.js      demo data, used until you add your own
specs/                  constitution, plan, domain specs, tasks
tools/check_specs.py    traceability checker
vercel.json             Vercel deployment config (static output + Python functions)
api/ai-status.py       Vercel function for GET /api/ai-status (reuses server.py)
api/assistant.py       Vercel function for POST /api/assistant (reuses server.py)
server.py               static server + optional bridge (bundled into the functions)
```

Data is stored in `localStorage` under one key; Settings can export it as JSON.

## Notes

- British-neutral copy, dates render as `Thu 4 Dec`, weeks start Monday, dates are
  stored `YYYY-MM-DD`, numbers carry units.
- The server binds loopback only. It is a single-user local tool — do not
  expose it to a network without authentication in front of it. On Vercel
  the Python functions are hosted, so set the bridge key in the project
  environment.
