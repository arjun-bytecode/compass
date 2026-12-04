// Implements: FR-ACAD-02, FR-ACAD-07, FR-ACAD-08, FR-GOAL-06, FR-GOAL-07,
// FR-READ-06, FR-READ-07, FR-HLTH-02, FR-HLTH-03, FR-HLTH-05, FR-REV-02,
// FR-REV-03, FR-REV-05, NFR-REV-01, NFR-read-01,
// FR-GRADE-03, FR-GRADE-04, FR-GRADE-05, FR-GRADE-06, FR-GRADE-07,
// FR-GRADE-08, FR-GRADE-09, NFR-GRADE-01, NFR-GRADE-02,
// FR-WORK-07, FR-WORK-08, FR-WORK-10, FR-WORK-11, NFR-WORK-04
// Every number in the UI comes from here. No view computes its own totals.

import {
  addDays,
  clamp,
  daysUntil,
  isISODate,
  pct,
  startOfWeek,
  todayISO,
  weekDates,
} from './format.js';

export const DEFAULT_TARGETS = { studyMinutes: 600, sessions: 3 };

export function indexBy(list) {
  const map = {};
  for (const item of list || []) map[item.id] = item;
  return map;
}

export function getCourse(state, id) {
  return (state.courses || []).find((course) => course.id === id) || null;
}

export function getBook(state, id) {
  return (state.books || []).find((book) => book.id === id) || null;
}

export function getProject(state, id) {
  return (state.projects || []).find((project) => project.id === id) || null;
}

export function getGoal(state, id) {
  return (state.goals || []).find((goal) => goal.id === id) || null;
}

export function courseLabel(state, id) {
  const course = getCourse(state, id);
  return course ? course.code : 'Unfiled';
}

export function courseColor(state, id) {
  const course = getCourse(state, id);
  return course ? course.color : 'slate';
}

export function inRange(iso, fromISO, toISOValue) {
  return isISODate(iso) && iso >= fromISO && iso <= toISOValue;
}

/* ------------------------------------------------------------------ academics */

export function openAssignments(state) {
  return (state.assignments || []).filter((item) => item.status !== 'done');
}

