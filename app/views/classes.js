// Implements: FR-ACAD-01, FR-ACAD-02, FR-ACAD-03, FR-ACAD-04, FR-ACAD-05,
// FR-ACAD-06, FR-ACAD-08, FR-ACAD-09, AC-ACAD-01, AC-ACAD-06,
// FR-GRADE-01, FR-GRADE-02, FR-GRADE-04, FR-GRADE-05, FR-GRADE-06, FR-GRADE-07,
// FR-GRADE-08, FR-GRADE-09, AC-GRADE-01, AC-GRADE-07, AC-GRADE-08, AC-GRADE-09,
// AC-GRADE-10, AC-GRADE-11
// Classes and coursework: timetable, course cards, one ordered assignment list.

import { html, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import {
  fmtDate,
  fmtDue,
  fmtMinutes,
  fmtTime,
  plural,
  todayISO,
} from '../core/format.js';
import {
  assignmentBuckets,
  courseGrade,
  courseGrades,
  courseTermMinutes,
  courseWeekMinutes,
  activeCourses,
  archivedCourses,
  GRADING_PRESETS,
  cumulativeGpa,
  gradeTerms,
  resolveGradingScale,
  scaleIsPercent,
  itemOutOf,
  itemPercent,
  itemScore,
  itemWeight,
  nextAssignmentForCourse,
  openCountForCourse,
} from '../core/selectors.js';
import { DAYS } from '../core/reducer.js';
import { openForm } from '../components/dialog.js';
import {
  button,
  cardHead,
  emptyState,
  iconButton,
  kindTone,
  pageHead,
  pill,
  segmented,
  stat,
  KIND_LABELS,
} from '../components/ui.js';
import { courseSelectOptions, submit, tasksSection } from './shared.js';

const FILTERS = [
  { key: 'open', label: 'Open' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This week' },
  { key: 'unfiled', label: 'Unfiled' },
  { key: 'done', label: 'Done' },
];

export function render(state, ctx) {
  const today = todayISO();
  const buckets = assignmentBuckets(state, today);
  const gradeRows = courseGrades(state);
  const termGroups = gradeTerms(state, gradeRows);
  const cumulative = cumulativeGpa(state, gradeRows);
  const currentTerm = String(state.profile?.term || '').trim();
  // The headline term is the profile's term even before it has grades, so the card never
  // reports a past term's GPA as if it were the current one.
  const focusTerm =
    termGroups.find((group) => group.named && group.term === currentTerm) ||
    termGroups.find((group) => group.gpa.gpa !== null) ||
    termGroups[0];
  const plannedWeight = gradeRows.reduce((sum, row) => sum + row.grade.plannedWeight, 0);
  const gradedWeight = gradeRows.reduce((sum, row) => sum + row.grade.gradedWeight, 0);
  const coveredWeight = plannedWeight > 0 ? Math.round((gradedWeight / plannedWeight) * 100) : 0;
  const overweight = gradeRows.filter((row) => row.grade.plannedWeight > 100);
  const unscored = gradeRows.flatMap((row) =>
    row.grade.scoredWithoutWeight.map((item) => `${item.title} · ${row.course.code}`),
  );
  // FR-WORK-07 / AC-WORK-05: the scale decides both the mapping and the label.
  const scale = resolveGradingScale(state);
  const pointLabel = scaleIsPercent(scale) ? 'Average %' : 'GPA';
  const scaleText = scale.entries
    .map((entry) => `${entry.min}% ${entry.letter}${scaleIsPercent(scale) ? '' : ` ${entry.points}`}`)
    .join(' · ');
  const filter = ctx.ui.classesFilter || 'open';
  const counts = {
    open: buckets.overdue.length + buckets.today.length + buckets.week.length + buckets.later.length,
    overdue: buckets.overdue.length,
    today: buckets.today.length,
    week: buckets.week.length,
    unfiled: buckets.unfiled.length,
    done: buckets.done.length,
  };

  const groups =
    filter === 'open'
      ? [
          ['Overdue', buckets.overdue, 'rose'],
          ['Today', buckets.today, 'amber'],
          ['This week', buckets.week, 'teal'],
          ['Later', buckets.later, 'muted'],
          ['Unfiled', buckets.unfiled, 'muted'],
        ]
      : [
          [
            FILTERS.find((item) => item.key === filter)?.label || 'Work',
            buckets[filter] || [],
            filter === 'overdue' ? 'rose' : filter === 'done' ? 'teal' : 'muted',
          ],
        ];

  return html`
    ${pageHead({
      eyebrow: 'Academics',
      title: 'Classes',
      sub: 'The timetable, the coursework, and the hours you actually put in.',
      actionsHtml:
        button('Log study', 'data-act="log-study"', { variant: 'ghost', iconName: 'clock' }) +
        button('Add coursework', 'data-act="add-assignment"', { variant: 'quiet', iconName: 'plus' }) +
        button('Add class', 'data-act="add-course"', { variant: 'primary', iconName: 'plus' }),
    })}

    ${tasksSection('classes', state)}

    <section class="card">
      ${cardHead('Week timetable', { sub: 'Recurring meetings only — edits happen on the course cards' })}
      <div class="card-body">
        <div class="timetable">
          ${DAYS.map((day) => {
            const courses = activeCourses(state)
              .filter((course) => (course.meetingDays || []).includes(day))
              .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));
            return html`<div class="tt-day">
              <div class="tt-day-head"><span>${day}</span><span>${courses.length || ''}</span></div>
              ${courses.length
                ? courses.map(
                    (course) => html`<div class="tt-class tone-${course.color}">
                      <strong>${course.code}</strong>
                      <span>${fmtTime(course.startTime)}${course.endTime ? `–${fmtTime(course.endTime)}` : ''}</span>
                    </div>`,
                  )
                : html`<div class="tt-none">—</div>`}
            </div>`;
          })}
        </div>
      </div>
    </section>

    ${(state.courses || []).length
      ? html`<section class="card">
          ${cardHead('Grades', {
            sub: 'From recorded scores only — unmarked work waits in the remaining weight, it never lowers the average. Each term is scored on its own, then combined into a cumulative GPA.',
          })}
          <div class="card-body">
            <div class="stats">
              ${stat({
                label: focusTerm && focusTerm.named ? `${focusTerm.term} ${pointLabel}` : `Term ${pointLabel}`.trim(),
                value: focusTerm?.gpa.gpa == null ? '—' : focusTerm.gpa.gpa.toFixed(2),
                hint: focusTerm
                  ? focusTerm.gpa.counted.length
                    ? `${focusTerm.gpa.counted.length} of ${focusTerm.gpa.total} ${plural(focusTerm.gpa.total, 'class', 'classes')} · credit-weighted`
                    : 'No grades recorded yet'
                  : 'No classes yet',
              })}
              ${stat({
                label: scaleIsPercent(scale) ? 'Cumulative average' : 'Cumulative GPA',
                value: cumulative.gpa === null ? '—' : cumulative.gpa.toFixed(2),
                hint: cumulative.counted.length
                  ? `${cumulative.counted.length} ${plural(cumulative.counted.length, 'class', 'classes')} across ${cumulative.terms} ${plural(cumulative.terms, 'term')}`
                  : 'No grades recorded yet',
              })}
              ${stat({
                label: 'Credits counted',
                value: cumulative.credits,
                hint: 'Classes with a recorded grade',
              })}
              ${stat({
                label: 'Weight marked',
                value: `${coveredWeight}%`,
                hint: `${gradedWeight} of ${plannedWeight} weighted points`,
                barValue: coveredWeight,
                barMax: 100,
              })}
            </div>
            ${termGroups.map(
              (group) => html`<div class="section" style="margin-top:16px">
                <div class="section-label">
                  <span
                    >${group.term} · ${group.rows.length}
                    ${plural(group.rows.length, 'class', 'classes')}</span
                  >
                  <span
                    >${group.gpa.gpa === null
                      ? 'No grades yet'
                      : `${pointLabel} ${group.gpa.gpa.toFixed(2)} · ${group.gpa.credits} cr`}</span
                  >
                </div>
                <table class="metric-table">
                  <tbody>
                    ${group.rows.map(
                      ({ course, grade }) => html`<tr>
                        <td>
                          <strong>${course.code}</strong>
                          <span class="muted"> · ${course.credits ? `${course.credits} cr` : 'no credits'}</span>
                        </td>
                        <td>
                          ${grade.percent === null
                            ? html`<span class="muted">No grades yet</span>`
                            : pill(`${grade.letter} · ${fmtPercent(grade.percent)}%`, gradeTone(grade.percent))}
                        </td>
                        <td class="muted">
                          ${grade.plannedWeight
                            ? `${grade.gradedWeight} / ${grade.plannedWeight}% weight`
                            : 'No weight set'}
                          ${grade.scoredWithoutWeight.length
                            ? pill(`${grade.scoredWithoutWeight.length} not counted`, 'rose')
                            : ''}
                        </td>
                        <td class="muted">${course.targetGrade ? `Target ${course.targetGrade}` : '—'}</td>
                      </tr>`,
                    )}
                  </tbody>
                </table>
                ${group.gpa.excluded.length && group.gpa.counted.length
                  ? html`<p class="help">Left out of this term's GPA until they have a score: ${group.gpa.excluded
                      .map((row) => row.course.code)
                      .join(', ')}.</p>`
                  : ''}
              </div>`,
            )}
            ${overweight.length
              ? html`<p class="help">Weight adds up to more than 100% in ${overweight
                  .map((row) => row.course.code)
                  .join(', ')} — check those syllabi.</p>`
              : ''}
            ${unscored.length
              ? html`<p class="help">Scored but not counted — no weight set: ${unscored.join('; ')}.</p>`
              : ''}
            <p class="help">
              Scale (${GRADING_PRESETS[scale.preset]?.label || '4.0 GPA'}): ${scaleText}.
              Every ${pointLabel} is weighted by credits, and the cumulative figure combines each
              term in the app. Change the scale in Settings, under Workspace.
            </p>
          </div>
        </section>`
      : ''}

    <div class="section">
      <div class="section-label">
        <span>${activeCourses(state).length} ${plural(activeCourses(state).length, 'class', 'classes')}</span>
        <span>${fmtMinutes((state.courses || []).reduce((sum, course) => sum + courseWeekMinutes(state, course.id), 0))} studied this week</span>
      </div>
      ${activeCourses(state).length
        ? html`<div class="grid grid-auto">
            ${activeCourses(state).map((course) => {
              const next = nextAssignmentForCourse(state, course.id);
              const open = openCountForCourse(state, course.id);
              const grade = courseGrade(state, course.id);
              return html`<article class="course-card tone-${course.color}">
                <div class="course-top">
                  <div style="min-width:0">
                    <div class="course-code">${course.code}${course.credits ? ` · ${course.credits} cr` : ''}</div>
                    <div class="course-title">${course.title}</div>
                    <div class="course-meta">${[course.instructor, course.room].filter(Boolean).join(' · ') || 'No instructor or room yet'}</div>
                  </div>
                  ${course.targetGrade ? pill(`Target ${course.targetGrade}`, 'muted') : ''}
                </div>
                <div class="inline">
                  ${(course.meetingDays || []).length
                    ? html`<span class="micro">${course.meetingDays.join(' · ')}${course.startTime ? ` · ${fmtTime(course.startTime)}` : ''}</span>`
                    : html`<span class="micro">No meeting times</span>`}
                </div>
                <div class="course-facts">
                  <div>
                    <div class="fact-label">This week</div>
                    <div class="fact-value">${fmtMinutes(courseWeekMinutes(state, course.id))}</div>
                  </div>
                  <div>
                    <div class="fact-label">Term total</div>
                    <div class="fact-value">${fmtMinutes(courseTermMinutes(state, course.id))}</div>
                  </div>
                  <div>
                    <div class="fact-label">Open work</div>
                    <div class="fact-value">${open} ${plural(open, 'item')}</div>
                  </div>
                  <div>
                    <div class="fact-label">Current grade</div>
                    <div class="fact-value">
                      ${grade.percent === null ? '—' : `${grade.letter} · ${fmtPercent(grade.percent)}%`}
                    </div>
                  </div>
                  <div>
                    <div class="fact-label">Weight marked</div>
                    <div class="fact-value">
                      ${grade.plannedWeight ? `${grade.gradedWeight}/${grade.plannedWeight}%` : '—'}
                    </div>
                  </div>
                  <div>
                    <div class="fact-label">Next due</div>
                    <div class="fact-value">${next ? fmtDue(next, today) : '—'}</div>
                  </div>
                </div>
                <div class="spread">
                  <div class="inline">
                    <button class="btn btn-sm btn-quiet" data-act="log-study" data-id="${course.id}">${raw(icon('clock', { size: 13 }))} Study</button>
                    <button class="btn btn-sm btn-ghost" data-act="add-assignment" data-id="${course.id}">${raw(icon('plus', { size: 13 }))} Work</button>
                  </div>
                  <div class="inline">
                    <button class="btn btn-sm btn-ghost" data-act="archive-course" data-id="${course.id}">${course.archived ? 'Restore' : 'Archive'}</button>
                    ${iconButton('edit', `Edit ${course.code}`, `data-act="edit-course" data-id="${course.id}"`)}
                    ${iconButton('trash', `Delete ${course.code}`, `data-act="delete-course" data-id="${course.id}" class="is-danger"`)}
                  </div>
                </div>
              </article>`;
            })}
          </div>`
        : emptyState({
            icon: 'classes',
            title: 'No classes yet',
            body: 'Add the classes you are actually taking. Everything else — assignments, study hours, the timetable — hangs off them.',
            actionHtml: '<button class="btn btn-primary btn-sm" data-act="add-course">Add your first class</button>',
          })}
      ${archivedCourses(state).length
        ? html`<div class="section" style="margin-top:14px">
            <div class="section-label">
              <span>Archived · ${archivedCourses(state).length}</span>
              <span>Kept in the grade tables</span>
            </div>
            <div class="archived-list">
              ${archivedCourses(state).map(
                (course) => html`<span class="archived-chip">
                  <i class="dot dot-${course.color}"></i>
                  <span>${course.code} · ${course.title}</span>
                  <button class="link-btn" data-act="archive-course" data-id="${course.id}">Restore</button>
                </span>`,
              )}
            </div>
          </div>`
        : ''}
    </div>

    <div class="section">
      <div class="toolbar">
        <div>
          <h2 class="card-title">Coursework</h2>
          <p class="card-sub">One list, earliest deadline first.</p>
        </div>
        <div class="filters">
          ${segmented(
            FILTERS.map((item) => ({ ...item, count: counts[item.key] })),
            filter,
            'data-act-filter',
          )}
        </div>
      </div>

      ${groups.some(([, items]) => items.length)
        ? groups.map(([title, items, tone]) =>
            items.length
              ? html`<div class="section" style="margin-top:14px">
                  <div class="section-label"><span>${title}</span><span>${items.length}</span></div>
                  <div class="card">
                    <div class="card-body flush">
                      <div class="rows">
                        ${items.map((assignment) => assignmentRow(state, assignment, tone, today))}
                      </div>
                    </div>
                  </div>
                </div>`
              : '',
          )
        : emptyState({
            icon: 'check',
            title: filter === 'done' ? 'Nothing finished yet' : 'No coursework in this view',
            body:
              filter === 'done'
                ? 'Completed work lands here with its completion date.'
                : 'Add an assignment with a due date and it will sort itself.',
            actionHtml: '<button class="btn btn-sm btn-quiet" data-act="add-assignment">Add coursework</button>',
          })}
    </div>
  `;
}

function assignmentRow(state, assignment, tone, today) {
  const course = (state.courses || []).find((item) => item.id === assignment.courseId);
  const done = assignment.status === 'done';
  const weight = itemWeight(assignment);
  const percent = itemPercent(assignment);
  const scored = percent !== null;
  const counted = scored && weight > 0;
  return html`<div class="row ${done ? 'done' : ''}">
    <button
      class="check-btn"
      data-act="${done ? 'reopen-assignment' : 'complete-assignment'}"
      data-id="${assignment.id}"
      aria-pressed="${done ? 'true' : 'false'}"
      aria-label="${done ? 'Reopen' : 'Complete'} ${assignment.title}"
    >${raw(icon('check', { size: 12 }))}</button>
    <div class="row-main">
      <div class="row-title">${assignment.title}</div>
      <div class="row-meta">
        ${course
          ? html`<span class="inline"><i class="dot dot-${course.color}"></i>${course.code}</span>`
          : html`<span class="muted">Unfiled</span>`}
        <span>·</span>
        ${pill(KIND_LABELS[assignment.kind] || 'Work', kindTone(assignment.kind))}
        ${weight ? html`<span>·</span><span>${weight}% of grade</span>` : ''}
        ${scored && !weight
          ? html`<span>·</span><span class="muted">score not counted — no weight</span>`
          : ''}
        ${assignment.notes ? html`<span class="muted">· ${assignment.notes}</span>` : ''}
      </div>
    </div>
    <div class="row-side">
      ${scored
        ? pill(
            `${assignment.score}/${itemOutOf(assignment)} · ${fmtPercent(percent)}%`,
            counted ? gradeTone(percent) : 'muted',
          )
        : ''}
      ${done
        ? pill(assignment.completedAt ? `Done ${fmtDate(assignment.completedAt, { weekday: false })}` : 'Done', 'teal')
        : pill(fmtDue(assignment, today), tone)}
    </div>
    <div class="row-actions">
      ${iconButton('target', 'Record grade', `data-act="grade-assignment" data-id="${assignment.id}"`)}
      ${iconButton('edit', 'Edit assignment', `data-act="edit-assignment" data-id="${assignment.id}"`)}
      ${iconButton('trash', 'Delete assignment', `data-act="delete-assignment" data-id="${assignment.id}" class="is-danger"`)}
    </div>
  </div>`;
}

/* ---------------------------------------------------------------- dialogs */

export function openCourseForm(ctx, course = null) {
  openForm({
    title: course ? `Edit ${course.code}` : 'Add a class',
    description: 'Only code and title are required — the rest can wait for the syllabus.',
    wide: true,
    submitLabel: course ? 'Save class' : 'Add class',
    values: course || {},
    fields: [
      { name: 'code', label: 'Course code', placeholder: 'CS201', required: true, half: true },
      { name: 'title', label: 'Title', placeholder: 'Data Structures & Algorithms', required: true, half: true },
      { name: 'instructor', label: 'Instructor', placeholder: 'Prof. Rao', half: true },
      { name: 'term', label: 'Term', placeholder: 'Semester 5', half: true },
      { name: 'credits', label: 'Credits', type: 'number', min: 0, max: 30, step: 1, half: true },
      { name: 'targetGrade', label: 'Target grade', placeholder: 'A', half: true },
      { name: 'meetingDays', label: 'Meeting days', type: 'days', half: false },
      { name: 'startTime', label: 'Starts', type: 'time', half: true },
      { name: 'endTime', label: 'Ends', type: 'time', half: true },
      { name: 'room', label: 'Room', placeholder: 'B-204', half: true },
      { name: 'color', label: 'Colour', type: 'select', half: true, options: ['teal', 'indigo', 'amber', 'rose', 'sky', 'violet', 'olive'] },
    ],
    onSubmit: (values) => {
      const action = {
        type: course ? 'course.update' : 'course.create',
        code: values.code,
        title: values.title,
        instructor: values.instructor,
        term: values.term,
        credits: values.credits,
        meetingDays: values.meetingDays || [],
        startTime: values.startTime,
        endTime: values.endTime,
        room: values.room,
        targetGrade: values.targetGrade,
        color: values.color,
      };
      if (course) action.id = course.id;
      return submit(ctx, action);
    },
  });
}

export function openAssignmentForm(ctx, { courseId = '', assignment = null } = {}) {
  const courses = ctx.state.courses || [];
  if (!courses.length) {
    ctx.toast('Add a class first — coursework belongs to one.', 'error');
    openCourseForm(ctx);
    return;
  }

  openForm({
    title: assignment ? 'Edit coursework' : 'Add coursework',
    description: 'No class? Leave it unfiled and sort it later.',
    wide: true,
    submitLabel: assignment ? 'Save' : 'Add',
    values: assignment || {
      courseId: courseId || '',
      due: todayISO(),
      kind: 'homework',
      outOf: 100,
    },
    fields: [
      { name: 'title', label: 'What is it?', placeholder: 'Problem set 4 — heaps', required: true },
      { name: 'courseId', label: 'Class', type: 'select', options: courseSelectOptions(ctx.state), half: true },
      { name: 'kind', label: 'Type', type: 'select', half: true, options: Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label })) },
      { name: 'due', label: 'Due date', type: 'date', half: true },
      { name: 'dueTime', label: 'Due time', type: 'time', half: true },
      {
        name: 'weight',
        label: 'Weight (% of course grade)',
        type: 'number',
        min: 0,
        max: 100,
        step: 0.5,
        help: 'The share of the final grade this item carries. 0 or blank means it is not counted.',
      },
      { name: 'outOf', label: 'Score out of', type: 'number', min: 1, max: 1000, step: 1, half: true },
      { name: 'score', label: 'Score', type: 'number', min: 0, step: 'any', half: true, help: 'Leave blank until it is marked.' },
      { name: 'notes', label: 'Notes', type: 'textarea', placeholder: 'Chapters, word count, what to bring', rows: 3 },
    ],
    onSubmit: (values) => {
      const action = {
        type: assignment ? 'assignment.update' : 'assignment.create',
        courseId: values.courseId || null,
        title: values.title,
        kind: values.kind,
        due: values.due,
        dueTime: values.dueTime,
        notes: values.notes,
        weight: values.weight,
        outOf: values.outOf,
        score: values.score,
      };
      if (assignment) action.id = assignment.id;
      return submit(ctx, action);
    },
  });
}

