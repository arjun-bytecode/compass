# Spec 004 — Reading

**Status:** implemented
**Depends on:** 001-foundation
**Source files:** `app/views/books.js`, `app/core/selectors.js`

## Problem

Reading lists rot. Progress is invisible when a book lives on a nightstand with a
bookmark at page 40 for six weeks.

## Users & jobs

- **US-10** As a reader, I want to see what I am currently reading and how far in I am.
- **US-11** As a reader, I want to log pages read in one sentence after I close the book.
- **US-12** As a reader, I want to keep the lines worth remembering attached to the book.

## Functional requirements

| ID | Requirement |
| --- | --- |
| FR-READ-01 | Add a book with title, author, total pages, status (to-read, reading, finished). |
| FR-READ-02 | Log reading for a book with pages and/or minutes; `pagesRead` increases and clamps to `pagesTotal` when known. |
| FR-READ-03 | Auto-advance status: first page logged makes it "reading"; reaching the last page prompts/completes "finished" with a finish date. |
| FR-READ-04 | Add notes/quotes to a book with an optional page number; notes list newest first and can be deleted. |
| FR-READ-05 | Filter the shelf by reading, to-read and finished, with counts per filter. |
| FR-READ-06 | Show reading progress as a bar and `page / total` when total pages are known; otherwise show pages read. |
| FR-READ-07 | Show pages read this week across all books, exposed to Today and Review. |
| FR-READ-08 | Edit and delete books behind a confirmation. |

## Acceptance criteria

- **AC-READ-01** Logging 25 pages on a 300-page book shows 8% and moves it to "reading".
- **AC-READ-02** Logging past the last page clamps at 300/300 and sets status finished with today's date.
- **AC-READ-03** A book with no total pages shows `140 pages read` and no percentage.
- **AC-READ-04** Adding a quote appears at the top of that book's notes after reload.
- **AC-READ-05** The shelf filter "finished" shows only finished books and its count badge.

## Non-functional

- **NFR-READ-01** Page maths tolerates missing or zero total pages without dividing by zero.
- **NFR-READ-02** Reading logs feed the weekly streak like other activity.

## Non-goals

ISBN lookup, barcode scanning, chapter-level plans, recommendations, ebook sync,
per-book reading schedules.

## Open questions

- Should finishing a book offer a rating in the same flow? Current: rating is editable on
  the book card at any time.