export function sortByDue(list) {
  return [...list].sort((a, b) => {
    if (a.due === b.due) return (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99');
    return String(a.due).localeCompare(String(b.due));
  });
}

export function assignmentBuckets(state, today = todayISO()) {
  const weekEnd = addDays(today, 7);
  const buckets = { overdue: [], today: [], week: [], later: [], done: [], unfiled: [] };
  for (const item of state.assignments || []) {
    if (item.status === 'done') {
      buckets.done.push(item);
      continue;
    }
    if (!item.courseId) buckets.unfiled.push(item);
    if (!isISODate(item.due)) buckets.later.push(item);
    else if (item.due < today) buckets.overdue.push(item);
    else if (item.due === today) buckets.today.push(item);
    else if (item.due <= weekEnd) buckets.week.push(item);
    else buckets.later.push(item);
  }
  for (const key of ['overdue', 'today', 'week', 'later']) buckets[key] = sortByDue(buckets[key]);
  buckets.done = [...buckets.done].sort((a, b) =>
    String(b.completedAt || b.due).localeCompare(String(a.completedAt || a.due)),
  );
  return buckets;
}

export function upcomingAssignments(state, days = 7, today = todayISO()) {
  const end = addDays(today, days);
  return sortByDue(openAssignments(state).filter((item) => isISODate(item.due) && item.due <= end));
}

export function dueSoonCount(state, days = 3, today = todayISO()) {
  return upcomingAssignments(state, days, today).length;
}

export function overdueCount(state, today = todayISO()) {
  return openAssignments(state).filter((item) => item.due < today).length;
}

export function openCountForCourse(state, courseId) {
  return openAssignments(state).filter((item) => item.courseId === courseId).length;
}

export function nextAssignmentForCourse(state, courseId) {
  return sortByDue(openAssignments(state).filter((item) => item.courseId === courseId))[0] || null;
}

export function logsInRange(state, fromISO, toISOValue) {
  return (state.logs || []).filter((log) => inRange(log.date, fromISO, toISOValue));
}

export function healthInRange(state, fromISO, toISOValue) {
  return (state.health || []).filter((entry) => inRange(entry.date, fromISO, toISOValue));
}

export function studyMinutes(state, { courseId = null, from = null, to = null } = {}) {
  let total = 0;
  for (const log of state.logs || []) {
    if (log.kind !== 'study') continue;
    if (courseId && log.refId !== courseId) continue;
    if (from && (!log.date || log.date < from)) continue;
    if (to && (!log.date || log.date > to)) continue;
    total += Number(log.minutes) || 0;
  }
  return total;
}

export function courseWeekMinutes(state, courseId, weekStart = startOfWeek()) {
  return studyMinutes(state, { courseId, from: weekStart, to: addDays(weekStart, 6) });
}

export function courseTermMinutes(state, courseId) {
  return studyMinutes(state, { courseId });
}

export function totalStudyMinutes(state, weekStart = startOfWeek()) {
  return studyMinutes(state, { from: weekStart, to: addDays(weekStart, 6) });
}

export function pageTotalKnown(book) {
  return Number(book.pagesTotal) > 0;
}

export function readingProgress(book) {
  if (!book) return 0;
  if (pageTotalKnown(book)) return pct(Number(book.pagesRead) || 0, Number(book.pagesTotal));
  return 0;
}

export function goalProgress(goal) {
  if (!goal) return 0;
  const milestones = goal.milestones || [];
  if (milestones.length) {
    const done = milestones.filter((item) => item.done).length;
    return pct(done, milestones.length);
  }
  return clamp(Number(goal.progress) || 0, 0, 100);
}

export function goalMilestoneCount(goal) {
  const milestones = goal.milestones || [];
  return { done: milestones.filter((item) => item.done).length, total: milestones.length };
}

export function atRiskGoals(state, today = todayISO()) {
  return (state.goals || []).filter((goal) => {
    if (goal.status !== 'active') return false;
    if (!isISODate(goal.targetDate)) return false;
    const days = daysUntil(goal.targetDate, today);
    return days >= 0 && days <= 30 && goalProgress(goal) < 50;
  });
}

export function stalledProjects(state, today = todayISO(), days = 10) {
  return (state.projects || []).filter((project) => {
    if (project.status !== 'active') return false;
    if (!project.lastTouchedAt) return true;
    return daysUntil(project.lastTouchedAt, today) >= days;
  });
}

export function activeGoals(state) {
  return (state.goals || []).filter((goal) => goal.status === 'active');
}

export function goalsByHorizon(state) {
  return {
    short: activeGoals(state).filter((goal) => goal.horizon === 'short'),
    long: activeGoals(state).filter((goal) => goal.horizon === 'long'),
  };
}

/* --------------------------------------------------------------------- health */

export function isSession(entry) {
  return entry.kind === 'workout' || entry.kind === 'sport';
}

export function healthWeek(state, weekStart = startOfWeek()) {
  const start = startOfWeek(weekStart);
  const end = addDays(start, 6);
  const entries = healthInRange(state, start, end);
  const sessions = entries.filter(isSession);
  const sleep = entries.filter((entry) => entry.kind === 'sleep' && Number(entry.value) > 0);
  const weights = (state.health || [])
    .filter((entry) => entry.kind === 'weigh-in' && Number(entry.value) > 0)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const latestWeight = weights.length ? weights[weights.length - 1] : null;
  const previousWeight = weights.length > 1 ? weights[weights.length - 2] : null;
  const targets = { ...DEFAULT_TARGETS, ...(state.settings?.weekTargets || {}) };

  const days = weekDates(start).map((iso) => {
    const dayEntries = entries.filter((entry) => entry.date === iso);
    const minutes = dayEntries.reduce((sum, entry) => sum + (Number(entry.minutes) || 0), 0);
    return { date: iso, entries: dayEntries, minutes, sessions: dayEntries.filter(isSession).length };
  });

  return {
    start,
    end,
    entries,
    days,
    sessionCount: sessions.length,
    sessionMinutes: sessions.reduce((sum, entry) => sum + (Number(entry.minutes) || 0), 0),
    sleepAverage: sleep.length
      ? sleep.reduce((sum, entry) => sum + Number(entry.value), 0) / sleep.length
      : 0,
    sleepNights: sleep.length,
    latestWeight,
    weightDelta:
      latestWeight && previousWeight ? Number(latestWeight.value) - Number(previousWeight.value) : null,
    activeDays: days.filter((day) => day.entries.length > 0).length,
    sessionTarget: Number(targets.sessions) || DEFAULT_TARGETS.sessions,
    studyTarget: Number(targets.studyMinutes) || DEFAULT_TARGETS.studyMinutes,
  };
}

export function activityMix(state, weekStart = startOfWeek()) {
  const totals = new Map();
  for (const entry of healthInRange(state, startOfWeek(weekStart), addDays(startOfWeek(weekStart), 6))) {
    if (!isSession(entry)) continue;
    const key = entry.title || entry.kind;
    const current = totals.get(key) || { title: key, minutes: 0, count: 0 };
    current.minutes += Number(entry.minutes) || 0;
    current.count += 1;
    totals.set(key, current);
  }
  return [...totals.values()].sort((a, b) => b.minutes - a.minutes);
}

/* ---------------------------------------------------------------------- week */

export function activityDays(state) {
  const days = new Set();
  for (const log of state.logs || []) if (log.date) days.add(log.date);
  for (const entry of state.health || []) if (entry.date) days.add(entry.date);
  return days;
}

export function streakDays(state, today = todayISO()) {
  const days = activityDays(state);
  if (!days.size) return 0;
  let cursor = today;
  if (!days.has(cursor)) cursor = addDays(today, -1);
  let count = 0;
  while (days.has(cursor) && count < 400) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function weeklyStats(state, weekStart = startOfWeek(), today = todayISO()) {
  const start = startOfWeek(weekStart);
  const end = addDays(start, 6);
  const logs = logsInRange(state, start, end);
  const health = healthInRange(state, start, end);

  const stats = {
    start,
    end,
    studyMinutes: 0,
    readingMinutes: 0,
    projectMinutes: 0,
    pagesRead: 0,
    workoutMinutes: 0,
    sessions: 0,
    assignmentsDone: 0,
    sleepHours: 0,
    sleepNights: 0,
    activeDays: 0,
    byCourse: {},
    byDomain: { academics: 0, projects: 0, reading: 0, health: 0 },
    logs,
    health,
  };

  const active = new Set();

  for (const log of logs) {
    const minutes = Number(log.minutes) || 0;
    if (log.date) active.add(log.date);
    if (log.kind === 'study') {
      stats.studyMinutes += minutes;
      stats.byDomain.academics += minutes;
      const key = log.refId || 'unfiled';
      stats.byCourse[key] = (stats.byCourse[key] || 0) + minutes;
    } else if (log.kind === 'reading') {
      stats.readingMinutes += minutes;
      stats.byDomain.reading += minutes;
      stats.pagesRead += Number(log.pages) || 0;
    } else if (log.kind === 'project') {
      stats.projectMinutes += minutes;
      stats.byDomain.projects += minutes;
    }
  }

  for (const entry of health) {
    if (entry.date) active.add(entry.date);
    if (isSession(entry)) {
      stats.sessions += 1;
      const minutes = Number(entry.minutes) || 0;
      stats.workoutMinutes += minutes;
      stats.byDomain.health += minutes;
    } else if (entry.kind === 'sleep' && Number(entry.value) > 0) {
      stats.sleepHours += Number(entry.value);
      stats.sleepNights += 1;
    }
  }

  for (const assignment of state.assignments || []) {
    if (assignment.completedAt && inRange(assignment.completedAt, start, end)) {
      stats.assignmentsDone += 1;
    }
  }

  // Days with any logged activity, plus class days, count as engaged days.
  for (const date of activityDays(state)) {
    if (inRange(date, start, end)) active.add(date);
  }
  stats.activeDays = weekDates(start).filter((date) => active.has(date)).length;

  return stats;
}

export function dayActivity(state, iso) {
  const minutes = logsInRange(state, iso, iso).reduce(
    (sum, log) => sum + (Number(log.minutes) || 0),
    0,
  );
  const health = healthInRange(state, iso, iso);
  const sessionMinutes = health.filter(isSession).reduce(
    (sum, entry) => sum + (Number(entry.minutes) || 0),
    0,
  );
  return {
    date: iso,
    logs: logsInRange(state, iso, iso),
    health,
    minutes: minutes + sessionMinutes,
    hasActivity: logsInRange(state, iso, iso).length > 0 || health.length > 0,
  };
}

export function sessionsThisWeek(state, start = startOfWeek()) {
  return healthWeek(state, start).sessionCount;
}

export function pagesThisWeek(state, start = startOfWeek()) {
  return weeklyStats(state, start).pagesRead;
}

export function todaysClasses(state, today = todayISO()) {
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(
    new Date(`${today}T12:00:00`),
  );
  return (state.courses || [])
    .filter((course) => (course.meetingDays || []).includes(weekday))
    .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));
}

