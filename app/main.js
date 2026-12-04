// Implements: FR-FOUND-04, FR-FOUND-05, FR-FOUND-06, FR-FOUND-08, FR-FOUND-09,
// FR-FOUND-02, FR-FOUND-11, AC-FOUND-04, AC-FOUND-05, AC-FOUND-06
// Boot, routing, chrome and the global quick-add. Views own their own markup and
// their own delegated listeners; this file only wires the frame around them.

import { html, raw } from './core/dom.js';
import { icon } from './core/icons.js';
import { fmtDate, fmtLongDate, todayISO } from './core/format.js';
import { store } from './core/store.js';
import { assignmentBuckets, openAssignments, streakDays } from './core/selectors.js';
import { openForm, confirmDialog, closeDialog, readFile } from './components/dialog.js';
import { createAssistant } from './components/assistant.js';
import { maybeShowOnboarding, openOnboarding } from './components/onboarding.js';
import { button } from './components/ui.js';
import { submit } from './views/shared.js';
import * as today from './views/today.js';
import * as classes from './views/classes.js';
import * as projects from './views/projects.js';
import * as goals from './views/goals.js';
import * as books from './views/books.js';
import * as library from './views/library.js';
import * as health from './views/health.js';
import * as review from './views/review.js';
import * as settings from './views/settings.js';

const ROUTES = [
  { key: 'today', label: 'Today', icon: 'today', view: today, hint: 'One page for the day' },
  { key: 'classes', label: 'Classes', icon: 'classes', view: classes, hint: 'Timetable and coursework' },
  { key: 'projects', label: 'Projects', icon: 'projects', view: projects, hint: 'Things you are building' },
  { key: 'goals', label: 'Goals', icon: 'goals', view: goals, hint: 'Short and long term' },
  { key: 'books', label: 'Books', icon: 'books', view: books, hint: 'The shelf' },
  { key: 'library', label: 'Library', icon: 'book', view: library, hint: 'Study vault and study guides' },
  { key: 'health', label: 'Health', icon: 'health', view: health, hint: 'Body and rest' },
  { key: 'review', label: 'Review', icon: 'review', view: review, hint: 'The week in numbers' },
  { key: 'settings', label: 'Settings', icon: 'settings', view: settings, hint: 'Your setup and data' },
];

const ui = {};

const ctx = {
  ui,
  get state() {
    return store.state;
  },
  dispatch(action) {
    return store.dispatch(action);
  },
  applyActions(actions) {
    return store.applyMany(actions);
  },
  toast(message, tone = 'ok') {
    toast(message, tone);
  },
  confirm(options) {
    return confirmDialog(options);
  },
  setFilter(key, value) {
    ui[key] = value;
    render();
  },
  go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  },
  openQuickAdd() {
    openQuickAdd();
  },
  openAssistant() {
    assistant?.open();
  },
  // FR-WORK-06: Settings can reopen the wizard without deleting anything.
  openOnboarding() {
    openOnboarding(ctx);
  },
  sendAssistant(text) {
    if (assistant && typeof assistant.send === 'function') assistant.send(String(text || '').trim());
  },
  exportData() {
    store.persistNow();
    store.download();
  },
  async importData() {
    const file = await readFile();
    if (!file) return;
    const result = store.importText(file.text);
    if (result.error) {
      toast(result.error, 'error');
      return;
    }
    toast('Backup restored');
  },
  resetData(seed) {
    const result = store.reset(seed);
    toast(result.summary);
  },
  canUndo() {
    return store.canUndo();
  },
  undoLast() {
    const result = store.undo();
    if (result.ok) toast(`Undid ${result.summary}`);
    else toast(result.error, 'error');
    assistant?.refresh();
  },
  pushUndo(snapshot, label) {
    store.pushUndo(snapshot, label);
  },
};

let assistant = null;
let viewEl = null;
let refs = null;

/* ------------------------------------------------------------------- boot */

const ACCENT_HEX = {
  teal: '#3dd6a0',
  indigo: '#8b95e8',
  amber: '#e0a04a',
  rose: '#e87a70',
  sky: '#5fb3d4',
  violet: '#b38fe0',
};

function applyAppearance(settings = {}) {
  const theme = settings.theme || 'light';
  const resolved = theme === 'system'
    ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
    : theme;
  document.documentElement.dataset.theme = resolved;
  try { localStorage.setItem('compass.theme', resolved); } catch {}
  const accent = ACCENT_HEX[settings.accent] || ACCENT_HEX.teal;
  document.documentElement.style.setProperty('--accent', accent);
  const density = settings.density || 'comfortable';
  document.documentElement.dataset.density = density;
}

