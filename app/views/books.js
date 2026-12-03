// Implements: FR-READ-01, FR-READ-02, FR-READ-03, FR-READ-04, FR-READ-05,
// FR-READ-06, FR-READ-08, AC-READ-04, AC-READ-05
// The shelf: what is in progress, how far in, and the lines worth keeping.

import { html, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { fmtDate, fmtMinutes, todayISO } from '../core/format.js';
import { bookShelf, pagesThisWeek, readingProgress } from '../core/selectors.js';
import { openForm } from '../components/dialog.js';
import {
  emptyState,
  iconButton,
  pageHead,
  pill,
  segmented,
  button,
} from '../components/ui.js';
import { submit, tasksSection } from './shared.js';

const STATUS_TONE = { reading: 'teal', 'to-read': 'indigo', finished: 'amber' };
const STATUS_LABEL = { reading: 'Reading', 'to-read': 'To read', finished: 'Finished' };

export function render(state, ctx) {
  const shelf = bookShelf(state);
  const filter = ctx.ui.booksFilter || 'reading';
  const items =
    filter === 'reading'
      ? shelf.reading
      : filter === 'to-read'
        ? shelf.toRead
        : filter === 'finished'
          ? shelf.finished
          : shelf.all;

  const chapters = items.reduce(
    (sum, book) => sum + (book.pagesTotal ? Number(book.pagesTotal) : 0),
    0,
  );

  return html`
    ${pageHead({
      eyebrow: 'Reading',
      title: 'The shelf',
      sub: `${shelf.reading.length} in progress · ${pagesThisWeek(state)} pages this week · ${chapters ? `${chapters.toLocaleString('en-IN')} pages on this filter` : 'no page counts yet'}`,
      actionsHtml: button('Add a book', 'data-act="add-book"', { variant: 'primary', iconName: 'plus' }),
    })}

    ${tasksSection('books', state)}

    <div class="toolbar">
      ${segmented(
        [
          { key: 'reading', label: 'Reading', count: shelf.reading.length },
          { key: 'to-read', label: 'To read', count: shelf.toRead.length },
          { key: 'finished', label: 'Finished', count: shelf.finished.length },
          { key: 'all', label: 'All', count: shelf.all.length },
        ],
        filter,
        'data-act-filter',
      )}
      <span class="micro">Pages, not minutes, are what count here.</span>
    </div>

    ${items.length
      ? html`<div class="grid grid-2">${items.map((book) => bookCard(book))}</div>`
      : emptyState({
          icon: 'books',
          title:
            filter === 'reading'
              ? 'Nothing on the go'
              : filter === 'to-read'
                ? 'The to-read pile is empty'
                : 'Nothing finished yet',
          body:
            filter === 'to-read'
              ? 'Add the next book you actually intend to open.'
              : 'Add a book, then log pages as you read. Progress is the whole point.',
          actionHtml: '<button class="btn btn-sm btn-primary" data-act="add-book">Add a book</button>',
        })}
  `;
}

function bookCard(book) {
  const progress = readingProgress(book);
  const statusTone = STATUS_TONE[book.status] || 'muted';
  const notes = book.notes || [];
  const stars = book.rating
    ? html`<span class="stars" aria-label="${book.rating} out of 5">${'★'.repeat(book.rating)}<span class="star-empty">${'★'.repeat(Math.max(0, 5 - book.rating))}</span></span>`
    : '';

  return html`<article class="book-card">
    <div class="book-cover tone-${book.status === 'reading' ? 'teal' : book.status === 'finished' ? 'amber' : 'indigo'}"></div>
    <div class="book-body">
      <div class="spread">
        <div class="inline">
          ${pill(STATUS_LABEL[book.status] || 'Book', statusTone)}
          ${stars}
        </div>
        <div class="inline">
          ${iconButton('edit', 'Edit book', `data-act="edit-book" data-id="${book.id}"`)}
          ${iconButton('trash', 'Remove book', `data-act="delete-book" data-id="${book.id}" class="is-danger"`)}
        </div>
      </div>

      <div>
        <div class="book-title">${book.title}</div>
        <div class="book-author">${book.author || 'Unknown author'}</div>
      </div>

      ${book.pagesTotal
        ? html`<div class="book-progress-row">
            <div style="flex:1">${html`${raw(progressBar(progress, book.status === 'finished' ? 'amber' : 'teal'))}`}</div>
            <span class="book-pages">${book.pagesRead}/${book.pagesTotal} · ${progress}%</span>
          </div>`
        : html`<div class="book-progress-row">
            <span class="micro">${fmtMinutes(0)}</span>
            <span class="book-pages">${book.pagesRead} pages read</span>
          </div>`}

      <div class="inline">
        <button class="btn btn-sm btn-quiet" data-act="log-reading" data-id="${book.id}">${raw(icon('book', { size: 13 }))} Log reading</button>
        <button class="btn btn-sm btn-ghost" data-act="add-note" data-id="${book.id}">${raw(icon('note', { size: 13 }))} Note</button>
        ${book.status !== 'finished'
          ? html`<button class="btn btn-sm btn-ghost" data-act="finish-book" data-id="${book.id}">${raw(icon('check', { size: 13 }))} Finish</button>`
          : ''}
      </div>

      ${notes.length
        ? html`<details class="shelf-details">
            <summary>${raw(icon('note', { size: 12 }))} ${notes.length} ${notes.length === 1 ? 'note' : 'notes'}</summary>
            <div class="notes">
              ${notes.map(
                (note) => html`<div class="note">
                  <p>${note.text}</p>
                  <span class="note-page">${note.page ? `p. ${note.page}` : ''}</span>
                  <button class="icon-btn" data-act="delete-note" data-id="${book.id}" data-value="${note.id}" aria-label="Delete note">${raw(icon('close', { size: 11 }))}</button>
                </div>`,
              )}
            </div>
          </details>`
        : ''}

      ${book.finishedAt
        ? html`<div class="micro">Finished ${fmtDate(book.finishedAt)}</div>`
        : book.startedAt
          ? html`<div class="micro">Started ${fmtDate(book.startedAt)}</div>`
          : ''}
    </div>
  </article>`;
}

function progressBar(progress, tone) {
  return `<div class="bar bar-sm tone-${tone}" role="presentation"><span style="width:${progress}%"></span></div>`;
}

/* ---------------------------------------------------------------- dialogs */

export function openBookForm(ctx, book = null) {
  openForm({
    title: book ? 'Edit book' : 'Add a book',
    description: 'Total pages are optional, but they make progress visible.',
    submitLabel: book ? 'Save book' : 'Add book',
    values: book || { status: 'to-read', rating: 0 },
    fields: [
      { name: 'title', label: 'Title', placeholder: 'The Pragmatic Programmer', required: true },
      { name: 'author', label: 'Author', placeholder: 'Hunt & Thomas', half: true },
      { name: 'pagesTotal', label: 'Total pages', type: 'number', min: 0, max: 20000, step: 1, half: true },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        half: true,
        options: [
          { value: 'to-read', label: 'To read' },
          { value: 'reading', label: 'Reading' },
          { value: 'finished', label: 'Finished' },
        ],
      },
      {
        name: 'rating',
        label: 'Rating',
        type: 'select',
        half: true,
        options: [
          { value: 0, label: 'No rating' },
          { value: 1, label: '1 star' },
          { value: 2, label: '2 stars' },
          { value: 3, label: '3 stars' },
          { value: 4, label: '4 stars' },
          { value: 5, label: '5 stars' },
        ],
      },
    ],
    onSubmit: (values) => {
      const action = {
        type: book ? 'book.update' : 'book.create',
        title: values.title,
        author: values.author,
        pagesTotal: values.pagesTotal,
        status: values.status,
        rating: values.rating,
      };
      if (book) action.id = book.id;
      return submit(ctx, action);
    },
  });
}