export function courseAssignments(state, courseId) {
  return sortByDue((state.assignments || []).filter((item) => item.courseId === courseId));
}

export function bookShelf(state) {
  const books = state.books || [];
  return {
    reading: books.filter((book) => book.status === 'reading'),
    toRead: books.filter((book) => book.status === 'to-read'),
    finished: books.filter((book) => book.status === 'finished'),
    all: books,
  };
}

export function currentBook(state) {
  const reading = (state.books || []).filter((book) => book.status === 'reading');
  return reading.sort((a, b) => readingProgress(b) - readingProgress(a))[0] || null;
}

export function weekStrip(state, weekStart = startOfWeek()) {
  const start = startOfWeek(weekStart);
  return weekDates(start).map((iso) => ({ ...dayActivity(state, iso), iso }));
}

export function totalLoggedMinutes(state) {
  return (state.logs || []).reduce((sum, log) => sum + (Number(log.minutes) || 0), 0);
}

/* ------------------------------------------------------------------- tasks */

export function openTasks(state) {
  return (state.tasks || []).filter((task) => task.status !== 'done');
}

export function taskById(state, id) {
  return (state.tasks || []).find((task) => task.id === id) || null;
}

export function taskDueSoon(state, today = todayISO()) {
  const end = addDays(today, 7);
  return openTasks(state)
    .filter((task) => isISODate(task.dueAt) && task.dueAt >= today && task.dueAt <= end)
    .sort((a, b) => String(a.dueAt).localeCompare(String(b.dueAt)) || (a.priority || 0) - (b.priority || 0));
}

