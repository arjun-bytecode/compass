// Implements: FR-REV-01, FR-REV-02, FR-REV-03, FR-REV-04, FR-REV-05, FR-REV-06,
// FR-REV-07, AC-REV-01, AC-REV-02, AC-REV-03, AC-REV-04, AC-REV-05, AC-REV-06,
// NFR-REV-01, NFR-REV-02
// The week you just had, in numbers and one honest paragraph.

import { html, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import {
  addDays,
  fmtDate,
  fmtMinutes,
  fmtRange,
  pct,
  plural,
  startOfWeek,
  todayISO,
} from '../core/format.js';
import {
  atRiskGoals,
  goalMilestoneCount,
  goalProgress,
  stalledProjects,
  weekStrip,
  weeklyStats,
} from '../core/selectors.js';
import { weeklyCopy, weeklyNarrative } from '../assistant/insights.js';
import { lineChart, barChart } from '../components/charts.js';
import {
  bar,
  button,
  cardHead,
  emptyState,
  pageHead,
  stat,
} from '../components/ui.js';

const DOMAIN_LABEL = {
  academics: 'Academics',
  projects: 'Projects',
  reading: 'Reading',
  health: 'Health',
};

const DOMAIN_TONE = { academics: 'indigo', projects: 'teal', reading: 'amber', health: 'rose' };

export function render(state, ctx) {
  const today = todayISO();
  const currentStart = startOfWeek(today);
  const chosen = ctx.ui.reviewWeek;
  const start = chosen ? startOfWeek(chosen) : currentStart;
  const end = addDays(start, 6);
  const stats = weeklyStats(state, start, today);
  const narrative = weeklyNarrative(state, start, today);
  const isThisWeek = start === currentStart;

  const weeks = Array.from({ length: 12 }, (_, index) => {
    const weekStart = addDays(currentStart, -7 * index);
    return {
      value: weekStart,
      label: index === 0 ? `This week · ${fmtRange(weekStart, addDays(weekStart, 6))}` : fmtRange(weekStart, addDays(weekStart, 6)),
    };
  });

  const courseRows = Object.entries(stats.byCourse)
    .map(([id, minutes]) => {
      const course = (state.courses || []).find((item) => item.id === id);
      return { label: course ? course.code : 'Unfiled', minutes, tone: course ? course.color : 'muted' };
    })
    .sort((a, b) => b.minutes - a.minutes);

  const mixRows = Object.entries(stats.byDomain)
    .map(([key, minutes]) => ({ key, label: DOMAIN_LABEL[key] || key, minutes }))
    .filter((row) => row.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);

  const risks = atRiskGoals(state, end).map((goal) => ({
    title: goal.title,
    meta: `${goalProgress(goal)}% with ${Math.max(0, Math.round((new Date(`${goal.targetDate}T12:00:00`) - new Date(`${end}T12:00:00`)) / 86400000))} days left`,
    tone: 'amber',
    href: '#/goals',
  }));
  const stalled = stalledProjects(state, end).map((project) => ({
    title: project.title,
    meta: project.lastTouchedAt ? `Last touched ${fmtDate(project.lastTouchedAt).toLowerCase()}` : 'Never started',
    tone: 'rose',
    href: '#/projects',
  }));
  const attention = [...risks, ...stalled];

  const strip = weekStrip(state, start);
  const maxDay = strip.reduce((max, day) => Math.max(max, day.minutes), 0);

  const trendData = Array.from({ length: 12 }, (_, index) => {
    const ws = addDays(currentStart, -7 * (11 - index));
    const s = weeklyStats(state, ws, today);
    return { label: ws.slice(5), value: s.studyMinutes };
  });
  const domainData = Object.entries(stats.byDomain)
    .map(([key, minutes]) => ({ label: (DOMAIN_LABEL[key] || key).slice(0, 6), value: minutes, color: `var(--${DOMAIN_TONE[key] === 'teal' ? 'accent' : DOMAIN_TONE[key]})` }))
    .filter((row) => row.value > 0);

  return html`
    ${pageHead({
      eyebrow: 'Review',
      title: isThisWeek ? 'This week so far' : 'Week in review',
      sub: `${fmtRange(start, end)} · ${isThisWeek ? 'updated as you log' : 'closed week'}`,
      actionsHtml:
        button('Copy summary', 'data-act="copy-week"', { variant: 'ghost', iconName: 'copy' }) +
        button('Ask about this week', 'data-act="open-assistant"', { variant: 'primary', iconName: 'spark' }),
    })}

    <div class="toolbar">
      <div class="field" style="max-width:260px">
        <label for="review-week">Week</label>
        <select id="review-week" data-act="select-week">
          ${weeks.map(
            (week) => html`<option value="${week.value}" ${week.value === start ? 'selected' : ''}>${week.label}</option>`,
          )}
        </select>
      </div>
      <span class="micro">Weeks start Monday. Twelve weeks of history, kept locally.</span>
    </div>

    ${narrative.empty
      ? html`<section class="card">
          <div class="card-body">
            ${emptyState({
              icon: 'review',
              title: 'Nothing logged this week',
              body: 'No study, reading, training or finished coursework in these seven days. Empty is a fact, not a verdict — log one small thing and this page fills in.',
              actionHtml:
                '<button class="btn btn-sm btn-primary" data-act="open-assistant">Log something</button>' +
                '<button class="btn btn-sm btn-ghost" data-act="go" data-value="#/today">Back to Today</button>',
            })}
          </div>
        </section>`
      : html`<div class="stats">
          ${stat({ label: 'Study', value: fmtMinutes(stats.studyMinutes), hint: 'focused time', tone: 'teal' })}
          ${stat({ label: 'Finished', value: `${stats.assignmentsDone}`, hint: plural(stats.assignmentsDone, 'assignment') })}
          ${stat({ label: 'Pages read', value: `${stats.pagesRead}`, hint: 'this week', tone: 'amber' })}
          ${stat({ label: 'Training', value: fmtMinutes(stats.workoutMinutes), hint: `${stats.sessions} ${plural(stats.sessions, 'session')}`, tone: 'rose' })}
          ${stat({ label: 'Projects', value: fmtMinutes(stats.projectMinutes), hint: 'logged time' })}
          ${stat({ label: 'Active days', value: `${stats.activeDays}`, hint: 'of 7' })}
        </div>

        <div class="split">
          <div>
            <section class="card">
              ${cardHead('Where the time went', { sub: 'Study minutes per class' })}
              <div class="card-body">
                ${courseRows.length
                  ? html`<div class="stack">
                      ${courseRows.map(
                        (row) => html`<div class="mix-row">
                          <span class="mix-label">${row.label}</span>
                          <span class="mix-value">${fmtMinutes(row.minutes)} · ${pct(row.minutes, stats.studyMinutes)}%</span>
                          ${bar(row.minutes, Math.max(stats.studyMinutes, 1), row.tone, { small: true })}
                        </div>`,
                      )}
                    </div>`
                  : html`<p class="panel-note">No study time was logged in this week.</p>`}
              </div>
            </section>

            <section class="card">
              ${cardHead('Across the five areas', { sub: 'Minutes logged by domain' })}
              <div class="card-body">
                ${mixRows.length
                  ? html`<div class="stack">
                      ${mixRows.map((row) => {
                        const total = mixRows.reduce((sum, item) => sum + item.minutes, 0);
                        return html`<div class="mix-row">
                          <span class="mix-label">${row.label}</span>
                          <span class="mix-value">${fmtMinutes(row.minutes)} · ${pct(row.minutes, total)}%</span>
                          ${bar(row.minutes, Math.max(total, 1), DOMAIN_TONE[row.key] || 'accent', { small: true })}
                        </div>`;
                      })}
                    </div>`
                  : html`<p class="panel-note">Nothing was logged outside study time.</p>`}
              </div>
            </section>

            <section class="card">
              ${cardHead('Study trend', { sub: 'Last twelve weeks' })}
              <div class="card-body">
                ${raw(lineChart({ data: trendData, label: 'Study minutes per week', color: 'var(--accent)' }))}
              </div>
            </section>

            <section class="card">
              ${cardHead('Domain mix', { sub: 'Minutes by area this week' })}
              <div class="card-body">
                ${domainData.length ? raw(barChart({ data: domainData, label: 'Minutes by domain' })) : html`<p class="panel-note">Nothing logged this week.</p>`}
              </div>
            </section>

            <section class="card">
              ${cardHead('The read', { sub: 'Computed from this week only' })}
              <div class="card-body">
                <div class="narrative">
                  ${narrative.paragraphs.map((paragraph) => html`<p>${paragraph}</p>`)}
                </div>
              </div>
            </section>
          </div>

          <div>
            <section class="card">
              ${cardHead('The week at a glance', { sub: `${fmtDate(start, { weekday: false })} – ${fmtDate(end, { weekday: false })}` })}
              <div class="card-body">
                <div class="week-strip">
                  ${strip.map(
                    (day) => html`<div class="week-cell ${day.iso === today ? 'is-today' : ''} ${day.hasActivity ? 'has-activity' : ''}">
                      <span class="week-day">${fmtDate(day.iso, { weekday: true }).slice(0, 3)}</span>
                      <span class="week-date">${day.iso.slice(8)}</span>
                      <span class="week-dot"></span>
                      <span class="week-amount">${day.hasActivity ? fmtMinutes(day.minutes) : ''}</span>
                    </div>`,
                  )}
                </div>
                <table class="metric-table" style="margin-top:12px">
                  <tr><td>Workouts and sport</td><td>${stats.sessions}</td></tr>
                  <tr><td>Sleep average</td><td>${stats.sleepNights ? `${(stats.sleepHours / stats.sleepNights).toFixed(1)} h` : '—'}</td></tr>
                  <tr><td>Assignments finished</td><td>${stats.assignmentsDone}</td></tr>
                  <tr><td>Reading</td><td>${stats.pagesRead} pages</td></tr>
                  <tr><td>Project time</td><td>${fmtMinutes(stats.projectMinutes)}</td></tr>
                </table>
              </div>
            </section>

            <section class="card">
              ${cardHead('Needs attention', {
                sub: attention.length ? 'Slipping, not failed' : 'Nothing slipping',
              })}
              <div class="card-body">
                ${attention.length
                  ? html`<div class="stack">
                      ${attention.map(
                        (item) => html`<a class="attention-row" href="${item.href}">
                          ${raw(icon(item.tone === 'rose' ? 'alert' : 'target', { size: 14 }))}
                          <span class="attention-main">
                            <span class="attention-title">${item.title}</span>
                            <span class="attention-meta">${item.meta}</span>
                          </span>
                        </a>`,
                      )}
                    </div>`
                  : html`<p class="panel-note">
                      ${maxDay ? 'No at-risk goals and no stalled projects in this week.' : 'Nothing to judge while the week is empty.'}
                    </p>`}
              </div>
            </section>

            <section class="card">
              ${cardHead('Goal movement', { sub: 'Active goals and their progress' })}
              <div class="card-body stack">
                ${(state.goals || []).filter((goal) => goal.status === 'active').length
                  ? (state.goals || [])
                      .filter((goal) => goal.status === 'active')
                      .slice(0, 5)
                      .map((goal) => {
                        const counts = goalMilestoneCount(goal);
                        return html`<div class="goal-progress-row">
                          <div style="flex:1;min-width:0">
                            <div class="row-title">${goal.title}</div>
                            <div class="row-meta">${goal.horizon === 'short' ? 'Short term' : 'Long term'} · ${goal.domain}${counts.total ? ` · ${counts.done}/${counts.total} milestones` : ''}</div>
                          </div>
                          <div style="width:70px">${bar(goalProgress(goal), 100, 'accent', { small: true })}</div>
                          <span class="goal-pct">${goalProgress(goal)}%</span>
                        </div>`;
                      })
                  : html`<p class="panel-note">No active goals. Review is where they would show their movement.</p>`}
              </div>
            </section>
          </div>
        </div>`}
  `;
}

async function copySummary(state, start, ctx) {
  const text = weeklyCopy(state, start, todayISO());
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    ctx.toast('Week summary copied');
  } catch {
    ctx.toast('Could not reach the clipboard. Your browser blocked it.', 'error');
  }
}

export function mount(root, state, ctx) {
  root.addEventListener('change', (event) => {
    const select = event.target.closest('[data-act="select-week"]');
    if (!select) return;
    ctx.setFilter('reviewWeek', select.value);
  });

  root.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-act]');
    if (!target) return;
    if (target.dataset.act === 'copy-week') {
      const start = ctx.ui.reviewWeek ? startOfWeek(ctx.ui.reviewWeek) : startOfWeek(todayISO());
      await copySummary(state, start, ctx);
    }
    if (target.dataset.act === 'open-assistant') ctx.openAssistant();
  });
}
