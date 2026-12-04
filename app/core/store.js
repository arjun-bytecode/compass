// Implements: FR-FOUND-01, FR-FOUND-02, FR-FOUND-03, FR-FOUND-06, FR-FOUND-11,
// NFR-FOUND-01, NFR-FOUND-03, FR-ASST-06, FR-ASST-13, FR-GRADE-01, FR-GRADE-02
// The only writer. Views and the assistant dispatch actions; this module applies
// them through the reducer, persists and notifies subscribers.

import { reduce } from './reducer.js';
import { blankState, sampleState } from '../data/sample.js';
import { isISODate, todayISO } from './format.js';

export const STORAGE_KEY = 'compass.state.v1';
export const STATE_VERSION = 1;

const COLLECTIONS = ['courses', 'assignments', 'projects', 'goals', 'books', 'health', 'logs', 'tasks', 'foodLogs', 'foodCatalog', 'chat', 'library', 'customTrackers', 'trackerLogs'];

function arrayOf(value) {
  return Array.isArray(value) ? value : [];
}

function withIds(list, required = ['id']) {
  return arrayOf(list).filter((item) => item && typeof item === 'object' && required.every((key) => item[key]));
}

export function normalizeState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { error: 'That file is not a Compass backup.' };
  }
  const version = Number(raw.version || 0);
  if (!version) return { error: 'That backup has no version number.' };
  if (version > STATE_VERSION) {
    return { error: `That backup was made by a newer version (v${version}). Update the app first.` };
  }

  const base = blankState();
  const next = {
    ...base,
    ...raw,
    version: STATE_VERSION,
    meta: { ...base.meta, ...(raw.meta || {}) },
    profile: { ...base.profile, ...(raw.profile || {}) },
    settings: {
      ...base.settings,
      ...(raw.settings || {}),
      weekTargets: { ...base.settings.weekTargets, ...(raw.settings?.weekTargets || {}) },
      // FR-WORK-02/03/09: imported files may predate these keys.
      dailyTargets: { ...base.settings.dailyTargets, ...(raw.settings?.dailyTargets || {}) },
      widgets: { ...base.settings.widgets, ...(raw.settings?.widgets || {}) },
      gradingScale:
        raw.settings?.gradingScale && typeof raw.settings.gradingScale === 'object'
          ? raw.settings.gradingScale
          : base.settings.gradingScale,
    },
    flags: { ...base.flags, ...(raw.flags || {}) },
  };

  next.courses = withIds(raw.courses).filter((course) => course.code && course.title);
  next.assignments = withIds(raw.assignments).filter((item) => item.title);
  next.projects = withIds(raw.projects).filter((item) => item.title);
  next.goals = withIds(raw.goals).filter((item) => item.title);
  next.books = withIds(raw.books).filter((item) => item.title);
  next.health = withIds(raw.health).filter((item) => item.kind && item.title);
  next.logs = withIds(raw.logs).filter((item) => item.kind && isISODate(item.date));
  next.chat = withIds(raw.chat).filter((item) => item.role && typeof item.content === 'string');
  if (raw.tasks) next.tasks = withIds(raw.tasks).filter((item) => item.title);
  if (raw.foodLogs) next.foodLogs = withIds(raw.foodLogs).filter((item) => item.foodName && isISODate(item.date));
  if (raw.foodCatalog) next.foodCatalog = withIds(raw.foodCatalog).filter((item) => item.name);
  if (raw.library) {
    next.library = withIds(raw.library).filter((item) => item.id && item.title && typeof item.fileType === 'string');
    next.library = next.library.map((item) => ({
      ...item,
      courseId: typeof item.courseId === 'string' ? item.courseId : null,
      tags: arrayOf(item.tags),
      extractedText: typeof item.extractedText === 'string' ? item.extractedText : '',
      summary: typeof item.summary === 'string' ? item.summary : '',
      keyConcepts: arrayOf(item.keyConcepts).filter((key) => typeof key === 'string'),
      formulasOrTerms: arrayOf(item.formulasOrTerms).filter((formula) => formula && typeof formula === 'object' && typeof formula.term === 'string'),
      flashcards: arrayOf(item.flashcards).filter((card) => card && typeof card === 'object' && typeof card.front === 'string' && typeof card.back === 'string'),
      quiz: arrayOf(item.quiz),
    }));
  }

  if (raw.customTrackers) {
    next.customTrackers = arrayOf(raw.customTrackers)
      .filter((item) => item && item.id && typeof item.name === 'string')
      .map((item) => ({
        id: item.id,
        name: item.name.slice(0, 40),
        unit: typeof item.unit === 'string' ? item.unit.slice(0, 12) : 'count',
        type: item.type === 'boolean' ? 'boolean' : 'number',
        dailyTarget: Number(item.dailyTarget) || 0,
        enabled: item.enabled !== false,
      }));
  }
  if (raw.trackerLogs) {
    next.trackerLogs = arrayOf(raw.trackerLogs)
      .filter((log) => log && log.id && log.trackerId && isISODate(log.date))
      .map((log) => ({
        id: log.id,
        trackerId: log.trackerId,
        date: log.date,
        value: Number(log.value) || 0,
        createdAt: typeof log.createdAt === 'string' ? log.createdAt : '',
      }))
      .filter((log) => (next.customTrackers || []).some((tracker) => tracker.id === log.trackerId));
  }

  for (const key of COLLECTIONS) next[key] = arrayOf(next[key]);

  // FR-WORK-01: files saved before onboarding existed are already the student's own
  // workspace, so they never see the wizard again.
  next.meta = {
    ...next.meta,
    onboarded: raw.meta && 'onboarded' in raw.meta ? Boolean(raw.meta.onboarded) : true,
  };

  next.goals = next.goals.map((goal) => ({
    ...goal,
    milestones: arrayOf(goal.milestones).filter((item) => item && item.title),
    progress: goal.progress === null || goal.progress === undefined ? null : Number(goal.progress) || 0,
  }));

  next.books = next.books.map((book) => ({
    ...book,
    notes: arrayOf(book.notes).filter((note) => note && note.text),
    pagesTotal: Number(book.pagesTotal) || 0,
    pagesRead: Number(book.pagesRead) || 0,
    rating: Number(book.rating) || 0,
  }));

  next.logs = next.logs.map((log) => ({
    ...log,
    minutes: Number(log.minutes) || 0,
    pages: Number(log.pages) || 0,
  }));

  // Grade fields arrive through imports, so coerce them here as well as in the reducer.
  next.assignments = next.assignments.map((item) => {
    const outOf = Number(item.outOf);
    const score = item.score === null || item.score === '' || item.score === undefined
      ? null
      : Number(item.score);
    const weight = Number(item.weight);
    return {
      ...item,
      weight: Number.isFinite(weight) ? Math.min(100, Math.max(0, weight)) : 0,
      outOf: Number.isFinite(outOf) && outOf > 0 ? Math.min(1000, outOf) : 0,
      score: score === null || !Number.isFinite(score) ? null : score,
    };
  });

  return { state: next };
}

