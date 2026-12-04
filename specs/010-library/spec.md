# Spec 010 — Library (Personal Study Vault & AI Study Guide)

**Status:** implemented
**Depends on:** 001-foundation, 002-academics
**Source files:** `app/views/library.js`, `app/core/libraryStore.js`, `app/core/libraryExtract.js`, `app/core/reducer.js`, `server.py`, `api/study-extract.py`

## Problem

Study material arrives as screenshots, photos and PDFs — most of it from a lecture, a paper
or a problem set. Nothing in Compass keeps those files, and nothing turns them into
notes, flashcards or a quiz. The Library stores the files locally (blobs in IndexedDB,
metadata in the store) and, when an AI key is configured, asks the bridge for a structured
study guide from the extracted text and any rendered PDF pages.

## Users & jobs

- **US-18** As a student, I want to add study screenshots, photos and PDFs from a drop zone,
  the file picker or my clipboard, tagged with a course, custom tags and a title.
- **US-19** As a student, I want each saved item to show its original file (image viewer for
  images, PDF viewer for PDFs) and its study guide tabs: Summary & Key Concepts, Flashcards
  (flip cards) and Quick Quiz (3–5 questions with revealable answers).
- **US-20** As a student, I want the app to extract text from PDFs and preprocess images
  (resize, JPEG quality 0.8) so uploads stay small, then send the material to the study-extract
  endpoint.
- **US-21** As a student, I want the study guide to appear in the item, or a clear note when
  no API key is configured.
- **US-22** As a student, I want to delete items (metadata and blob) and export or import the
  library metadata through Settings.
- **US-23** As a student, I want the assistant to see a compact digest of saved Library notes,
  and I want an "Ask AI about this" action on any item.

## Functional requirements

| ID | Requirement |
| --- | --- |
| FR-LIB-01 | The Library offers drag-and-drop upload onto a drop zone, a file picker accepting `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, and clipboard paste (`Ctrl+V` / `Cmd+V`) so screenshots can be added without a dialog. |
| FR-LIB-02 | Each saved item stores a title, an optional `courseId` that must match an existing course, and custom tags (a list of strings). |
| FR-LIB-03 | Raw file blobs (PDFs, images) are stored in IndexedDB (database `compass_library_blobs`); lightweight metadata (id, title, fileType, courseId, tags, createdAt, extractedText, summary, keyConcepts, formulasOrTerms, flashcards, quiz) is stored in app state through reducer actions. |
| FR-LIB-04 | Images are preprocessed before the extract call: resized to at most 1600 px on the longest edge and re-encoded as JPEG at quality 0.8; each base64 payload stays under 500 KB. |
| FR-LIB-05 | PDF text is extracted page by page with pdf.js; a PDF with no selectable text has its first few pages rendered to compressed JPEGs and sent as images. |
| FR-LIB-06 | `POST /api/study-extract` (local server route and Vercel function) accepts `{ filename, mimeType, extractedText, imagesBase64, courseName }` and uses multimodal `image_url` content blocks when images are present, or text when PDF text is present; it returns strict JSON `{ title, summary, keyConcepts: string[], formulasOrTerms: [{ term, detail }], flashcards: [{ front, back }], quiz: [{ question, options, answer, explanation }] }`. |
| FR-LIB-07 | When no AI key is configured, the item is still saved with its raw text or image, and the item shows a note that AI study-guide generation requires an API key. |
| FR-LIB-08 | The Library shows a searchable, filterable grid of saved items with the original file preview (image viewer for images, PDF viewer for PDFs) and, per item, the study guide tabs: Summary & Key Concepts, Flashcards (flip cards), Quick Quiz (3–5 questions with revealable answers). |
| FR-LIB-09 | An item can be deleted; deletion removes the metadata row and the stored blob. |
| FR-LIB-10 | Library metadata can be exported and imported through Settings. |
| FR-LIB-11 | The assistant context includes a compact digest of saved Library notes, and each Library item offers an "Ask AI about this" action. |

## Acceptance criteria

- **AC-LIB-01** Files dropped on the zone, chosen with the picker, and pasted with Ctrl+V or
  Cmd+V (a clipboard screenshot) all become Library items.
- **AC-LIB-02** An item stores its title, an optional courseId that must match a course, and
  its custom tags; an unknown courseId is rejected.
- **AC-LIB-03** A stored item's file blob is read from IndexedDB and its metadata comes from
  state, so search and filters are instant.
- **AC-LIB-04** A 4000 px wide screenshot is re-encoded to a JPEG no longer than 1600 px on
  its longest edge, at quality 0.8, with a base64 payload under 500 KB.
- **AC-LIB-05** A two-page PDF with selectable text yields one text block per page; a scanned
  two-page PDF has its first two pages sent as compressed JPEG images.
- **AC-LIB-06** Posting the documented payload to /api/study-extract with a key returns the
  strict JSON shape; without a key the endpoint responds that the key is needed.
- **AC-LIB-07** With no key, the item is saved, shows its text or image, and displays the
  note "AI study-guide generation requires an API key".
- **AC-LIB-08** Searching by title or tag filters the grid, the course filter narrows it, each
  item shows the original preview and the three study-guide tabs, and each quiz question
  reveals its answer on demand.
- **AC-LIB-09** Deleting an item removes its state row and its IndexedDB blob.
- **AC-LIB-10** Exporting from Settings and importing the file restores the library items.
- **AC-LIB-11** The assistant digest lists saved Library note titles and summaries, and an
  item's "Ask AI about this" asks about that item.

## Non-functional

- **NFR-LIB-01** Each preprocessed image payload is under 500 KB and the extract request
  under 4.5 MB (the Vercel function limit).
- **NFR-LIB-02** All metadata writes go through the reducer; raw blobs are files in IndexedDB,
  not state.
- **NFR-LIB-03** Only the pinned pdf.js CDN module is a third-party script; user text is
  escaped with the html tagged template.

## Non-goals

- OCR of images that have no selectable text; images are stored and shown, not read.
- Syncing the Library across devices.
- Editing the generated summary, key concepts, flashcards or quiz.
- Grade prediction, editable scales and per-course grading (other specs' non-goals).

## Open questions

- Should the generated study guide be editable in v1? Not in v1; guides are model output stored
  as data.
