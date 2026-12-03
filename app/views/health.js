// Implements: FR-HLTH-01, FR-HLTH-02, FR-HLTH-03, FR-HLTH-04, FR-HLTH-05,
// FR-HLTH-06, FR-HLTH-07, AC-HLTH-01, AC-HLTH-02, AC-HLTH-03, AC-HLTH-04,
// AC-HLTH-05, AC-HLTH-06, NFR-HLTH-01, NFR-HLTH-02, FR-HLTH-08, FR-HLTH-09,
// FR-HLTH-10, AC-HLTH-07, AC-HLTH-08, AC-HLTH-09, FR-TASKS-01, FR-TASKS-05
// Body and rest: sessions, sleep, food and weight, one week at a time.

import { html, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import {
  fmtDate,
  fmtMinutes,
  fmtNum,
  pct,
  plural,
  startOfWeek,
  todayISO,
  weekdayShort,
} from '../core/format.js';
import { activityMix, healthWeek, nutritionTotalsForDate } from '../core/selectors.js';
import { barChart, lineChart } from '../components/charts.js';
import { openForm } from '../components/dialog.js';
import {
  HEALTH_ICONS,
  HEALTH_LABELS,
  bar,
  button,
  cardHead,
  emptyState,
  iconButton,
  pageHead,
  pill,
  stat,
} from '../components/ui.js';
import { submit, tasksSection } from './shared.js';

const INTENSITY_LABEL = { easy: 'Easy', moderate: 'Moderate', hard: 'Hard' };
const QUALITY_LABEL = { good: 'Good', ok: 'OK', poor: 'Poor' };

export function render(state) {
  const today = todayISO();
  const week = healthWeek(state, startOfWeek(today));
  const mix = activityMix(state, week.start);
  const maxMix = mix.reduce((max, item) => Math.max(max, item.minutes), 0);
  const maxDay = week.days.reduce((max, day) => Math.max(max, day.minutes), 0);
  const dayChartData = week.days.map((day) => ({ label: weekdayShort(day.date), value: day.minutes }));
  const nutrition = nutritionTotalsForDate(state, today);
  const entries = [...week.entries].sort((a, b) => {
    const byDate = String(b.date).localeCompare(String(a.date));
    return byDate || String(b.id).localeCompare(String(a.id));
  });
  const allEntries = [...(state.health || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const recent = entries.length ? entries : allEntries.slice(0, 7);

  const weightHint = week.latestWeight
    ? week.weightDelta === null
      ? 'first weigh-in'
      : `${week.weightDelta > 0 ? '+' : ''}${fmtNum(week.weightDelta)}${week.latestWeight.unit} since last`
    : 'none logged';

  return html`
    ${pageHead({
      eyebrow: 'Health',
      title: 'Body & rest',
      sub: 'Sessions, sleep and food. Quality, not a calorie ledger — and no judgement attached.',
      actionsHtml:
        button('Log session', 'data-act="log-health" data-value="workout"', { variant: 'primary', iconName: 'dumbbell' }) +
        button('Log meal', 'data-act="log-health" data-value="meal"', { variant: 'quiet', iconName: 'apple' }) +
        button('Log sleep', 'data-act="log-health" data-value="sleep"', { variant: 'ghost', iconName: 'moon' }),
    })}

    ${tasksSection('health', state)}

    <section class="card">
      ${cardHead('Nutrition today', {
        sub: 'Daily totals from logged food (FR-HLTH-10)',
      })}
      <div class="card-body stack">
        ${[
          ['Calories', 'calories', 'kcal'],
          ['Protein', 'protein', 'g'],
          ['Carbs', 'carbs', 'g'],
          ['Fat', 'fat', 'g'],
          ['Fiber', 'fiber', 'g'],
          ['Iron', 'iron', 'mg'],
          ['Calcium', 'calcium', 'mg'],
          ['Vitamin D', 'vitaminD', 'ug'],
          ['Sodium', 'sodium', 'mg'],
          ['Potassium', 'potassium', 'mg'],
        ].map(([label, key, unit]) => html`<div class="row">
          <div class="row-main">
            <div class="row-title">${label}</div>
          </div>
          <div class="row-side">${nutrition[key]} ${unit}</div>
        </div>`)}
      </div>
    </section>

    <div class="stats">
      ${stat({
        label: 'Sessions this week',
        value: `${week.sessionCount} of ${week.sessionTarget}`,
        hint: week.sessionCount >= week.sessionTarget ? 'target met' : `${week.sessionTarget - week.sessionCount} to go`,
        barValue: week.sessionCount,
        barMax: Math.max(week.sessionTarget, week.sessionCount),
        tone: week.sessionCount >= week.sessionTarget ? 'teal' : 'amber',
      })}
      ${stat({
        label: 'Training time',
        value: fmtMinutes(week.sessionMinutes),
        hint: 'workouts and sport',
      })}
      ${stat({
        label: 'Sleep average',
        value: week.sleepAverage ? `${week.sleepAverage.toFixed(1)} h` : '—',
        hint: week.sleepNights ? `across ${week.sleepNights} ${plural(week.sleepNights, 'night')}` : 'nothing logged',
        tone: 'indigo',
      })}
      ${stat({
        label: 'Latest weight',
        value: week.latestWeight ? `${fmtNum(week.latestWeight.value)}${week.latestWeight.unit}` : '—',
        hint: weightHint,
        tone: 'rose',
      })}
    </div>

    <section class="card">
      ${cardHead('This week', {
        sub: `${fmtDate(week.start, { weekday: false })} – ${fmtDate(week.end, { weekday: false })} · active on ${week.activeDays} of 7 days`,
      })}
      <div class="card-body">
        <div class="health-strip">
          ${week.days.map((day) => {
            const sessionMinutes = day.entries
              .filter((entry) => entry.kind === 'workout' || entry.kind === 'sport')
              .reduce((sum, entry) => sum + (Number(entry.minutes) || 0), 0);
            return html`<div class="health-day ${day.date === today ? 'is-today' : ''}">
              <div class="health-day-head">
                <span>${weekdayShort(day.date)}</span>
                <span class="health-day-date">${day.date.slice(8)}</span>
              </div>
              <div class="health-day-min">${day.entries.length ? `${day.entries.length} ${plural(day.entries.length, 'entry', 'entries')}` : '—'}</div>
              <div class="health-day-bars">
                ${day.entries.length
                  ? (() => {
                      const height = Math.round((Math.max(day.minutes, 20) / Math.max(maxDay, 20)) * 100);
                      const training = Math.round((sessionMinutes / Math.max(day.minutes, 1)) * 100);
                      return html`<span class="health-day-bar" style="height:${Math.max(6, height)}%;--train:${training}%"></span>`;
                    })()
                  : html`<span class="health-day-bar" style="height:3%"></span>`}
              </div>
            </div>`;
          })}
        </div>
        <p class="panel-note" style="margin-top:12px">
          Bars grow with total logged minutes on the day; sleep and meals count as activity because they are logged.
          Rest days are not penalised.
        </p>
      </div>
    </section>

    <section class="card">
      ${cardHead('Activity by day', { sub: 'Total logged minutes per day' })}
      <div class="card-body">
        ${raw(barChart({ data: dayChartData, label: 'Minutes per day', color: 'var(--accent)' }))}
      </div>
    </section>

    <div class="split">
      <div>
        <section class="card">
          ${cardHead('What moved', {
            sub: mix.length ? 'Minutes per activity this week' : 'No workouts or sport this week',
          })}
          <div class="card-body">
            ${mix.length
              ? html`<div class="stack">
                  ${mix.map(
                    (item) => html`<div class="mix-row">
                      <span class="mix-label">${item.title}</span>
                      <span class="mix-value">${fmtMinutes(item.minutes)}</span>
                      ${bar(item.minutes, Math.max(maxMix, 1), 'teal', { small: true })}
                    </div>`,
                  )}
                </div>`
              : emptyState({
                  icon: 'dumbbell',
                  title: 'Nothing trained yet',
                  body: 'One 20-minute walk is a logged session. The bar only needs a start.',
                  actionHtml: '<button class="btn btn-sm btn-quiet" data-act="log-health" data-value="workout">Log a session</button>',
                })}
          </div>
        </section>

        <section class="card">
          ${cardHead(entries.length ? 'This week, entry by entry' : 'Recent entries', {
            sub: entries.length ? 'Newest first' : 'Outside this week',
          })}
          ${recent.length
            ? html`<div class="card-body flush">
                <div class="rows">
                  ${recent.map((entry) => healthRow(entry, today))}
                </div>
              </div>`
            : emptyState({
                icon: 'health',
                title: 'Nothing logged yet',
                body: 'A workout, a meal, a night of sleep. Start with the thing you already did today.',
                actionHtml: '<button class="btn btn-sm btn-primary" data-act="log-health" data-value="workout">Log an entry</button>',
              })}
        </section>
      </div>

      <div>
        <section class="card">
          ${cardHead('How it adds up', { sub: 'Computed from your entries' })}
          <div class="card-body">
            <div class="spread" style="margin-bottom:10px">
              <span class="micro">Sessions</span>
              <span class="mono">${week.sessionCount} / ${week.sessionTarget}</span>
            </div>
            ${bar(week.sessionCount, Math.max(week.sessionTarget, 1), week.sessionCount >= week.sessionTarget ? 'teal' : 'amber')}
            <table class="metric-table" style="margin-top:12px">
              <tr><td>Training</td><td>${fmtMinutes(week.sessionMinutes)}</td></tr>
              <tr><td>Sleep average</td><td>${week.sleepAverage ? `${week.sleepAverage.toFixed(1)} h` : '—'}</td></tr>
              <tr><td>Nights logged</td><td>${week.sleepNights} of 7</td></tr>
              <tr><td>Active days</td><td>${week.activeDays} of 7</td></tr>
              <tr><td>Meals logged</td><td>${week.entries.filter((entry) => entry.kind === 'meal').length}</td></tr>
            </table>
            <p class="panel-note" style="margin-top:10px">
              Sleep averages ignore nights with no entry. Meals record quality only.
            </p>
          </div>
        </section>

        <section class="card">
          ${cardHead('Log something', { sub: 'One tap, then fill in what you know' })}
          <div class="card-body stack">
            <div class="inline">
              ${button('Workout', 'data-act="log-health" data-value="workout"', { variant: 'quiet', iconName: 'dumbbell', size: 'sm' })}
              ${button('Sport', 'data-act="log-health" data-value="sport"', { variant: 'quiet', iconName: 'play', size: 'sm' })}
            </div>
            <div class="inline">
              ${button('Meal', 'data-act="log-health" data-value="meal"', { variant: 'quiet', iconName: 'apple', size: 'sm' })}
              ${button('Sleep', 'data-act="log-health" data-value="sleep"', { variant: 'quiet', iconName: 'moon', size: 'sm' })}
              ${button('Weigh-in', 'data-act="log-health" data-value="weigh-in"', { variant: 'quiet', iconName: 'scale', size: 'sm' })}
            </div>
            <p class="panel-note">
              Or just tell the assistant: <button class="link-btn" data-act="open-assistant">“gym 45 min hard”</button>.
            </p>
          </div>
        </section>
      </div>
    </div>
  `;
}

function healthRow(entry, today) {
  const detail = [];
  if (entry.kind === 'workout' || entry.kind === 'sport') {
    if (entry.minutes) detail.push(fmtMinutes(entry.minutes));
    if (INTENSITY_LABEL[entry.intensity]) detail.push(INTENSITY_LABEL[entry.intensity].toLowerCase());
  } else if (entry.kind === 'meal') {
    if (entry.quality) detail.push(QUALITY_LABEL[entry.quality]);
  } else if (entry.value) {
    detail.push(`${fmtNum(entry.value)}${entry.unit || ''}`);
  }
  if (entry.quality && entry.kind !== 'meal') detail.push(QUALITY_LABEL[entry.quality]);
  if (entry.note) detail.push(entry.note);

  return html`<div class="row">
    <span class="row-lead">${raw(icon(HEALTH_ICONS[entry.kind] || 'health', { size: 16 }))}</span>
    <div class="row-main">
      <div class="row-title">${entry.title}</div>
      <div class="row-meta">
        ${pill(HEALTH_LABELS[entry.kind] || entry.kind, entry.kind === 'weigh-in' ? 'rose' : entry.kind === 'sleep' ? 'indigo' : 'teal')}
        <span>·</span>
        <span>${entry.date === today ? 'Today' : fmtDate(entry.date, { weekday: false })}</span>
        ${detail.length ? html`<span>·</span><span class="muted">${detail.join(' · ')}</span>` : ''}
      </div>
    </div>
    <div class="row-actions">
      ${iconButton('trash', `Delete ${entry.title}`, `data-act="delete-health" data-id="${entry.id}" class="is-danger"`)}
    </div>
  </div>`;
}

/* ---------------------------------------------------------------- dialogs */

export function openHealthForm(ctx, kind = 'workout') {
  const safeKind = HEALTH_LABELS[kind] ? kind : 'workout';
  const needsValue = safeKind === 'sleep' || safeKind === 'weigh-in';

  openForm({
    title: `Log ${HEALTH_LABELS[safeKind].toLowerCase()}`,
    description:
      safeKind === 'sleep'
        ? 'Hours slept, roughly. Quality is descriptive, never a grade.'
        : safeKind === 'weigh-in'
          ? 'One number, no judgement. The trend is what matters, not the day.'
          : safeKind === 'meal'
            ? 'What you ate and how it sat with you. No calorie maths happens here.'
            : 'Minutes and effort. Ten honest minutes beat a perfect guess.',
    submitLabel: 'Log entry',
    values: { kind: safeKind, date: todayISO(), unit: safeKind === 'sleep' ? 'h' : safeKind === 'weigh-in' ? 'kg' : '' },
    fields: [
      {
        name: 'kind',
        label: 'Type',
        type: 'select',
        options: Object.entries(HEALTH_LABELS).map(([value, label]) => ({ value, label })),
      },
      {
        name: 'title',
        label: 'What was it?',
        placeholder: safeKind === 'meal' ? 'Dal, rice and salad' : safeKind === 'sleep' ? 'Night sleep' : 'Gym — push day',
      },
      { name: 'date', label: 'Date', type: 'date', required: true, half: true },
      {
        name: 'minutes',
        label: 'Minutes',
        type: 'number',
        min: 0,
        max: 1440,
        step: 5,
        half: true,
        help: 'Workouts, sport and walks.',
      },
      {
        name: 'intensity',
        label: 'Intensity',
        type: 'select',
        half: true,
        options: [
          { value: '', label: 'Not set' },
          { value: 'easy', label: 'Easy' },
          { value: 'moderate', label: 'Moderate' },
          { value: 'hard', label: 'Hard' },
        ],
      },
      {
        name: 'quality',
        label: 'Quality',
        type: 'select',
        half: true,
        options: [
          { value: '', label: 'Not set' },
          { value: 'good', label: 'Good' },
          { value: 'ok', label: 'OK' },
          { value: 'poor', label: 'Poor' },
        ],
      },
      {
        name: 'value',
        label: safeKind === 'sleep' ? 'Hours slept' : safeKind === 'weigh-in' ? 'Weight' : 'Value',
        type: 'number',
        min: 0,
        step: 0.1,
        half: true,
        required: needsValue,
        help: needsValue
          ? safeKind === 'sleep'
            ? 'For example 7.5'
            : 'In kilograms unless you change the unit'
          : 'Only for sleep or weigh-ins.',
      },
      {
        name: 'unit',
        label: 'Unit',
        placeholder: 'h or kg',
        half: true,
        help: 'Hours for sleep, kg for weight.',
      },
      {
        name: 'note',
        label: 'Note',
        type: 'textarea',
        rows: 3,
        placeholder: 'How it felt, what you did, what you would change',
      },
    ],
    onSubmit: (values) =>
      submit(ctx, {
        type: 'health.log',
        kind: values.kind,
        title: values.title,
        date: values.date,
        minutes: values.minutes,
        intensity: values.intensity,
        quality: values.quality,
        value: values.value,
        unit: values.unit,
        note: values.note,
      }),
  });
}

/* ------------------------------------------------------------------ mount */

export function mount(root, state, ctx) {
  root.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-act]');
    if (!target) return;

    const act = target.dataset.act;
    if (act === 'log-health') return openHealthForm(ctx, target.dataset.value || 'workout');
    if (act === 'open-assistant') return ctx.openAssistant();

    if (act === 'delete-health') {
      const entry = (state.health || []).find((item) => item.id === target.dataset.id);
      if (!entry) return;
      const ok = await ctx.confirm({
        title: 'Delete this entry?',
        body: `${entry.title} on ${fmtDate(entry.date, { weekday: false })} will be removed. Weekly totals change immediately.`,
        confirmLabel: 'Delete entry',
      });
      if (ok) {
        const result = ctx.dispatch({ type: 'health.delete', id: entry.id });
        if (result.ok) ctx.toast(result.summary);
        else ctx.toast(result.error, 'error');
      }
    }
  });
}

export { pct };
