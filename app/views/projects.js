// Implements: FR-GOAL-05, FR-GOAL-06, FR-GOAL-08, FR-REV-05, AC-GOAL-05
// Personal projects: one next action each, time actually logged, and decay made visible.

import { html, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { daysUntil, fmtDate, fmtMinutes, todayISO } from '../core/format.js';
import { openForm } from '../components/dialog.js';
import {
  cardHead,
  emptyState,
  iconButton,
  pageHead,
  pill,
  segmented,
  button,
} from '../components/ui.js';
import { submit, tasksSection } from './shared.js';

const STATUS_META = {
  idea: { label: 'Idea', tone: 'muted' },
  active: { label: 'Active', tone: 'teal' },
  paused: { label: 'Paused', tone: 'amber' },
  done: { label: 'Done', tone: 'indigo' },
};

export function render(state, ctx) {
  const today = todayISO();
  const projects = state.projects || [];
  const filter = ctx.ui.projectsFilter || 'all';
  const counts = {
    all: projects.length,
    active: projects.filter((project) => project.status === 'active').length,
    idea: projects.filter((project) => project.status === 'idea').length,
    paused: projects.filter((project) => project.status === 'paused').length,
    done: projects.filter((project) => project.status === 'done').length,
  };
  const visible = filter === 'all' ? projects : projects.filter((project) => project.status === filter);
  const sorted = [...visible].sort((a, b) => {
    const order = { active: 0, idea: 1, paused: 2, done: 3 };
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    return String(b.lastTouchedAt || '').localeCompare(String(a.lastTouchedAt || ''));
  });

  const totalMinutes = projects.reduce((sum, project) => sum + (Number(project.logMinutes) || 0), 0);

  return html`
    ${pageHead({
      eyebrow: 'Making things',
      title: 'Projects',
      sub: `${projects.length} ${projects.length === 1 ? 'project' : 'projects'} · ${fmtMinutes(totalMinutes)} logged all time. A project without a next action is a wish.`,
      actionsHtml: button('New project', 'data-act="add-project"', { variant: 'primary', iconName: 'plus' }),
    })}

    <div class="toolbar">
      ${segmented(
        [
          { key: 'all', label: 'All', count: counts.all },
          { key: 'active', label: 'Active', count: counts.active },
          { key: 'idea', label: 'Ideas', count: counts.idea },
          { key: 'paused', label: 'Paused', count: counts.paused },
          { key: 'done', label: 'Done', count: counts.done },
        ],
        filter,
        'data-act-filter',
      )}
      <span class="micro">${counts.active} active</span>
    </div>

    ${sorted.length
      ? html`<div class="grid grid-auto">
          ${sorted.map((project) => projectCard(project, today))}
        </div>`
      : emptyState({
          icon: 'projects',
          title: filter === 'all' ? 'No projects yet' : `Nothing ${filter}`,
          body:
            filter === 'all'
              ? 'A project can be small: a portfolio page, a bike map, a paper. Give it a next action and it moves.'
              : 'Change the filter or start something new.',
          actionHtml: '<button class="btn btn-sm btn-primary" data-act="add-project">New project</button>',
        })}

    <div class="section">

    ${tasksSection('projects', state)}
      <section class="card">
        ${cardHead('How project time works', { sub: 'One rule, kept simple' })}
        <div class="card-body">
          <p class="panel-note">
            Logging time updates the project's total and its "last touched" date. Projects that have not moved in
            ten days show up in Review under “needs attention” — that is the whole nudge system, no streaks to
            defend.
          </p>
        </div>
      </section>
    </div>
  `;
}

function projectCard(project, today) {
  const meta = STATUS_META[project.status] || STATUS_META.idea;
  const idle = project.lastTouchedAt ? daysUntil(project.lastTouchedAt, today) : null;
  const stale = project.status === 'active' && (idle === null || idle >= 10);

  return html`<article class="project-card">
    <div class="spread">
      <div class="inline">
        ${pill(meta.label, meta.tone)}
        ${stale ? pill('Stalled', 'amber') : ''}
      </div>
      <div class="inline">
        ${iconButton('edit', 'Edit project', `data-act="edit-project" data-id="${project.id}"`)}
        ${iconButton('trash', 'Delete project', `data-act="delete-project" data-id="${project.id}" class="is-danger"`)}
      </div>
    </div>

    <div class="project-title">${project.title}</div>
    ${project.description ? html`<p class="project-desc">${project.description}</p>` : ''}

    ${project.nextAction
      ? html`<div class="next-action">
          ${raw(icon('arrowRight', { size: 14 }))}
          <div><small>Next action</small>${project.nextAction}</div>
        </div>`
      : html`<div class="next-action">
          ${raw(icon('info', { size: 14 }))}
          <div><small>No next action</small>Define one small first step.</div>
        </div>`}

    <div class="project-foot">
      <span>${fmtMinutes(Number(project.logMinutes) || 0)} logged</span>
      <span>${project.lastTouchedAt ? `Touched ${fmtDate(project.lastTouchedAt).toLowerCase()}` : 'Never touched'}</span>
    </div>

    <div class="inline">
      <button class="btn btn-sm btn-quiet" data-act="log-project" data-id="${project.id}">${raw(icon('clock', { size: 13 }))} Log time</button>
      ${project.status !== 'active'
        ? html`<button class="btn btn-sm btn-ghost" data-act="project-status" data-id="${project.id}" data-value="active">Activate</button>`
        : html`<button class="btn btn-sm btn-ghost" data-act="project-status" data-id="${project.id}" data-value="paused">Pause</button>`}
      ${project.status !== 'done'
        ? html`<button class="btn btn-sm btn-ghost" data-act="project-status" data-id="${project.id}" data-value="done">${raw(icon('check', { size: 13 }))} Done</button>`
        : ''}
    </div>
  </article>`;
}

/* ---------------------------------------------------------------- dialogs */

export function openProjectForm(ctx, project = null) {
  openForm({
    title: project ? 'Edit project' : 'New project',
    description: 'The next action is the part that makes it real.',
    wide: true,
    submitLabel: project ? 'Save project' : 'Add project',
    values: project || { status: 'active' },
    fields: [
      { name: 'title', label: 'Project', placeholder: 'Portfolio site', required: true },
      { name: 'status', label: 'Status', type: 'select', half: true, options: Object.entries(STATUS_META).map(([value, meta]) => ({ value, label: meta.label })) },
      { name: 'targetDate', label: 'Target date', type: 'date', half: true },
      { name: 'description', label: 'What is it?', type: 'textarea', rows: 2, placeholder: 'Three case studies and an about page.' },
      { name: 'nextAction', label: 'Next action', type: 'text', placeholder: 'Storyboard the case studies page' },
      { name: 'link', label: 'Link', type: 'text', placeholder: 'https://…' },
    ],
    onSubmit: (values) => {
      const action = {
        type: project ? 'project.update' : 'project.create',
        title: values.title,
        status: values.status,
        targetDate: values.targetDate,
        description: values.description,
        nextAction: values.nextAction,
        link: values.link,
      };
      if (project) action.id = project.id;
      return submit(ctx, action);
    },
  });
}

export function openProjectLogForm(ctx, project) {
  openForm({
    title: `Log time · ${project.title}`,
    submitLabel: 'Log time',
    values: { minutes: 60, date: todayISO() },
    fields: [
      { name: 'minutes', label: 'Minutes', type: 'number', min: 1, max: 1440, step: 5, required: true, half: true },
      { name: 'date', label: 'Date', type: 'date', required: true, half: true },
      { name: 'note', label: 'What moved?', type: 'text', placeholder: 'Wired the project cards' },
    ],
    onSubmit: (values) =>
      submit(ctx, {
        type: 'project.log',
        id: project.id,
        minutes: values.minutes,
        date: values.date,
        note: values.note,
      }),
  });
}

/* ------------------------------------------------------------------ mount */

export function mount(root, state, ctx) {
  root.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-act], [data-act-filter]');
    if (!target) return;

    if (target.dataset.actFilter) {
      ctx.setFilter('projectsFilter', target.dataset.actFilter);
      return;
    }

    const act = target.dataset.act;
    const id = target.dataset.id;
    const project = (state.projects || []).find((item) => item.id === id);

    switch (act) {
      case 'add-project':
        return openProjectForm(ctx);
      case 'edit-project':
        return openProjectForm(ctx, project);
      case 'log-project':
        return openProjectLogForm(ctx, project);
      case 'project-status': {
        const result = ctx.dispatch({ type: 'project.update', id, status: target.dataset.value });
        if (result.ok) ctx.toast(result.summary);
        else ctx.toast(result.error, 'error');
        return;
      }
      case 'delete-project': {
        if (!project) return;
        const ok = await ctx.confirm({
          title: 'Delete this project?',
          body: `"${project.title}" and its logged time will be removed. Goals are untouched.`,
          confirmLabel: 'Delete project',
        });
        if (ok) {
          const result = ctx.dispatch({ type: 'project.delete', id });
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
