# Project Constitution

Non-negotiable principles for Compass. A change that violates one of these is a bug,
not a trade-off. Amendments require a note in `specs/README.md` → Decisions log.

## 1. Specs lead, code follows

- Behaviour is described in `specs/**/spec.md` before it is implemented.
- Every functional requirement has a stable ID (`FR-<AREA>-<nn>`) and at least one
  acceptance criterion (`AC-...`).
- Code that implements a requirement cites its ID in a comment. `tools/check_specs.py`
  enforces the link in both directions (spec → tasks → code).
- If code and spec disagree, the spec wins or the spec is amended first. Never
  silently leave the two out of sync.

## 2. Local-first, private by default

- The app works with no account, no network, and no build step.
- Student data lives in this browser (`localStorage`) and leaves only through an
  explicit export, or through the optional assistant bridge that the operator turns on.
  File blobs for the Library live in IndexedDB, not in localStorage.
- No analytics, no telemetry, no third-party scripts loaded at runtime, except the one
  pinned pdf.js CDN module named in the decisions log (spec 010).
- The optional AI bridge keeps credentials server-side. A key never reaches the browser.

## 3. One action contract

- Every mutation is an action object passed through `app/core/reducer.js`.
- The UI, the local assistant and any external model all emit the same actions.
- Reducers are pure: `(state, action) -> state`. Validation lives with the reducer, so
  an untrusted source (a model, a pasted file) cannot corrupt state.

## 4. Deterministic core, model on top

- The assistant must fully work without a model. The local intent engine is the
  product, not a stub.
- A model is an optional enhancement. If it is missing, slow, or wrong, the app
  degrades to the local engine and says so.
- Answers about the student's data are computed from state. A model may phrase them,
  never invent them.

## 5. Honest UI

- Never show a number the app did not compute from stored data.
- Ambiguity is surfaced ("no course matched — saved as unfiled"), not hidden.
- Destructive actions are confirmed. Empty states explain the next action.
- Accessibility is part of done: keyboard reachable, labelled controls, visible focus,
  AA contrast.

## 6. Small, boring technology

- No runtime dependencies and no build step. Vanilla ES modules, one CSS file,
  Python 3 standard library for the optional server. The only third-party script is
  the pinned pdf.js CDN module named in the decisions log (spec 010).
- Prefer editing an existing module over adding a new abstraction. New files need a
  reason a reader can see in `specs/plan.md`.

## 7. Scope discipline

- The tracker covers six domains: classes, projects, goals, books, health, library.
- Explicit non-goals are listed per spec and are not built by accident (grade
  prediction, external nutrition databases, social features, calendar sync, notifications).