store.init();
applyAppearance(store.state.settings);
buildShell();
assistant = createAssistant(ctx);
document.body.appendChild(assistant.backdrop);
document.body.appendChild(assistant.element);

if (!location.hash) history.replaceState(null, '', '#/today');

render();

// FR-WORK-01: no saved profile means the wizard, never a silent sample semester.
maybeShowOnboarding(store.state, ctx);

window.addEventListener('hashchange', render);
store.subscribe(() => {
  applyAppearance(store.state.settings);
  render();
  if (!document.getElementById('onboarding')) maybeShowOnboarding(store.state, ctx);
});

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-act]');
  if (!target) return;
  const act = target.dataset.act;
  if (act === 'go') {
    const value = target.dataset.value;
    if (value) ctx.go(value);
  }
  if (act === 'quick-add') ctx.openQuickAdd();
  if (act === 'open-assistant') ctx.openAssistant();
});

document.addEventListener('keydown', (event) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || event.target.isContentEditable;
  if (event.key === 'Escape' && assistant?.element.classList.contains('open')) {
    assistant.close();
    return;
  }
  if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === 'a') {
    event.preventDefault();
    if (document.querySelector('dialog[open]')) return;
    openQuickAdd();
  }
});

/* -------------------------------------------------------------------- shell */

function buildShell() {
  const root = document.createElement('div');
  root.className = 'app';
  root.innerHTML = html`
    <aside class="sidebar">
      <a class="brand" href="#/today" aria-label="Compass — Today">
        <span class="brand-mark brand-mark-3d">${raw(icon('spark', { size: 17 }))}</span>
        <span>
          <span class="brand-name">Compass</span>
          <span class="brand-tag">student tracker</span>
        </span>
      </a>

      <nav class="nav" aria-label="Primary">
        <div class="nav-label">Sections</div>
        ${ROUTES.map(
          (route) => html`<a class="nav-item" href="#/${route.key}" data-nav="${route.key}">
            ${raw(icon(route.icon, { size: 16 }))}
            <span>${route.label}</span>
            <span class="nav-count" data-count="${route.key}"></span>
          </a>`,
        )}
      </nav>

      <div class="sidebar-foot">
        <div class="streak-card">
          <span class="streak-flame">${raw(icon('flame', { size: 16 }))}</span>
          <div>
            <strong data-streak>0 days</strong>
            <span>current streak</span>
          </div>
        </div>
        <a class="sidebar-user" href="#/settings" aria-label="Open settings">
          <span class="avatar" data-avatar>·</span>
          <span>
            <span data-user>Your profile</span>
            <small data-user-sub>Set up in Settings</small>
          </span>
        </a>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div class="topbar-context">
          <strong data-context>Today</strong>
          <span class="sep">·</span>
          <span data-context-sub>${fmtDate(todayISO())}</span>
        </div>
        <div class="topbar-actions">
          ${button('Quick add', 'data-act="quick-add"', { variant: 'quiet', iconName: 'plus' })}
          ${button('Ask', 'data-act="open-assistant"', { variant: 'primary', iconName: 'spark' })}
        </div>
      </header>

      <main class="view" id="view"></main>

      <nav class="tabbar" aria-label="Sections">
        ${ROUTES.map(
          (route) => html`<a class="tab" href="#/${route.key}" data-nav="${route.key}">
            ${raw(icon(route.icon, { size: 18 }))}
            <span>${route.label}</span>
          </a>`,
        )}
      </nav>
      <button class="fab" type="button" data-act="open-assistant" aria-label="Open assistant">
        ${raw(icon('spark', { size: 20 }))}
      </button>

      <div class="toasts" id="toasts" role="status" aria-live="polite"></div>
    </div>
  `;

  document.getElementById('app').replaceChildren(root);

  refs = {
    root,
    view: root.querySelector('#view'),
    navItems: [...root.querySelectorAll('[data-nav]')],
    counts: [...root.querySelectorAll('[data-count]')],
    streak: root.querySelector('[data-streak]'),
    avatar: root.querySelector('[data-avatar]'),
    user: root.querySelector('[data-user]'),
    userSub: root.querySelector('[data-user-sub]'),
    context: root.querySelector('[data-context]'),
    contextSub: root.querySelector('[data-context-sub]'),
  };
  viewEl = refs.view;
}

/* ------------------------------------------------------------------- render */