export function tasksWithSlotToday(state) {
  // Tasks carry a slot (HH:MM) but no scheduled date, so slotted open tasks are the slot set.
  return openTasks(state)
    .filter((task) => task.scheduledStart && task.scheduledEnd)
    .sort((a, b) => String(a.scheduledStart).localeCompare(String(b.scheduledStart)));
}

export function tasksForDomain(state, domain) {
  return openTasks(state).filter((task) => task.domain === domain);
}

/* ----------------------------------------------------------------- nutrition */

const NUTRIENT_KEYS = ['calories', 'protein', 'carbs', 'fat', 'fiber', 'iron', 'calcium', 'vitaminD', 'sodium', 'potassium'];

export function nutritionTotalsForDate(state, date) {
  const totals = {};
  for (const key of NUTRIENT_KEYS) totals[key] = 0;
  for (const log of (state.foodLogs || [])) {
    if (!isISODate(log.date) || log.date !== date) continue;
    const quantity = Number(log.quantity) || 0;
    if (!log.nutrients) continue;
    for (const key of NUTRIENT_KEYS) {
      if (typeof log.nutrients[key] === 'number') totals[key] += quantity * log.nutrients[key];
    }
  }
  return totals;
}

/* -------------------------------------------------------------------- grades */

// FR-GRADE-06 / FR-WORK-03: the workspace's grading scale, held as data. The 4.0
// table is the documented default; the student may keep a 10.0 CGPA or a percentage
// scale instead, with their own cutoffs. Nothing here ever guesses a grade.
export const GRADING_PRESETS = {
  gpa4: {
    id: 'gpa4',
    label: '4.0 GPA',
    max: 4,
    entries: [
      { min: 90, letter: 'A+', points: 4.0 },
      { min: 85, letter: 'A', points: 4.0 },
      { min: 80, letter: 'A-', points: 3.7 },
      { min: 75, letter: 'B+', points: 3.3 },
      { min: 70, letter: 'B', points: 3.0 },
      { min: 65, letter: 'B-', points: 2.7 },
      { min: 60, letter: 'C+', points: 2.3 },
      { min: 55, letter: 'C', points: 2.0 },
      { min: 50, letter: 'D', points: 1.0 },
      { min: 0, letter: 'F', points: 0.0 },
    ],
  },
  cgpa10: {
    id: 'cgpa10',
    label: '10.0 CGPA',
    max: 10,
    entries: [
      { min: 90, letter: 'O', points: 10.0 },
      { min: 80, letter: 'A+', points: 9.0 },
      { min: 70, letter: 'A', points: 8.0 },
      { min: 60, letter: 'B+', points: 7.0 },
      { min: 50, letter: 'B', points: 6.0 },
      { min: 45, letter: 'C', points: 5.0 },
      { min: 40, letter: 'P', points: 4.0 },
      { min: 0, letter: 'F', points: 0.0 },
    ],
  },
  percent: {
    id: 'percent',
    label: 'Percentage',
    max: 100,
    entries: [
      { min: 90, letter: 'A+', points: 0 },
      { min: 80, letter: 'A', points: 0 },
      { min: 70, letter: 'B', points: 0 },
      { min: 60, letter: 'C', points: 0 },
      { min: 50, letter: 'D', points: 0 },
      { min: 0, letter: 'F', points: 0 },
    ],
  },
};

