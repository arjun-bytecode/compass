// Implements: FR-REV-04, FR-REV-05, FR-ASST-03, FR-ASST-11, FR-GOAL-07, FR-ACAD-07
// Everything the app says about the student is computed here from state. No invented
// numbers, no generic encouragement without a fact behind it.

import {
  addDays,
  daysUntil,
  fmtDate,
  fmtDue,
  fmtMinutes,
  pct,
  plural,
  relativeWords,
  startOfWeek,
  toISO,
  todayISO,
} from '../core/format.js';
import {
  assignmentBuckets,
  atRiskGoals,
  currentBook,
  goalMilestoneCount,
  goalProgress,
  healthWeek,
  readingProgress,
  stalledProjects,
  streakDays,
  upcomingAssignments,
  weeklyStats,
} from '../core/selectors.js';

export function brief(state, now = new Date()) {
  const today = toISO(now);
  const buckets = assignmentBuckets(state, today);
  const upcoming = upcomingAssignments(state, 7, today);
  const stats = weeklyStats(state, startOfWeek(today), today);
  const streak = streakDays(state, today);
  const sentences = [];

  if (buckets.overdue.length) {
    const first = buckets.overdue[0];
    sentences.push(
      `${buckets.overdue.length} ${plural(buckets.overdue.length, 'thing is', 'things are')} overdue — "${first.title}" first.`,
    );
  } else if (upcoming.length) {
    const first = upcoming[0];
    sentences.push(
      `${upcoming.length} ${plural(upcoming.length, 'thing', 'things')} due in the next seven days. Next: "${first.title}", ${fmtDue(first, today).toLowerCase()}.`,
    );
  } else {
    sentences.push('Nothing is due in the next seven days — a good window to work ahead.');
  }

  const pieces = [];
  pieces.push(`${fmtMinutes(stats.studyMinutes)} studied`);
  if (stats.pagesRead) pieces.push(`${stats.pagesRead} pages read`);
  if (stats.sessions) pieces.push(`${stats.sessions} ${plural(stats.sessions, 'session')}`);
  sentences.push(
    `${sentences.length ? 'You have' : 'You'} logged ${listWords(pieces)} this week${streak > 1 ? `, on a ${streak}-day streak` : ''}.`,
  );

  const risk = atRiskGoals(state, today)[0];
  const book = currentBook(state);
  if (risk) {
    sentences.push(
      `"${risk.title}" sits at ${goalProgress(risk)}% with ${Math.max(0, daysUntil(risk.targetDate, today))} days left.`,
    );
  } else if (book && !stats.pagesRead) {
    sentences.push(`"${book.title}" is ${readingProgress(book)}% read and hasn't moved this week.`);
  } else if (!stats.sessions) {
    sentences.push('No movement logged yet this week — one walk or one page still breaks the seal.');
  }

  return sentences.join(' ');
}

