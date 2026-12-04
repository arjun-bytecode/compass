// Implements: FR-FOUND-03, FR-ACAD-09, FR-ACAD-07, FR-GOAL-07, FR-READ-06,
// FR-HLTH-02, FR-HLTH-05, FR-REV-02, FR-TASKS-01, FR-TASKS-05, FR-HLTH-08,
// FR-HLTH-10
// "What matters today" — the page the app opens on.

import { html, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import {
  fmtDate,
  fmtDue,
  fmtLongDate,
  fmtMinutes,
  fmtTime,
  firstName,
  greeting,
  isoWeekNumber,
  plural,
  startOfWeek,
  todayISO,
} from '../core/format.js';
import {
  activeGoals,
  assignmentBuckets,
  currentBook,
  goalMilestoneCount,
  goalProgress,
  healthWeek,
  readingProgress,
  sortByDue,
  streakDays,
  taskDueSoon,
  tasksWithSlotToday,
  todaysClasses,
  trackerRows,
  weeklyStats,
} from '../core/selectors.js';
import { openForm } from '../components/dialog.js';
import { advice, brief, nudges } from '../assistant/insights.js';
import {
  bar,
  button,
  cardHead,
  dots,
  emptyState,
  iconButton,
  pageHead,
  pill,
  stat,
} from '../components/ui.js';
import { openReadingForm } from './books.js';
import { openHealthForm } from './health.js';
import { submit } from './shared.js';

export function render(state) {
  const today = todayISO();
  const stats = weeklyStats(state, startOfWeek(today), today);
  const buckets = assignmentBuckets(state, today);
  const dueList = sortByDue([
    ...buckets.overdue,
    ...buckets.today,
    ...buckets.week,
    ...buckets.later.slice(0, 2),
  ]).slice(0, 6);
  const classes = todaysClasses(state, today);
  const dueTasks = taskDueSoon(state);
  const slotTasks = tasksWithSlotToday(state);
  const streak = streakDays(state, today);
  const target = Number(state.settings?.weekTargets?.studyMinutes) || 600;
  const health = healthWeek(state, startOfWeek(today));
  const book = currentBook(state);
  const goals = [...activeGoals(state)]
    .sort((a, b) => String(a.targetDate || '9999').localeCompare(String(b.targetDate || '9999')))
    .slice(0, 3);
  const showBanner = Boolean(state.meta.sample && state.flags?.showSampleBanner);
  const name = firstName(state.profile.name);
  const trackers = trackerRows(state, today);

  return html`
    ${pageHead({
      eyebrow: `${fmtLongDate(today)} · Week ${isoWeekNumber(today)}`,
      title: `${greeting()}, ${name}`,
      sub: [state.profile.term, state.profile.school].filter(Boolean).join(' · ') || 'Five areas, one page.',
      actionsHtml:
        button('Log something', 'data-act="quick-add"', { variant: 'ghost', iconName: 'plus' }) +
        button('Ask', 'data-act="open-assistant"', { variant: 'primary', iconName: 'spark' }),
    })}

    ${showBanner
      ? html`<div class="banner">
          ${raw(icon('info', { size: 16 }))}
          <div class="banner-body">
            You are looking at a sample semester. Replace it with your own as you go.
          </div>
          <div class="banner-actions">
            <button class="btn btn-sm btn-quiet" data-act="dismiss-banner">Got it</button>
            <button class="btn btn-sm btn-quiet" data-act="go" data-value="#/settings">Data</button>
          </div>
        </div>`
      : ''}

    <div class="stats">
      ${stat({
        label: 'Study this week',
        value: fmtMinutes(stats.studyMinutes),
        hint: `of ${fmtMinutes(target)} target`,
        barValue: stats.studyMinutes,
        barMax: target,
        tone: 'teal',
      })}
      ${stat({
        label: 'Due in 7 days',
        value: String(dueList.length),
        hint: buckets.overdue.length
          ? `${buckets.overdue.length} overdue`
          : `next: ${buckets.today[0] ? 'today' : 'on track'}`,
      })}
      ${stat({
        label: 'Streak',
        value: `${streak} ${plural(streak, 'day')}`,
        hint: 'any logged activity',
      })}
      ${stat({
        label: 'Pages read',
        value: String(stats.pagesRead),
        hint: stats.pagesRead ? 'this week' : 'nothing yet this week',
        barValue: stats.pagesRead,
        barMax: Math.max(60, stats.pagesRead),
        tone: 'amber',
      })}
    </div>

    <div class="brief">
      <div>
        <div class="brief-head">${raw(icon('spark', { size: 14 }))} Today's read</div>
        <p class="brief-text">${brief(state)}</p>
      </div>
      <div class="brief-actions">
        ${button('Ask about this week', 'data-act="open-assistant"', { variant: 'quiet', iconName: 'spark', size: 'sm' })}
      </div>
    </div>

    ${trackers.length
      ? html`<section class="card" data-module="trackers">
          ${cardHead('Trackers', {
            sub: 'Habits you set up yourself — today against your daily target',
            actionsHtml: '<button class="link-btn" data-act="go" data-value="#/settings">Manage</button>',
          })}
          <div class="card-body">
            <div class="tracker-grid">
              ${trackers.map(
                (row) => html`<div class="tracker-card ${row.met ? 'is-met' : ''}">
                  <div class="tracker-card-head">
                    <strong>${row.tracker.name}</strong>
                    <span class="micro">
                      ${row.tracker.type === 'boolean'
                        ? row.todayValue > 0
                          ? 'done today'
                          : 'not yet today'
                        : `${row.todayValue} / ${row.target || '—'} ${row.tracker.unit}`}
                    </span>
                  </div>
                  ${row.tracker.type === 'boolean'
                    ? dots(row.todayValue > 0 ? 1 : 0, 1, row.met ? 'teal' : 'muted')
                    : bar(row.progress, 100, row.met ? 'teal' : 'accent', { small: true })}
                  <div class="tracker-card-foot">
                    <span class="micro">${row.weekValue} ${row.tracker.unit} this week</span>
                    <button
                      type="button"
                      class="btn btn-sm btn-quiet"
                      data-act="log-tracker"
                      data-id="${row.tracker.id}"
                    >${row.tracker.type === 'boolean' ? 'Mark done' : 'Log'}</button>
                  </div>
                </div>`,
              )}
            </div>
          </div>
        </section>`
      : ''}

    <div class="section split">
      <div>
        <section class="card" data-module="dueSoon">
          ${cardHead('Due soon', {
            sub: 'Next seven days, earliest first',
            actionsHtml: `<button class="link-btn" data-act="go" data-value="#/classes">All coursework</button>`,
          })}
          ${dueList.length
            ? raw(`<div class="card-body flush"><div class="rows">${dueList
                .map((assignment) => {
                  const course = (state.courses || []).find((item) => item.id === assignment.courseId);
                  const tone = assignment.due < today ? 'rose' : assignment.due === today ? 'amber' : 'teal';
                  const overdue = assignment.due < today;
                  return `<div class="row">
                    <button class="check-btn" data-act="complete-assignment" data-id="${assignment.id}" aria-label="Complete ${escapeAttr(assignment.title)}" aria-pressed="false">${icon('check', { size: 12 })}</button>
                    <div class="row-main">
                      <div class="row-title">${escapeHtml(assignment.title)}</div>
                      <div class="row-meta">
                        ${course ? `<span class="inline"><i class="dot dot-${course.color}"></i>${escapeHtml(course.code)}</span>` : '<span class="muted">Unfiled</span>'}
                        <span>·</span><span>${escapeHtml(kindLabel(assignment.kind))}</span>
                      </div>
                    </div>
                    <div class="row-side">${pill(fmtDue(assignment, today), tone)}</div>
                  </div>`;
                })
                .join('')}</div></div>`)
            : emptyState({
                icon: 'check',
                title: 'Nothing due this week',
                body: 'Either you are ahead or nothing has been added yet. Both are worth knowing.',
                actionHtml: '<button class="btn btn-sm btn-quiet" data-act="go" data-value="#/classes">Add coursework</button>',
              })}
        </section>

        <section class="card" data-module="tasks">
          ${cardHead('Tasks', {
            sub: 'Deadline tasks in the next seven days and slots scheduled today',
          })}
          ${dueTasks.length || slotTasks.length
            ? raw(`<div class="card-body flush"><div class="rows">${[
                ...dueTasks.map((task) => taskRow(task)),
                ...slotTasks.map((task) => taskRow(task)),
              ].join('')}</div></div>`)
            : emptyState({
                icon: 'check',
                title: 'No tasks yet',
                body: 'Schedule one from chat, like "schedule task: Finish report by friday".',
                actionHtml: '<button class="btn btn-sm btn-quiet" data-act="open-assistant">Ask the assistant</button>',
              })}
        </section>

        <section class="card" data-module="classes">
          ${cardHead("Today's classes", {
            sub: classes.length ? `${classes.length} on the timetable` : 'A free day',
          })}
          <div class="card-body">
            ${classes.length
              ? html`<div class="day-schedule">
                  ${classes.map(
                    (course) => html`<div class="slot">
                      <span class="slot-time">${fmtTime(course.startTime)}${course.endTime ? `–${fmtTime(course.endTime)}` : ''}</span>
                      <div class="slot-body">
                        <div class="slot-title"><i class="dot dot-${course.color}"></i> ${course.code} · ${course.title}</div>
                        <div class="slot-meta">${[course.room, course.instructor].filter(Boolean).join(' · ') || 'No room yet'}</div>
                      </div>
                    </div>`,
                  )}
                </div>`
              : emptyState({ icon: 'today', title: 'No classes today', body: 'Use the space for a project block or a long run.' })}
          </div>
        </section>

        <section class="card" data-module="goals">
          ${cardHead('Goals in focus', {
            sub: 'Nearest deadlines first',
            actionsHtml: `<button class="link-btn" data-act="go" data-value="#/goals">All goals</button>`,
          })}
          ${goals.length
            ? html`<div class="card-body stack">
                ${goals.map((goal) => {
                  const progress = goalProgress(goal);
                  const counts = goalMilestoneCount(goal);
                  const days = goal.targetDate ? Math.round((new Date(`${goal.targetDate}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000) : null;
                  return html`<div class="goal-progress-row">
                    <div style="flex:1;min-width:0">
                      <div class="row-title">${goal.title}</div>
                      <div class="row-meta">
                        <span>${goal.domain}</span>
                        ${counts.total ? html`<span>· ${counts.done}/${counts.total} milestones</span>` : ''}
                        ${days !== null ? html`<span>· ${days} days left</span>` : ''}
                      </div>
                    </div>
                    <div style="width:84px">${bar(progress, 100, days !== null && days <= 30 && progress < 50 ? 'rose' : 'accent', { small: true })}</div>
                    <span class="goal-pct">${progress}%</span>
                  </div>`;
                })}
              </div>`
            : emptyState({ icon: 'target', title: 'No active goals', body: 'A goal with three milestones is easier to start than a goal with none.' })}
        </section>
      </div>

      <div>
        <section class="card" data-module="reading">
          ${cardHead('Now reading', { sub: book ? book.author || 'In progress' : 'Shelf is empty' })}
          <div class="card-body">
            ${book
              ? html`<div class="stack">
                  <div class="book-title">${book.title}</div>
                  ${bar(readingProgress(book), 100, 'teal')}
                  <div class="spread">
                    <span class="micro">${book.pagesTotal ? `${book.pagesRead} / ${book.pagesTotal} pages` : `${book.pagesRead} pages read`}</span>
                    <span class="micro">${readingProgress(book)}%</span>
                  </div>
                  ${button('Log reading', 'data-act="log-reading"', { variant: 'quiet', iconName: 'book', size: 'sm' })}
                </div>`
              : emptyState({
                  icon: 'books',
                  title: 'No book in progress',
                  body: 'Add one and log pages as you go.',
                  actionHtml: '<button class="btn btn-sm btn-quiet" data-act="go" data-value="#/books">Open the shelf</button>',
                })}
          </div>
        </section>

        <section class="card" data-module="health">
          ${cardHead('Health this week', {
            sub: `${health.sessionCount} of ${health.sessionTarget} sessions`,
            actionsHtml: '<button class="link-btn" data-act="go" data-value="#/health">Open</button>',
          })}
          <div class="card-body">
            <div class="spread" style="margin-bottom:10px">
              ${dots(health.sessionCount, Math.max(health.sessionTarget, health.sessionCount), 'teal')}
              <span class="micro">${fmtMinutes(health.sessionMinutes)} trained</span>
            </div>
            <table class="metric-table">
              <tr><td>Sleep average</td><td>${health.sleepAverage ? `${health.sleepAverage.toFixed(1)}h` : '—'}</td></tr>
              <tr><td>Latest weight</td><td>${health.latestWeight ? `${health.latestWeight.value}${health.latestWeight.unit}` : '—'}</td></tr>
              <tr><td>Active days</td><td>${health.activeDays}/7</td></tr>
            </table>
            <div style="margin-top:10px">
              ${button('Log a session', 'data-act="log-health" data-value="workout"', { variant: 'quiet', iconName: 'dumbbell', size: 'sm', attrs: 'data-act="log-health" data-value="workout"' })}
            </div>
          </div>
        </section>

        <section class="card" data-module="nudges">
          ${cardHead('AI advisor', { sub: 'Advice from your data, not a guess' })}
          <div class="card-body">
            <div class="nudges">
              ${advice(state).map(
                (item) => html`<a class="nudge nudge-${item.tone}" href="${item.href}">
                  ${raw(icon(item.tone === 'rose' ? 'alert' : item.tone === 'amber' ? 'target' : 'spark', { size: 15 }))}
                  <span><strong>${item.title}.</strong> ${item.body}</span>
                </a>`,
              )}
            </div>
          </div>
        </section>

        <section class="card" data-module="nudges">
          ${cardHead('Small nudges', { sub: 'Computed from your week' })}
          <div class="card-body">
            <div class="nudges">
              ${nudges(state).map(
                (nudge) => html`<a class="nudge nudge-${nudge.tone}" href="${nudge.href}">
                  ${raw(icon(nudge.icon, { size: 15 }))}
                  <span>${nudge.text}</span>
                </a>`,
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  `;
}

function taskRow(task) {

  const when = task.scheduledStart
    ? `${task.scheduledStart}${task.scheduledEnd ? ' to ' + task.scheduledEnd : ''}`
    : task.dueAt
      ? fmtDate(task.dueAt)
      : '';
  return `<div class="row">
    <div class="row-main">
      <div class="row-title">${escapeHtml(task.title)}</div>
      <div class="row-meta"><span>${escapeHtml(task.domain || '')}</span></div>
    </div>
    <div class="row-side"><span>${when}</span></div>
  </div>`;
}

function kindLabel(kind) {
  return { homework: 'Homework', essay: 'Essay', exam: 'Exam', quiz: 'Quiz', project: 'Project', reading: 'Reading' }[kind] || 'Work';
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/"/g, '&quot;');
}

export function mount(root, state, ctx) {
  // FR-WORK-09: a module switched off in Settings is not rendered on Today.
  const widgets = state.settings?.widgets || {};
  for (const node of root.querySelectorAll('[data-module]')) {
    if (widgets[node.dataset.module] === false) node.remove();
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-act]');
    if (!button) return;
    const act = button.dataset.act;

    if (act === 'complete-assignment') {
      const result = ctx.dispatch({ type: 'assignment.complete', id: button.dataset.id });
      if (result.ok) ctx.toast(result.summary);
      else ctx.toast(result.error, 'error');
      return;
    }
    if (act === 'log-tracker') {
      const tracker = (state.customTrackers || []).find((item) => item.id === button.dataset.id);
      if (!tracker) return;
      if (tracker.type === 'boolean') {
        const result = ctx.dispatch({ type: 'tracker.log', trackerId: tracker.id, value: 1 });
        if (result.ok) ctx.toast(result.summary);
        else ctx.toast(result.error, 'error');
        return;
      }
      // FR-WORK-10: a number tracker logs through the same validated action as chat.
      openForm({
        title: `Log ${tracker.name}`,
        description: `How many ${tracker.unit} today?`,
        submitLabel: 'Log',
        values: { value: '' },
        fields: [
          { name: 'value', label: `${tracker.name} (${tracker.unit})`, type: 'number', min: 0, step: 0.1, required: true, autofocus: true },
        ],
        onSubmit: (values) =>
          submit(ctx, {
            type: 'tracker.log',
            trackerId: tracker.id,
            value: values.value,
          }),
      });
      return;
    }
    if (act === 'quick-add') return ctx.openQuickAdd();
    if (act === 'open-assistant') return ctx.openAssistant();
    if (act === 'dismiss-banner') return ctx.dispatch({ type: 'data.dismissSampleBanner' });
    if (act === 'log-reading') {
      const book = currentBook(state);
      if (book) openReadingForm(ctx, book);
      return;
    }
    if (act === 'log-health') return openHealthForm(ctx, 'workout');
  });
}

export { fmtDate };