// Kept for callers that only need the default table.
export const GRADE_SCALE = GRADING_PRESETS.gpa4.entries;

export function defaultGradingScale() {
  return {
    preset: 'gpa4',
    max: GRADING_PRESETS.gpa4.max,
    entries: GRADING_PRESETS.gpa4.entries.map((row) => ({ ...row })),
  };
}

/** The saved scale, always safe to render: a malformed one falls back to 4.0. */
export function resolveGradingScale(state) {
  const raw = state?.settings?.gradingScale;
  const preset = GRADING_PRESETS[raw?.preset] ? raw.preset : 'gpa4';
  const entries = Array.isArray(raw?.entries)
    ? raw.entries
        .filter((row) => row && Number.isFinite(Number(row.min)) && typeof row.letter === 'string')
        .map((row) => ({
          min: clamp(Number(row.min), 0, 100),
          letter: String(row.letter).slice(0, 4),
          points: clamp(Number(row.points) || 0, 0, 100),
        }))
        .sort((a, b) => b.min - a.min)
    : [];
  if (!entries.length) return { ...defaultGradingScale(), preset };
  return { preset, max: GRADING_PRESETS[preset].max, entries };
}

/** Percentage scales aggregate as a percentage, not as a point average. */
export function scaleIsPercent(scale) {
  return (scale?.preset || 'gpa4') === 'percent';
}