function listWords(items) {
  const list = items.filter(Boolean);
  if (!list.length) return 'nothing';
  if (list.length === 1) return list[0];
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

export function nudges(state, today = todayISO()) {
  const out = [];
  const buckets = assignmentBuckets(state, today);

  if (buckets.overdue.length) {
    const first = buckets.overdue[0];
    out.push({
      tone: 'rose',
      icon: 'alert',
      text: `"${first.title}" was due ${fmtDate(first.due).toLowerCase()}. Oldest overdue item wins today.`,
      href: '#/classes',
    });
  }

  const soon = upcomingAssignments(state, 1, today)[0];
  if (soon) {
    const course = (state.courses || []).find((item) => item.id === soon.courseId);
    out.push({
      tone: 'amber',
      icon: 'clock',
      text: `"${soon.title}" is due ${fmtDue(soon, today).toLowerCase()}${course ? ` · ${course.code}` : ''}.`,
      href: '#/classes',
    });
  }

  const risk = atRiskGoals(state, today)[0];
  if (risk) {
    out.push({
      tone: 'amber',
      icon: 'target',
      text: `"${risk.title}" is ${goalProgress(risk)}% done with ${daysUntil(risk.targetDate, today)} days left.`,
      href: '#/goals',
    });
  }

  const week = healthWeek(state, startOfWeek(today));
  if (week.sessionCount < week.sessionTarget) {
    const missing = week.sessionTarget - week.sessionCount;
    out.push({
      tone: week.sessionCount === 0 ? 'rose' : 'amber',
      icon: 'dumbbell',
      text:
        week.sessionCount === 0
          ? 'No sessions logged this week. A 20-minute walk counts.'
          : `${week.sessionCount} of ${week.sessionTarget} sessions logged — ${missing} to go.`,
      href: '#/health',
    });
  }

  const stalled = stalledProjects(state, today)[0];
  if (stalled) {
    const days = stalled.lastTouchedAt ? daysUntil(stalled.lastTouchedAt, today) : null;
    out.push({
      tone: 'amber',
      icon: 'projects',
      text: `"${stalled.title}" hasn't moved in ${days ?? 'a while'} ${plural(days ?? 2, 'day')}.`,
      href: '#/projects',
    });
  }

  const book = currentBook(state);
  if (book) {
    const lastRead = (state.logs || [])
      .filter((log) => log.kind === 'reading' && log.refId === book.id)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    const idle = lastRead ? daysUntil(lastRead.date, today) : null;
    if (idle !== null && idle >= 6 && out.length < 4) {
      out.push({
        tone: 'teal',
        icon: 'book',
        text: `"${book.title}" has been open at ${readingProgress(book)}% for ${idle} days.`,
        href: '#/books',
      });
    }
  }

  if (!out.length) {
    out.push({
      tone: 'teal',
      icon: 'check',
      text: 'Nothing is on fire. Pick one goal milestone and move it.',
      href: '#/goals',
    });
  }

  return out.slice(0, 4);
}

export function focusList(state, today = todayISO()) {
  const items = [];
  const buckets = assignmentBuckets(state, today);

  for (const assignment of [...buckets.overdue, ...buckets.today]) {
    items.push({
      title: assignment.title,
      meta: `${fmtDue(assignment, today)}${assignment.courseId ? ` · ${(state.courses || []).find((c) => c.id === assignment.courseId)?.code || ''}` : ' · Unfiled'}`,
      tone: assignment.due < today ? 'rose' : 'amber',
      href: '#/classes',
    });
  }

  for (const goal of atRiskGoals(state, today)) {
    items.push({
      title: goal.title,
      meta: `${goalProgress(goal)}% with ${daysUntil(goal.targetDate, today)} days left`,
      tone: 'amber',
      href: '#/goals',
    });
  }

  const stalled = stalledProjects(state, today)[0];
  if (stalled) {
    items.push({
      title: stalled.title,
      meta: stalled.lastTouchedAt ? `Last touched ${fmtDate(stalled.lastTouchedAt).toLowerCase()}` : 'Never started',
      tone: 'teal',
      href: '#/projects',
    });
  }

  const book = currentBook(state);
  if (book) {
    items.push({
      title: book.title,
      meta: `${readingProgress(book)}% read · ${readingProgress(book) < 40 ? 'early' : 'in progress'}`,
      tone: 'teal',
      href: '#/books',
    });
  }

  return items.slice(0, 6);
}

export function weeklyNarrative(state, weekStart, today = todayISO()) {
  const stats = weeklyStats(state, weekStart, today);
  const paragraphs = [];

  if (!stats.activeDays) {
    return {
      paragraphs: ['Nothing was logged this week. That is data too — either the week got away, or it is worth starting with one small entry.'],
      empty: true,
      stats,
    };
  }

  const totalMinutes = stats.studyMinutes + stats.projectMinutes + stats.readingMinutes;
  const topCourse = Object.entries(stats.byCourse).sort((a, b) => b[1] - a[1])[0];
  const courseLabel = topCourse
    ? (state.courses || []).find((course) => course.id === topCourse[0])?.code || 'Unfiled'
    : null;

  paragraphs.push(
    `You were active on ${stats.activeDays} of 7 days and logged ${fmtMinutes(totalMinutes)} of focused time.` +
      (topCourse ? ` Most of the study went to ${courseLabel} (${fmtMinutes(topCourse[1])}).` : ''),
  );

  const body = [];
  if (stats.assignmentsDone) body.push(`${stats.assignmentsDone} ${plural(stats.assignmentsDone, 'assignment')} finished`);
  if (stats.pagesRead) body.push(`${stats.pagesRead} pages read`);
  if (stats.sessions) body.push(`${stats.sessions} ${plural(stats.sessions, 'session')} (${fmtMinutes(stats.workoutMinutes)})`);
  if (stats.sleepNights) body.push(`${(stats.sleepHours / stats.sleepNights).toFixed(1)}h average sleep across ${stats.sleepNights} nights`);
  paragraphs.push(body.length ? `${body.join(', ')}.` : 'No coursework, reading or training was logged — only study time.');

  const gaps = [];
  if (!stats.studyMinutes) gaps.push('study time');
  if (!stats.pagesRead) gaps.push('reading');
  if (!stats.sessions) gaps.push('training');
  if (!stats.assignmentsDone) gaps.push('finishing coursework');

  const risk = atRiskGoals(state, addDays(weekStart, 6))[0];
  if (risk) {
    paragraphs.push(
      `"${risk.title}" needs attention: ${goalProgress(risk)}% done with ${daysUntil(risk.targetDate, today)} days left. ${suggestionFor(risk)}`,
    );
  } else if (gaps.length) {
    paragraphs.push(`The thin spot this week was ${gaps[0]}. ${suggestionFor(null, gaps[0])}`);
  } else {
    paragraphs.push('All five areas moved. Repeat the week rather than adding something new.');
  }

  return { paragraphs, empty: false, stats };
}

function suggestionFor(goal, gap) {
  if (goal) {
    const counts = goalMilestoneCount(goal);
    if (counts.total && counts.done < counts.total) {
      return 'Pick the smallest un-ticked milestone and spend 25 minutes on it.';
    }
    return 'Move the progress slider only if something actually changed.';
  }
  const byGap = {
    reading: 'Twenty pages before bed beats a whole book next month.',
    training: 'One session this week is enough to stop the slide.',
    'study time': 'Block one 45-minute study window tomorrow morning.',
    'finishing coursework': 'Clear the smallest open assignment first — momentum is the point.',
  };
  return byGap[gap] || 'Choose one thing and make it concrete.';
}

export function suggestions(state, today = todayISO()) {
  const out = [];
  const upcoming = upcomingAssignments(state, 3, today)[0];
  const courses = state.courses || [];
  const course = upcoming && courses.find((item) => item.id === upcoming.courseId);

  if (upcoming) {
    out.push(
      course
        ? `Log 45 min study for ${course.code}`
        : `"${upcoming.title}" is due ${fmtDue(upcoming, today).toLowerCase()}`,
    );
  }
  const book = currentBook(state);
  if (book) out.push(`Read 20 pages of ${book.title}`);
  if (!out.some((text) => /gym/i.test(text))) out.push('Gym 45 min');
  if (state.goals?.length) out.push('How are my goals doing?');
  out.push("How's my week looking?");

  return [...new Set(out)].slice(0, 4);
}

export function weeklyCopy(state, weekStart, today = todayISO()) {
  const { paragraphs, stats } = weeklyNarrative(state, weekStart, today);
  const range = `${fmtDate(stats.start)} – ${fmtDate(stats.end)}`;
  return [
    `Compass week — ${range}`,
    '',
    `Study: ${fmtMinutes(stats.studyMinutes)}`,
    `Assignments finished: ${stats.assignmentsDone}`,
    `Pages read: ${stats.pagesRead}`,
    `Workout: ${stats.sessions} sessions, ${fmtMinutes(stats.workoutMinutes)}`,
    `Project time: ${fmtMinutes(stats.projectMinutes)}`,
    `Active days: ${stats.activeDays}/7`,
    '',
    ...paragraphs,
  ].join('\n');
}

export function advice(state, today = todayISO()) {
  const out = [];
  const buckets = assignmentBuckets(state, today);
  const stats = weeklyStats(state, startOfWeek(today), today);
  const health = healthWeek(state, startOfWeek(today));
  const risk = atRiskGoals(state, today)[0];
  const stalled = stalledProjects(state, today)[0];
  const book = currentBook(state);
  const streak = streakDays(state, today);

  if (buckets.overdue.length) {
    out.push({ title: 'Clear the oldest overdue item first', body: `"${buckets.overdue[0].title}" is overdue. Finishing one beats planning five.`, tone: 'rose', href: '#/classes' });
  }
  if (risk) {
    out.push({ title: 'Protect goal time', body: `"${risk.title}" is ${goalProgress(risk)}% done with ${daysUntil(risk.targetDate, today)} days left. Block 25 minutes today.`, tone: 'amber', href: '#/goals' });
  }
  if (stalled) {
    out.push({ title: 'Touch the stalled project', body: `"${stalled.title}" has not moved recently. One small commit reopens momentum.`, tone: 'amber', href: '#/projects' });
  }
  if (health.sessionCount < health.sessionTarget) {
    out.push({ title: 'One session still counts', body: `${health.sessionCount} of ${health.sessionTarget} sessions this week. A 20-minute walk closes the gap.`, tone: 'teal', href: '#/health' });
  }
  if (book && !stats.pagesRead) {
    out.push({ title: 'Read a few pages', body: `"${book.title}" is ${readingProgress(book)}% read and idle this week. Twenty pages before bed.`, tone: 'teal', href: '#/books' });
  }
  if (streak >= 3) {
    out.push({ title: 'Keep the streak alive', body: `${streak} days in a row. Log one small thing today to keep it going.`, tone: 'teal', href: '#/today' });
  }
  if (!out.length) {
    out.push({ title: 'You are in good shape', body: 'No overdue work, no at-risk goals. Pick one milestone and move it forward.', tone: 'teal', href: '#/goals' });
  }
  return out.slice(0, 4);
}

export { relativeWords, pct };