function currentKey() {
  const hash = location.hash.replace(/^#\/?/, '').replace(/\/$/, '').trim();
  return ROUTES.some((route) => route.key === hash) ? hash : 'today';
}

function render() {
  if (!viewEl) return;
  const state = store.state;
  const key = currentKey();
  const route = ROUTES.find((item) => item.key === key) || ROUTES[0];

  const section = document.createElement('section');
  section.className = 'view-body';
  section.innerHTML = route.view.render(state, ctx);

  viewEl.replaceChildren(section);
  try {
    route.view.mount?.(section, state, ctx);
  } catch (error) {
    console.error(`Could not mount ${route.key}`, error);
  }

  updateChrome(state, route);
  document.title = `${route.label} · Compass`;
  assistant?.refresh();
}

function updateChrome(state, route) {
  const key = route.key;
  const buckets = assignmentBuckets(state, todayISO());
  const counts = {
    today: buckets.overdue.length,
    classes: openAssignments(state).length,
    projects: (state.projects || []).filter((project) => project.status === 'active').length,
    goals: (state.goals || []).filter((goal) => goal.status === 'active').length,
    books: (state.books || []).filter((book) => book.status === 'reading').length,
    library: (state.library || []).length,
    health: 0,
    review: 0,
    settings: 0,
  };

  for (const item of refs.navItems) {
    const active = item.dataset.nav === key;
    item.classList.toggle('active', active);
    if (active) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }

  for (const node of refs.counts) {
    const count = counts[node.dataset.count];
    node.textContent = count ? String(count) : '';
  }

  const streak = streakDays(state, todayISO());
  refs.streak.textContent = `${streak} ${streak === 1 ? 'day' : 'days'}`;

  const name = (state.profile.name || '').trim();
  refs.avatar.textContent = name ? name.charAt(0).toUpperCase() : '·';
  refs.user.textContent = name || 'Your profile';
  refs.userSub.textContent = state.profile.term || 'Set up in Settings';

  refs.context.textContent = route.label;
  refs.contextSub.textContent =
    key === 'today' ? fmtLongDate(todayISO()) : `${route.hint} · ${fmtDate(todayISO())}`;
}

/* ------------------------------------------------------------------ toasts */

function toast(message, tone = 'ok') {
  if (!message) return;
  const host = document.getElementById('toasts');
  if (!host) return;
  const node = document.createElement('div');
  node.className = `toast ${tone === 'error' ? 'is-error' : ''}`;
  node.innerHTML = `${icon(tone === 'error' ? 'alert' : 'check', { size: 15 })}<span>${escapeText(message)}</span>`;
  host.appendChild(node);
  setTimeout(() => {
    node.classList.add('is-leaving');
    setTimeout(() => node.remove(), 220);
  }, 3200);
  if (host.children.length > 4) host.firstElementChild?.remove();
}

function escapeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

/* --------------------------------------------------------------- quick add */

function openQuickAdd() {
  closeDialog();
  const options = [
    { value: 'coursework', label: 'Coursework or exam' },
    { value: 'class', label: 'Class' },
    { value: 'goal', label: 'Goal' },
    { value: 'project', label: 'Personal project' },
    { value: 'book', label: 'Book' },
    { value: 'health', label: 'Workout or health entry' },
  ];

  openForm({
    title: 'Quick add',
    description: 'Capture the title now; fill in the rest when you have it.',
    submitLabel: 'Add',
    values: { type: 'coursework', date: todayISO() },
    fields: [
      { name: 'title', label: 'What is it?', placeholder: 'Problem set 4 — heaps', required: true, autofocus: true },
      { name: 'type', label: 'Type', type: 'select', options, half: true },
      { name: 'date', label: 'Date', type: 'date', half: true, help: 'Due date for coursework, date for health.' },
    ],
    onSubmit: (values) => {
      const title = String(values.title || '').trim();
      if (!title) return 'Give it a title first.';
      const type = values.type;
      const date = values.date || todayISO();

      if (type === 'class') {
        const parts = title.split(/\s+/);
        const first = parts[0] || '';
        const looksLikeCode = /^[A-Za-z]{2,5}\d{2,4}$/.test(first);
        return submit(
          ctx,
          {
            type: 'course.create',
            code: looksLikeCode ? first : title.slice(0, 10).toUpperCase(),
            title: looksLikeCode && parts.length > 1 ? parts.slice(1).join(' ') : title,
          },
          `Added ${title}`,
        );
      }
      if (type === 'goal') {
        return submit(ctx, { type: 'goal.create', title, horizon: 'short', domain: 'personal' });
      }
      if (type === 'project') {
        return submit(ctx, { type: 'project.create', title });
      }
      if (type === 'book') {
        return submit(ctx, { type: 'book.create', title, status: 'to-read' });
      }
      if (type === 'health') {
        return submit(ctx, { type: 'health.log', kind: 'workout', title, date, minutes: 0 });
      }
      return submit(ctx, { type: 'assignment.create', title, kind: 'homework', due: date });
    },
  });
}