export function openStudyForm(ctx, { courseId = '' } = {}) {
  const courses = ctx.state.courses || [];
  if (!courses.length) {
    ctx.toast('Add a class first, then log study against it.', 'error');
    openCourseForm(ctx);
    return;
  }
  openForm({
    title: 'Log study time',
    description: 'Rounded is fine. Ten honest minutes beat a perfect guess.',
    values: { courseId: courseId || courses[0].id, minutes: 45, date: todayISO() },
    fields: [
      { name: 'courseId', label: 'Class', type: 'select', required: true, options: courseSelectOptions(ctx.state, { empty: '' }) },
      { name: 'minutes', label: 'Minutes', type: 'number', min: 1, max: 1440, step: 5, required: true, half: true },
      { name: 'date', label: 'Date', type: 'date', required: true, half: true },
      { name: 'note', label: 'What did you work on?', type: 'text', placeholder: 'Practice problems 1–9' },
    ],
    onSubmit: (values) =>
      submit(ctx, {
        type: 'study.log',
        courseId: values.courseId,
        minutes: values.minutes,
        date: values.date,
        note: values.note,
      }),
  });
}

function openGradeForm(ctx, assignment) {
  if (!assignment) return;
  const outOf = itemOutOf(assignment) || 100;
  const weight = itemWeight(assignment);
  const notCounted = itemScore(assignment) !== null && weight === 0;
  openForm({
    title: 'Record a grade',
    description: notCounted
      ? `Marks for “${assignment.title}”. This score is stored but not counted — the item has no weight, so it is left out of the course grade.`
      : `Marks for “${assignment.title}”. Leave the score blank until the work is marked.`,
    submitLabel: 'Save grade',
    values: { score: assignment.score ?? '', outOf, weight },
    fields: [
      { name: 'score', label: 'Score', type: 'number', min: 0, max: outOf, step: 'any', half: true },
      { name: 'outOf', label: 'Out of', type: 'number', min: 1, max: 1000, step: 1, half: true },
      {
        name: 'weight',
        label: 'Weight (% of course grade)',
        type: 'number',
        min: 0,
        max: 100,
        step: 0.5,
        help: notCounted
          ? 'This score is not counted. Set a weight above 0 to include it in the course grade.'
          : 'The share of the final grade. 0 means it is not counted.',
      },
    ],
    onSubmit: (values) =>
      submit(ctx, {
        type: 'assignment.update',
        id: assignment.id,
        score: values.score,
        outOf: values.outOf,
        weight: values.weight,
      }),
  });
}

