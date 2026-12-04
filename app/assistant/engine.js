// Implements: FR-ASST-02, FR-ASST-03, FR-ASST-04, FR-ASST-05, FR-ASST-06,
// FR-ASST-08, NFR-ASST-01, NFR-ASST-04, FR-ASST-14, FR-ASST-15, FR-ASST-16
// FR-HLTH-08, FR-HLTH-09, FR-HLTH-10, FR-TASKS-01, FR-TASKS-02, FR-TASKS-03,
// FR-TASKS-04, FR-TASKS-05
//
// interpret(message, state, now) -> { reply, actions, source, confidence }
// Pure: reads state, computes replies, emits the shared action contract. The caller
// validates every action through the reducer, so a bad parse cannot corrupt anything.

import {
  addDays,
  daysUntil,
  fmtDate,
  fmtDue,
  fmtMinutes,
  fmtTime,
  pct,
  plural,
  startOfWeek,
  todayISO,
  toISO,
} from '../core/format.js';
import {
  assignmentBuckets,
  atRiskGoals,
  enabledTrackers,
  currentBook,
  goalProgress,
  healthWeek,
  readingProgress,
  streakDays,
  todaysClasses,
  upcomingAssignments,
  weeklyStats,
} from '../core/selectors.js';
import { brief, focusList } from './insights.js';
import { knownFoods, lookupFood } from '../data/nutrition.js';
import {
  capitalise,
  extractQuoted,
  matchEntity,
  normalise,
  parseDate,
  parseDuration,
  parsePages,
  parsePercent,
  parseSleepHours,
  parseWeight,
  sentenceDate,
  stripDates,
  stripEntity,
  stripLead,
  tokens,
} from './nlu.js';

const KIND_LABELS = {
  homework: 'Homework',
  essay: 'Essay',
  exam: 'Exam',
  quiz: 'Quiz',
  project: 'Project',
  reading: 'Reading',
};

const ACTIVITY_PATTERNS = [
  [/football|soccer/, 'Football', 'sport'],
  [/cricket/, 'Cricket', 'sport'],
  [/basketball/, 'Basketball', 'sport'],
  [/badminton/, 'Badminton', 'sport'],
  [/tennis/, 'Tennis', 'sport'],
  [/volleyball/, 'Volleyball', 'sport'],
  [/hockey/, 'Hockey', 'sport'],
  [/athletics|track/, 'Athletics', 'sport'],
  [/swim|swam/, 'Swim', 'workout'],
  [/run|ran|jog/, 'Run', 'workout'],
  [/gym|lift|weights|workout|work out/, 'Gym', 'workout'],
  [/yoga/, 'Yoga', 'workout'],
  [/pilates|mobility|stretch/, 'Mobility', 'workout'],
  [/cycle|cycling|bike|biked/, 'Cycling', 'workout'],
  [/hike|hiked/, 'Hike', 'workout'],
  [/walk|walked/, 'Walk', 'workout'],
];

const QUESTION_START = /^(what|what's|whats|how|how's|hows|when|where|which|who|why|show|list|do i|did i|am i|can you|tell me|give me|any)\b/;
const ACTION_START = /^(add|log|logged|create|new|start|mark|tick|set|update|note|put|remind|i)\b/;

const HEALTH_WORDS = /\b(gym|workout|worked out|work out|lift|lifting|weights?|run|ran|running|jog|jogged|swim|swam|swimming|yoga|pilates|stretch|football|cricket|basketball|badminton|tennis|volleyball|athletics|sport|match|cycle|cycled|cycling|bike|walk|walked|hike|hiked|slept|sleep|nap|meal|ate|eat|breakfast|lunch|dinner|snack|diet|weigh|weighed|kg|lbs)\b/;
// Task and food intents for the local engine (spec 008 and spec 005).

const TASK_COMMAND_RE = /^\s*(?:schedule task|create task|add task)\s*[:\-]?\s*(.*)$/i;
const FOOD_LOG_RE = /^\s*(?:log|ate|had|food)\s+(\d+(?:\.\d+)?)\s+(.+)$/i;
const FOOD_QTY_RE = /^\s*(?:log|ate|had|food)\s+(\d+(?:\.\d+)?)\s*$/i;
const FOOD_WORD_RE = /\b(apple|banana|bread|rice|milk|chicken breast|egg|orange|potato|tomato|salad|pasta|coffee|yoghurt|yogurt)s?\b/i;

function isFoodTrigger(text) {
  return (
    /^(?:log|ate|had|food)\s+\d/i.test(text) ||
    (/^\d+\s/.test(text) && FOOD_WORD_RE.test(text)) ||
    (/^(?:log|ate|had)\s+/.test(text) && FOOD_WORD_RE.test(text))
  );
}

function clockToHHMM(raw) {
  const value = String(raw).trim();
  if (/^\d{1,2}:\d{2}$/.test(value)) return value;
  const match = value.match(/^(\d{1,2})\s*(am|pm)?$/i);
  if (!match) return null;
  let hour = Number(match[1]) % 12;
  if (match[2] && match[2].toLowerCase() === 'pm') hour += 12;
  return `${String(hour).padStart(2, '0')}:00`;
}

function hhmmToMinutes(hhmm) {
  const parts = String(hhmm).split(':').map(Number);
  return parts[0] * 60 + parts[1];
}

