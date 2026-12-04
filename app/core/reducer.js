// Implements: FR-FOUND-06, FR-ACAD-01, FR-ACAD-03, FR-ACAD-05, FR-ACAD-06,
// FR-GOAL-01, FR-GOAL-02, FR-GOAL-03, FR-GOAL-04, FR-GOAL-05, FR-GOAL-06,
// FR-READ-01, FR-READ-02, FR-READ-03, FR-READ-04, FR-HLTH-01, FR-HLTH-04,
// FR-ASST-06, FR-ASST-12, AC-ASST-09, NFR-FOUND-02,
// FR-HLTH-08, FR-HLTH-09, FR-HLTH-10, FR-TASKS-01, FR-TASKS-02, FR-TASKS-03,
// FR-TASKS-04, FR-TASKS-05, FR-ASST-14, FR-ASST-15, FR-ASST-16,
// FR-GRADE-01, FR-GRADE-02,
// FR-LIB-01, FR-LIB-02, FR-LIB-03, FR-LIB-04, FR-LIB-05, FR-LIB-06,
// FR-LIB-07, FR-LIB-08, FR-LIB-09, FR-LIB-10, FR-LIB-11,
// AC-LIB-01, AC-LIB-02, AC-LIB-03, AC-LIB-04, AC-LIB-05, AC-LIB-06,
// AC-LIB-07, AC-LIB-08, AC-LIB-09, AC-LIB-10, AC-LIB-11
//
// The single mutation boundary. Called by the UI, the local assistant and the
// optional model bridge alike. Pure apart from id generation; never throws.

import { addDays, clamp, isISODate, todayISO, uid } from './format.js';
import { blankState, sampleState } from '../data/sample.js';
import { knownFoods, lookupFood } from '../data/nutrition.js';
import { GRADING_PRESETS, defaultGradingScale } from './selectors.js';

export const ASSIGNMENT_KINDS = ['homework', 'essay', 'exam', 'quiz', 'project', 'reading'];
export const HEALTH_KINDS = ['workout', 'sport', 'meal', 'sleep', 'weigh-in'];
export const HORIZONS = ['short', 'long'];
export const DOMAINS = ['academic', 'career', 'health', 'personal', 'finance', 'social'];
export const PROJECT_STATUS = ['idea', 'active', 'paused', 'done'];
export const BOOK_STATUS = ['to-read', 'reading', 'finished'];
export const TASK_DOMAINS = ['classes', 'projects', 'goals', 'books', 'health'];
export const TASK_STATUSES = ['pending', 'done'];
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const PALETTE = ['teal', 'indigo', 'amber', 'rose', 'sky', 'violet', 'olive'];
// FR-WORK-09: the dashboard modules a student may show or hide.
export const WIDGET_KEYS = ['dueSoon', 'classes', 'tasks', 'goals', 'reading', 'health', 'trackers', 'nudges'];
export const TRACKER_TYPES = ['number', 'boolean'];

const HEALTH_TITLES = {
  workout: 'Workout',
  sport: 'Sport',
  meal: 'Meal',
  sleep: 'Sleep',
  'weigh-in': 'Weigh-in',
};

const HEALTH_UNITS = { sleep: 'h', 'weigh-in': 'kg' };

function text(value, max = 200) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function wholeNumber(value, min, max, fallback = min) {
  return clamp(Math.round(number(value, fallback)), min, max);
}

function oneOf(value, allowed, fallback) {
  const normalised = typeof value === 'string' ? value.toLowerCase() : '';
  return allowed.includes(normalised) ? normalised : fallback;
}

function timeOr(value) {
  return typeof value === 'string' && /^\d{2}:\d{2}$/.test(value) ? value : '';
}

function dateOr(value, fallback = todayISO()) {
  return isISODate(value) ? value : fallback;
}

function dateOrEmpty(value) {
  return isISODate(value) ? value : '';
}

// FR-GRADE-01 / FR-GRADE-02: weights are percentages, scores are marks out of a
// maximum. A blank score clears the mark; nothing is ever inferred from it.
function weightOr(value, fallback = 0) {
  if (value === '' || value === null || value === undefined) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? clamp(parsed, 0, 100) : fallback;
}

function outOfOr(value, fallback = 0) {
  if (value === '' || value === null || value === undefined) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? clamp(parsed, 1, 1000) : fallback;
}