export function gradeFromPercent(percent, scale = null) {
  if (percent === null || percent === undefined || !Number.isFinite(Number(percent))) return null;
  const value = clamp(Number(percent), 0, 100);
  const resolved = scale || defaultGradingScale();
  const entries = resolved.entries || GRADE_SCALE;
  const entry = entries.find((row) => value >= row.min) || entries[entries.length - 1];
  if (!entry) return null;
  const points = scaleIsPercent(resolved) ? Math.round(value * 10) / 10 : entry.points;
  return { ...entry, points };
}

/** The maximum marks for a coursework item, or 0 when none was set. */
export function itemOutOf(item) {
  const max = Number(item?.outOf);
  return Number.isFinite(max) && max > 0 ? clamp(max, 0, 1000) : 0;
}

/** 0–100 weight; 0 means the item is not part of the course grade. */
export function itemWeight(item) {
  const weight = Number(item?.weight);
  return Number.isFinite(weight) ? clamp(weight, 0, 100) : 0;
}

/** Marks earned, or null while the work is unmarked. */
export function itemScore(item) {
  const score = item?.score;
  if (score === null || score === undefined || score === '') return null;
  const value = Number(score);
  if (!Number.isFinite(value)) return null;
  const max = itemOutOf(item);
  return max ? clamp(value, 0, max) : clamp(value, 0, 1000);
}

/** Percentage for one item, or null when it has no score or no maximum. */
export function itemPercent(item) {
  const max = itemOutOf(item);
  const score = itemScore(item);
  if (!max || score === null) return null;
  return (score / max) * 100;
}

/**
 * FR-GRADE-03: the current grade is the weight-weighted mean of the graded items.
 * Ungraded items with a weight become remaining weight, not a zero.
 * NFR-GRADE-01: no graded weight means null — never 0, NaN or Infinity.
 */
export function courseGrade(state, courseId) {
  const items = (state.assignments || []).filter((item) => item.courseId === courseId);
  const graded = [];
  const ungraded = [];
  const scoredWithoutWeight = [];
  let plannedWeight = 0;
  let gradedWeight = 0;
  let weightedPercent = 0;

  for (const item of items) {
    const weight = itemWeight(item);
    const percent = itemPercent(item);
    plannedWeight += weight;
    if (percent !== null && weight > 0) {
      graded.push({ item, weight, percent });
      gradedWeight += weight;
      weightedPercent += percent * weight;
    } else if (percent !== null) {
      // FR-GRADE-07: a mark on an unweighted item is kept and reported, never dropped.
      scoredWithoutWeight.push(item);
    } else if (weight > 0) {
      ungraded.push(item);
    }
  }

  const percent = gradedWeight > 0 ? Math.round((weightedPercent / gradedWeight) * 10) / 10 : null;
  // FR-WORK-07: the letter and points come from the student's saved scale.
  const scale = gradeFromPercent(percent, resolveGradingScale(state));

  return {
    percent,
    letter: scale ? scale.letter : '',
    points: scale ? scale.points : null,
    plannedWeight: Math.round(plannedWeight * 10) / 10,
    gradedWeight: Math.round(gradedWeight * 10) / 10,
    remainingWeight: Math.max(0, Math.round((plannedWeight - gradedWeight) * 10) / 10),
    graded,
    ungraded,
    scoredWithoutWeight,
  };
}

export function courseGrades(state) {
  return (state.courses || []).map((course) => ({ course, grade: courseGrade(state, course.id) }));
}

/**
 * FR-GRADE-05: a projection over recorded grades only, credit-weighted, for whatever
 * rows it is given — one term or all of them. Courses without a score are named as
 * excluded rather than counted as zero.
 * Pass rows from `courseGrades(state)` to avoid recomputing them.
 */