function minutesToHHMM(total) {
  const minutes = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function taskSlotFrom(text) {
  const range = text.match(/\s+at\s+(\d{1,2}:\d{2})\s+to\s+(\d{1,2}:\d{2})/i);
  if (range) return { start: range[1], end: range[2] };
  const forDur = text.match(/\s+at\s+(\S+)\s+for\s+(\d+(?:\.\d+)?)\s*(min|mins|minutes|m|hour|hours)\b/i);
  if (forDur) {
    const start = clockToHHMM(forDur[1]);
    if (!start) return null;
    const count = Number(forDur[2]);
    const unit = forDur[3].replace(/s$/, '');
    const minutes = unit.startsWith('hour') ? count * 60 : count;
    return { start, end: minutesToHHMM(hhmmToMinutes(start) + minutes) };
  }
  return null;
}

function stripTaskTail(text) {
  return String(text)
    .replace(/\s+by\s+[^,]+$/i, '')
    .replace(/\s+at\s+[^,]+$/i, '')
    .replace(/\s+(for|to)\s+[^,]+$/i, '')
    .trim();
}

function inferTaskDomain(text, state) {
  if (/\b(project|portfolio|repo|website|app)\b/i.test(text)) return 'projects';
  if (/\b(goal|milestone)\b/i.test(text)) return 'goals';
  if (/\b(book|reading|novel)\b/i.test(text)) return 'books';
  if (/\b(gym|health|run|sleep|diet|nutrition)\b/i.test(text)) return 'health';
  const course = matchEntity(text, state.courses || [], { fields: ['title', 'code'], codeField: 'code', threshold: 4 })?.item;
  if (course) return 'classes';
  const project = matchEntity(text, state.projects || [], { fields: ['title'], codeField: '', threshold: 4 })?.item;
  if (project) return 'projects';
  const goal = matchEntity(text, state.goals || [], { fields: ['title'], codeField: '', threshold: 4 })?.item;
  if (goal) return 'goals';
  const book = matchEntity(text, state.books || [], { fields: ['title'], codeField: '', threshold: 4 })?.item;
  if (book) return 'books';
  return null;
}

function parseTask(text) {
  const match = String(text).match(TASK_COMMAND_RE);
  if (!match) return null;
  let rest = match[1].trim();
  let dueAt = null;
  let slot = null;
  const by = rest.match(/\s+by\s+(.+)$/i);
  if (by) {
    const parsed = parseDate(by[1]);
    if (parsed.due) dueAt = parsed.due;
    rest = rest.slice(0, by.index).trim();
  }
  slot = taskSlotFrom(rest);
  rest = stripTaskTail(rest);
  let title = stripDates(rest).replace(/\s+/g, ' ').replace(/^[\s:,-]+|[\s:,-]+$/g, '').trim();
  const quoted = extractQuoted(title);
  if (quoted) title = quoted;
  else if (title) title = capitalise(title.replace(/[.?!]+$/, '').trim());
  if (!title) return null;
  return { title, dueAt, slot };
}

function taskFromParsed(parsed, domain) {
  return {
    type: 'task.create',
    title: parsed.title,
    domain,
    dueAt: parsed.dueAt || '',
    scheduledStart: parsed.slot ? parsed.slot.start : '',
    scheduledEnd: parsed.slot ? parsed.slot.end : '',
    status: 'pending',
    createdFrom: 'chat',
  };
}

function taskHandler(text, raw, state, today) {
  const parsed = parseTask(text);
  if (!parsed || !parsed.title) {
    const by = String(text).match(/\s+by\s+(.+)$/i);
    const due = by ? parseDate(by[1]).due : null;
    const slot = taskSlotFrom(text);
    return pause('What should the task be called?', {
      missing: 'task-title',
      values: {
        dueAt: due || '',
        scheduledStart: slot ? slot.start : '',
        scheduledEnd: slot ? slot.end : '',
      },
    });
  }
  const domain = inferTaskDomain(text, state) || 'classes';
  const action = taskFromParsed(parsed, domain);
  action.confirm = true;
  const lines = [`Task "${parsed.title}"`, `Domain: ${domain}`];
  if (parsed.dueAt) lines.push(`Due ${parsed.dueAt}`);
  if (parsed.slot) lines.push(`${parsed.slot.start} to ${parsed.slot.end}`);
  return result(lines.join(' · ') + '.', [action]);
}

function parseFoodIntent(text) {
  let match = String(text).match(FOOD_LOG_RE);
  if (match) return { quantity: Number(match[1]), foodName: match[2].trim() };
  match = String(text).match(/^\s*(\d+(?:\.\d+)?)\s+(.+)$/);
  if (match) return { quantity: Number(match[1]), foodName: match[2].trim() };
  match = String(text).match(FOOD_QTY_RE);
  if (match) return { quantity: Number(match[1]), foodName: '' };
  match = String(text).match(/^\s*(?:log|ate|had|food)\s+(.+)$/i);
  if (match) return { quantity: null, foodName: match[1].trim() };
  return null;
}

function foodHandler(text, raw, state, today) {
  const parsed = parseFoodIntent(text);
  if (!parsed || !parsed.foodName) return null;
  const mealType = /breakfast|lunch|dinner|snack/.exec(text)?.[0]?.toLowerCase() || 'snack';
  const entry = lookupFood(parsed.foodName);
  if (!entry) {
    return ask(`I do not know "${parsed.foodName}". Known foods: ${knownFoods().join(', ')}.`);
  }
  if (!parsed.quantity) {
    return pause(`How much ${entry.name.toLowerCase()}? Give a number, for example 2.`, {
      missing: 'food-quantity',
      values: { foodName: entry.name, mealType, date: today },
    });
  }
  return result(`Logged ${parsed.quantity} ${entry.name.toLowerCase()}.`, [
    {
      type: 'food.log',
      date: today,
      foodName: entry.name,
      quantity: parsed.quantity,
      unit: 'g',
      mealType,
    },
  ]);
}

// FR-WORK-12: "solved 3 LeetCode problems" and "hit 120g protein" land on the
// student's own trackers. Matched by name words, so a renamed tracker still works.
function trackerHandler(text, state, today) {
  const trackers = enabledTrackers(state).slice().sort((a, b) => b.name.length - a.name.length);
  for (const tracker of trackers) {
    const words = String(tracker.name)
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 2 && !['the', 'and', 'for'].includes(word));
    const aliases = words.length ? words : [String(tracker.name).toLowerCase()];
    if (!aliases.some((word) => text.includes(word))) continue;

    if (tracker.type === 'boolean' || /\b(did|done|finished|completed|ticked)\b/.test(text)) {
      return result(`Marked ${tracker.name} done for today.`, [
        { type: 'tracker.log', trackerId: tracker.id, value: 1, date: today },
      ]);
    }

    const match = text.match(/(\d+(?:\.\d+)?)/);
    if (!match) {
      return ask(`How many ${tracker.unit || 'units'} of ${tracker.name}? Give a number, for example 3.`);
    }
    const value = Number(match[1]);
    if (!Number.isFinite(value) || value < 0) {
      return ask(`How many ${tracker.unit || 'units'} of ${tracker.name}?`);
    }
    return result(`Logged ${value} ${tracker.unit} \u00b7 ${tracker.name}.`, [
      { type: 'tracker.log', trackerId: tracker.id, value, date: today },
    ]);
  }
  return null;
}