function scoreOr(value) {
  if (value === '' || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

// FR-WORK-03 / NFR-WORK-02: a saved scale is at most 30 rows, each cutoff 0–100 and
// each grade point 0–100, sorted by cutoff descending. A malformed scale is refused
// rather than silently flattened to the default.
function gradingScaleOr(value, fallback) {
  if (!value || typeof value !== 'object') return fallback || defaultGradingScale();
  const preset = GRADING_PRESETS[value.preset] ? value.preset : 'gpa4';
  if (!Array.isArray(value.entries) || !value.entries.length) {
    return fallback || defaultGradingScale();
  }
  const entries = [];
  for (const row of value.entries.slice(0, 30)) {
    if (!row || typeof row !== 'object') continue;
    const min = Number(row.min);
    if (!Number.isFinite(min)) continue;
    const letter = text(row.letter, 4) || '?';
    const points = Number(row.points);
    entries.push({
      min: clamp(Math.round(min * 10) / 10, 0, 100),
      letter,
      points: clamp(Number.isFinite(points) ? Math.round(points * 100) / 100 : 0, 0, 100),
    });
  }
  if (!entries.length) return fallback || defaultGradingScale();
  entries.sort((a, b) => b.min - a.min);
  return { preset, max: GRADING_PRESETS[preset].max, entries };
}

function widgetsOr(value, current) {
  if (!value || typeof value !== 'object') return current || {};
  const next = { ...(current || {}) };
  for (const key of WIDGET_KEYS) {
    if (key in value) next[key] = Boolean(value[key]);
  }
  return next;
}

function dailyTargetsOr(value, current) {
  const base = current || { sleepHours: 8, studyHours: 3 };
  if (!value || typeof value !== 'object') return base;
  return {
    sleepHours:
      'sleepHours' in value
        ? Math.round(clamp(number(value.sleepHours, base.sleepHours), 0, 24) * 10) / 10
        : base.sleepHours,
    studyHours: 'studyHours' in value
      ? Math.round(clamp(number(value.studyHours, base.studyHours), 0, 24) * 10) / 10
      : base.studyHours,
  };
}

// FR-WORK-05 / NFR-WORK-03: one shape for wizard trackers and Settings trackers.
function trackerFrom(action, existing) {
  const name = text(action.name, 40);
  if (!name) return { error: 'A tracker needs a name.' };
  const clash = (existing || []).some(
    (item) => String(item.name || '').toLowerCase() === name.toLowerCase(),
  );
  if (clash) return { error: `You already have a tracker called ${name}.` };
  const type = oneOf(action.type, TRACKER_TYPES, 'number');
  const unit = text(action.unit, 12) || (type === 'boolean' ? '✓' : 'count');
  const target = type === 'boolean'
    ? 1
    : Math.round(clamp(number(action.dailyTarget, 0), 0, 100_000) * 100) / 100;
  return {
    tracker: {
      id: uid('trk'),
      name,
      unit,
      type,
      dailyTarget: target,
      enabled: action.enabled === false ? false : true,
    },
  };
}

function normaliseDays(value) {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const cleaned = list
    .map((day) => text(day, 3))
    .map((day) => `${day.charAt(0).toUpperCase()}${day.slice(1).toLowerCase()}`)
    .filter((day) => DAYS.includes(day));
  return [...new Set(cleaned)];
}

function ok(state, summary) {
  return { state, summary, error: null };
}

function bad(error) {
  return { state: null, summary: null, error };
}

function find(list, id) {
  return (list || []).find((item) => item.id === id) || null;
}

function replace(list, id, patch) {
  return list.map((item) => (item.id === id ? { ...item, ...patch } : item));
}

function remove(list, id) {
  return list.filter((item) => item.id !== id);
}

function requireCourse(state, id) {
  if (!id) return { course: null };
  const course = find(state.courses, id);
  return course ? { course } : { error: 'That course no longer exists. Pick another one.' };
}

const FILE_TYPES = ['pdf', 'png', 'jpg', 'jpeg', 'webp'];

// A list of trimmed, non-empty strings, de-duplicated.
function stringList(value) {
  if (value === undefined || value === null) return { list: [] };
  if (!Array.isArray(value)) return { error: 'Expected a list.' };
  const list = value.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean);
  return { list: [...new Set(list)] };
}

// [{ term, detail }]
function formulaList(value) {
  if (value === undefined || value === null) return { list: [] };
  if (!Array.isArray(value)) return { error: 'Expected a list.' };
  const list = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') return { error: 'Each formula needs a term and a detail.' };
    const term = text(item.term, 120);
    if (!term) return { error: 'Each formula needs a term.' };
    list.push({ term, detail: text(item.detail, 400) });
  }
  return { list };
}

// [{ front, back }]
function flashcardList(value) {
  if (value === undefined || value === null) return { list: [] };
  if (!Array.isArray(value)) return { error: 'Expected a list.' };
  const list = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') return { error: 'Each flashcard needs a front and a back.' };
    const front = text(item.front, 300);
    const back = text(item.back, 600);
    if (!front || !back) return { error: 'Each flashcard needs a front and a back.' };
    list.push({ front, back });
  }
  return { list };
}

// [{ question, options, answer, explanation }]
function quizList(value) {
  if (value === undefined || value === null) return { list: [] };
  if (!Array.isArray(value)) return { error: 'Expected a list.' };
  const list = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') return { error: 'Each quiz question must be an object.' };
    const question = text(item.question, 300);
    if (!question) return { error: 'Each quiz question needs a question.' };
    if (!Array.isArray(item.options) || item.options.filter((option) => typeof option === 'string' && option.trim()).length < 2) {
      return { error: `The question "${question}" needs at least two options.` };
    }
    const options = item.options.map((option) => String(option).trim()).filter(Boolean);
    let answer = item.answer;
    if (typeof answer === 'number') {
      if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) {
        return { error: `The answer for "${question}" must be an option index.` };
      }
      answer = options[answer];
    } else if (typeof answer !== 'string') {
      return { error: `The answer for "${question}" must be an option or an option index.` };
    } else {
      answer = answer.trim();
    }
    if (!options.includes(answer)) return { error: `The answer for "${question}" must match one of the options.` };
    list.push({ question, options, answer, explanation: text(item.explanation, 400) });
  }
  return { list };
}

function taskDomainFromEntity(state, id) {
  if (!id) return null;
  if (find(state.courses, id)) return 'classes';
  if (find(state.projects, id)) return 'projects';
  if (find(state.goals, id)) return 'goals';
  if (find(state.books, id)) return 'books';
  if (find(state.health, id)) return 'health';
  return null;
}

function logEntry({ kind, refId, minutes = 0, pages = 0, note = '', date }) {
  return {
    id: uid('log'),
    kind,
    refId: refId || null,
    minutes: Math.round(number(minutes)),
    pages: Math.round(number(pages)),
    note: text(note, 400),
    date,
    createdAt: new Date().toISOString(),
  };
}

