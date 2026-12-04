// Implements: FR-FOUND-02, FR-FOUND-11, FR-ASST-09, FR-ASST-10, NFR-ASST-02,
// FR-FOUND-03, AC-FOUND-02, AC-FOUND-03, FR-WORK-06, FR-WORK-09, FR-WORK-10,
// FR-WORK-13, AC-WORK-11, NFR-WORK-03
// Setup: who you are, what a good week looks like, and the data you own.

import { html, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { fmtDate, fmtMinutes, plural, startOfWeek, todayISO } from '../core/format.js';
import { bridgeStatus } from '../assistant/llm.js';
import { openForm } from '../components/dialog.js';
import {
  button,
  cardHead,
  pageHead,
  pill,
} from '../components/ui.js';
import { submit } from './shared.js';

// FR-WORK-09: the dashboard modules a student may show or hide.
const WIDGET_LABELS = [
  ['dueSoon', 'Due soon'],
  ['classes', "Today's classes"],
  ['tasks', 'Tasks'],
  ['goals', 'Goals in focus'],
  ['reading', 'Now reading'],
  ['health', 'Health this week'],
  ['trackers', 'Custom trackers'],
  ['nudges', 'Advice and nudges'],
];

export function render(state, ctx) {
  const status = ctx.ui.bridgeStatus;
  const counts = {
    classes: (state.courses || []).length,
    coursework: (state.assignments || []).length,
    projects: (state.projects || []).length,
    goals: (state.goals || []).length,
    books: (state.books || []).length,
    health: (state.health || []).length,
    logs: (state.logs || []).length,
  };
  const sizeKb = Math.max(1, Math.round(JSON.stringify(state).length / 1024));
  const targets = state.settings?.weekTargets || { studyMinutes: 600, sessions: 3 };

  return html`
    ${pageHead({
      eyebrow: 'Settings',
      title: 'Your setup',
      sub: 'Everything here lives on this device. Change it whenever; nothing is graded.',
      actionsHtml: button('Quick add', 'data-act="quick-add"', { variant: 'ghost', iconName: 'plus' }),
    })}

    <div class="grid grid-2">
      <section class="card">
        ${cardHead('Appearance', {
          sub: 'Theme, accent and density — saved with your data',
        })}
        <div class="card-body">
          <div class="setting-row">
            <div class="setting-main">
              <div class="setting-title">Theme</div>
              <div class="setting-desc">Dark by default. Light and system-follow are available.</div>
            </div>
            <div class="setting-actions">
              <select data-act="set-theme" class="btn btn-sm btn-quiet">
                <option value="dark" ${state.settings?.theme === 'dark' ? 'selected' : ''}>Dark</option>
                <option value="light" ${state.settings?.theme === 'light' ? 'selected' : ''}>Light</option>
                <option value="system" ${state.settings?.theme === 'system' ? 'selected' : ''}>System</option>
              </select>
            </div>
          </div>
          <div class="setting-row">
            <div class="setting-main">
              <div class="setting-title">Accent colour</div>
              <div class="setting-desc">Used for bars, buttons and highlights.</div>
            </div>
            <div class="setting-actions">
              <select data-act="set-accent" class="btn btn-sm btn-quiet">
                <option value="teal" ${state.settings?.accent === 'teal' ? 'selected' : ''}>teal</option>
                <option value="indigo" ${state.settings?.accent === 'indigo' ? 'selected' : ''}>indigo</option>
                <option value="amber" ${state.settings?.accent === 'amber' ? 'selected' : ''}>amber</option>
                <option value="rose" ${state.settings?.accent === 'rose' ? 'selected' : ''}>rose</option>
                <option value="sky" ${state.settings?.accent === 'sky' ? 'selected' : ''}>sky</option>
                <option value="violet" ${state.settings?.accent === 'violet' ? 'selected' : ''}>violet</option>
              </select>
            </div>
          </div>
          <div class="setting-row">
            <div class="setting-main">
              <div class="setting-title">Density</div>
              <div class="setting-desc">How much breathing room between blocks.</div>
            </div>
            <div class="setting-actions">
              <select data-act="set-density" class="btn btn-sm btn-quiet">
                <option value="compact" ${state.settings?.density === 'compact' ? 'selected' : ''}>Compact</option>
                <option value="comfortable" ${state.settings?.density === 'comfortable' ? 'selected' : ''}>Comfortable</option>
                <option value="spacious" ${state.settings?.density === 'spacious' ? 'selected' : ''}>Spacious</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      <section class="card">
        ${cardHead('Profile', {
          sub: 'Used for the greeting and the term line',
          actionsHtml: '<button class="link-btn" data-act="edit-profile">Edit</button>',
        })}
        <div class="card-body">
          <table class="metric-table">
            <tr><td>Name</td><td>${state.profile.name || 'Not set'}</td></tr>
            <tr><td>Term</td><td>${state.profile.term || 'Not set'}</td></tr>
            <tr><td>School</td><td>${state.profile.school || 'Not set'}</td></tr>
          </table>
        </div>
      </section>

      <section class="card">
        ${cardHead('What a good week looks like', {
          sub: 'Targets change the bars, never your worth',
          actionsHtml: '<button class="link-btn" data-act="edit-targets">Edit</button>',
        })}
        <div class="card-body">
          <table class="metric-table">
            <tr><td>Study per week</td><td>${fmtMinutes(targets.studyMinutes)}</td></tr>
            <tr><td>Sessions per week</td><td>${targets.sessions}</td></tr>
            <tr><td>This week starts</td><td>${fmtDate(startOfWeek(todayISO()), { weekday: false })}</td></tr>
          </table>
          <p class="panel-note" style="margin-top:10px">
            Weeks run Monday to Sunday. Rest days are not penalised.
          </p>
        </div>
      </section>

      <section class="card">
        ${cardHead('Assistant', {
          sub: 'The local engine always works; a model is optional',
          actionsHtml: `<button class="switch" data-act="toggle-ai" aria-pressed="${state.settings?.aiEnabled ? 'true' : 'false'}" aria-label="Use the model bridge"></button>`,
        })}
        <div class="card-body">
          <div class="setting-row">
            <div class="setting-main">
              <div class="setting-title">Model bridge</div>
              <div class="setting-desc" data-bridge>
                ${status === undefined
                  ? 'Checking whether this server exposes a bridge…'
                  : status.available
                    ? `Available${status.model ? ` · ${status.model}` : ''}. Sentences can be read by the model, then validated here.`
                    : 'Not configured on this server. The local engine answers every message.'}
              </div>
            </div>
            <div class="setting-actions">
              <button class="btn btn-sm btn-ghost" data-act="check-bridge">Check</button>
            </div>
          </div>
          <div class="setting-row">
            <div class="setting-main">
              <div class="setting-title">What leaves the device</div>
              <div class="setting-desc">
                Only when the bridge is on: your message and a compact digest of names, dates and counts.
                Notes, chat history and the full store stay here. No key is ever sent to the browser.
              </div>
            </div>
            <div class="setting-actions">${state.settings?.aiEnabled ? pill('Bridge enabled', 'teal', { dot: true }) : pill('Local only', 'muted')}</div>
          </div>
          <div class="setting-row">
            <div class="setting-main">
              <div class="setting-title">Badge</div>
              <div class="setting-desc">The assistant panel always says which layer answered — local engine or model.</div>
            </div>
          </div>
        </div>
      </section>

      <section class="card">
        ${cardHead('Workspace', {
          sub: 'Which modules show on Today, and the habits you track yourself',
          actionsHtml: '<button class="link-btn" data-act="rerun-setup">Re-run setup</button>',
        })}
        <div class="card-body">
          <div class="setting-title">Dashboard modules</div>
          <div class="widget-toggles">
            ${WIDGET_LABELS.map(([key, label]) => {
              const on = (state.settings?.widgets || {})[key] !== false;
              return html`<button
                type="button"
                class="widget-toggle"
                data-act="toggle-widget"
                data-key="${key}"
                aria-pressed="${on ? 'true' : 'false'}"
              >
                <span>${label}</span>
                <span class="switch" aria-hidden="true"></span>
              </button>`;
            })}
          </div>

          <div class="section-label" style="margin-top:18px">
            <span>Custom trackers</span>
            <span>${(state.customTrackers || []).length} configured</span>
          </div>
          ${(state.customTrackers || []).length
            ? html`<div class="tracker-list">
                ${(state.customTrackers || []).map(
                  (tracker) => html`<div class="tracker-row">
                    <div class="tracker-main">
                      <strong>${tracker.name}</strong>
                      <span class="muted">
                        ${tracker.type === 'boolean'
                          ? 'done / not done'
                          : `${tracker.unit} · target ${tracker.dailyTarget} a day`}
                      </span>
                    </div>
                    <div class="row-actions">
                      <button
                        type="button"
                        class="switch"
                        data-act="toggle-tracker"
                        data-id="${tracker.id}"
                        aria-pressed="${tracker.enabled !== false ? 'true' : 'false'}"
                        aria-label="Show ${tracker.name} on the dashboard"
                      ></button>
                      <button class="icon-btn" data-act="edit-tracker" data-id="${tracker.id}" aria-label="Edit ${tracker.name}">${raw(icon('edit', { size: 14 }))}</button>
                      <button class="icon-btn is-danger" data-act="delete-tracker" data-id="${tracker.id}" aria-label="Delete ${tracker.name}">${raw(icon('trash', { size: 14 }))}</button>
                    </div>
                  </div>`,
                )}
              </div>`
            : html`<p class="panel-note">No custom trackers yet. Add one for a habit the built-in modules do not cover — LeetCode problems, protein grams, pages written.</p>`}
          <div style="margin-top:10px">
            ${button('Add a tracker', 'data-act="add-tracker"', { variant: 'quiet', iconName: 'plus', size: 'sm' })}
          </div>
        </div>
      </section>

      <section class="card">
        ${cardHead('Your data', {
          sub: `${sizeKb} KB · ${fmtDate(state.meta?.updatedAt ? String(state.meta.updatedAt).slice(0, 10) : todayISO(), { weekday: false })} last changed`,
        })}
        <div class="card-body">
          <div class="stack">
            ${button('Export a JSON backup', 'data-act="export-data"', { variant: 'quiet', iconName: 'download', size: 'sm' })}
            ${button('Import a backup', 'data-act="import-data"', { variant: 'quiet', iconName: 'upload', size: 'sm' })}
            ${button('Clear everything', 'data-act="reset-data"', { variant: 'ghost', iconName: 'trash', size: 'sm' })}
            ${button('Reload the sample semester', 'data-act="sample-data"', { variant: 'ghost', iconName: 'spark', size: 'sm' })}
          </div>
          <table class="metric-table" style="margin-top:12px">
            <tr><td>Classes</td><td>${counts.classes}</td></tr>
            <tr><td>Coursework</td><td>${counts.coursework}</td></tr>
            <tr><td>Projects and goals</td><td>${counts.projects} / ${counts.goals}</td></tr>
            <tr><td>Books</td><td>${counts.books}</td></tr>
            <tr><td>Health entries</td><td>${counts.health}</td></tr>
            <tr><td>Activity logs</td><td>${counts.logs}</td></tr>
          </table>
          <p class="panel-note" style="margin-top:10px">
            Clearing browser storage clears Compass too. Export before changing browsers.
          </p>
        </div>
      </section>
    </div>

    <section class="card">
      ${cardHead('Keyboard and behaviour', { sub: 'Small things that make it quicker' })}
      <div class="card-body">
        <div class="grid grid-2">
          <div class="stack">
            <div class="setting-row">
              <div class="setting-main">
                <div class="setting-title">Quick add <span class="kbd">a</span></div>
                <div class="setting-desc">Capture a title from any view without leaving the page.</div>
              </div>
            </div>
            <div class="setting-row">
              <div class="setting-main">
                <div class="setting-title">Ask the assistant</div>
                <div class="setting-desc">Header button, the floating button on mobile, or the button on Today.</div>
              </div>
            </div>
            <div class="setting-row">
              <div class="setting-main">
                <div class="setting-title">Escape</div>
                <div class="setting-desc">Closes dialogs and the assistant panel. Focus returns where it was.</div>
              </div>
            </div>
          </div>
          <div class="stack">
            <p class="panel-note">
              Compass is a local-first tracker: no account, no sync, no analytics. ${counts.logs}
              ${plural(counts.logs, 'entry', 'entries')} recorded so far across
              ${counts.classes} ${plural(counts.classes, 'class', 'classes')}.
            </p>
            <p class="panel-note">
              Dates use your browser's local clock. Weeks start Monday. All figures on every screen are
              derived from the entries above — nothing is estimated.
            </p>
          </div>
        </div>
      </div>
    </section>
  `;
}

/* ---------------------------------------------------------------- dialogs */

function openProfileForm(ctx) {
  const state = ctx.state;
  openForm({
    title: 'Edit profile',
    description: 'Only used for the greeting and context lines.',
    submitLabel: 'Save profile',
    values: state.profile,
    fields: [
      { name: 'name', label: 'Name', placeholder: 'Arjun', half: true },
      { name: 'term', label: 'Term', placeholder: 'Semester 5', half: true },
      { name: 'school', label: 'School or college', placeholder: 'SRM Institute…' },
    ],
    onSubmit: (values) =>
      submit(ctx, {
        type: 'profile.update',
        name: values.name,
        term: values.term,
        school: values.school,
      }),
  });
}

function openTargetsForm(ctx) {
  const targets = ctx.state.settings?.weekTargets || { studyMinutes: 600, sessions: 3 };
  openForm({
    title: 'Weekly targets',
    description: 'Targets only shape the bars. Missing them is information, not failure.',
    submitLabel: 'Save targets',
    values: targets,
    fields: [
      { name: 'studyMinutes', label: 'Study minutes per week', type: 'number', min: 0, max: 10080, step: 15, half: true },
      { name: 'sessions', label: 'Training sessions per week', type: 'number', min: 0, max: 50, step: 1, half: true },
    ],
    onSubmit: (values) =>
      submit(ctx, {
        type: 'settings.update',
        weekTargets: { studyMinutes: values.studyMinutes, sessions: values.sessions },
      }),
  });
}

function openTrackerForm(ctx, tracker = null) {
  // FR-WORK-10: create, rename, retarget and toggle all live here.
  openForm({
    title: tracker ? `Edit ${tracker.name}` : 'Add a tracker',
    description: 'A tracker is a number you log, or a simple done / not done.',
    submitLabel: tracker ? 'Save tracker' : 'Add tracker',
    values: tracker || { type: 'number', unit: '', dailyTarget: 1 },
    fields: [
      { name: 'name', label: 'Name', placeholder: 'LeetCode problems', required: true, half: true },
      { name: 'unit', label: 'Unit', placeholder: 'problems, g, pages', half: true },
      {
        name: 'type',
        label: 'Type',
        type: 'select',
        half: true,
        options: [
          { value: 'number', label: 'Number' },
          { value: 'boolean', label: 'Done / not done' },
        ],
      },
      { name: 'dailyTarget', label: 'Daily target', type: 'number', min: 0, max: 100000, step: 0.1, half: true },
    ],
    onSubmit: (values) => {
      const action = {
        type: tracker ? 'tracker.update' : 'tracker.create',
        name: values.name,
        unit: values.unit,
        type: values.type,
        dailyTarget: values.dailyTarget,
      };
      if (tracker) action.id = tracker.id;
      return submit(ctx, action);
    },
  });
}

/* ------------------------------------------------------------------ mount */

export function mount(root, state, ctx) {
  const bridgeLine = root.querySelector('[data-bridge]');

  bridgeStatus().then((status) => {
    ctx.ui.bridgeStatus = status;
    if (!bridgeLine) return;
    bridgeLine.textContent = status.available
      ? `Available${status.model ? ` · ${status.model}` : ''}. Sentences can be read by the model, then validated here.`
      : 'Not configured on this server. The local engine answers every message.';
  });

  root.addEventListener('change', (event) => {
    const select = event.target.closest('[data-act]');
    if (!select) return;
    const act = select.dataset.act;
    if (act === 'set-theme') {
      const r = ctx.dispatch({ type: 'settings.update', theme: select.value });
      if (r.ok) ctx.toast('Theme updated');
    }
    if (act === 'set-accent') {
      const r = ctx.dispatch({ type: 'settings.update', accent: select.value });
      if (r.ok) ctx.toast('Accent updated');
    }
    if (act === 'set-density') {
      const r = ctx.dispatch({ type: 'settings.update', density: select.value });
      if (r.ok) ctx.toast('Density updated');
    }
  });

  root.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-act]');
    if (!target) return;
    const act = target.dataset.act;

    switch (act) {
      case 'edit-profile':
        return openProfileForm(ctx);
      case 'edit-targets':
        return openTargetsForm(ctx);
      case 'toggle-ai': {
        const next = !state.settings?.aiEnabled;
        const result = ctx.dispatch({ type: 'settings.update', aiEnabled: next });
        if (result.ok) ctx.toast(next ? 'Model bridge enabled' : 'Local engine only');
        return;
      }
      case 'check-bridge': {
        ctx.ui.bridgeStatus = undefined;
        const status = await bridgeStatus({ force: true });
        ctx.ui.bridgeStatus = status;
        if (bridgeLine) {
          bridgeLine.textContent = status.available
            ? `Available${status.model ? ` · ${status.model}` : ''}. Sentences can be read by the model, then validated here.`
            : 'Not configured on this server. The local engine answers every message.';
        }
        ctx.toast(status.available ? 'Bridge is reachable' : 'No bridge on this server', status.available ? 'ok' : 'error');
        return;
      }
      case 'toggle-widget': {
        const key = target.dataset.key;
        const widgets = { ...(ctx.state.settings?.widgets || {}) };
        widgets[key] = widgets[key] === false;
        const result = ctx.dispatch({ type: 'settings.update', widgets });
        if (result.ok) ctx.toast(widgets[key] ? 'Module shown on Today' : 'Module hidden from Today');
        return;
      }
      case 'toggle-tracker': {
        const tracker = (ctx.state.customTrackers || []).find((item) => item.id === target.dataset.id);
        if (!tracker) return;
        const result = ctx.dispatch({ type: 'tracker.update', id: tracker.id, enabled: tracker.enabled === false });
        if (result.ok) ctx.toast(result.summary);
        return;
      }
      case 'add-tracker':
        return openTrackerForm(ctx);
      case 'edit-tracker': {
        const tracker = (ctx.state.customTrackers || []).find((item) => item.id === target.dataset.id);
        if (tracker) openTrackerForm(ctx, tracker);
        return;
      }
      case 'delete-tracker': {
        const tracker = (ctx.state.customTrackers || []).find((item) => item.id === target.dataset.id);
        if (!tracker) return;
        const ok = await ctx.confirm({
          title: `Delete ${tracker.name}?`,
          body: 'Its logged entries are removed too. This cannot be undone.',
          confirmLabel: 'Delete tracker',
        });
        if (ok) {
          const result = ctx.dispatch({ type: 'tracker.delete', id: tracker.id });
          if (result.ok) ctx.toast(result.summary);
          else ctx.toast(result.error, 'error');
        }
        return;
      }
      case 'rerun-setup': {
        const ok = await ctx.confirm({
          title: 'Re-run setup?',
          body: 'The wizard opens again for your profile, grading scale, classes and trackers. Nothing already stored is deleted.',
          confirmLabel: 'Open setup',
        });
        if (!ok) return;
        ctx.dispatch({ type: 'workspace.rerunSetup' });
        ctx.openOnboarding();
        return;
      }
      case 'export-data':
        ctx.exportData();
        ctx.toast('Backup downloaded');
        return;
      case 'import-data':
        return ctx.importData();
      case 'reset-data': {
        const ok = await ctx.confirm({
          title: 'Clear all data?',
          body: 'Every class, assignment, goal, project, book and health entry will be removed. Export a backup first if there is any doubt.',
          confirmLabel: 'Clear everything',
        });
        if (ok) ctx.resetData(false);
        return;
      }
      case 'sample-data': {
        const ok = await ctx.confirm({
          title: 'Load the sample semester?',
          body: 'This replaces everything currently stored with the example data. Export a backup first if you want to keep it.',
          confirmLabel: 'Load sample',
          tone: 'danger',
        });
        if (ok) ctx.resetData(true);
        return;
      }
      case 'quick-add':
        return ctx.openQuickAdd();
      default:
        return;
    }
  });
}
