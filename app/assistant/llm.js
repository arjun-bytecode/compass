// Implements: FR-ASST-09, FR-ASST-10, FR-LIB-11, NFR-ASST-02
// Optional model bridge client. Sends a digest, never the store. Any failure is
// swallowed and reported as "unavailable" so the local engine answers instead.

import { startOfWeek, todayISO } from '../core/format.js';
import {
  enabledTrackers,
  openAssignments,
  trackerRows,
  weeklyStats,
} from '../core/selectors.js';

const TIMEOUT_MS = 20000;
let cachedStatus = null;

export async function bridgeStatus({ force = false } = {}) {
  if (cachedStatus && !force) return cachedStatus;
  try {
    const response = await fetch('/api/ai-status', { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error('bridge off');
    const data = await response.json();
    cachedStatus = {
      available: Boolean(data.available),
      model: String(data.model || ''),
      base: String(data.base || ''),
    };
  } catch {
    cachedStatus = { available: false, model: '', base: '' };
  }
  return cachedStatus;
}

export function resetBridgeStatus() {
  cachedStatus = null;
}

/** A compact, read-only view of state for the model. No notes, no chat history. */
export function stateDigest(state, today = todayISO()) {
  const stats = weeklyStats(state, startOfWeek(today), today);
  return {
    today,
    profile: { name: state.profile?.name || '', term: state.profile?.term || '' },
    courses: (state.courses || []).map(({ id, code, title, archived }) => ({ id, code, title, archived: Boolean(archived) })),
    // FR-WORK-12: the model may only log to trackers that exist and are switched on.
    gradingScale: state.settings?.gradingScale?.preset || 'gpa4',
    trackers: trackerRows(state).map((row) => ({
      id: row.tracker.id,
      name: row.tracker.name,
      unit: row.tracker.unit,
      type: row.tracker.type,
      dailyTarget: row.tracker.dailyTarget,
      today: row.todayValue,
      week: row.weekValue,
    })),
    customTrackerCount: enabledTrackers(state).length,
    openAssignments: openAssignments(state).map(({ id, courseId, title, kind, due, dueTime }) => ({
      id,
      courseId,
      title,
      kind,
      due,
      dueTime,
    })),
    books: (state.books || []).map(({ id, title, author, status, pagesRead, pagesTotal }) => ({
      id,
      title,
      author,
      status,
      pagesRead,
      pagesTotal,
    })),
    projects: (state.projects || []).map(({ id, title, status, nextAction }) => ({
      id,
      title,
      status,
      nextAction,
    })),
    goals: (state.goals || []).map(({ id, title, horizon, domain, targetDate, status, milestones, progress }) => ({
      id,
      title,
      horizon,
      domain,
      targetDate,
      status,
      progress,
      milestones: (milestones || []).map(({ id, title, done }) => ({ id, title, done })),
    })),
    library: (state.library || []).map(({ id, title, summary }) => ({ id, title, summary })),
    week: {
      studyMinutes: stats.studyMinutes,
      sessions: stats.sessions,
      pagesRead: stats.pagesRead,
      assignmentsDone: stats.assignmentsDone,
      streakCapableDays: stats.activeDays,
    },
  };
}

export async function askModel(message, state, history = []) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch('/api/assistant', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        message,
        digest: stateDigest(state),
        history: (history || [])
          .filter((item) => item.role === 'user' || item.role === 'assistant')
          .slice(-6)
          .map((item) => ({ role: item.role, content: String(item.content).slice(0, 600) })),
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || `Bridge responded ${response.status}`);
      error.status = response.status;
      error.body = JSON.stringify(data);
      throw error;
    }
    if (!data.reply || typeof data.reply !== 'string') throw new Error('Bridge returned no reply');

    return {
      reply: data.reply.slice(0, 4000),
      actions: Array.isArray(data.actions) ? data.actions.slice(0, 8) : [],
      source: 'model',
      model: String(data.model || ''),
    };
  } finally {
    clearTimeout(timer);
  }
}
