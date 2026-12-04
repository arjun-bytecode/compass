// Implements: FR-FOUND-06
// Helpers every view uses to turn form submission into validated actions,
// plus the per-domain task surface (FR-TASKS-05).

import { html } from '../core/dom.js';
import { cardHead, emptyState } from '../components/ui.js';
import { fmtDate } from '../core/format.js';
import { activeCourses, tasksForDomain } from '../core/selectors.js';

export function submit(ctx, action, success) {
  const result = ctx.dispatch(action);
  if (!result.ok) return result.error;
  ctx.toast(success || result.summary);
  return null;
}

export function courseSelectOptions(state, { empty = 'Unfiled (no class)' } = {}) {
  // FR-WORK-08: archived classes are not offered for new work or uploads.
  return activeCourses(state).map((course) => ({
    value: course.id,
    label: `${course.code} — ${course.title}`,
  })).concat(empty ? [{ value: '', label: empty }] : []);
}

export function bookSelectOptions(state, { empty = '' } = {}) {
  const options = (state.books || []).map((book) => ({
    value: book.id,
    label: `${book.title}${book.author ? ` — ${book.author}` : ''}`,
  }));
  return empty ? [{ value: '', label: empty }, ...options] : options;
}

export function projectSelectOptions(state, { empty = '' } = {}) {
  const options = (state.projects || []).map((project) => ({ value: project.id, label: project.title }));
  return empty ? [{ value: '', label: empty }, ...options] : options;
}

export function goalSelectOptions(state, { empty = '' } = {}) {
  const options = (state.goals || []).map((goal) => ({ value: goal.id, label: goal.title }));
  return empty ? [{ value: '', label: empty }, ...options] : options;
}

export function toMinutes(hours) {
  const value = Number(hours);
  return Number.isFinite(value) ? Math.round(value * 60) : 0;
}

export function fromMinutes(minutes) {
  const value = Number(minutes) || 0;
  return value % 60 === 0 ? value / 60 : Math.round((value / 60) * 10) / 10;
}

function escapeHtml(value) {

  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function tasksSection(domain, state) {

  const tasks = tasksForDomain(state, domain);
  if (!tasks.length) {
    return html`<section class="card">
      ${cardHead('Tasks', { sub: 'Tasks for this domain' })}
      ${emptyState({ icon: 'check', title: 'No tasks here', body: 'Create one from chat, like "schedule task: Finish report by friday".' })}
    </section>`;
  }
  return html`<section class="card">
    ${cardHead('Tasks', { sub: 'Tasks for this domain' })}
    <div class="card-body stack">
      ${tasks.map((task) => html`<div class="row">
        <div class="row-main">
          <div class="row-title">${escapeHtml(task.title)}</div>
        </div>
        <div class="row-side">${task.dueAt ? escapeHtml(fmtDate(task.dueAt)) : task.scheduledStart || ''}</div>
      </div>`)}
    </div>
  </section>`;
}
