// Implements: FR-FOUND-07, NFR-FOUND-01
// Local-date helpers. All "days" are calendar days in the browser's timezone,
// stored as YYYY-MM-DD. Instants are only used for meta.updatedAt.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

let idCounter = 0;

export function uid(prefix = 'id') {
  idCounter += 1;
  const random = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now().toString(36)}${idCounter.toString(36)}${random}`;
}

export function pad2(value) {
  return String(value).padStart(2, '0');
}

export function toISO(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function isISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

export function parseISO(iso) {
  if (!isISODate(iso)) return new Date(NaN);
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO() {
  return toISO(new Date());
}

export function addDays(iso, days) {
  const date = parseISO(iso);
  if (Number.isNaN(date.getTime())) return iso;
  date.setDate(date.getDate() + days);
  return toISO(date);
}

export function startOfWeek(iso = todayISO()) {
  const date = parseISO(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const offset = (date.getDay() + 6) % 7; // Monday = 0
  date.setDate(date.getDate() - offset);
  return toISO(date);
}

export function weekDates(startISO) {
  return Array.from({ length: 7 }, (_, index) => addDays(startISO, index));
}

export function daysBetween(fromISO, toISOValue) {
  const a = parseISO(fromISO);
  const b = parseISO(toISOValue);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function daysUntil(iso, fromISO = todayISO()) {
  if (!isISODate(iso)) return null;
  return daysBetween(fromISO, iso);
}

export function weekdayName(iso) {
  const date = parseISO(iso);
  return WEEKDAY_LABELS[date.getDay()] || '';
}

export function weekdayShort(iso) {
  return weekdayName(iso).slice(0, 3);
}

export function fmtDate(iso, { weekday = true } = {}) {
  if (!isISODate(iso)) return '—';
  const date = parseISO(iso);
  const base = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return weekday ? `${WEEKDAY_LABELS[date.getDay()]} ${base}` : base;
}

export function fmtLongDate(iso) {
  if (!isISODate(iso)) return '—';
  const date = parseISO(iso);
  return `${WEEKDAY_LABELS[date.getDay()]} ${date.getDate()} ${MONTHS_LONG[date.getMonth()]} ${date.getFullYear()}`;
}

export function fmtRange(startISO, endISO) {
  const start = parseISO(startISO);
  const end = parseISO(endISO);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '—';
  const sameMonth = start.getMonth() === end.getMonth();
  const left = `${start.getDate()}${sameMonth ? '' : ` ${MONTHS[start.getMonth()]}`}`;
  return `${left} – ${end.getDate()} ${MONTHS[end.getMonth()]}`;
}

export function relLabel(iso, fromISO = todayISO()) {
  const diff = daysUntil(iso, fromISO);
  if (diff === null) return 'No date';
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff <= 7) return `in ${diff} days`;
  if (diff < -1 && diff >= -7) return `${Math.abs(diff)} days ago`;
  return fmtDate(iso);
}

export function fmtTime(hhmm) {
  if (typeof hhmm !== 'string' || !/^\d{2}:\d{2}$/.test(hhmm)) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h < 12 ? 'am' : 'pm';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}${m ? `:${pad2(m)}` : ''}${suffix}`;
}

export function fmtDue(assignment, today = todayISO()) {
  const label = relLabel(assignment.due, today);
  return assignment.dueTime ? `${label} · ${fmtTime(assignment.dueTime)}` : label;
}

export function fmtMinutes(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  if (total === 0) return '0m';
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest}m`;
  if (!rest) return `${hours}h`;
  return `${hours}h ${rest}m`;
}

export function fmtHours(minutes, digits = 1) {
  const hours = (Number(minutes) || 0) / 60;
  return `${hours.toFixed(hours % 1 === 0 ? 0 : digits)}h`;
}

export function fmtNum(value) {
  return new Intl.NumberFormat('en-IN').format(Number(value) || 0);
}

export function clamp(value, min, max) {
  const number = Number(value);
  if (Number.isNaN(number)) return min;
  return Math.min(max, Math.max(min, number));
}

export function pct(part, total) {
  if (!total || total <= 0) return 0;
  return clamp(Math.round((part / total) * 100), 0, 100);
}

export function plural(count, singular, pluralForm = `${singular}s`) {
  return Number(count) === 1 ? singular : pluralForm;
}

export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 5) return 'Still up';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  if (hour < 22) return 'Good evening';
  return 'Late night';
}

export function firstName(name) {
  return (name || '').trim().split(/\s+/)[0] || 'there';
}

export function relativeWords(minutes) {
  if (minutes < 60) return `${Math.round(minutes)} minutes`;
  const hours = minutes / 60;
  return `${hours % 1 === 0 ? hours : hours.toFixed(1)} hours`;
}

export function isoWeekNumber(iso) {
  const date = parseISO(iso);
  if (Number.isNaN(date.getTime())) return '';
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayNumber = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNumber + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const firstDayNumber = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDayNumber + 3);
  return Math.round((target - firstThursday) / (7 * 86400000)) + 1;
}
