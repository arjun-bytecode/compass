// Implements: FR-ASST-04, FR-ASST-05, NFR-ASST-01, NFR-ASST-04
// Deterministic parsing helpers: dates, durations, numbers and fuzzy entity matches.
// Pure functions so the engine stays testable without a DOM.

import { addDays, fmtDate, isISODate, todayISO, toISO, weekdayName } from '../core/format.js';

const MONTHS = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7,
  sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

const WEEKDAY_INDEX = {
  mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6, sun: 0, sunday: 0,
};

const STOPWORDS = new Set([
  'a', 'an', 'the', 'to', 'for', 'of', 'on', 'in', 'at', 'and', 'my', 'me', 'i', 'is', 'it',
  'that', 'this', 'with', 'about', 'from', 'up', 'by', 'do', 'did', 'was', 'were', 'be', 'been',
  'add', 'new', 'log', 'logged', 'the', 'some', 'more', 'today', 'tomorrow',
]);

export function normalise(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokens(value) {
  return normalise(value)
    .replace(/[^a-z0-9.\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

export function capitalise(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function extractQuoted(raw) {
  const match = String(raw).match(/["“”'']([^"“”'']{2,120})["“”'']/);
  return match ? match[1].trim() : '';
}

/** "1h30", "1.5 hours", "45 min", "an hour", "half an hour" -> minutes | null */
export function parseDuration(raw) {
  const text = normalise(raw);
  const combined = text.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\s*(?:and\s*)?(\d{1,2})?\s*(?:m|min|mins|minutes)?\b/);
  if (combined) {
    const hours = Math.round(parseFloat(combined[1]) * 60);
    const mins = combined[2] ? Number(combined[2]) : 0;
    const total = hours + mins;
    if (total > 0) return Math.min(total, 1440);
  }
  const hoursOnly = text.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/);
  const minsOnly = text.match(/(\d+)\s*(?:m|min|mins|minute|minutes)\b/);
  if (hoursOnly || minsOnly) {
    const total = (hoursOnly ? Math.round(parseFloat(hoursOnly[1]) * 60) : 0) + (minsOnly ? Number(minsOnly[1]) : 0);
    if (total > 0) return Math.min(total, 1440);
  }
  if (/\bhalf an hour\b|\bhalf hour\b/.test(text)) return 30;
  if (/\ban hour\b|\bone hour\b/.test(text)) return 60;
  if (/\ba couple of hours\b|\btwo hours\b/.test(text)) return 120;
  if (/\bquarter of an hour\b/.test(text)) return 15;
  return null;
}

export function parsePages(raw) {
  const match = normalise(raw).match(/(\d{1,5})\s*(?:pages?|pp)\b/);
  return match ? Number(match[1]) : null;
}

export function parsePercent(raw) {
  const match = normalise(raw).match(/(\d{1,3})\s*%/);
  if (!match) return null;
  const value = Number(match[1]);
  return value >= 0 && value <= 100 ? value : null;
}

function shiftMonth(base, month, day) {
  const year = base.getFullYear();
  let candidate = new Date(year, month, day);
  // A month-day already well past means next year.
  if (candidate.getTime() < base.getTime() - 45 * 86400000) {
    candidate = new Date(year + 1, month, day);
  }
  return candidate;
}

/** Returns { due, dueTime, hasDate, hasTime } with ISO date strings. */
export function parseDate(raw, now = new Date()) {
  const text = normalise(raw);
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let due = null;
  let hasDate = false;

  const iso = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso && isISODate(iso[1])) {
    due = iso[1];
    hasDate = true;
  }

  if (!hasDate) {
    if (/\bday after tomorrow\b/.test(text)) { due = toISO(new Date(base.getTime() + 2 * 86400000)); hasDate = true; }
    else if (/\btomorrow\b/.test(text)) { due = toISO(new Date(base.getTime() + 86400000)); hasDate = true; }
    else if (/\btonight\b/.test(text)) { due = toISO(base); hasDate = true; }
    else if (/\btoday\b/.test(text)) { due = toISO(base); hasDate = true; }
    else if (/\byesterday\b/.test(text)) { due = toISO(new Date(base.getTime() - 86400000)); hasDate = true; }
  }

  if (!hasDate) {
    const inDays = text.match(/\bin (\d{1,2}) (day|days|week|weeks)\b/);
    if (inDays) {
      const amount = Number(inDays[1]) * (inDays[2].startsWith('week') ? 7 : 1);
      due = addDays(toISO(base), amount);
      hasDate = true;
    }
  }

  if (!hasDate && /\bnext week\b/.test(text)) {
    due = addDays(toISO(base), 7);
    hasDate = true;
  }

  if (!hasDate) {
    const weekday = text.match(/\b(next|this|on)?\s*(monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat|sunday|sun)\b/);
    if (weekday) {
      const target = WEEKDAY_INDEX[weekday[2]];
      const current = base.getDay();
      let delta = (target - current + 7) % 7;
      if (weekday[1] === 'next' && delta === 0) delta = 7;
      due = addDays(toISO(base), delta);
      hasDate = true;
    }
  }

  if (!hasDate) {
    const monthFirst = text.match(/\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+(\d{1,2})(?:st|nd|rd|th)?\b/);
    const dayFirst = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\b/);
    if (monthFirst) {
      due = toISO(shiftMonth(base, MONTHS[monthFirst[1]], Number(monthFirst[2])));
      hasDate = true;
    } else if (dayFirst) {
      due = toISO(shiftMonth(base, MONTHS[dayFirst[2]], Number(dayFirst[1])));
      hasDate = true;
    }
  }

  let dueTime = '';
  const meridian = text.match(/\b(?:at|by|before|around)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (meridian) {
    let hour = Number(meridian[1]) % 12;
    if (meridian[3] === 'pm') hour += 12;
    const minutes = meridian[2] ? Number(meridian[2]) : 0;
    dueTime = `${String(hour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  } else if (/\bnoon\b/.test(text)) {
    dueTime = '12:00';
  } else if (/\bmidnight\b/.test(text)) {
    dueTime = '23:59';
  } else {
    const clock = text.match(/\bat (\d{1,2})(?::(\d{2}))?\b/);
    if (clock) {
      const hour = Number(clock[1]);
      if (hour >= 0 && hour <= 23) {
        dueTime = `${String(hour).padStart(2, '0')}:${clock[2] ? clock[2] : '00'}`;
      }
    }
  }

  if (due && !hasDate) {
    due = todayISO();
    hasDate = true;
  }

  return { due: due && isISODate(due) ? due : null, dueTime, hasDate };
}

export function parseWeight(raw) {
  const match = normalise(raw).match(/(\d{2,3}(?:\.\d+)?)\s*(kg|kgs|kilos|kilogram|kilograms|lb|lbs|pounds?)\b/);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = match[2].startsWith('lb') || match[2].startsWith('pound') ? 'lb' : 'kg';
  return { value, unit };
}

export function parseSleepHours(raw) {
  const text = normalise(raw);
  const hours = text.match(/(\d{1,2}(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/);
  if (hours) return Math.min(Number(hours[1]), 16);
  const minutes = parseDuration(text);
  if (minutes) return Math.round((minutes / 60) * 10) / 10;
  return null;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Fuzzy match an entity. Code matches win; then full-title containment; then tokens.
 * Returns { item, score } or null.
 */
export function matchEntity(query, items, { fields = ['title'], codeField = 'code', threshold = 2 } = {}) {
  const haystack = normalise(query);
  let best = null;
  let bestScore = 0;

  for (const item of items || []) {
    let score = 0;
    if (codeField && item[codeField]) {
      const code = String(item[codeField]);
      if (new RegExp(`\\b${escapeRegExp(code.toLowerCase())}\\b`, 'i').test(haystack)) score = 12;
    }
    for (const field of fields) {
      const value = item[field];
      if (!value) continue;
      const needle = normalise(value);
      if (needle && haystack.includes(needle)) score = Math.max(score, 9 + needle.length / 40);
      const overlap = tokens(haystack).filter((token) => needle.includes(token)).length;
      score = Math.max(score, overlap * 2);
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  return bestScore >= threshold ? { item: best, score: bestScore } : null;
}

/** Remove the course code / book title from a phrase so it can title new items. */
export function stripEntity(raw, entity, fields = ['title', 'code']) {
  let output = String(raw);
  for (const field of fields) {
    const value = entity?.[field];
    if (!value) continue;
    output = output.replace(new RegExp(escapeRegExp(String(value)), 'gi'), ' ');
  }
  return output;
}

const DATE_WORDS = /\b(today|tonight|tomorrow|yesterday|day after tomorrow|next week|next|this|on|by|due|at|before|in \d+ (?:days?|weeks?)|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec|\d{1,2}(?::\d{2})?\s*(?:am|pm)|\d{1,2}:\d{2}|noon|midnight|20\d{2}-\d{2}-\d{2}|\d{1,2}(?:st|nd|rd|th)?)\b/gi;

export function stripDates(raw) {
  return String(raw)
    .replace(DATE_WORDS, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripLead(raw, patterns = []) {
  let output = String(raw).trim();
  for (const pattern of patterns) {
    output = output.replace(pattern, '').trim();
  }
  return output.replace(/^[\s:,-]+|[\s:,-]+$/g, '').trim();
}

export function sentenceDate(iso, now = new Date()) {
  if (!iso) return 'no date';
  const today = toISO(now);
  if (iso === today) return `today (${fmtDate(iso)})`;
  if (iso === addDays(today, 1)) return `tomorrow (${fmtDate(iso)})`;
  if (iso === addDays(today, -1)) return `yesterday (${fmtDate(iso)})`;
  const diff = Math.round((new Date(`${iso}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000);
  if (diff > 1 && diff < 7) return `${fmtDate(iso)} (${weekdayName(iso)}, in ${diff} days)`;
  return fmtDate(iso);
}