export function reduce(state, action) {
  if (!state) return bad('Nothing to update.');
  if (!action || typeof action.type !== 'string') return bad('Missing action type.');

  try {
    switch (action.type) {
      /* ------------------------------------------------------------- profile */
      case 'profile.update': {
        const profile = {
          ...state.profile,
          name: text(action.name ?? state.profile.name, 60),
          term: text(action.term ?? state.profile.term, 40),
          school: text(action.school ?? state.profile.school, 80),
        };
        return ok({ ...state, profile }, 'Profile updated');
      }

      case 'settings.update': {
        const settings = {
          ...state.settings,
          ...('aiEnabled' in action ? { aiEnabled: Boolean(action.aiEnabled) } : {}),
          ...('aiModel' in action ? { aiModel: text(action.aiModel, 60) } : {}),
          ...('theme' in action ? { theme: oneOf(action.theme, ['dark', 'light', 'system'], state.settings.theme || 'light') } : {}),
          ...('accent' in action ? { accent: oneOf(action.accent, ['teal', 'indigo', 'amber', 'rose', 'sky', 'violet'], state.settings.accent || 'teal') } : {}),
          ...('density' in action ? { density: oneOf(action.density, ['compact', 'comfortable', 'spacious'], state.settings.density || 'comfortable') } : {}),
          ...('dailyTargets' in action ? { dailyTargets: dailyTargetsOr(action.dailyTargets, state.settings.dailyTargets) } : {}),
          ...('gradingScale' in action ? { gradingScale: gradingScaleOr(action.gradingScale, state.settings.gradingScale) } : {}),
          ...('widgets' in action ? { widgets: widgetsOr(action.widgets, state.settings.widgets) } : {}),
          weekTargets: {
            ...state.settings.weekTargets,
            ...(action.weekTargets
              ? {
                  studyMinutes: wholeNumber(
                    action.weekTargets.studyMinutes,
                    0,
                    10_080,
                    state.settings.weekTargets.studyMinutes,
                  ),
                  sessions: wholeNumber(
                    action.weekTargets.sessions,
                    0,
                    50,
                    state.settings.weekTargets.sessions,
                  ),
                }
              : {}),
          },
        };
        return ok({ ...state, settings }, 'Settings saved');
      }

      /* -------------------------------------------------------------- courses */
      case 'course.create': {
        const code = text(action.code, 16);
        const title = text(action.title, 120);
        if (!code) return bad('A class needs a code, for example CS201.');
        if (!title) return bad('A class needs a title.');
        const course = {
          id: uid('crs'),
          code: code.toUpperCase(),
          title,
          instructor: text(action.instructor, 80),
          term: text(action.term, 40) || state.profile.term || '',
          credits: wholeNumber(action.credits, 0, 30, 3),
          meetingDays: normaliseDays(action.meetingDays),
          startTime: timeOr(action.startTime),
          endTime: timeOr(action.endTime),
          room: text(action.room, 40),
          color: PALETTE.includes(action.color)
            ? action.color
            : PALETTE[(state.courses || []).length % PALETTE.length],
          targetGrade: text(action.targetGrade, 12),
          archived: false,
        };
        return ok(
          { ...state, courses: [...state.courses, course] },
          `Added ${course.code} · ${course.title}`,
        );
      }

      case 'course.update': {
        const course = find(state.courses, action.id);
        if (!course) return bad('That class no longer exists.');
        const patch = { ...course };
        if ('code' in action) patch.code = text(action.code, 16).toUpperCase() || course.code;
        if ('title' in action) patch.title = text(action.title, 120) || course.title;
        if ('instructor' in action) patch.instructor = text(action.instructor, 80);
        if ('term' in action) patch.term = text(action.term, 40);
        if ('credits' in action) patch.credits = wholeNumber(action.credits, 0, 30, course.credits);
        if ('meetingDays' in action) patch.meetingDays = normaliseDays(action.meetingDays);
        if ('startTime' in action) patch.startTime = timeOr(action.startTime);
        if ('endTime' in action) patch.endTime = timeOr(action.endTime);
        if ('room' in action) patch.room = text(action.room, 40);
        if ('targetGrade' in action) patch.targetGrade = text(action.targetGrade, 12);
        if ('color' in action && PALETTE.includes(action.color)) patch.color = action.color;
        // FR-WORK-08: archive keeps the course and its grades, but leaves the timetable.
        if ('archived' in action) patch.archived = Boolean(action.archived);
        return ok({ ...state, courses: replace(state.courses, course.id, patch) }, `Updated ${patch.code}`);
      }

      case 'course.delete': {
        const course = find(state.courses, action.id);
        if (!course) return bad('That class no longer exists.');
        const assignments = state.assignments.filter((item) => item.courseId !== course.id);
        const removed = state.assignments.length - assignments.length;
        return ok(
          {
            ...state,
            courses: remove(state.courses, course.id),
            assignments,
          },
          `Removed ${course.code}${removed ? ` and ${removed} coursework item${removed === 1 ? '' : 's'}` : ''}`,
        );
      }

      /* ---------------------------------------------------------- assignments */
      case 'assignment.create': {
        const title = text(action.title, 140);
        if (!title) return bad('An assignment needs a title.');
        const courseCheck = requireCourse(state, action.courseId);
        if (courseCheck.error) return bad(courseCheck.error);
        const assignment = {
          id: uid('asg'),
          courseId: courseCheck.course ? courseCheck.course.id : null,
          title,
          kind: oneOf(action.kind, ASSIGNMENT_KINDS, 'homework'),
          due: dateOr(action.due),
          dueTime: timeOr(action.dueTime),
          notes: text(action.notes, 600),
          status: 'todo',
          weight: weightOr(action.weight, 0),
          outOf: outOfOr(action.outOf, 0),
          score: null,
          createdAt: todayISO(),
          completedAt: null,
        };
        const score = scoreOr(action.score);
        if (score !== null) {
          if (!assignment.outOf) assignment.outOf = 100;
          assignment.score = clamp(score, 0, assignment.outOf);
        }
        const where = courseCheck.course ? ` · ${courseCheck.course.code}` : ' · Unfiled';
        return ok(
          { ...state, assignments: [...state.assignments, assignment] },
          `Added ${title}${where}`,
        );
      }

      case 'assignment.update': {
        const assignment = find(state.assignments, action.id);
        if (!assignment) return bad('That assignment no longer exists.');
        const patch = { ...assignment };
        if ('title' in action) patch.title = text(action.title, 140) || assignment.title;
        if ('kind' in action) patch.kind = oneOf(action.kind, ASSIGNMENT_KINDS, assignment.kind);
        if ('due' in action) patch.due = dateOr(action.due, assignment.due);
        if ('dueTime' in action) patch.dueTime = timeOr(action.dueTime);
        if ('notes' in action) patch.notes = text(action.notes, 600);
        if ('weight' in action) patch.weight = weightOr(action.weight, 0);
        if ('outOf' in action) patch.outOf = outOfOr(action.outOf, assignment.outOf || 0);
        if ('score' in action) {
          const score = scoreOr(action.score);
          if (score === null) {
            patch.score = null;
          } else {
            if (!patch.outOf) patch.outOf = 100;
            patch.score = clamp(score, 0, patch.outOf);
          }
        }
        if ('courseId' in action) {
          if (!action.courseId) {
            patch.courseId = null;
          } else {
            const check = requireCourse(state, action.courseId);
            if (check.error) return bad(check.error);
            patch.courseId = check.course.id;
          }
        }
        if ('status' in action) {
          patch.status = action.status === 'done' ? 'done' : 'todo';
          patch.completedAt = patch.status === 'done' ? patch.completedAt || todayISO() : null;
        }
        return ok({ ...state, assignments: replace(state.assignments, assignment.id, patch) }, `Updated ${patch.title}`);
      }

      case 'assignment.complete':
      case 'assignment.reopen': {
        const assignment = find(state.assignments, action.id);
        if (!assignment) return bad('That assignment no longer exists.');
        const done = action.type === 'assignment.complete';
        const patch = {
          status: done ? 'done' : 'todo',
          completedAt: done ? dateOr(action.date) : null,
        };
        return ok(
          { ...state, assignments: replace(state.assignments, assignment.id, patch) },
          done ? `Completed ${assignment.title}` : `Reopened ${assignment.title}`,
        );
      }

      case 'assignment.delete': {
        const assignment = find(state.assignments, action.id);
        if (!assignment) return bad('That assignment no longer exists.');
        return ok(
          { ...state, assignments: remove(state.assignments, assignment.id) },
          `Deleted ${assignment.title}`,
        );
      }

      /* --------------------------------------------------------------- study */
      case 'study.log': {
        const check = requireCourse(state, action.courseId);
        if (check.error) return bad(check.error);
        if (!check.course) return bad('Which class was that study time for?');
        const minutes = wholeNumber(action.minutes, 1, 1440, 0);
        if (minutes < 1) return bad('Log at least one minute of study.');
        const date = dateOr(action.date);
        const log = logEntry({
          kind: 'study',
          refId: check.course.id,
          minutes,
          note: action.note,
          date,
        });
        return ok(
          { ...state, logs: [...state.logs, log] },
          `Logged ${minutes}m · ${check.course.code}`,
        );
      }

      /* ------------------------------------------------------------ projects */
      case 'project.create': {
        const title = text(action.title, 120);
        if (!title) return bad('A project needs a title.');
        const project = {
          id: uid('prj'),
          title,
          description: text(action.description, 600),
          status: oneOf(action.status, PROJECT_STATUS, 'active'),
          nextAction: text(action.nextAction, 160),
          targetDate: dateOrEmpty(action.targetDate),
          link: text(action.link, 300),
          logMinutes: 0,
          lastTouchedAt: null,
          createdAt: todayISO(),
        };
        return ok(
          { ...state, projects: [...state.projects, project] },
          `Added project ${title}`,
        );
      }

      case 'project.update': {
        const project = find(state.projects, action.id);
        if (!project) return bad('That project no longer exists.');
        const patch = { ...project };
        if ('title' in action) patch.title = text(action.title, 120) || project.title;
        if ('description' in action) patch.description = text(action.description, 600);
        if ('status' in action) patch.status = oneOf(action.status, PROJECT_STATUS, project.status);
        if ('nextAction' in action) patch.nextAction = text(action.nextAction, 160);
        if ('targetDate' in action) patch.targetDate = dateOrEmpty(action.targetDate);
        if ('link' in action) patch.link = text(action.link, 300);
        return ok({ ...state, projects: replace(state.projects, project.id, patch) }, `Updated ${patch.title}`);
      }

      case 'project.log': {
        const project = find(state.projects, action.id ?? action.projectId);
        if (!project) return bad('That project no longer exists.');
        const minutes = wholeNumber(action.minutes, 1, 1440, 0);
        if (minutes < 1) return bad('Log at least one minute of project work.');
        const date = dateOr(action.date);
        const log = logEntry({ kind: 'project', refId: project.id, minutes, note: action.note, date });
        return ok(
          {
            ...state,
            projects: replace(state.projects, project.id, {
              logMinutes: (Number(project.logMinutes) || 0) + minutes,
              lastTouchedAt: date,
            }),
            logs: [...state.logs, log],
          },
          `Logged ${minutes}m · ${project.title}`,
        );
      }

      case 'project.delete': {
        const project = find(state.projects, action.id);
        if (!project) return bad('That project no longer exists.');
        return ok(
          {
            ...state,
            projects: remove(state.projects, project.id),
            logs: state.logs.filter((log) => !(log.kind === 'project' && log.refId === project.id)),
          },
          `Deleted project ${project.title}`,
        );
      }

      /* --------------------------------------------------------------- goals */
      case 'goal.create': {
        const title = text(action.title, 140);
        if (!title) return bad('A goal needs a title.');
        const milestones = (Array.isArray(action.milestones) ? action.milestones : [])
          .map((item) => text(typeof item === 'string' ? item : item?.title, 140))
          .filter(Boolean)
          .map((milestone) => ({ id: uid('mst'), title: milestone, done: false }));
        const goal = {
          id: uid('gol'),
          title,
          horizon: oneOf(action.horizon, HORIZONS, 'short'),
          domain: oneOf(action.domain, DOMAINS, 'personal'),
          targetDate: dateOrEmpty(action.targetDate),
          note: text(action.note, 600),
          status: 'active',
          milestones,
          progress: milestones.length ? null : wholeNumber(action.progress, 0, 100, 0),
          createdAt: todayISO(),
          completedAt: null,
        };
        return ok({ ...state, goals: [...state.goals, goal] }, `Added goal ${title}`);
      }

      case 'goal.update': {
        const goal = find(state.goals, action.id);
        if (!goal) return bad('That goal no longer exists.');
        const patch = { ...goal };
        if ('title' in action) patch.title = text(action.title, 140) || goal.title;
        if ('horizon' in action) patch.horizon = oneOf(action.horizon, HORIZONS, goal.horizon);
        if ('domain' in action) patch.domain = oneOf(action.domain, DOMAINS, goal.domain);
        if ('targetDate' in action) patch.targetDate = dateOrEmpty(action.targetDate);
        if ('note' in action) patch.note = text(action.note, 600);
        if ('status' in action) {
          patch.status = ['active', 'done', 'paused'].includes(action.status)
            ? action.status
            : goal.status;
          patch.completedAt = patch.status === 'done' ? goal.completedAt || todayISO() : null;
        }
        return ok({ ...state, goals: replace(state.goals, goal.id, patch) }, `Updated ${patch.title}`);
      }

      case 'goal.progress': {
        const goal = find(state.goals, action.id);
        if (!goal) return bad('That goal no longer exists.');
        if ((goal.milestones || []).length) {
          return bad('This goal tracks milestones — tick one instead.');
        }
        const progress = wholeNumber(action.progress, 0, 100, 0);
        return ok(
          { ...state, goals: replace(state.goals, goal.id, { progress }) },
          `${goal.title} · ${progress}%`,
        );
      }

      case 'goal.milestone.add': {
        const goal = find(state.goals, action.goalId);
        if (!goal) return bad('That goal no longer exists.');
        const title = text(action.title, 140);
        if (!title) return bad('A milestone needs a title.');
        const milestone = { id: uid('mst'), title, done: false };
        return ok(
          {
            ...state,
            goals: replace(state.goals, goal.id, {
              milestones: [...(goal.milestones || []), milestone],
            }),
          },
          `Added milestone ${title}`,
        );
      }

      case 'goal.milestone.toggle': {
        const goal = find(state.goals, action.goalId);
        if (!goal) return bad('That goal no longer exists.');
        const milestone = find(goal.milestones, action.milestoneId);
        if (!milestone) return bad('That milestone no longer exists.');
        const milestones = goal.milestones.map((item) =>
          item.id === milestone.id ? { ...item, done: !item.done } : item,
        );
        const allDone = milestones.every((item) => item.done);
        return ok(
          {
            ...state,
            goals: replace(state.goals, goal.id, {
              milestones,
              progress: allDone ? 100 : null,
            }),
          },
          `${milestone.done ? 'Reopened' : 'Done'} · ${milestone.title}`,
        );
      }

      case 'goal.milestone.delete': {
        const goal = find(state.goals, action.goalId);
        if (!goal) return bad('That goal no longer exists.');
        return ok(
          {
            ...state,
            goals: replace(state.goals, goal.id, {
              milestones: (goal.milestones || []).filter((item) => item.id !== action.milestoneId),
            }),
          },
          'Milestone removed',
        );
      }

      case 'goal.delete': {
        const goal = find(state.goals, action.id);
        if (!goal) return bad('That goal no longer exists.');
        return ok({ ...state, goals: remove(state.goals, goal.id) }, `Deleted goal ${goal.title}`);
      }

      /* --------------------------------------------------------------- books */
      case 'book.create': {
        const title = text(action.title, 160);
        if (!title) return bad('A book needs a title.');
        const pagesTotal = wholeNumber(action.pagesTotal, 0, 20_000, 0);
        const status = oneOf(action.status, BOOK_STATUS, 'to-read');
        const book = {
          id: uid('bok'),
          title,
          author: text(action.author, 100),
          pagesTotal,
          pagesRead: 0,
          status,
          rating: 0,
          startedAt: status === 'reading' ? todayISO() : '',
          finishedAt: '',
          notes: [],
          createdAt: todayISO(),
        };
        return ok({ ...state, books: [...state.books, book] }, `Added ${title}`);
      }

      case 'book.update': {
        const book = find(state.books, action.id);
        if (!book) return bad('That book no longer exists.');
        const patch = { ...book };
        if ('title' in action) patch.title = text(action.title, 160) || book.title;
        if ('author' in action) patch.author = text(action.author, 100);
        if ('pagesTotal' in action) {
          patch.pagesTotal = wholeNumber(action.pagesTotal, 0, 20_000, book.pagesTotal);
          if (patch.pagesTotal && patch.pagesRead > patch.pagesTotal) patch.pagesRead = patch.pagesTotal;
        }
        if ('pagesRead' in action) {
          const max = patch.pagesTotal || 20_000;
          patch.pagesRead = wholeNumber(action.pagesRead, 0, max, book.pagesRead);
        }
        if ('rating' in action) patch.rating = clamp(number(action.rating, 0), 0, 5);
        if ('status' in action) {
          const status = oneOf(action.status, BOOK_STATUS, book.status);
          patch.status = status;
          if (status === 'reading' && !book.startedAt) patch.startedAt = todayISO();
          if (status === 'finished' && !book.finishedAt) patch.finishedAt = todayISO();
          if (status !== 'finished') patch.finishedAt = '';
        }
        if ('notes' in action) patch.notes = Array.isArray(action.notes) ? action.notes : book.notes;
        return ok({ ...state, books: replace(state.books, book.id, patch) }, `Updated ${patch.title}`);
      }

      case 'book.log': {
        const book = find(state.books, action.bookId ?? action.id);
        if (!book) return bad('That book is not on your shelf.');
        const pages = wholeNumber(action.pages, 0, 20_000, 0);
        const minutes = wholeNumber(action.minutes, 0, 1440, 0);
        if (!pages && !minutes) return bad('Log some pages or minutes to count that reading.');
        const limited = book.pagesTotal ? Math.min(book.pagesTotal, book.pagesRead + pages) : book.pagesRead + pages;
        const finished = Boolean(book.pagesTotal) && limited >= book.pagesTotal;
        const patch = {
          pagesRead: limited,
          status: finished ? 'finished' : book.status === 'to-read' || !book.status ? 'reading' : book.status,
          startedAt: book.startedAt || todayISO(),
          finishedAt: finished ? book.finishedAt || todayISO() : book.finishedAt || '',
        };
        const log = logEntry({ kind: 'reading', refId: book.id, pages, minutes, note: action.note, date: dateOr(action.date) });
        const summary = pages
          ? `Read ${pages} pages · ${book.title}`
          : `Read ${minutes}m · ${book.title}`;
        return ok(
          { ...state, books: replace(state.books, book.id, patch), logs: [...state.logs, log] },
          finished ? `Finished ${book.title}` : summary,
        );
      }

      case 'book.note': {
        const book = find(state.books, action.bookId ?? action.id);
        if (!book) return bad('That book is not on your shelf.');
        const body = text(action.text, 1200);
        if (!body) return bad('A note needs some text.');
        const note = {
          id: uid('not'),
          text: body,
          page: wholeNumber(action.page, 0, 20_000, 0),
          createdAt: new Date().toISOString(),
        };
        return ok(
          { ...state, books: replace(state.books, book.id, { notes: [note, ...(book.notes || [])] }) },
          `Note saved · ${book.title}`,
        );
      }

      case 'book.note.delete': {
        const book = find(state.books, action.bookId ?? action.id);
        if (!book) return bad('That book is not on your shelf.');
        return ok(
          {
            ...state,
            books: replace(state.books, book.id, {
              notes: (book.notes || []).filter((note) => note.id !== action.noteId),
            }),
          },
          'Note removed',
        );
      }

      case 'book.delete': {
        const book = find(state.books, action.id);
        if (!book) return bad('That book no longer exists.');
        return ok(
          {
            ...state,
            books: remove(state.books, book.id),
            logs: state.logs.filter((log) => !(log.kind === 'reading' && log.refId === book.id)),
          },
          `Removed ${book.title}`,
        );
      }

      /* ------------------------------------------------------------- library */
      case 'library.add': {
        const title = text(action.title, 140);
        if (!title) return bad('A library item needs a title.');
        const fileType = typeof action.fileType === 'string' ? action.fileType : '';
        if (!FILE_TYPES.includes(fileType)) return bad('A library item needs a file type: pdf, png, jpg, jpeg or webp.');
        const courseCheck = requireCourse(state, action.courseId);
        if (courseCheck.error) return bad(courseCheck.error);
        const tagResult = stringList(action.tags);
        if (tagResult.error) return bad(tagResult.error);
        const item = {
          id: uid('lib'),
          title,
          fileType,
          courseId: courseCheck.course ? courseCheck.course.id : null,
          tags: tagResult.list,
          createdAt: dateOr(action.createdAt),
          extractedText: text(action.extractedText, 20000),
          summary: '',
          keyConcepts: [],
          formulasOrTerms: [],
          flashcards: [],
          quiz: [],
        };
        return ok({ ...state, library: [...(state.library || []), item] }, `Added ${title}`);
      }

      case 'library.update': {
        const item = find(state.library || [], action.id);
        if (!item) return bad('That library item no longer exists.');
        const patch = { ...item };
        if ('summary' in action) {
          if (typeof action.summary !== 'string') return bad('summary must be text.');
          patch.summary = action.summary.trim().slice(0, 2000);
        }
        if ('keyConcepts' in action) {
          const keyResult = stringList(action.keyConcepts);
          if (keyResult.error) return bad(keyResult.error);
          patch.keyConcepts = keyResult.list;
        }
        if ('formulasOrTerms' in action) {
          const formulaResult = formulaList(action.formulasOrTerms);
          if (formulaResult.error) return bad(formulaResult.error);
          patch.formulasOrTerms = formulaResult.list;
        }
        if ('flashcards' in action) {
          const flashResult = flashcardList(action.flashcards);
          if (flashResult.error) return bad(flashResult.error);
          patch.flashcards = flashResult.list;
        }
        if ('quiz' in action) {
          const quizResult = quizList(action.quiz);
          if (quizResult.error) return bad(quizResult.error);
          patch.quiz = quizResult.list;
        }
        return ok({ ...state, library: replace(state.library || [], item.id, patch) }, `Updated ${item.title}`);
      }

      case 'library.remove': {
        const item = find(state.library || [], action.id);
        if (!item) return bad('That library item no longer exists.');
        return ok({ ...state, library: remove(state.library || [], item.id) }, `Removed ${item.title}`);
      }

      /* -------------------------------------------------------------- health */
      case 'health.log': {
        const kind = oneOf(action.kind, HEALTH_KINDS, '');
        if (!kind) return bad('Pick a health activity type.');
        const value = action.value === '' || action.value == null ? null : number(action.value, 0);
        if ((kind === 'sleep' || kind === 'weigh-in') && !(Number(value) > 0)) {
          return bad(kind === 'sleep' ? 'How many hours did you sleep?' : 'What weight should I log?');
        }
        const entry = {
          id: uid('hlt'),
          date: dateOr(action.date),
          kind,
          title: text(action.title, 80) || HEALTH_TITLES[kind],
          minutes: wholeNumber(action.minutes, 0, 1440, 0),
          intensity: oneOf(action.intensity, ['easy', 'moderate', 'hard'], ''),
          quality: oneOf(action.quality, ['good', 'ok', 'poor'], ''),
          value: value === null ? null : clamp(value, 0, 100_000),
          unit: text(action.unit, 8) || HEALTH_UNITS[kind] || '',
          note: text(action.note, 500),
        };
        const label =
          kind === 'sleep' || kind === 'weigh-in'
            ? `${entry.title} · ${entry.value}${entry.unit}`
            : entry.minutes
              ? `${entry.title} · ${entry.minutes}m`
              : entry.title;
        return ok({ ...state, health: [...state.health, entry] }, `Logged ${label}`);
      }

      case 'health.delete': {
        const entry = find(state.health, action.id);
        if (!entry) return bad('That entry no longer exists.');
        return ok(
          { ...state, health: remove(state.health, entry.id) },
          `Deleted ${entry.title} entry`,
        );
      }

      /* ---------------------------------------------------------------- chat */
      case 'chat.append': {
        const role = action.role === 'user' ? 'user' : 'assistant';
        const content = text(action.content, 4000);
        if (!content) return bad('Empty message.');
        const message = {
          id: uid('msg'),
          role,
          content,
          actions: Array.isArray(action.actions) ? action.actions.slice(0, 12) : [],
          source: text(action.source, 40),
          at: new Date().toISOString(),
        };
        const chat = [...(state.chat || []), message].slice(-60);
        return ok({ ...state, chat }, '');
      }

      case 'chat.clear':
        return ok({ ...state, chat: [] }, 'Chat cleared');

      /* ----------------------------------------------------------------- tasks */
      case 'task.create': {
        const title = text(action.title, 160);
        if (!title) return bad('A task needs a title.');
        let domain = typeof action.domain === 'string' ? action.domain : null;
        if (domain && !TASK_DOMAINS.includes(domain)) {
          return bad(`Task domain must be one of: ${TASK_DOMAINS.join(', ')}.`);
        }
        let linkedEntityId = typeof action.linkedEntityId === 'string' ? action.linkedEntityId : null;
        if (linkedEntityId && !taskDomainFromEntity(state, linkedEntityId)) {
          return bad('That linked entity no longer exists.');
        }
        if (!domain && linkedEntityId) domain = taskDomainFromEntity(state, linkedEntityId);
        if (!domain) domain = 'classes';
        if (action.dueAt && !isISODate(action.dueAt)) return bad('dueAt must be a YYYY-MM-DD date.');
        const start = timeOr(action.scheduledStart);
        const end = timeOr(action.scheduledEnd);
        if ((start || end) && (!start || !end)) return bad('A time slot needs both scheduledStart and scheduledEnd.');
        if (start && end && start >= end) return bad('scheduledStart must be before scheduledEnd.');
        const task = {
          id: uid('task'),
          title,
          domain,
          linkedEntityId: linkedEntityId || null,
          dueAt: dateOrEmpty(action.dueAt),
          scheduledStart: start,
          scheduledEnd: end,
          priority: wholeNumber(action.priority, 3, 5, 3),
          status: oneOf(action.status, TASK_STATUSES, 'pending'),
          createdFrom: oneOf(action.createdFrom, ['chat', 'manual'], 'manual'),
        };
        return ok({ ...state, tasks: [...(state.tasks || []), task] }, `Added task ${title} · ${domain}`);
      }

      case 'task.complete': {
        const task = find(state.tasks, action.id);
        if (!task) return bad('That task no longer exists.');
        return ok(
          { ...state, tasks: replace(state.tasks, task.id, { status: 'done' }) },
          `Completed task ${task.title}`,
        );
      }

      /* --------------------------------------------------------------- food */
      case 'food.log': {
        const foodName = text(action.foodName, 60);
        if (!foodName) return bad('A food log needs a food name.');
        const entry = lookupFood(foodName);
        if (!entry) {
          return bad(`Unknown food "${foodName}". Known: ${knownFoods().join(', ')}.`);
        }
        const quantity = Number(action.quantity);
        if (!Number.isFinite(quantity) || quantity <= 0) return bad('Log a quantity above zero.');
        const unit = oneOf(action.unit, ['g', 'ml'], 'g');
        const mealType = oneOf(action.mealType, ['breakfast', 'lunch', 'dinner', 'snack'], 'snack');
        const date = isISODate(action.date) ? action.date : todayISO();
        const log = {
          id: uid('food'),
          date,
          foodName: entry.name,
          quantity: Math.round(quantity * 1000) / 1000,
          unit,
          mealType,
          nutrients: { ...entry.nutrients },
          isEstimated: false,
        };
        return ok({ ...state, foodLogs: [...(state.foodLogs || []), log] }, `Logged ${quantity} ${entry.name.toLowerCase()}`);
      }

      /* ------------------------------------------------------------ context */
      case 'chat.setContext': {
        const conversation = action.missing
          ? { missing: action.missing, values: action.values || {} }
          : null;
        return ok(
          { ...state, conversation },
          conversation ? 'Pending clarification stored' : 'Pending clarification cleared',
        );
      }

      /* ----------------------------------------------------------- workspace */
      case 'workspace.setup': {
        // FR-WORK-01 / FR-WORK-06: one validated write for the whole wizard.
        const profile = {
          name: text(action.profile?.name ?? state.profile.name, 60),
          term: text(action.profile?.term ?? state.profile.term, 40),
          school: text(action.profile?.school ?? state.profile.school, 80),
        };
        const settings = {
          ...state.settings,
          dailyTargets: dailyTargetsOr(action.dailyTargets, state.settings.dailyTargets),
          gradingScale: gradingScaleOr(action.gradingScale, state.settings.gradingScale),
          widgets: widgetsOr(action.widgets, state.settings.widgets),
        };

        const courses = [];
        const seenCodes = new Set((state.courses || []).map((course) => course.code));
        for (const raw of Array.isArray(action.courses) ? action.courses.slice(0, 12) : []) {
          const code = text(raw?.code, 16);
          const title = text(raw?.title, 120);
          if (!code || !title) continue;
          const upper = code.toUpperCase();
          if (seenCodes.has(upper)) continue;
          seenCodes.add(upper);
          courses.push({
            id: uid('crs'),
            code: upper,
            title,
            instructor: '',
            term: profile.term,
            credits: wholeNumber(raw.credits, 0, 30, 3),
            meetingDays: [],
            startTime: '',
            endTime: '',
            room: '',
            color: PALETTE.includes(raw.color) ? raw.color : PALETTE[courses.length % PALETTE.length],
            targetGrade: '',
            archived: false,
          });
        }

        const trackers = [];
        for (const raw of Array.isArray(action.trackers) ? action.trackers.slice(0, 6) : []) {
          const built = trackerFrom(raw || {}, [...(state.customTrackers || []), ...trackers]);
          if (built.error) continue;
          trackers.push(built.tracker);
        }

        const next = {
          ...state,
          profile,
          settings,
          courses: [...(state.courses || []), ...courses],
          customTrackers: [...(state.customTrackers || []), ...trackers],
          meta: { ...state.meta, onboarded: true },
        };
        // A finished wizard is the student's own workspace, not the sample.
        if (state.meta.sample && !(action.demo === true)) {
          next.meta = { ...next.meta, sample: false };
          next.flags = { ...state.flags, showSampleBanner: false };
        }
        const added = [
          courses.length ? `${courses.length} ${courses.length === 1 ? 'class' : 'classes'}` : '',
          trackers.length ? `${trackers.length} ${trackers.length === 1 ? 'tracker' : 'trackers'}` : '',
        ].filter(Boolean);
        return ok(next, added.length ? `Workspace ready · added ${added.join(' and ')}` : 'Workspace ready');
      }

      case 'workspace.rerunSetup': {
        // FR-WORK-06: reopen the wizard without touching stored data.
        return ok({ ...state, meta: { ...state.meta, onboarded: false } }, 'Setup reopened');
      }

      /* ------------------------------------------------------------ trackers */
      case 'tracker.create': {
        const built = trackerFrom(action, state.customTrackers || []);
        if (built.error) return bad(built.error);
        return ok(
          { ...state, customTrackers: [...(state.customTrackers || []), built.tracker] },
          `Added ${built.tracker.name}`,
        );
      }

      case 'tracker.update': {
        const tracker = find(state.customTrackers || [], action.id);
        if (!tracker) return bad('That tracker no longer exists.');
        const patch = { ...tracker };
        if ('name' in action) {
          const name = text(action.name, 40);
          if (!name) return bad('A tracker needs a name.');
          const clash = (state.customTrackers || []).some(
            (item) => item.id !== tracker.id && String(item.name).toLowerCase() === name.toLowerCase(),
          );
          if (clash) return bad(`You already have a tracker called ${name}.`);
          patch.name = name;
        }
        if ('unit' in action) patch.unit = text(action.unit, 12) || tracker.unit;
        if ('type' in action) {
          patch.type = oneOf(action.type, TRACKER_TYPES, tracker.type);
          if (patch.type === 'boolean') patch.dailyTarget = 1;
        }
        if ('dailyTarget' in action && patch.type !== 'boolean') {
          patch.dailyTarget = Math.round(clamp(number(action.dailyTarget, tracker.dailyTarget), 0, 100_000) * 100) / 100;
        }
        if ('enabled' in action) patch.enabled = Boolean(action.enabled);
        return ok(
          { ...state, customTrackers: replace(state.customTrackers || [], tracker.id, patch) },
          `Updated ${patch.name}`,
        );
      }

      case 'tracker.delete': {
        const tracker = find(state.customTrackers || [], action.id);
        if (!tracker) return bad('That tracker no longer exists.');
        return ok(
          {
            ...state,
            customTrackers: remove(state.customTrackers || [], tracker.id),
            trackerLogs: (state.trackerLogs || []).filter((log) => log.trackerId !== tracker.id),
          },
          `Removed ${tracker.name}`,
        );
      }

      case 'tracker.log': {
        // FR-WORK-11: unknown or disabled trackers are refused; values never go negative.
        const tracker = find(state.customTrackers || [], action.trackerId ?? action.id);
        if (!tracker) return bad('That tracker does not exist.');
        if (tracker.enabled === false) return bad(`${tracker.name} is turned off.`);
        let value = number(action.value, NaN);
        if (!Number.isFinite(value) || value < 0) return bad(`Log a number for ${tracker.name}.`);
        if (tracker.type === 'boolean') value = 1;
        value = Math.round(value * 1000) / 1000;
        const log = {
          id: uid('tlog'),
          trackerId: tracker.id,
          date: dateOr(action.date),
          value,
          createdAt: new Date().toISOString(),
        };
        const label = tracker.type === 'boolean' ? tracker.name : `${value} ${tracker.unit} · ${tracker.name}`;
        return ok(
          { ...state, trackerLogs: [...(state.trackerLogs || []), log] },
          `Logged ${label}`,
        );
      }

      /* ---------------------------------------------------------------- data */
      case 'data.reset': {
        const next = action.seed ? sampleState() : blankState();
        return ok(next, action.seed ? 'Sample semester loaded' : 'Started with a clean slate');
      }

      case 'data.import': {
        if (!action.state) return bad('Nothing to import.');
        return ok(action.state, 'Backup restored');
      }

      case 'data.dismissSampleBanner': {
        return ok(
          { ...state, flags: { ...state.flags, showSampleBanner: false } },
          'Banner dismissed',
        );
      }

      default:
        return bad(`Unknown action "${action.type}".`);
    }
  } catch (error) {
    return bad(`That action could not be applied (${error.message}).`);
  }
}

export function summarise(action) {
  if (!action || typeof action.type !== 'string') return 'Change';
  if (action.type === 'assignment.create') return `Add ${action.title || 'assignment'}`;
  if (action.type === 'study.log') return `Log ${action.minutes || 0}m of study`;
  if (action.type === 'health.log') return `Log ${action.title || action.kind || 'health entry'}`;
  if (action.type === 'book.log') return 'Log reading';
  if (action.type === 'goal.create') return `Add goal ${action.title || ''}`.trim();
  if (action.type === 'project.log') return `Log ${action.minutes || 0}m on project`;
  return action.type;
}

export { HEALTH_TITLES, HEALTH_UNITS, addDays };
