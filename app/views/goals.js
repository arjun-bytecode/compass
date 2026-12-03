// Implements: FR-GOAL-01, FR-GOAL-02, FR-GOAL-03, FR-GOAL-04, FR-GOAL-07,
// FR-GOAL-08, AC-GOAL-01, AC-GOAL-03
// Short-horizon and long-horizon goals, progress from milestones or a manual slider.

import { html, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { daysUntil, fmtDate, plural, todayISO } from '../core/format.js';
import {
  activeGoals,
  atRiskGoals,
  goalMilestoneCount,
  goalProgress,
} from '../core/selectors.js';
import { DOMAINS } from '../core/reducer.js';
import { openForm } from '../components/dialog.js';
import {
  bar,
  button,
  cardHead,
  domainTone,
  DOMAIN_LABELS,
  emptyState,
  iconButton,
  pageHead,
  pill,
} from '../components/ui.js';
import { submit, tasksSection } from './shared.js';

export function render(state) {
  const today = todayISO();
  const goals = state.goals || [];
  const active = activeGoals(state);
  const short = active.filter((goal) => goal.horizon === 'short');
  const long = active.filter((goal) => goal.horizon === 'long');
  const paused = goals.filter((goal) => goal.status === 'paused');
  const done = goals.filter((goal) => goal.status === 'done');
  const risk = new Set(atRiskGoals(state, today).map((goal) => goal.id));

  return html`
    ${pageHead({
      eyebrow: 'Direction',
      title: 'Goals',
      sub: 'Short-term goals you can finish this year, long-term ones worth years. Milestones do the work.',
      actionsHtml: button('Add goal', 'data-act="add-goal"', { variant: 'primary', iconName: 'plus' }),
    })}

    ${tasksSection('goals', state)}

    <div class="split-even">
      <section>
        <div class="section-label">
          <span>Short-term · under a year</span>
          <span>${short.length}</span>
        </div>
        ${short.length
          ? html`<div class="stack">${short.map((goal) => goalCard(goal, { today, risk: risk.has(goal.id) }))}</div>`
          : emptyState({
              icon: 'target',
              title: 'No short-term goals',
              body: 'Something finishable in three to nine months. Two is plenty.',
              actionHtml: '<button class="btn btn-sm btn-quiet" data-act="add-goal">Add a short-term goal</button>',
            })}
      </section>

      <section>
        <div class="section-label">
          <span>Long-term · a year and beyond</span>
          <span>${long.length}</span>
        </div>
        ${long.length
          ? html`<div class="stack">${long.map((goal) => goalCard(goal, { today, risk: risk.has(goal.id) }))}</div>`
          : emptyState({
              icon: 'goals',
              title: 'No long-term goals',
              body: 'The things that need years: a degree, a skill, a fund. Write one down.',
              actionHtml: '<button class="btn btn-sm btn-quiet" data-act="add-goal">Add a long-term goal</button>',
            })}
      </section>
    </div>

    ${paused.length
      ? html`<div class="section">
          <div class="section-label"><span>Paused</span><span>${paused.length}</span></div>
          <div class="card"><div class="card-body flush"><div class="rows">
            ${paused.map(
              (goal) => html`<div class="row">
                <div class="row-lead">${raw(icon('clock', { size: 14 }))}</div>
                <div class="row-main">
                  <div class="row-title">${goal.title}</div>
                  <div class="row-meta">${DOMAIN_LABELS[goal.domain] || 'Personal'} · ${goalProgress(goal)}%</div>
                </div>
                <div class="row-side">
                  <button class="btn btn-sm btn-ghost" data-act="goal-status" data-id="${goal.id}" data-value="active">Resume</button>
                </div>
              </div>`,
            )}
          </div></div></div>
        </div>`
      : ''}

    ${done.length
      ? html`<div class="section">
          <div class="section-label"><span>Finished</span><span>${done.length}</span></div>
          <div class="card"><div class="card-body flush"><div class="rows">
            ${done.map(
              (goal) => html`<div class="row done">
                <div class="row-lead">${raw(icon('check', { size: 14 }))}</div>
                <div class="row-main">
                  <div class="row-title">${goal.title}</div>
                  <div class="row-meta">${goal.completedAt ? `Finished ${fmtDate(goal.completedAt)}` : 'Finished'} · ${goal.horizon === 'long' ? 'Long-term' : 'Short-term'}</div>
                </div>
                <div class="row-side">
                  <button class="btn btn-sm btn-ghost" data-act="goal-status" data-id="${goal.id}" data-value="active">Reopen</button>
                  ${iconButton('trash', 'Delete goal', `data-act="delete-goal" data-id="${goal.id}" class="is-danger"`)}
                </div>
              </div>`,
            )}
          </div></div></div>
        </div>`
      : ''}
  `;
}

function goalCard(goal, { today, risk }) {
  const progress = goalProgress(goal);
  const counts = goalMilestoneCount(goal);
  const days = goal.targetDate ? daysUntil(goal.targetDate, today) : null;
  const milestones = goal.milestones || [];

  return html`<article class="goal-card ${risk ? 'is-risk' : ''}">
    <div class="goal-head">
      <div style="min-width:0">
        <div class="goal-title">${goal.title}</div>
        <div class="goal-meta">
          ${pill(DOMAIN_LABELS[goal.domain] || 'Personal', domainTone(goal.domain))}
          ${goal.targetDate
            ? html`<span>${fmtDate(goal.targetDate)}${days !== null ? ` · ${days >= 0 ? `${days} days left` : `${Math.abs(days)} days over`}` : ''}</span>`
            : html`<span class="muted">No target date</span>`}
          ${risk ? pill('At risk', 'rose') : ''}
        </div>
      </div>
      <div class="inline">
        ${iconButton('edit', 'Edit goal', `data-act="edit-goal" data-id="${goal.id}"`)}
        ${iconButton('trash', 'Delete goal', `data-act="delete-goal" data-id="${goal.id}" class="is-danger"`)}
      </div>
    </div>

    ${goal.note ? html`<p class="book-author">${goal.note}</p>` : ''}

    <div class="goal-progress-row">
      ${bar(progress, 100, risk ? 'rose' : 'accent', { small: true })}
      <span class="goal-pct">${progress}%</span>
      ${counts.total ? html`<span class="micro">${counts.done}/${counts.total}</span>` : ''}
    </div>

    ${counts.total
      ? html`<div class="milestones">
          ${milestones.map(
            (milestone) => html`<div class="milestone ${milestone.done ? 'done' : ''}">
              <button
                class="check"
                data-act="toggle-milestone"
                data-id="${goal.id}"
                data-value="${milestone.id}"
                aria-label="${milestone.done ? 'Reopen' : 'Complete'} ${milestone.title}"
                aria-pressed="${milestone.done ? 'true' : 'false'}"
              >${raw(icon('check', { size: 10 }))}</button>
              <span>${milestone.title}</span>
              <button class="icon-btn" data-act="delete-milestone" data-id="${goal.id}" data-value="${milestone.id}" aria-label="Remove milestone">${raw(icon('close', { size: 12 }))}</button>
            </div>`,
          )}
        </div>`
      : html`<div class="slider-row">
          <input
            type="range"
            min="0"
            max="100"
            step="5"
            value="${progress}"
            data-act="goal-progress"
            data-id="${goal.id}"
            aria-label="Progress for ${goal.title}"
          >
          <span class="micro">${progress}%</span>
        </div>`}

    <div class="goal-actions">
      <button class="btn btn-sm btn-quiet" data-act="add-milestone" data-id="${goal.id}">${raw(icon('plus', { size: 13 }))} Step</button>
      ${goal.status === 'paused'
        ? html`<button class="btn btn-sm btn-ghost" data-act="goal-status" data-id="${goal.id}" data-value="active">Resume</button>`
        : html`<button class="btn btn-sm btn-ghost" data-act="goal-status" data-id="${goal.id}" data-value="paused">Pause</button>`}
      <button class="btn btn-sm btn-ghost" data-act="goal-status" data-id="${goal.id}" data-value="done">${raw(icon('check', { size: 13 }))} Done</button>
    </div>
  </article>`;
}

/* ---------------------------------------------------------------- dialogs */

export function openGoalForm(ctx, goal = null) {
  const fields = [
    { name: 'title', label: 'Goal', placeholder: 'Run a 10k under 55 minutes', required: true },
    { name: 'horizon', label: 'Horizon', type: 'select', half: true, options: [{ value: 'short', label: 'Short-term (under a year)' }, { value: 'long', label: 'Long-term (a year and beyond)' }] },
    { name: 'domain', label: 'Area', type: 'select', half: true, options: DOMAINS.map((value) => ({ value, label: DOMAIN_LABELS[value] })) },
    { name: 'targetDate', label: 'Target date', type: 'date', half: true },
    { name: 'note', label: 'Why / how', type: 'textarea', rows: 2, placeholder: 'Three runs a week, one long run on Sunday' },
  ];

  if (!goal) {
    fields.push({
      name: 'milestones',
      label: 'Milestones',
      type: 'textarea',
      rows: 3,
      placeholder: 'One per line — run 5k\nHold 5:45/km for 8k\nRace a 10k',
      help: 'Optional. Goals with milestones track themselves.',
    });
  }

  openForm({
    title: goal ? 'Edit goal' : 'Add a goal',
    description: goal ? 'Milestones are edited on the card.' : 'Vague goals decay. Give it a date and steps.',
    wide: true,
    submitLabel: goal ? 'Save goal' : 'Add goal',
    values: goal || { horizon: 'short', domain: 'personal' },
    fields,
    onSubmit: (values) => {
      const action = {
        type: goal ? 'goal.update' : 'goal.create',
        title: values.title,
        horizon: values.horizon,
        domain: values.domain,
        targetDate: values.targetDate,
        note: values.note,
      };
      if (goal) {
        action.id = goal.id;
      } else {
        action.milestones = String(values.milestones || '')
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);
      }
      return submit(ctx, action);
    },
  });
}