export function termGpa(state, rows = null) {
  const list = rows || courseGrades(state);
  const counted = [];
  const excluded = [];
  let credits = 0;
  let points = 0;

  for (const row of list) {
    const courseCredits = Number(row.course.credits) || 0;
    if (row.grade.percent === null) {
      excluded.push(row);
      continue;
    }
    counted.push(row);
    if (courseCredits > 0) {
      credits += courseCredits;
      points += row.grade.points * courseCredits;
    }
  }

  return {
    gpa: credits > 0 ? Math.round((points / credits) * 100) / 100 : null,
    credits,
    counted,
    excluded,
    total: list.length,
  };
}

/** Label used for courses with no stored term (FR-GRADE-08). */
export const NO_TERM_LABEL = 'No term set';

/**
 * FR-GRADE-08: rows grouped by their course's stored term, in the order terms first
 * appear, with unnamed courses last. Each group carries its own GPA.
 */
export function gradeTerms(state, rows = null) {
  const list = rows || courseGrades(state);
  const byTerm = new Map();

  for (const row of list) {
    const term = String(row.course.term || '').trim();
    const key = term || NO_TERM_LABEL;
    if (!byTerm.has(key)) byTerm.set(key, { term: key, named: Boolean(term), rows: [] });
    byTerm.get(key).rows.push(row);
  }

  return [...byTerm.values()]
    .sort((a, b) => (a.named === b.named ? 0 : a.named ? -1 : 1))
    .map((group) => ({ ...group, gpa: termGpa(state, group.rows) }));
}

/**
 * FR-GRADE-09: every counted course across every stored term. A course with no term
 * still counts towards the cumulative figure, and the number of terms is reported.
 */
export function cumulativeGpa(state, rows = null) {
  const list = rows || courseGrades(state);
  const gpa = termGpa(state, list);
  const terms = new Set(
    gpa.counted.map((row) => String(row.course.term || '').trim() || NO_TERM_LABEL),
  );
  return { ...gpa, terms: terms.size };
}

/* ------------------------------------------------------------ custom trackers */

// FR-WORK-08: archived courses keep their grades but leave the timetable and pickers.
export function activeCourses(state) {
  return (state.courses || []).filter((course) => !course.archived);
}

export function archivedCourses(state) {
  return (state.courses || []).filter((course) => course.archived);
}

export function enabledTrackers(state) {
  return (state.customTrackers || []).filter((tracker) => tracker.enabled !== false);
}

export function trackerById(state, id) {
  return (state.customTrackers || []).find((tracker) => tracker.id === id) || null;
}

function trackedValue(state, trackerId, date) {
  let total = 0;
  for (const log of state.trackerLogs || []) {
    if (log.trackerId !== trackerId || log.date !== date) continue;
    total += Number(log.value) || 0;
  }
  return total;
}

/** FR-WORK-11: one day's total for a tracker, summed from stored logs only. */
export function trackerDay(state, trackerId, date = todayISO()) {
  return trackedValue(state, trackerId, date);
}

/** The seven-day total, Monday to Sunday, for one tracker. */
export function trackerWeek(state, trackerId, weekStart = startOfWeek()) {
  const start = startOfWeek(weekStart);
  const end = addDays(start, 6);
  let total = 0;
  for (const log of state.trackerLogs || []) {
    if (log.trackerId !== trackerId) continue;
    if (!inRange(log.date, start, end)) continue;
    total += Number(log.value) || 0;
  }
  return total;
}

/** Today's row for every enabled tracker, ready for the dashboard (FR-WORK-10). */
export function trackerRows(state, today = todayISO()) {
  return enabledTrackers(state).map((tracker) => {
    const todayValue = trackerDay(state, tracker.id, today);
    const weekValue = trackerWeek(state, tracker.id, startOfWeek(today));
    const target = Number(tracker.dailyTarget) || 0;
    return {
      tracker,
      todayValue,
      weekValue,
      target,
      met: tracker.type === 'boolean' ? todayValue > 0 : target > 0 && todayValue >= target,
      progress: tracker.type === 'boolean'
        ? (todayValue > 0 ? 100 : 0)
        : target > 0
          ? pct(todayValue, target)
          : 0,
    };
  });
}