export function openReadingForm(ctx, book) {
  openForm({
    title: `Log reading · ${book.title}`,
    description: 'Pages, minutes, or both. Pages move the progress bar.',
    submitLabel: 'Log reading',
    values: { date: todayISO() },
    fields: [
      { name: 'pages', label: 'Pages read', type: 'number', min: 0, max: 20000, step: 1, half: true },
      { name: 'minutes', label: 'Minutes', type: 'number', min: 0, max: 1440, step: 5, half: true },
      { name: 'date', label: 'Date', type: 'date', required: true, half: true },
      { name: 'note', label: 'Anything worth keeping?', type: 'text', half: true },
    ],
    onSubmit: (values) =>
      submit(ctx, {
        type: 'book.log',
        bookId: book.id,
        pages: values.pages,
        minutes: values.minutes,
        date: values.date,
        note: values.note,
      }),
  });
}

export function openNoteForm(ctx, book) {
  openForm({
    title: `Note · ${book.title}`,
    description: 'A line, an idea, a page reference. Future you will thank present you.',
    submitLabel: 'Save note',
    fields: [
      { name: 'text', label: 'Note or quote', type: 'textarea', rows: 4, required: true },
      { name: 'page', label: 'Page', type: 'number', min: 0, max: 20000, half: true },
    ],
    onSubmit: (values) =>
      submit(ctx, { type: 'book.note', bookId: book.id, text: values.text, page: values.page }),
  });
}

/* ------------------------------------------------------------------ mount */

export function mount(root, state, ctx) {
  root.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-act], [data-act-filter]');
    if (!target) return;

    if (target.dataset.actFilter) {
      ctx.setFilter('booksFilter', target.dataset.actFilter);
      return;
    }

    const act = target.dataset.act;
    const id = target.dataset.id;
    const book = (state.books || []).find((item) => item.id === id);

    switch (act) {
      case 'add-book':
        return openBookForm(ctx);
      case 'edit-book':
        return openBookForm(ctx, book);
      case 'log-reading':
        return openReadingForm(ctx, book);
      case 'add-note':
        return openNoteForm(ctx, book);
      case 'finish-book': {
        const result = ctx.dispatch({ type: 'book.update', id, status: 'finished' });
        if (result.ok) ctx.toast(result.summary);
        else ctx.toast(result.error, 'error');
        return;
      }
      case 'delete-note': {
        const result = ctx.dispatch({ type: 'book.note.delete', bookId: id, noteId: target.dataset.value });
        if (result.ok) ctx.toast(result.summary);
        else ctx.toast(result.error, 'error');
        return;
      }
      case 'delete-book': {
        if (!book) return;
        const ok = await ctx.confirm({
          title: 'Remove this book?',
          body: `"${book.title}" and its notes and reading logs will be removed.`,
          confirmLabel: 'Remove book',
        });
        if (ok) {
          const result = ctx.dispatch({ type: 'book.delete', id });
          if (result.ok) ctx.toast(result.summary);
          else ctx.toast(result.error, 'error');
        }
        return;
      }
      default:
        return;
    }
  });
}