function conversationClear() {
  return { type: 'chat.setContext', missing: null };
}

function pause(reply, conversation) {
  return result(reply, [
    {
      type: 'chat.setContext',
      missing: conversation.missing,
      values: conversation.values || {},
    },
  ]);
}

function resumeConversation(conversation, raw, state) {
  const values = conversation.values || {};

  if (conversation.missing === 'task-title') {
    const title = capitalise(
      String(raw)
        .replace(/^[\s"']+|[\s"'.?!]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    );
    if (!title) return ask('What should the task be called?');
    const domain = inferTaskDomain(`${title} ${raw}`, state) || 'classes';
    const slot = values.scheduledStart
      ? { start: values.scheduledStart, end: values.scheduledEnd }
      : null;
    const action = taskFromParsed({ title, dueAt: values.dueAt || null, slot }, domain);
    action.confirm = true;
    const lines = [`Task "${title}"`, `Domain: ${domain}`];
    if (values.dueAt) lines.push(`Due ${values.dueAt}`);
    if (slot) lines.push(`${slot.start} to ${slot.end}`);
    return result(lines.join(' \u00b7 ') + '.', [action, conversationClear()]);
  }

  if (conversation.missing === 'food-quantity') {
    const match = String(raw).match(/\d+(?:\.\d+)?/);
    const quantity = match ? Number(match[0]) : 0;
    const name = String(values.foodName || 'food').toLowerCase();
    if (!quantity) return ask(`How much ${name}? Give a number, for example 2.`);
    return result(`Logged ${quantity} ${name}.`, [
      {
        type: 'food.log',
        date: values.date || toISO(new Date()),
        foodName: values.foodName,
        quantity,
        unit: 'g',
        mealType: values.mealType || 'snack',
      },
      conversationClear(),
    ]);
  }

  return null;
}

const READING_WORDS = /\b(read|reading|pages?|book|novel|chapter|shelf)\b/;
const STUDY_WORDS = /\b(stud(y|ied|ying|ies)|revis(e|ed|ing)|cram|crammed|prep|prepped|preparing|practice)\b/;
const ASSIGNMENT_WORDS = /\b(exam|quiz|assignment|homework|hw|essay|report|presentation|submission|deadline|midterm|viva|lab)\b|\bdue\b/;

function result(reply, actions = []) {
  return { reply, actions, source: 'local', confidence: actions.length ? 0.92 : 0.72 };
}

function ask(reply) {
  return { reply, actions: [], source: 'local', confidence: 0.5 };
}

function courseCode(state, id) {
  return (state.courses || []).find((course) => course.id === id)?.code || null;
}

function courseOptions(state) {
  const codes = (state.courses || []).slice(0, 5).map((course) => course.code);
  return codes.length ? codes.join(', ') : 'add a class first';
}

function weekStudyTotal(state, today) {
  return weeklyStats(state, startOfWeek(today), today).studyMinutes;
}

export function interpret(message, state, now = new Date()) {
  const raw = String(message || '').trim();
  if (!raw) return ask('Say something first — even "gym 30 min" counts.');

  const today = toISO(now);
  const text = normalise(raw);

  if (/^(hi|hey|hello|yo|namaste|good (morning|afternoon|evening))\b/.test(text)) {
    return result(`${brief(state, now)}\n\nWhat did you get done?`, []);
  }

  if (/^(help|commands|what can you do)\b/.test(text)) return result(helpText(), []);

  if (isQuestion(text)) return answerQuestion(text, state, today, now);

  const completion = completeSomething(text, state, today);
  if (completion) return completion;

  if (state.conversation && state.conversation.missing) {
    const resumed = resumeConversation(state.conversation, raw, state);
    if (resumed) return resumed;
  }

  if (TASK_COMMAND_RE.test(text)) {
    const taskResult = taskHandler(text, raw, state, today);
    if (taskResult) return taskResult;
  }

  if (isFoodTrigger(text)) {
    const foodResult = foodHandler(text, raw, state, today);
    if (foodResult) return foodResult;
  }

  if (READING_WORDS.test(text) && !/\bstudy|exam|assignment|homework\b/.test(text)) {
    const reading = readingHandler(text, raw, state, today);
    if (reading) return reading;
  }

  if (HEALTH_WORDS.test(text)) {
    const health = healthHandler(text, raw, state, today);
    if (health) return health;
  }

  if (SUBJECT_STUDY.test(text) || (parseDuration(text) && !ASSIGNMENT_WORDS.test(text) && matchCourse(text, state))) {
    const study = studyHandler(text, state, today);
    if (study) return study;
  }

  if (ASSIGNMENT_WORDS.test(text)) {
    const assignment = assignmentHandler(text, raw, state, today);
    if (assignment) return assignment;
  }

  if (/\b(goal|objective|milestone|i want to|aim to|someday)\b/.test(text)) {
    const goal = goalHandler(text, raw, state, today);
    if (goal) return goal;
  }

  if (/\b(project|building|ship it|next action|idea)\b/.test(text)) {
    const project = projectHandler(text, raw, state, today);
    if (project) return project;
  }

  const tracker = trackerHandler(text, state, today);
  if (tracker) return tracker;

  const fallbackStudy = studyHandler(text, state, today, { soft: true });
  if (fallbackStudy) return fallbackStudy;

  return {
    reply:
      "I couldn't map that to anything yet. Try one of these:\n" +
      '• "studied 45 min for CS201"\n' +
      '• "read 30 pages of Dune"\n' +
      '• "gym 45 min hard"\n' +
      '• "exam next friday"\n' +
      '• "goal: run a 10k by March"',
    actions: [],
    source: 'local',
    confidence: 0.15,
  };
}

const SUBJECT_STUDY = /\bstud(y|ied|ying|ies)|revis(e|ed|ing)|cram(m?ed)?|prep(ped|aring)?|practice problems\b/;

function isQuestion(text) {
  if (QUESTION_START.test(text)) return true;
  if (text.endsWith('?') && !ACTION_START.test(text)) return true;
  return false;
}

function matchCourse(text, state) {
  return matchEntity(text, state.courses || [], { fields: ['title'], codeField: 'code', threshold: 3 })?.item || null;
}

/* ------------------------------------------------------------- completions */

function completeSomething(text, state, today) {
  if (!/\b(finished|completed|done with|submitted|handed in|turned in)\b/.test(text)) return null;

  const open = (state.assignments || []).filter((item) => item.status !== 'done');
  const assignment = matchEntity(text, open, { fields: ['title'], codeField: '', threshold: 3 })?.item;
  if (assignment) {
    const course = courseCode(state, assignment.courseId);
    const left = open.length - 1;
    return result(
      `Done: "${assignment.title}"${course ? ` · ${course}` : ''}. ${left ? `${left} open ${plural(left, 'item')} left.` : 'Nothing open — clean slate.'}`,
      [{ type: 'assignment.complete', id: assignment.id, date: today }],
    );
  }

  const book = matchEntity(text, state.books || [], { fields: ['title', 'author'], codeField: '', threshold: 3 })?.item;
  if (book) {
    return result(`Marked "${book.title}" as finished. Worth adding a rating on the shelf.`, [
      { type: 'book.update', id: book.id, status: 'finished' },
    ]);
  }

  const project = matchEntity(text, state.projects || [], { fields: ['title'], codeField: '', threshold: 3 })?.item;
  if (project) {
    return result(`Closed project "${project.title}".`, [
      { type: 'project.update', id: project.id, status: 'done' },
    ]);
  }

  return null;
}

/* ------------------------------------------------------------------ study */

function studyHandler(text, state, today, { soft = false } = {}) {
  const minutes = parseDuration(text);
  let course = matchCourse(text, state);
  if (!course && (state.courses || []).length === 1) course = state.courses[0];

  if (!course) {
    if (soft) return null;
    if (!(state.courses || []).length) {
      return ask('You have no classes yet. Add one from Classes, then tell me "studied 45 min for CS201".');
    }
    return ask(`Which class was that for? I know ${courseOptions(state)}.`);
  }

  if (!minutes) {
    if (soft) return null;
    return ask(`How long did you study ${course.code}? Try "studied 45 min for ${course.code}".`);
  }

  const date = parseDate(text, new Date(`${today}T12:00:00`)).due || today;
  const total = weekStudyTotal(state, today) + minutes;
  const target = Number(state.settings?.weekTargets?.studyMinutes) || 600;
  const remaining = Math.max(0, target - total);
  const tail = remaining
    ? `${fmtMinutes(total)} this week — ${fmtMinutes(remaining)} to your ${fmtMinutes(target)} target.`
    : `${fmtMinutes(total)} this week, past your ${fmtMinutes(target)} target.`;

  return result(`Logged ${fmtMinutes(minutes)} for ${course.code}. ${tail}`, [
    { type: 'study.log', courseId: course.id, minutes, date },
  ]);
}

/* ---------------------------------------------------------------- reading */

function readingHandler(text, raw, state, today) {
  const pages = parsePages(text);
  const minutes = parseDuration(text);

  if (/\b(add|new|recommend|want to read|to read|to-read)\b/.test(text) && /\bbook\b/.test(text)) {
    return addBook(raw, text, state);
  }

  const match = matchEntity(text, state.books || [], { fields: ['title', 'author'], codeField: '', threshold: 3 })?.item;

  if (!match) {
    if (!(state.books || []).length) {
      return ask('Your shelf is empty. Tell me a book — "add book The Pragmatic Programmer" — and I will start it.');
    }
    const reading = (state.books || []).filter((book) => book.status === 'reading');
    if (reading.length === 1 && (pages || minutes)) {
      return logReading(reading[0], { pages, minutes }, today, state);
    }
    return ask(
      `Which book? On the go: ${(state.books || []).slice(0, 3).map((book) => `"${book.title}"`).join(', ')}.`,
    );
  }

  if (/\b(start|started|starting|begin|began|pick(ed)? up)\b/.test(text) && !pages && !minutes) {
    return result(`"${match.title}" is now on your reading pile.`, [
      { type: 'book.update', id: match.id, status: 'reading' },
    ]);
  }

  if (/\b(finish|finished|complete[ds]?)\b/.test(text) && !pages) {
    return result(`Marked "${match.title}" as finished.`, [
      { type: 'book.update', id: match.id, status: 'finished' },
    ]);
  }

  if (!pages && !minutes) {
    return ask(`How much of "${match.title}" did you read? Try "read 20 pages" or "read 25 min".`);
  }

  return logReading(match, { pages, minutes }, today, state);
}

function logReading(book, { pages = 0, minutes = 0 }, today, state) {
  const next = Number(book.pagesRead) + (pages || 0);
  const clamped = book.pagesTotal ? Math.min(book.pagesTotal, next) : next;
  const progress = book.pagesTotal ? pct(clamped, book.pagesTotal) : null;
  const finished = book.pagesTotal && clamped >= book.pagesTotal;
  const amount = pages ? `${pages} pages` : fmtMinutes(minutes);

  const tail = finished
    ? `That's the last page — finished.`
    : progress !== null
      ? `Now ${progress}% (${clamped}/${book.pagesTotal}).`
      : `${clamped} pages read.`;

  return result(
    `Read ${amount} of "${book.title}". ${tail}`,
    [{ type: 'book.log', bookId: book.id, pages, minutes, date: today }],
  );
}

function addBook(raw, text, state) {
  const quoted = extractQuoted(raw);
  let title = quoted;
  if (!title) {
    title = stripLead(raw, [
      /^(add|new|start|recommend)\s+(me\s+)?(a\s+)?(new\s+)?book\s*(to read)?\s*[:\-]?\s*/i,
      /^book\s*[:\-]\s*/i,
      /^i want to read\s+/i,
      /^(read|reading)\s+/i,
    ]);
    title = title.replace(/\bby\s+.*$/i, '').replace(/\bdue\b.*$/i, '').replace(/\s+/g, ' ').trim();
  }
  title = capitalise(title.replace(/[.?!]+$/, '').trim());
  if (!title) return ask('What is the book called? Try: add book "The Pragmatic Programmer" by Hunt.');

  const authorMatch = raw.match(/\bby\s+([A-Za-z.'-]+(?:\s+[A-Za-z.'-]+){0,3})/i);
  const author = authorMatch ? authorMatch[1].trim() : '';
  const pagesTotal = parsePages(text) || 0;
  if ((state.books || []).some((book) => normalise(book.title) === normalise(title))) {
    return ask(`"${title}" is already on your shelf.`);
  }

  return result(
    `Added "${title}"${author ? ` by ${author}` : ''} to the shelf${pagesTotal ? ` (${pagesTotal} pages)` : ''}.`,
    [{ type: 'book.create', title, author, pagesTotal, status: 'to-read' }],
  );
}

/* ----------------------------------------------------------------- health */

function healthHandler(text, raw, state, today) {
  let kind = 'workout';
  if (/\b(sleep|slept|nap|bedtime)\b/.test(text)) kind = 'sleep';
  else if (/\b(weigh|weighed|weight)\b/.test(text) && /\d/.test(text)) kind = 'weigh-in';
  else if (/\b(meal|ate|eat|breakfast|lunch|dinner|snack|diet|food)\b/.test(text)) kind = 'meal';

  let title = '';
  for (const [pattern, name, activityKind] of ACTIVITY_PATTERNS) {
    if (pattern.test(text)) {
      title = name;
      if (kind === 'workout' && activityKind === 'sport') kind = 'sport';
      break;
    }
  }
  if (!title) {
    if (kind === 'sport') title = 'Sport';
    else if (kind === 'workout') title = 'Workout';
  }

  if (kind === 'sleep') {
    const hours = parseSleepHours(text);
    if (!hours) return ask('How many hours did you sleep? Try "slept 7.5 hours".');
    const week = healthWeek(state, startOfWeek(today));
    const nights = week.sleepNights + 1;
    const total = week.sleepHours + hours;
    return result(`Logged ${hours}h of sleep. Average is now ${(total / nights).toFixed(1)}h across ${nights} ${plural(nights, 'night')}.`, [
      {
        type: 'health.log',
        kind: 'sleep',
        title: 'Sleep',
        value: hours,
        unit: 'h',
        date: today,
        note: '',
      },
    ]);
  }

  if (kind === 'weigh-in') {
    const weight = parseWeight(text);
    if (!weight) return ask('What weight should I log? Try "weighed 72.4 kg".');
    const previous = (state.health || [])
      .filter((entry) => entry.kind === 'weigh-in' && Number(entry.value) > 0)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .pop();
    let tail = '';
    if (previous && previous.unit === weight.unit) {
      const delta = Math.round((weight.value - Number(previous.value)) * 10) / 10;
      tail = delta === 0 ? ' Same as last time.' : ` ${delta > 0 ? 'Up' : 'Down'} ${Math.abs(delta)}${weight.unit} since last weigh-in.`;
    }
    return result(`Logged ${weight.value}${weight.unit}.${tail}`, [
      { type: 'health.log', kind: 'weigh-in', title: 'Weigh-in', value: weight.value, unit: weight.unit, date: today },
    ]);
  }

  if (kind === 'meal') {
    if (/\bbreakfast\b/.test(text)) title = 'Breakfast';
    else if (/\blunch\b/.test(text)) title = 'Lunch';
    else if (/\bdinner\b/.test(text)) title = 'Dinner';
    else if (/\bsnack\b/.test(text)) title = 'Snack';
    else title = title || 'Meal';
    let quality = 'ok';
    if (/\b(good|healthy|clean|protein|salad|fruit|veg|vegetables|home.?cooked)\b/.test(text)) quality = 'good';
    if (/\b(junk|fried|sugary|heavy|binge|fast food|takeaway|takeout)\b/.test(text)) quality = 'poor';
    return result(`Logged ${title.toLowerCase()} · ${quality}. Quality is descriptive, not a score.`, [
      { type: 'health.log', kind: 'meal', title, quality, date: today },
    ]);
  }

  const minutes = parseDuration(text) || 0;
  let intensity = '';
  if (/\b(hard|intense|brutal|heavy|all out)\b/.test(text)) intensity = 'hard';
  else if (/\b(easy|light|gentle|recovery)\b/.test(text)) intensity = 'easy';
  else if (/\b(moderate|steady|normal)\b/.test(text)) intensity = 'moderate';

  const week = healthWeek(state, startOfWeek(today));
  const sessions = week.sessionCount + 1;
  const target = week.sessionTarget;
  const tail = minutes
    ? `${sessions} of ${target} sessions this week.`
    : `${sessions} of ${target} sessions this week — add the duration next time if you want the minutes.`;

  return result(
    `Logged ${title.toLowerCase()}${minutes ? ` · ${fmtMinutes(minutes)}` : ''}${intensity ? ` (${intensity})` : ''}. ${tail}`,
    [
      {
        type: 'health.log',
        kind: kind === 'meal' ? 'meal' : kind,
        title,
        minutes,
        intensity,
        date: today,
        note: '',
      },
    ],
  );
}

/* ------------------------------------------------------------ assignments */

function assignmentHandler(text, raw, state, today) {
  if (/\b(complete|completed|finish|finished|submit|submitted)\b/.test(text)) {
    const done = completeSomething(text, state, today);
    if (done) return done;
  }

  let kind = 'homework';
  if (/\b(exam|midterm|viva|final)\b/.test(text)) kind = 'exam';
  else if (/\bquiz\b/.test(text)) kind = 'quiz';
  else if (/\b(essay|paper|write.?up|response)\b/.test(text)) kind = 'essay';
  else if (/\b(presentation|project|demo)\b/.test(text)) kind = 'project';
  else if (/\breading|chapter\b/.test(text)) kind = 'reading';

  const course = matchCourse(text, state);
  const parsed = parseDate(text, new Date(`${today}T12:00:00`));
  const due = parsed.due || today;
  const title = deriveAssignmentTitle(raw, { kind, course });
  if (!title) return ask('What is the assignment called? Try "essay due friday".');

  const where = course ? course.code : 'Unfiled';
  const when = `${sentenceDate(due, new Date(`${today}T12:00:00`))}${parsed.dueTime ? ` at ${fmtTime(parsed.dueTime)}` : ''}`;
  const tail = course
    ? ''
    : ` No class matched, so it is filed under Unfiled — say "for CS201" to attach it.`;
  const noDate = parsed.hasDate ? '' : ' I did not hear a date, so it is dated today; edit it if that is wrong.';

  return result(`Added "${title}" · ${where} · ${when}.${noDate}${tail}`, [
    {
      type: 'assignment.create',
      courseId: course ? course.id : null,
      title,
      kind,
      due,
      dueTime: parsed.dueTime,
    },
  ]);
}

function deriveAssignmentTitle(raw, { kind, course }) {
  const quoted = extractQuoted(raw);
  if (quoted) return capitalise(quoted);
  let base = String(raw).split(/\bdue\b/i)[0];
  base = base.replace(/^(add|new|create|remind me (to|about)|i have|there'?s)\s+/i, '');
  base = base.replace(/^(a|an|the)\s+/i, '');
  base = stripDates(base);
  if (course) base = stripEntity(base, course, ['title', 'code']);
  base = base
    .replace(/\b(due|by|before|submit|submission|deadline)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[,.–-]+$/g, '')
    .trim();

  if (!base) return KIND_LABELS[kind] || 'Assignment';
  return capitalise(base);
}

/* ------------------------------------------------------------------ goals */

function goalHandler(text, raw, state, today) {
  const goals = state.goals || [];

  if (parsePercent(text) !== null && /\b(set|update|now|progress|done|at)\b/.test(text)) {
    const goal = matchEntity(text, goals, { fields: ['title'], codeField: '', threshold: 3 })?.item;
    const value = parsePercent(text);
    if (!goal) return ask(`Which goal? Active ones: ${goals.slice(0, 3).map((item) => `"${item.title}"`).join(', ') || 'none yet'}.`);
    if ((goal.milestones || []).length) {
      return ask(`"${goal.title}" tracks ${goal.milestones.length} milestones, so a percentage will not stick. Tick a milestone instead.`);
    }
    return result(`"${goal.title}" is now ${value}%.`, [{ type: 'goal.progress', id: goal.id, progress: value }]);
  }

  if (/\b(tick|check off|mark .* (done|complete)|milestone)\b/.test(text)) {
    const flat = [];
    for (const goal of goals) {
      for (const milestone of goal.milestones || []) {
        flat.push({ ...milestone, goalId: goal.id, goalTitle: goal.title });
      }
    }
    const hit = matchEntity(text, flat, { fields: ['title'], codeField: '', threshold: 3 })?.item;
    if (hit && /\b(tick|check|done|complete|finished)\b/.test(text)) {
      return result(`Ticked "${hit.title}" on "${hit.goalTitle}".`, [
        { type: 'goal.milestone.toggle', goalId: hit.goalId, milestoneId: hit.id },
      ]);
    }
  }

  if (/\badd milestone\b/.test(text)) {
    const goal = matchEntity(text, goals, { fields: ['title'], codeField: '', threshold: 3 })?.item;
    const milestoneTitle = capitalise(
      stripLead(raw, [/^add (a )?milestone\s+/i]).replace(/\bto\b.*$/i, '').trim(),
    );
    if (!goal) return ask('Which goal should the milestone belong to?');
    if (!milestoneTitle) return ask('What is the milestone? Try "add milestone rewrite the resume to Land a summer internship".');
    return result(`Added "${milestoneTitle}" to "${goal.title}".`, [
      { type: 'goal.milestone.add', goalId: goal.id, title: milestoneTitle },
    ]);
  }

  const quoted = extractQuoted(raw);
  let title = quoted;
  if (!title) {
    title = stripLead(raw, [
      /^(add|create|new|set)\s+(a\s+)?(new\s+)?goal\s*(to|that|:)?\s*/i,
      /^my goal is (to\s+)?/i,
      /^goal\s*[:\-]\s*/i,
      /^i want to\s+/i,
      /^i'?d like to\s+/i,
      /^help me\s+/i,
      /^aim(ing)? to\s+/i,
    ]);
    title = title.split(/\bwith (?:milestones?|steps?)\b/i)[0];
    title = title.replace(/\bby\s+(next|this)?\s*\w+\s*\d{0,4}$/i, '');
    title = stripDates(title);
    title = title.replace(/\s+/g, ' ').replace(/[,.–-]+$/g, '').trim();
  }
  title = capitalise(title);
  if (!title) return ask('What is the goal? Try "goal: run a 10k by March".');

  const parsed = parseDate(text, new Date(`${today}T12:00:00`));
  const longHorizon =
    /\b(long.?term|someday|eventually|this year|graduate|career|five years?|years? from now)\b/.test(text) ||
    (parsed.due ? daysUntil(parsed.due, today) > 365 : false);

  const domain = inferDomain(text);
  const milestonesMatch = text.match(/\bwith (?:milestones?|steps?)[:\s]+(.+)$/);
  const milestones = milestonesMatch
    ? milestonesMatch[1]
        .split(/\s*,\s*|\s*;\s*|\s+then\s+/)
        .map((item) => capitalise(item.trim()))
        .filter(Boolean)
        .slice(0, 8)
    : [];

  const horizon = longHorizon ? 'long' : 'short';
  const meta = `${horizon === 'long' ? 'Long-term' : 'Short-term'} · ${domain}`;
  const dateText = parsed.due ? ` · target ${fmtDate(parsed.due)}` : '';
  const msText = milestones.length ? ` · ${milestones.length} milestones` : '';

  return result(`Added goal "${title}" (${meta}${dateText}${msText}).`, [
    {
      type: 'goal.create',
      title,
      horizon,
      domain,
      targetDate: parsed.due || '',
      milestones,
      note: '',
    },
  ]);
}

function inferDomain(text) {
  if (/\b(gym|run|weight|sleep|health|fit|10k|marathon)\b/.test(text)) return 'health';
  if (/\b(internship|job|career|hire|resume|interview|open.?source)\b/.test(text)) return 'career';
  if (/\b(cgpa|grade|semester|exam|study|degree|paper|research)\b/.test(text)) return 'academic';
  if (/\b(money|save|savings|fund|budget|invest|debt)\b/.test(text)) return 'finance';
  if (/\b(friend|family|relationship|social|club|community)\b/.test(text)) return 'social';
  return 'personal';
}

/* --------------------------------------------------------------- projects */

function projectHandler(text, raw, state, today) {
  const projects = state.projects || [];
  const match = matchEntity(text, projects, { fields: ['title'], codeField: '', threshold: 3 })?.item;
  const minutes = parseDuration(text);

  if (match && /\b(pause|paused|park|hold)\b/.test(text)) {
    return result(`Paused "${match.title}".`, [{ type: 'project.update', id: match.id, status: 'paused' }]);
  }
  if (match && /\b(resume|restart|activate|unpause)\b/.test(text)) {
    return result(`"${match.title}" is active again.`, [{ type: 'project.update', id: match.id, status: 'active' }]);
  }
  if (match && minutes && /\b(worked|spent|logged|put in|on)\b/.test(text)) {
    return result(`Logged ${fmtMinutes(minutes)} on "${match.title}".`, [
      { type: 'project.log', id: match.id, minutes, date: today },
    ]);
  }
  if (minutes && /\b(project|portfolio|build)\b/.test(text) && !match) {
    return ask('Which project? Try "worked 90 min on Portfolio site".');
  }

  const quoted = extractQuoted(raw);
  let title = quoted;
  if (!title) {
    title = stripLead(raw, [
      /^(add|create|new|start)\s+(a\s+)?(new\s+)?project\s*(idea)?\s*[:\-]?\s*/i,
      /^project\s*(idea)?\s*[:\-]\s*/i,
      /^(i'?m|i am)\s+(building|working on)\s+/i,
    ]);
    title = stripDates(title).replace(/\bnext (action|step).*$/i, '').replace(/\s+/g, ' ').replace(/[,.–-]+$/g, '').trim();
  }
  title = capitalise(title);
  if (!title) return ask('What is the project called? Try "new project: Portfolio site".');

  const nextMatch = raw.match(/\bnext (?:action|step)(?: is|:)?\s*(.+)$/i);
  const nextAction = nextMatch ? capitalise(nextMatch[1].trim()) : '';
  const link = (raw.match(/https?:\/\/\S+/) || [''])[0];

  return result(
    `Added project "${title}"${nextAction ? ` · next: ${nextAction}` : ' · add a next action when you can'}.`,
    [{ type: 'project.create', title, nextAction, link, status: 'active' }],
  );
}

/* -------------------------------------------------------------- questions */

function answerQuestion(text, state, today, now) {
  if (/\b(due|overdue|deadline|assignment|homework|exam|quiz)\b/.test(text)) {
    return result(dueAnswer(state, today), []);
  }
  if (/\b(focus|priority|priorities|what should i|right now|next up)\b/.test(text)) {
    return result(focusAnswer(state, today), []);
  }
  if (/\b(streak)\b/.test(text)) {
    const streak = streakDays(state, today);
    return result(
      streak
        ? `${streak} ${plural(streak, 'day')} in a row. Logging anything — a workout, a page, 20 minutes of study — keeps it alive.`
        : 'No streak yet. One entry today starts it.',
      [],
    );
  }
  if (/\b(study|studied|hours|time spent)\b/.test(text)) {
    const stats = weeklyStats(state, startOfWeek(today), today);
    const byCourse = Object.entries(stats.byCourse)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([id, minutes]) => `${courseCode(state, id) || 'Unfiled'} ${fmtMinutes(minutes)}`);
    return result(
      stats.studyMinutes
        ? `This week: ${fmtMinutes(stats.studyMinutes)} of study.\n${byCourse.join(' · ')}\nTerm to date: ${fmtMinutes(termStudy(state))}.`
        : 'No study logged this week yet.',
      [],
    );
  }
  if (/\b(read|reading|book|pages)\b/.test(text)) {
    const reading = (state.books || []).filter((book) => book.status === 'reading');
    const stats = weeklyStats(state, startOfWeek(today), today);
    if (!reading.length) {
      return result(`Nothing in progress. ${stats.pagesRead} pages logged this week.`, []);
    }
    const lines = reading.map(
      (book) => `"${book.title}" — ${readingProgress(book)}% (${book.pagesRead}${book.pagesTotal ? `/${book.pagesTotal}` : ''} pages)`,
    );
    return result(`${lines.join('\n')}\n${stats.pagesRead} pages this week.`, []);
  }
  if (/\b(health|workout|gym|sleep|sessions?|weigh)\b/.test(text)) {
    const week = healthWeek(state, startOfWeek(today));
    const bits = [
      `${week.sessionCount}/${week.sessionTarget} sessions (${fmtMinutes(week.sessionMinutes)})`,
    ];
    if (week.sleepAverage) bits.push(`${week.sleepAverage.toFixed(1)}h average sleep`);
    if (week.latestWeight) bits.push(`${week.latestWeight.value}${week.latestWeight.unit} latest weight`);
    return result(`This week: ${bits.join(' · ')}.`, []);
  }
  if (/\b(goals?|milestones?)\b/.test(text)) {
    const active = (state.goals || []).filter((goal) => goal.status === 'active');
    if (!active.length) return result('No active goals yet.', []);
    const risk = atRiskGoals(state, today);
    const lines = active.slice(0, 5).map((goal) => `"${goal.title}" — ${goalProgress(goal)}%`);
    return result(
      `${lines.join('\n')}${risk.length ? `\nAt risk: ${risk.map((goal) => `"${goal.title}"`).join(', ')}.` : ''}`,
      [],
    );
  }
  if (/\b(week|progress|doing|summary|going)\b/.test(text)) {
    const stats = weeklyStats(state, startOfWeek(today), today);
    return result(
      `${brief(state, now)}\n\nThis week: ${fmtMinutes(stats.studyMinutes)} study · ${stats.assignmentsDone} finished · ${stats.pagesRead} pages · ${stats.sessions} sessions · ${fmtMinutes(stats.projectMinutes)} projects.`,
      [],
    );
  }
  if (/\b(class|classes|course|schedule|timetable)\b/.test(text)) {
    const classes = todaysClasses(state, today);
    if (!classes.length) return result('No classes on the timetable today.', []);
    const lines = classes.map((course) => `${fmtTime(course.startTime)} ${course.code} · ${course.title}${course.room ? ` · ${course.room}` : ''}`);
    return result(`Today's classes:\n${lines.join('\n')}`, []);
  }
  return result(helpText(), []);
}

function dueAnswer(state, today) {
  const buckets = assignmentBuckets(state, today);
  const lines = [];
  const stamp = (assignment) => {
    const code = courseCode(state, assignment.courseId);
    return `• ${assignment.title}${code ? ` — ${code}` : ' — Unfiled'} — ${fmtDue(assignment, today).toLowerCase()}`;
  };

  if (buckets.overdue.length) {
    lines.push('Overdue:');
    lines.push(...buckets.overdue.slice(0, 3).map(stamp));
  }
  if (buckets.today.length) {
    lines.push('Today:');
    lines.push(...buckets.today.slice(0, 3).map(stamp));
  }
  if (buckets.week.length) {
    lines.push('This week:');
    lines.push(...buckets.week.slice(0, 4).map(stamp));
  }
  if (buckets.unfiled.length) {
    lines.push(`Unfiled: ${buckets.unfiled.length} item${buckets.unfiled.length === 1 ? '' : 's'} with no class.`);
  }
  if (!lines.length) return 'Nothing due in the next seven days. Good place to be.';
  return lines.join('\n');
}

function focusAnswer(state, today) {
  const focus = focusList(state, today);
  if (!focus.length) return 'Nothing is asking for attention right now.';
  return `Start here:\n${focus.slice(0, 4).map((item) => `• ${item.title} — ${item.meta}`).join('\n')}`;
}

function termStudy(state) {
  return (state.logs || [])
    .filter((log) => log.kind === 'study')
    .reduce((sum, log) => sum + (Number(log.minutes) || 0), 0);
}

function helpText() {
  return [
    'I can log, plan and answer. Some things to try:',
    '• "studied 2h for CS201"',
    '• "read 30 pages of Dune"',
    '• "gym 45 min hard"',
    '• "slept 7.5 hours"',
    '• "exam next friday"',
    '• "goal: run a 10k by March with milestones 5k, 8k, race"',
    '• "worked 90 min on Portfolio site"',
    '• "what\'s due this week?"',
    '• "how am I doing?"',
  ].join('\n');
}

export { helpText, inferDomain, deriveAssignmentTitle };