function fmtPercent(value) {
  if (value === null || value === undefined) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function gradeTone(percent) {
  if (percent === null || percent === undefined) return 'muted';
  if (percent >= 85) return 'teal';
  if (percent >= 70) return 'amber';
  return 'rose';
}

/* ------------------------------------------------------------------ mount */

export function mount(root, state, ctx) {
  root.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-act], [data-act-filter]');
    if (!target) return;

    if (target.dataset.actFilter) {
      ctx.setFilter('classesFilter', target.dataset.actFilter);
      return;
    }

    const act = target.dataset.act;
    const id = target.dataset.id;
    const assignment = (state.assignments || []).find((item) => item.id === id);
    const course = (state.courses || []).find((item) => item.id === id);

    switch (act) {
      case 'add-course':
        return openCourseForm(ctx);
      case 'archive-course': {
        if (!course) return;
        const result = ctx.dispatch({ type: 'course.update', id: course.id, archived: !course.archived });
        if (result.ok) {
          ctx.toast(course.archived ? `${course.code} restored` : `${course.code} archived`);
        } else {
          ctx.toast(result.error, 'error');
        }
        return;
      }
      case 'edit-course':
        return openCourseForm(ctx, course);
      case 'delete-course': {
        if (!course) return;
        const count = (state.assignments || []).filter((item) => item.courseId === course.id).length;
        const ok = await ctx.confirm({
          title: `Delete ${course.code}?`,
          body: `This removes the class${count ? ` and ${count} coursework ${plural(count, 'item')}` : ''}. Study time already logged stays in your history.`,
          confirmLabel: 'Delete class',
        });
        if (ok) {
          const result = ctx.dispatch({ type: 'course.delete', id: course.id });
          if (result.ok) ctx.toast(result.summary);
          else ctx.toast(result.error, 'error');
        }
        return;
      }
      case 'add-assignment':
        return openAssignmentForm(ctx, { courseId: id || '' });
      case 'edit-assignment':
        return openAssignmentForm(ctx, { assignment });
      case 'grade-assignment':
        return openGradeForm(ctx, assignment);
      case 'complete-assignment':
      case 'reopen-assignment': {
        const type = act === 'complete-assignment' ? 'assignment.complete' : 'assignment.reopen';
        const result = ctx.dispatch({ type, id });
        if (result.ok) ctx.toast(result.summary);
        else ctx.toast(result.error, 'error');
        return;
      }
      case 'delete-assignment': {
        if (!assignment) return;
        const ok = await ctx.confirm({
          title: 'Delete this coursework?',
          body: `"${assignment.title}" will be removed. This cannot be undone.`,
          confirmLabel: 'Delete',
        });
        if (ok) {
          const result = ctx.dispatch({ type: 'assignment.delete', id: assignment.id });
          if (result.ok) ctx.toast(result.summary);
          else ctx.toast(result.error, 'error');
        }
        return;
      }
      case 'log-study':
        return openStudyForm(ctx, { courseId: id || '' });
      default:
        return;
    }
  });
}
