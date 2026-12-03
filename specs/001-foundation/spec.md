# Spec 001 — Foundation (profile, storage, shell)

**Status:** implemented
**Depends on:** none
**Source files:** `app/core/store.js`, `app/core/reducer.js`, `app/core/format.js`,
`app/core/selectors.js`, `app/main.js`, `app/views/settings.js`, `index.html`

## Problem

A student's life is spread across a LMS, a notes app, a reading list and a gym app.
Nothing shows the whole picture, and anything that does requires an account.
Compass is one local dashboard for the five things that actually move a semester:
classes, personal projects, goals, books, health.

## Users & jobs

- **US-01** As a student, I want one place that opens straight to "what matters today",
  so I do not have to assemble my day from five apps.
- **US-02** As a student, I want my data to stay on my machine, so I can be honest in it.
- **US-03** As a student, I want to start in ten seconds and fix my setup later.

## Functional requirements

| ID | Requirement |
| --- | --- |
| FR-FOUND-01 | Persist the whole state in `localStorage` under a single versioned key, written on every change (debounced) and reloaded on boot. |
| FR-FOUND-02 | Export the full state as a JSON file and import it back with schema validation; reject invalid files without touching current data. |
| FR-FOUND-03 | First run seeds a clearly-labelled sample semester so every view is explorable; a persistent banner links to clearing it. |
| FR-FOUND-04 | Route by URL hash (`#/today`, `#/classes`, ...); unknown hashes fall back to Today; nav reflects the active route. |
| FR-FOUND-05 | Provide a global quick-add dialog reachable from any view with the `a` key or the header button. |
| FR-FOUND-06 | Report every mutation with a toast naming what changed; confirm before deletes that cannot be undone. |
| FR-FOUND-07 | Compute dates in local time. Weeks start Monday. "Today" is derived from the browser clock, never hard-coded. |
| FR-FOUND-08 | Keyboard: all interactive controls reachable, visible focus rings, `Escape` closes dialogs, labels on all inputs. |
| FR-FOUND-09 | Layout works from 360px wide to desktop, with a mobile bottom nav replacing the sidebar. |
| FR-FOUND-10 | Run with no build step and no network: static files plus optional Python server; no runtime dependencies. |
| FR-FOUND-11 | State leaves the device only on export or when the optional assistant bridge is enabled in Settings. |

## Acceptance criteria

- **AC-FOUND-01** Add a goal, reload the page: the goal is still there, and `localStorage` holds one key.
- **AC-FOUND-02** Export, clear data, import the file: every collection count matches and the sample banner is gone.
- **AC-FOUND-03** Import `{"version": 999}`: an error toast appears and existing data is unchanged.
- **AC-FOUND-04** Navigate to `#/nonsense`: Today renders and the Today nav item is active.
- **AC-FOUND-05** Press `a` on any view: quick-add opens with the title field focused; `Escape` closes it.
- **AC-FOUND-06** Complete an assignment: a toast appears and the assignment moves to Done.
- **AC-FOUND-07** On 2026-12-03 (a Thursday), the week strip shows 2026-11-30 → 2026-12-06.
- **AC-FOUND-08** Tab from page load: focus order is sidebar → header → main content, with no hidden traps.

## Non-functional

- **NFR-FOUND-01** First paint under 200ms on a laptop; state under 2MB for three years of use.
- **NFR-FOUND-02** All user-authored text is HTML-escaped before rendering.
- **NFR-FOUND-03** Boots and works offline; no request is required for any core feature.

## Non-goals

Accounts, sync, multi-device merge, notifications, native apps, calendar import.

## Open questions

- Multi-device sync would require a conflict model. Deferred until a real need appears.