class Store {
  constructor() {
    this.state = blankState();
    this.listeners = new Set();
    this.saveTimer = null;
    this.ready = false;
    this.undoSnapshot = null;   // state to restore on undo, or null
    this.undoLabel = '';
    this._undoing = false;
  }

  init() {
    let loaded = null;
    try {
      const cached = window.localStorage.getItem(STORAGE_KEY);
      if (cached) loaded = normalizeState(JSON.parse(cached));
    } catch (error) {
      console.warn('Could not read saved state, starting fresh.', error);
    }

    if (loaded?.state) {
      this.state = loaded.state;
      this.state.meta.updatedAt = this.state.meta.updatedAt || new Date().toISOString();
    } else {
      // FR-WORK-01: a brand-new workspace starts empty and opens the wizard. The
      // sample semester is only loaded through its "Load demo workspace" button.
      this.state = blankState();
      this.persistNow();
    }

    this.ready = true;
    this.bindLifecycle();
    return this.state;
  }

  bindLifecycle() {
    const flush = () => this.persistNow();
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(detail = {}) {
    for (const listener of this.listeners) listener(this.state, detail);
  }

  persistNow() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (error) {
      console.warn('Could not save state.', error);
    }
  }

  scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.persistNow(), 180);
  }

  commit(nextState, summary) {
    // Any ordinary commit invalidates a pending assistant undo, because the store
    // has moved on. An undo commit itself keeps the flag handling local.
    if (!this._undoing) this.undoSnapshot = null;
    this.state = {
      ...nextState,
      meta: { ...nextState.meta, updatedAt: new Date().toISOString() },
    };
    this.scheduleSave();
    this.emit({ summary });
    return { ok: true, summary, error: null };
  }

  dispatch(action) {
    const result = reduce(this.state, action);
    if (result.error) return { ok: false, summary: null, error: result.error };
    return this.commit(result.state, result.summary);
  }

  /** Apply a batch (usually from the assistant) and report per-action failures. */
  applyMany(actions = []) {
    const applied = [];
    const errors = [];
    for (const action of actions) {
      const result = this.dispatch(action);
      if (result.ok) applied.push(result.summary);
      else errors.push(result.error);
    }
    return { applied, errors };
  }

  replaceState(nextState, summary) {
    return this.commit(nextState, summary);
  }

  reset(seed = false) {
    const next = seed ? sampleState() : blankState();
    return this.commit(next, seed ? 'Sample semester loaded' : 'All data cleared');
  }

  /** Register a one-step undo snapshot taken before an assistant turn. */
  pushUndo(snapshot, label = 'last action') {
    if (!snapshot) return;
    try {
      this.undoSnapshot = structuredClone(snapshot);
    } catch {
      this.undoSnapshot = JSON.parse(JSON.stringify(snapshot));
    }
    this.undoLabel = String(label || 'last action').trim();
  }

  canUndo() {
    return this.undoSnapshot !== null;
  }

  /** Restore the snapshot registered by pushUndo, if any. One-shot. */
  undo() {
    if (!this.undoSnapshot) {
      return { ok: false, summary: null, error: 'Nothing to undo.' };
    }
    const snapshot = this.undoSnapshot;
    const label = this.undoLabel || 'last action';
    this.undoSnapshot = null;
    this.undoLabel = '';
    this._undoing = true;
    const result = this.commit(snapshot, `Undid ${label}`);
    this._undoing = false;
    return { ok: true, summary: label, error: null, result };
  }

  exportJSON() {
    return JSON.stringify(this.state, null, 2);
  }

  download() {
    const blob = new Blob([this.exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `compass-backup-${todayISO()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  importText(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { error: 'That file is not valid JSON.' };
    }
    const normalized = normalizeState(parsed);
    if (normalized.error) return normalized;
    normalized.state.flags = { ...normalized.state.flags, showSampleBanner: Boolean(normalized.state.meta.sample) };
    this.commit(normalized.state, 'Backup restored');
    return { ok: true };
  }
}

export const store = new Store();