export function openMilestoneForm(ctx, goal) {
  openForm({
    title: 'Add a milestone',
    description: `One checkable step toward "${goal.title}".`,
    submitLabel: 'Add step',
    fields: [{ name: 'title', label: 'Milestone', placeholder: 'Apply to five internships', required: true }],
    onSubmit: (values) =>
      submit(ctx, { type: 'goal.milestone.add', goalId: goal.id, title: values.title }),
  });
}

/* ------------------------------------------------------------------ mount */

export function mount(root, state, ctx) {
  root.addEventListener('change', (event) => {
    const input = event.target.closest('input[type="range"][data-act="goal-progress"]');
    if (!input) return;
    const result = ctx.dispatch({
      type: 'goal.progress',
      id: input.dataset.id,
      progress: input.value,
    });
    if (result.ok) ctx.toast(result.summary);
    else ctx.toast(result.error, 'error');
  });

  root.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-act]');
    if (!target) return;
    const act = target.dataset.act;
    const id = target.dataset.id;
    const goal = (state.goals || []).find((item) => item.id === id);

    switch (act) {
      case 'add-goal':
        return openGoalForm(ctx);
      case 'edit-goal':
        return openGoalForm(ctx, goal);
      case 'add-milestone':
        return askMilestone(ctx, goal);
      case 'toggle-milestone': {
        const result = ctx.dispatch({
          type: 'goal.milestone.toggle',
          goalId: id,
          milestoneId: target.dataset.value,
        });
        if (result.ok) ctx.toast(result.summary);
        else ctx.toast(result.error, 'error');
        return;
      }
      case 'delete-milestone': {
        const result = ctx.dispatch({
          type: 'goal.milestone.delete',
          goalId: id,
          milestoneId: target.dataset.value,
        });
        if (result.ok) ctx.toast(result.summary);
        else ctx.toast(result.error, 'error');
        return;
      }
      case 'goal-status': {
        const status = target.dataset.value;
        const result = ctx.dispatch({ type: 'goal.update', id, status });
        if (result.ok) ctx.toast(result.summary);
        else ctx.toast(result.error, 'error');
        return;
      }
      case 'delete-goal': {
        if (!goal) return;
        const ok = await ctx.confirm({
          title: 'Delete this goal?',
          body: `"${goal.title}" and its ${(goal.milestones || []).length} ${plural((goal.milestones || []).length, 'milestone')} will be removed.`,
          confirmLabel: 'Delete goal',
        });
        if (ok) {
          const result = ctx.dispatch({ type: 'goal.delete', id });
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

function askMilestone(ctx, goal) {
  if (!goal) return;
  openMilestoneForm(ctx, goal);
}
