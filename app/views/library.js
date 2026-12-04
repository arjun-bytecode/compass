// Implements: FR-LIB-01, FR-LIB-02, FR-LIB-03, FR-LIB-04, FR-LIB-05,
// FR-LIB-06, FR-LIB-07, FR-LIB-08, FR-LIB-09, FR-LIB-10, FR-LIB-11,
// AC-LIB-01, AC-LIB-02, AC-LIB-03, AC-LIB-04, AC-LIB-05, AC-LIB-06,
// AC-LIB-07, AC-LIB-08, AC-LIB-09, AC-LIB-10, AC-LIB-11
// The Library vault: uploads from drag-drop, the file picker and the clipboard,
// tagging, search and filters, original previews, and the study guide tabs.

import { html, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { openForm } from '../components/dialog.js';
import { fmtDate } from '../core/format.js';
import { activeCourses } from '../core/selectors.js';
import { button, emptyState, iconButton, pageHead, pill } from '../components/ui.js';
import { callStudyExtract, ensurePdfWorker, prepareFile } from '../core/libraryExtract.js';
import * as libraryStore from '../core/libraryStore.js';

const FILE_TYPES = ['pdf', 'png', 'jpg', 'jpeg', 'webp'];
const IMAGE_TYPES = ['png', 'jpg', 'jpeg', 'webp'];
const TABS = ['summary', 'flashcards', 'quiz'];
const NO_GUIDE_NOTE = 'AI study-guide generation requires an API key.';

function fileTypeOf(file) {
  if (file.type === 'application/pdf') return 'pdf';
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/jpeg') return 'jpg';
  if (file.type === 'image/webp') return 'webp';
  const name = file.name || '';
  if (/\.pdf$/i.test(name)) return 'pdf';
  if (/\.png$/i.test(name)) return 'png';
  if (/\.jpe?g$/i.test(name)) return 'jpg';
  if (/\.webp$/i.test(name)) return 'webp';
  return '';
}

function parseTags(value) {
  return String(value || '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function truncate(text, max) {
  const value = String(text || '');
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function fileTypeLabel(fileType) {
  if (fileType === 'pdf') return 'PDF';
  if (fileType === 'png') return 'PNG';
  if (fileType === 'jpg' || fileType === 'jpeg') return 'JPG';
  if (fileType === 'webp') return 'WEBP';
  return 'File';
}

function hasGuide(item) {
  return Boolean(
    item
      && (item.summary || (item.keyConcepts || []).length || (item.formulasOrTerms || []).length || (item.flashcards || []).length || (item.quiz || []).length),
  );
}

export function render(state, ctx) {
  const items = (state.library || []).slice();
  const search = String(ctx.ui.librarySearch || '').trim().toLowerCase();
  const courseFilter = ctx.ui.libraryCourse || 'all';
  let visible = items;
  if (courseFilter !== 'all') visible = visible.filter((item) => item.courseId === courseFilter);
  if (search) {
    visible = visible.filter((item) =>
      [item.title, ...(item.tags || []), item.extractedText || '', item.summary || '']
        .join(' ')
        .toLowerCase()
        .includes(search),
    );
  }

  // FR-WORK-08: archived classes leave every course picker.
  const courses = activeCourses(state);
  const selectOptions = [{ value: 'all', label: 'All courses' }].concat(
    courses.map((course) => ({ value: course.id, label: `${course.code} · ${course.title}` })),
  );

  return html`
    ${pageHead({
      eyebrow: 'Library',
      title: 'Personal Study Vault',
      sub: `${items.length} ${items.length === 1 ? 'item' : 'items'} · ${items.filter(hasGuide).length} with a study guide`,
      actionsHtml: button('Upload files', 'data-act="library-add"', { variant: 'primary', iconName: 'upload' }),
    })}

    <div class="card">
      <div class="library-drop" data-act="library-add">
        <div class="library-drop-title">${raw(icon('upload', { size: 18 }))} Drop study files here</div>
        <div class="micro">Drag and drop, click to choose, or copy a screenshot to paste (Ctrl+V / Cmd+V). Files: PNG, JPG, WEBP, PDF.</div>
      </div>
      <input type="file" id="library-file-input" multiple accept=".pdf,.png,.jpg,.jpeg,.webp" hidden />
    </div>

    <div class="toolbar">
      <input class="text-input" data-act="library-search" placeholder="Search title, tag or text" />
      <select class="text-input" data-act="library-course">
        ${selectOptions.map(
          (option) => html`<option value="${option.value}">${option.label}</option>`,
        )}
      </select>
    </div>

    ${visible.length
      ? html`<div class="grid grid-2">${visible.map((item) => libraryItemCard(item, ctx))}</div>`
      : emptyState({
          icon: 'books',
          title: 'No library items',
          body: 'Drop a PDF, image or screenshot here, or paste one from the clipboard.',
          actionHtml: '<button class="btn btn-sm btn-primary" data-act="library-add">Upload files</button>',
        })}
  `;
}

function libraryItemCard(item, ctx) {
  const activeTab = ctx.ui[`libTab_${item.id}`] || 'summary';
  return html`<article class="card library-item" data-lib-id="${item.id}">
    ${libraryPreview(item)}
    <div class="library-item-body">
      <div class="spread">
        <div class="inline">
          ${pill(fileTypeLabel(item.fileType), 'muted')}
          ${item.courseId ? pill('Course', 'indigo') : pill('No course', 'muted')}
          ${(item.tags || []).map((tag) => pill(tag, 'muted'))}
        </div>
        <div class="inline">
          ${iconButton('send', 'Ask AI about this', `data-act="ask-library" data-id="${item.id}"`)}
          ${iconButton('trash', 'Remove item', `data-act="delete-library" data-id="${item.id}" class="is-danger"`)}
        </div>
      </div>
      <div class="library-title">${item.title}</div>
      ${item.createdAt ? html`<div class="micro">Added ${fmtDate(item.createdAt)}</div>` : ''}
      ${item.extractedText ? html`<p class="micro library-extract">${truncate(item.extractedText, 200)}</p>` : ''}
      ${!hasGuide(item) ? html`<p class="micro library-noguide">${NO_GUIDE_NOTE}</p>` : ''}
      <div class="segmented">
        ${TABS.map(
          (tab) => html`<button class="segment ${activeTab === tab ? 'active' : ''}" data-act="library-tab" data-id="${item.id}" data-value="${tab}">${tabLabel(tab)}</button>`,
        )}
      </div>
      ${tabContent(item, activeTab)}
    </div>
  </article>`;
}

function tabLabel(tab) {
  if (tab === 'summary') return 'Summary & Key Concepts';
  if (tab === 'flashcards') return 'Flashcards';
  return 'Quick Quiz';
}

function tabContent(item, tab) {
  if (tab === 'summary') return summaryContent(item);
  if (tab === 'flashcards') return flashcardsContent(item);
  return quizContent(item);
}

function libraryPreview(item) {
  if (IMAGE_TYPES.includes(item.fileType)) {
    return html`<div class="library-preview" data-lib-id="${item.id}"><span class="micro">Loading…</span></div>`;
  }
  if (item.fileType === 'pdf') {
    return html`<div class="library-preview" data-lib-id="${item.id}"><span class="micro">PDF</span></div>`;
  }
  return html`<div class="library-preview" data-lib-id="${item.id}"><span class="micro">File</span></div>`;
}

function summaryContent(item) {
  const concepts = item.keyConcepts || [];
  const formulas = item.formulasOrTerms || [];
  return html`<div class="library-tab-body">
    ${item.summary ? html`<p class="library-summary">${item.summary}</p>` : html`<p class="micro">No summary yet.</p>`}
    ${concepts.length
      ? html`<div class="library-list"><h4>Key concepts</h4><ul>${concepts.map((concept) => html`<li>${concept}</li>`)}</ul></div>`
      : ''}
    ${formulas.length
      ? html`<div class="library-list"><h4>Formulas and terms</h4>${formulas.map((formula) => html`<div class="library-formula"><strong>${formula.term}</strong><span>${formula.detail}</span></div>`)}</div>`
      : ''}
  </div>`;
}

function flashcardsContent(item) {
  const cards = item.flashcards || [];
  if (!cards.length) return html`<p class="micro">No flashcards yet.</p>`;
  return html`<div class="library-cards">
    ${cards.map(
      (card, index) => html`<div class="flashcard" data-lib-id="${item.id}" data-value="${index}">
        <div class="flashcard-face flashcard-front">${card.front}</div>
        <div class="flashcard-face flashcard-back">${card.back}</div>
        <button type="button" class="btn btn-sm btn-ghost" data-act="library-flip" data-id="${item.id}" data-value="${index}">${raw(icon('copy', { size: 12 }))} Flip</button>
      </div>`,
    )}
  </div>`;
}

function quizContent(item) {
  const questions = item.quiz || [];
  if (!questions.length) return html`<p class="micro">No quiz yet.</p>`;
  return html`<div class="library-quiz">
    ${questions.map(
      (question, index) => html`<div class="quiz-question" data-lib-id="${item.id}" data-value="${index}">
        <div class="quiz-question-text">${question.question}</div>
        <div class="quiz-options">${question.options.map((option) => html`<span class="opt">${option}</span>`)}</div>
        <button type="button" class="btn btn-sm btn-ghost" data-act="library-reveal" data-id="${item.id}" data-value="${index}">${raw(icon('check', { size: 12 }))} Show answer</button>
        <div class="quiz-answer">${question.answer} — ${question.explanation}</div>
      </div>`,
    )}
  </div>`;
}

/* ---------------------------------------------------------------- uploads */

async function collectFiles(files, ctx) {
  const prepared = [];
  for (const file of Array.from(files || [])) {
    if (!file) continue;
    const fileType = fileTypeOf(file);
    if (!FILE_TYPES.includes(fileType)) {
      ctx.toast(`"${file.name || 'Untitled'}" is not a PDF, PNG, JPG or WEBP.`, 'error');
      continue;
    }
    try {
      const material = await prepareFile(file);
      prepared.push({ file, fileType, extractedText: material.extractedText || '', imagesBase64: material.imagesBase64 || [] });
    } catch (error) {
      ctx.toast(error.message || 'Could not read that file.', 'error');
    }
  }
  if (prepared.length) openUploadForm(ctx, prepared);
}

function openUploadForm(ctx, prepared) {
  openForm({
    title: 'Add to the library',
    description: 'Files are preprocessed (images resized to 1600 px, re-encoded as JPEG) before being stored.',
    submitLabel: 'Add files',
    fields: [
      { name: 'title', label: 'Title', placeholder: 'Data Structures notes', required: true },
      {
        name: 'courseId',
        label: 'Course',
        type: 'select',
        options: [{ value: '', label: 'No course' }].concat(
          activeCourses(ctx.state).map((course) => ({ value: course.id, label: `${course.code} · ${course.title}` })),
        ),
      },
      { name: 'tags', label: 'Tags', placeholder: 'notes, algorithms' },
    ],
    onSubmit: (values) => {
      const title = String(values.title || '').trim();
      if (!title) return 'Give the item a title.';
      const courseId = values.courseId || null;
      for (const entry of prepared) {
        // dispatch() returns {ok, summary, error}, not the new state: find the
        // item it created by comparing the library before and after.
        const before = new Set((ctx.state.library || []).map((item) => item.id));
        const result = ctx.dispatch({
          type: 'library.add',
          title,
          fileType: entry.fileType,
          courseId,
          tags: parseTags(values.tags),
          extractedText: entry.extractedText,
        });
        if (!result.ok) {
          ctx.toast(result.error, 'error');
          return;
        }
        const item = (ctx.state.library || []).find((candidate) => !before.has(candidate.id));
        if (!item) continue;
        void storeItemAndExtract(ctx, item, entry);
      }
    },
  });
}

async function storeItemAndExtract(ctx, item, entry) {
  try {
    await libraryStore.putBlob(item.id, entry.file);
  } catch (error) {
    ctx.toast(error.message || 'Could not store the file.', 'error');
    return;
  }
  const course = item.courseId ? (ctx.state.courses || []).find((candidate) => candidate.id === item.courseId) : null;
  const data = await callStudyExtract({
    filename: entry.file.name || item.title,
    mimeType: entry.file.type || '',
    extractedText: entry.extractedText,
    imagesBase64: entry.imagesBase64,
    courseName: course ? course.title : '',
  });
  if (data && data.note) {
    ctx.toast(data.note, 'info');
    return;
  }
  if (data && data.error) {
    ctx.toast(data.error, 'error');
    return;
  }
  if (!data || typeof data.title !== 'string') return;
  const update = ctx.dispatch({
    type: 'library.update',
    id: item.id,
    summary: typeof data.summary === 'string' ? data.summary : '',
    keyConcepts: Array.isArray(data.keyConcepts) ? data.keyConcepts : [],
    formulasOrTerms: Array.isArray(data.formulasOrTerms) ? data.formulasOrTerms : [],
    flashcards: Array.isArray(data.flashcards) ? data.flashcards : [],
    quiz: Array.isArray(data.quiz) ? data.quiz : [],
  });
  if (update.ok) ctx.toast(`Study guide saved for ${item.title}`);
  else ctx.toast(update.error, 'error');
}

/* ----------------------------------------------------------------- mount */

export function mount(root, state, ctx) {
  root.addEventListener('click', (event) => {
    const target = event.target.closest('[data-act]');
    if (!target) return;
    switch (target.dataset.act) {
      case 'library-add': {
        const input = document.getElementById('library-file-input');
        if (input) input.click();
        return;
      }
      case 'library-tab':
        ctx.setFilter(`libTab_${target.dataset.id}`, target.dataset.value);
        return;
      case 'library-flip': {
        const node = target.closest('.flashcard');
        if (node) node.classList.toggle('is-flipped');
        return;
      }
      case 'library-reveal': {
        const node = target.closest('.quiz-question');
        if (node) node.classList.toggle('is-revealed');
        return;
      }
      case 'ask-library': {
        const item = (state.library || []).find((candidate) => candidate.id === target.dataset.id);
        if (!item) return;
        ctx.openAssistant();
        const text = `About "${item.title}": ${(item.summary || item.extractedText || '').slice(0, 200)}`;
        if (ctx.sendAssistant) ctx.sendAssistant(text);
        return;
      }
      case 'delete-library': {
        const id = target.dataset.id;
        const item = (state.library || []).find((candidate) => candidate.id === id);
        if (!item) return;
        ctx.confirm({
          title: 'Remove this item?',
          body: `"${item.title}" and its stored file will be removed.`,
          confirmLabel: 'Remove item',
        }).then((ok) => {
          if (!ok) return;
          const result = ctx.dispatch({ type: 'library.remove', id });
          if (result.ok) ctx.toast(result.summary);
          else ctx.toast(result.error, 'error');
          void libraryStore.deleteBlob(id).catch(() => {});
        });
        return;
      }
      default:
        return;
    }
  });

  root.addEventListener('input', (event) => {
    if (event.target.dataset && event.target.dataset.act === 'library-search') {
      ctx.setFilter('librarySearch', event.target.value);
    }
  });

  root.addEventListener('change', (event) => {
    const target = event.target;
    if (target && target.id === 'library-file-input') {
      // Copy the FileList before clearing the input so the same file can be
      // chosen again later (FR-LIB-01).
      const files = Array.from(target.files || []);
      target.value = '';
      if (files.length) void collectFiles(files, ctx);
      return;
    }
    if (target.dataset && target.dataset.act === 'library-course') {
      ctx.setFilter('libraryCourse', target.value);
    }
  });

  root.addEventListener('dragover', (event) => {
    event.preventDefault();
  });

  // Highlight the zone while files are over it (the markup is re-rendered on
  // every store change, so the class always starts clean).
  root.addEventListener('dragenter', (event) => {
    const types = event.dataTransfer && Array.from(event.dataTransfer.types || []);
    if (!types || !types.includes('Files')) return;
    root.querySelector('.library-drop')?.classList.add('is-dragover');
  });

  root.addEventListener('dragleave', (event) => {
    const zone = root.querySelector('.library-drop');
    if (!zone) return;
    if (!event.relatedTarget || !zone.contains(event.relatedTarget)) zone.classList.remove('is-dragover');
  });

  root.addEventListener('drop', (event) => {
    event.preventDefault();
    root.querySelector('.library-drop')?.classList.remove('is-dragover');
    const files = event.dataTransfer && event.dataTransfer.files;
    if (files && files.length) collectFiles(files, ctx);
  });

  root.addEventListener('paste', (event) => {
    const files = event.clipboardData && event.clipboardData.files;
    if (files && files.length) {
      event.preventDefault();
      collectFiles(files, ctx);
    }
  });

  void bindPreviews(root, state);
}

async function bindPreviews(root, state) {
  const nodes = root.querySelectorAll('.library-preview');
  for (const node of nodes) {
    const id = node.dataset.libId;
    const item = (state.library || []).find((candidate) => candidate.id === id);
    if (!item) continue;
    try {
      const record = await libraryStore.getBlob(id);
      if (!record || !record.blob) continue;
      if (IMAGE_TYPES.includes(item.fileType)) {
        const url = URL.createObjectURL(record.blob);
        node.innerHTML = html`<img src="${raw(url)}" alt="" />`;
      } else if (item.fileType === 'pdf') {
        const url = await pdfFirstPageUrl(record.blob);
        if (url) node.innerHTML = html`<img src="${raw(url)}" alt="" />`;
      }
    } catch {
      // A missing or unreadable blob is shown as the placeholder.
    }
  }
}

async function pdfFirstPageUrl(blob) {
  if (!ensurePdfWorker() || typeof window.pdfjsLib.getDocument !== 'function') return null;
  try {
    const data = await blob.arrayBuffer();
    const loadingTask = window.pdfjsLib.getDocument({ data });
    const doc = await loadingTask.promise;
    try {
      const page = await doc.getPage(1);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const context = canvas.getContext('2d');
      await page.render({ canvasContext: context, viewport }).promise;
      const snapshot = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
      if (!snapshot) return null;
      return await blobToDataUrl(snapshot);
    } finally {
      await doc.destroy();
    }
  } catch {
    return null;
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(blob);
  });
}
