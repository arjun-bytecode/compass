// Implements: FR-WORK-01, FR-WORK-02, FR-WORK-03, FR-WORK-04, FR-WORK-05, FR-WORK-06,
// NFR-WORK-01, NFR-WORK-03, AC-WORK-01, AC-WORK-02, AC-WORK-03
// The first-run wizard. It edits a local draft only; nothing is written until the
// student finishes, and then a single validated `workspace.setup` action stores it.

import { html, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { resolveGradingScale, GRADING_PRESETS } from '../core/selectors.js';

const MODULES = [
  { key: 'dueSoon', label: 'Due soon', hint: 'Coursework in the next seven days' },
  { key: 'classes', label: "Today's classes", hint: 'Your timetable for today' },
  { key: 'tasks', label: 'Tasks', hint: 'Scheduled and deadline tasks' },
  { key: 'goals', label: 'Goals in focus', hint: 'The nearest active goals' },
  { key: 'reading', label: 'Now reading', hint: 'The book you are in' },
  { key: 'health', label: 'Health this week', hint: 'Sessions, sleep and weight' },
  { key: 'trackers', label: 'Custom trackers', hint: 'The habits you add below' },
  { key: 'nudges', label: 'Advice and nudges', hint: 'Computed suggestions from your week' },
];

const COLORS = ['teal', 'indigo', 'amber', 'rose', 'sky', 'violet', 'olive'];
let active = null;

export function needsOnboarding(state) {
  return !state?.meta?.onboarded;
}

/** Open the wizard only when the workspace has never been set up (FR-WORK-01). */
export function maybeShowOnboarding(state, ctx) {
  if (!needsOnboarding(state)) return null;
  return openOnboarding(ctx);
}

function cloneScale(scale) {
  return {
    preset: scale.preset,
    entries: (scale.entries || []).map((row) => ({ ...row })),
  };
}

function draftFrom(state) {
  const settings = state.settings || {};
  return {
    profile: {
      name: state.profile?.name || '',
      school: state.profile?.school || '',
      term: state.profile?.term || '',
    },
    dailyTargets: { ...(settings.dailyTargets || { sleepHours: 8, studyHours: 3 }) },
    scale: cloneScale(resolveGradingScale(state)),
    courses: [{ code: '', title: '', credits: 3, color: 'teal' }],
    widgets: { ...(settings.widgets || {}) },
    customRows: [],
  };
}

function stepTemplate(step, draft) {
  if (step === 1) {
    return html`
      <div class="onb-grid">
        <label class="field">
          <span class="field-label">Your name</span>
          <input class="text-input" name="name" value="${draft.profile.name}" placeholder="Arjun" autofocus required />
        </label>
        <label class="field">
          <span class="field-label">School or college <span class="muted">(optional)</span></span>
          <input class="text-input" name="school" value="${draft.profile.school}" placeholder="SRM Institute…" />
        </label>
        <label class="field field-wide">
          <span class="field-label">Current term</span>
          <input class="text-input" name="term" value="${draft.profile.term}" placeholder="Fall 2026" />
        </label>
        <label class="field">
          <span class="field-label">Sleep target (hours a night)</span>
          <input class="text-input" type="number" name="sleepHours" min="0" max="24" step="0.5" value="${draft.dailyTargets.sleepHours}" />
        </label>
        <label class="field">
          <span class="field-label">Study target (hours a day)</span>
          <input class="text-input" type="number" name="studyHours" min="0" max="24" step="0.5" value="${draft.dailyTargets.studyHours}" />
        </label>
      </div>
      <div class="onb-demo">
        <div>
          <strong>Just looking?</strong>
          <span class="muted">Load a filled semester and explore every screen.</span>
        </div>
        <button type="button" class="btn btn-quiet btn-sm" data-onb="demo">${raw(icon('spark', { size: 15 }))}<span>Load demo workspace</span></button>
      </div>`;
  }

  if (step === 2) {
    const presetOptions = Object.values(GRADING_PRESETS)
      .map((preset) => html`<option value="${preset.id}" ${preset.id === draft.scale.preset ? 'selected' : ''}>${preset.label}</option>`)
      .join('');
    return html`
      <div class="onb-grid">
        <label class="field field-wide">
          <span class="field-label">Grading scale</span>
          <select class="text-input" name="preset">
            ${raw(presetOptions)}
          </select>
        </label>
      </div>
      <p class="help">
        Cutoffs are the minimum percentage for each grade. Points feed the GPA: on the
        percentage scale the average is shown as a percentage instead.
      </p>
      <div class="onb-scale" role="table" aria-label="Grade cutoffs">
        <div class="onb-scale-head" role="row">
          <span>Minimum %</span><span>Letter</span><span>Points</span>
        </div>
        ${draft.scale.entries.map(
          (row, index) => html`<div class="onb-scale-row" role="row" data-scale-row="${index}">
            <input class="text-input" type="number" min="0" max="100" step="0.5" data-scale="min" value="${row.min}" aria-label="Minimum percent for ${row.letter}" />
            <input class="text-input" type="text" maxlength="3" data-scale="letter" value="${row.letter}" aria-label="Letter grade" />
            <input class="text-input" type="number" min="0" max="100" step="0.1" data-scale="points" value="${row.points}" aria-label="Grade points for ${row.letter}" />
          </div>`,
        )}
      </div>`;
  }

  if (step === 3) {
    return html`
      <p class="help">Add the classes you are taking now. You can skip this and add them later on the Classes page.</p>
      <div class="onb-courses">
        ${draft.courses.map(
          (course, index) => html`<div class="onb-course-row" data-course-row="${index}">
            <input class="text-input" data-course="code" value="${course.code}" placeholder="CS201" aria-label="Course code" />
            <input class="text-input" data-course="title" value="${course.title}" placeholder="Data Structures" aria-label="Course title" />
            <input class="text-input onb-credits" type="number" min="0" max="30" data-course="credits" value="${course.credits}" aria-label="Credits" />
            <select class="text-input onb-colour" data-course="color" aria-label="Colour">
              ${raw(COLORS.map((color) => `<option value="${color}" ${color === course.color ? 'selected' : ''}>${color}</option>`).join(''))}
            </select>
            <button type="button" class="icon-btn" data-onb="remove-course" data-index="${index}" aria-label="Remove this class">${raw(icon('trash', { size: 14 }))}</button>
          </div>`,
        )}
      </div>
      <button type="button" class="btn btn-quiet btn-sm" data-onb="add-course">${raw(icon('plus', { size: 15 }))}<span>Add another class</span></button>`;
  }

  return html`
    <p class="help">Pick the dashboard modules you want. You can change these any time in Settings.</p>
    <div class="onb-modules">
      ${MODULES.map(
        (module) => html`<label class="onb-module">
          <input type="checkbox" data-widget="${module.key}" ${draft.widgets[module.key] !== false ? 'checked' : ''} />
          <span>
            <strong>${module.label}</strong>
            <span class="muted">${module.hint}</span>
          </span>
        </label>`,
      )}
    </div>
    <div class="onb-trackers">
      <div class="onb-trackers-head">
        <strong>Custom trackers</strong>
        <span class="muted">Up to two now; more in Settings. Example: LeetCode problems, protein grams.</span>
      </div>
      ${draft.customRows.map(
        (row, index) => html`<div class="onb-tracker-row" data-tracker-row="${index}">
          <input class="text-input" data-tracker="name" value="${row.name}" placeholder="LeetCode problems" aria-label="Tracker name" />
          <input class="text-input onb-unit" data-tracker="unit" value="${row.unit}" placeholder="problems" aria-label="Unit" />
          <select class="text-input onb-type" data-tracker="type" aria-label="Tracker type">
            <option value="number" ${row.type !== 'boolean' ? 'selected' : ''}>number</option>
            <option value="boolean" ${row.type === 'boolean' ? 'selected' : ''}>done / not done</option>
          </select>
          <input class="text-input onb-credits" type="number" min="0" data-tracker="dailyTarget" value="${row.dailyTarget}" aria-label="Daily target" />
          <button type="button" class="icon-btn" data-onb="remove-tracker" data-index="${index}" aria-label="Remove this tracker">${raw(icon('trash', { size: 14 }))}</button>
        </div>`,
      )}
      ${draft.customRows.length < 2
        ? html`<button type="button" class="btn btn-quiet btn-sm" data-onb="add-tracker">${raw(icon('plus', { size: 15 }))}<span>Add a tracker</span></button>`
        : ''}
    </div>`;
}

function shell(step, draft) {
  const titles = [
    'Who are you this term?',
    'How are you graded?',
    'What are you taking?',
    'What do you want to track?',
  ];
  const subs = [
    'Four short steps, then the app is yours. Everything stays on this device.',
    'Compass turns your marks into the figure your college uses.',
    'Add a few classes now, or skip and add them later.',
    'Choose what appears on Today, and add a habit or two.',
  ];
  return html`
    <div class="onb-backdrop" data-onb-backdrop></div>
    <div class="onb-card" role="dialog" aria-modal="true" aria-labelledby="onb-title">
      <header class="onb-head">
        <div>
          <div class="onb-step">Step ${step} of 4</div>
          <h1 class="onb-title" id="onb-title">${titles[step - 1]}</h1>
          <p class="onb-sub">${subs[step - 1]}</p>
        </div>
        <button type="button" class="icon-btn" data-onb="close" aria-label="Close setup">${raw(icon('close', { size: 16 }))}</button>
      </header>
      <div class="onb-progress" aria-hidden="true">
        ${[1, 2, 3, 4].map((n) => html`<span class="onb-pip ${n <= step ? 'is-on' : ''}"></span>`)}
      </div>
      <div class="onb-body">${stepTemplate(step, draft)}</div>
      <footer class="onb-foot">
        <button type="button" class="btn btn-ghost btn-sm" data-onb="skip">Skip setup</button>
        <div class="onb-nav">
          ${step > 1 ? html`<button type="button" class="btn btn-quiet" data-onb="back">Back</button>` : ''}
          <button type="button" class="btn btn-primary" data-onb="${step === 4 ? 'finish' : 'next'}">
            ${step === 4 ? 'Finish setup' : 'Next'}
          </button>
        </div>
      </footer>
    </div>`;
}

function readStep(step, draft, root) {
  if (step === 1) {
    const field = (name) => root.querySelector(`[name="${name}"]`);
    draft.profile.name = String(field('name')?.value || '').trim();
    draft.profile.school = String(field('school')?.value || '').trim();
    draft.profile.term = String(field('term')?.value || '').trim();
    draft.dailyTargets.sleepHours = Number(field('sleepHours')?.value || 0);
    draft.dailyTargets.studyHours = Number(field('studyHours')?.value || 0);
    return;
  }
  if (step === 2) {
    const preset = root.querySelector('[name="preset"]')?.value;
    if (preset && GRADING_PRESETS[preset]) draft.scale.preset = preset;
    const rows = [...root.querySelectorAll('[data-scale-row]')];
    draft.scale.entries = rows.map((row) => ({
      min: Number(row.querySelector('[data-scale="min"]')?.value || 0),
      letter: String(row.querySelector('[data-scale="letter"]')?.value || '').trim().slice(0, 3) || '?',
      points: Number(row.querySelector('[data-scale="points"]')?.value || 0),
    }));
    return;
  }
  if (step === 3) {
    const rows = [...root.querySelectorAll('[data-course-row]')];
    draft.courses = rows.map((row) => ({
      code: String(row.querySelector('[data-course="code"]')?.value || '').trim(),
      title: String(row.querySelector('[data-course="title"]')?.value || '').trim(),
      credits: Number(row.querySelector('[data-course="credits"]')?.value || 3),
      color: row.querySelector('[data-course="color"]')?.value || 'teal',
    }));
    return;
  }
  for (const module of MODULES) {
    const node = root.querySelector(`[data-widget="${module.key}"]`);
    draft.widgets[module.key] = node ? Boolean(node.checked) : true;
  }
  const rows = [...root.querySelectorAll('[data-tracker-row]')];
  draft.customRows = rows.map((row) => ({
    name: String(row.querySelector('[data-tracker="name"]')?.value || '').trim(),
    unit: String(row.querySelector('[data-tracker="unit"]')?.value || '').trim(),
    type: row.querySelector('[data-tracker="type"]')?.value === 'boolean' ? 'boolean' : 'number',
    dailyTarget: Number(row.querySelector('[data-tracker="dailyTarget"]')?.value || 0),
  }));
}

function submitDraft(ctx, draft) {
  const result = ctx.dispatch({
    type: 'workspace.setup',
    profile: { ...draft.profile },
    dailyTargets: { ...draft.dailyTargets },
    gradingScale: {
      preset: draft.scale.preset,
      entries: draft.scale.entries.map((row) => ({ ...row })),
    },
    widgets: { ...draft.widgets },
    courses: draft.courses.filter((course) => course.code && course.title),
    trackers: draft.customRows.filter((row) => row.name),
  });
  if (!result.ok) {
    ctx.toast(result.error, 'error');
    return false;
  }
  ctx.toast(result.summary);
  return true;
}

export function openOnboarding(ctx) {
  if (active) return active;
  const state = ctx.state;
  const draft = draftFrom(state);
  let step = 1;

  const element = document.createElement('div');
  element.className = 'onboarding';
  element.id = 'onboarding';
  const paint = () => {
    element.innerHTML = shell(step, draft);
    const first = element.querySelector('.onb-body input, .onb-body select');
    if (first) setTimeout(() => first.focus(), 30);
  };

  const close = () => {
    element.remove();
    document.removeEventListener('keydown', onKey);
    active = null;
  };

  const onKey = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      // NFR-WORK-01: Escape closes without writing anything.
      close();
    }
  };

  element.addEventListener('click', (event) => {
    const target = event.target.closest('[data-onb]');
    if (!target) return;
    const action = target.dataset.onb;

    if (action === 'close' || action === 'skip') {
      readStep(step, draft, element);
      if (action === 'skip') submitDraft(ctx, draft);
      close();
      return;
    }
    if (action === 'demo') {
      const result = ctx.dispatch({ type: 'data.reset', seed: true });
      if (result.ok) ctx.toast('Demo workspace loaded');
      close();
      return;
    }
    if (action === 'back') {
      readStep(step, draft, element);
      step = Math.max(1, step - 1);
      paint();
      return;
    }
    if (action === 'next' || action === 'finish') {
      readStep(step, draft, element);
      if (step === 1 && !draft.profile.name) {
        ctx.toast('Add your name, or skip setup', 'error');
        return;
      }
      if (step < 4) {
        step += 1;
        paint();
        return;
      }
      if (submitDraft(ctx, draft)) close();
      return;
    }
    if (action === 'add-course') {
      readStep(step, draft, element);
      draft.courses.push({ code: '', title: '', credits: 3, color: COLORS[draft.courses.length % COLORS.length] });
      paint();
      return;
    }
    if (action === 'remove-course') {
      readStep(step, draft, element);
      draft.courses.splice(Number(target.dataset.index), 1);
      if (!draft.courses.length) draft.courses.push({ code: '', title: '', credits: 3, color: 'teal' });
      paint();
      return;
    }
    if (action === 'add-tracker') {
      readStep(step, draft, element);
      draft.customRows.push({ name: '', unit: '', type: 'number', dailyTarget: 1 });
      paint();
      return;
    }
    if (action === 'remove-tracker') {
      readStep(step, draft, element);
      draft.customRows.splice(Number(target.dataset.index), 1);
      paint();
    }
  });

  element.addEventListener('change', (event) => {
    const select = event.target;
    if (select.matches('[name="preset"]')) {
      readStep(step, draft, element);
      const preset = GRADING_PRESETS[select.value];
      if (preset) {
        draft.scale = { preset: preset.id, entries: preset.entries.map((row) => ({ ...row })) };
      }
      paint();
    }
  });

  document.addEventListener('keydown', onKey);
  document.body.appendChild(element);
  paint();
  active = element;
  return element;
}
