// Implements: FR-FOUND-06, FR-FOUND-09, NFR-FOUND-02, FR-REV-03
// Small presentational helpers shared by every view. No state, no side effects.

import { html, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { clamp, pct } from '../core/format.js';

export const DOMAIN_LABELS = {
  academic: 'Academic',
  career: 'Career',
  health: 'Health',
  personal: 'Personal',
  finance: 'Finance',
  social: 'Social',
};

export const KIND_LABELS = {
  homework: 'Homework',
  essay: 'Essay',
  exam: 'Exam',
  quiz: 'Quiz',
  project: 'Project',
  reading: 'Reading',
};

export const HEALTH_LABELS = {
  workout: 'Workout',
  sport: 'Sport',
  meal: 'Meal',
  sleep: 'Sleep',
  'weigh-in': 'Weigh-in',
};

export const HEALTH_ICONS = {
  workout: 'dumbbell',
  sport: 'play',
  meal: 'apple',
  sleep: 'moon',
  'weigh-in': 'scale',
};

export function bar(value, max, tone = 'accent', { small = false } = {}) {
  const width = pct(clamp(value, 0, Math.max(max, 0)), max);
  return html`<div class="bar ${small ? 'bar-sm' : ''} tone-${tone}" role="presentation">
    <span style="width:${width}%"></span>
  </div>`;
}

export function pill(label, tone = 'muted', { dot = false } = {}) {
  return html`<span class="pill pill-${tone}">${dot ? html`<i class="dot dot-${tone}"></i>` : ''}${label}</span>`;
}

export function stat({ label, value, hint = '', barValue = null, barMax = 100, tone = 'accent' }) {
  return html`<div class="stat">
    <span class="stat-label">${label}</span>
    <strong class="stat-value">${value}</strong>
    ${hint ? html`<span class="stat-hint">${hint}</span>` : ''}
    ${barValue !== null ? bar(barValue, barMax, tone, { small: true }) : ''}
  </div>`;
}

export function emptyState({ icon: iconName = 'info', title, body, actionHtml = '' }) {
  return html`<div class="empty">
    <div class="empty-icon">${raw(icon(iconName, { size: 22 }))}</div>
    <h3 class="empty-title">${title}</h3>
    <p class="empty-body">${body}</p>
    ${actionHtml ? raw(`<div class="empty-action">${actionHtml}</div>`) : ''}
  </div>`;
}

export function cardHead(title, { sub = '', actionsHtml = '' } = {}) {
  return html`<header class="card-head">
    <div>
      <h2 class="card-title">${title}</h2>
      ${sub ? html`<p class="card-sub">${sub}</p>` : ''}
    </div>
    ${actionsHtml ? raw(`<div class="card-actions">${actionsHtml}</div>`) : ''}
  </header>`;
}

export function iconButton(name, label, attrs = '', { size = 16 } = {}) {
  return html`<button class="icon-btn" type="button" aria-label="${label}" title="${label}" ${raw(attrs)}>
    ${raw(icon(name, { size }))}
  </button>`;
}

export function button(label, attrs = '', { variant = 'ghost', iconName = '', size = '' } = {}) {
  return html`<button type="button" class="btn btn-${variant} ${size ? `btn-${size}` : ''}" ${raw(attrs)}>
    ${iconName ? raw(icon(iconName, { size: 16 })) : ''}<span>${label}</span>
  </button>`;
}

export function tag(label, tone = 'muted') {
  return html`<span class="tag tag-${tone}">${label}</span>`;
}

export function dueTone(assignment, today) {
  if (!assignment.due) return 'muted';
  if (assignment.due < today) return 'rose';
  if (assignment.due === today) return 'amber';
  return 'teal';
}

export function domainTone(domain) {
  return (
    {
      academic: 'indigo',
      career: 'teal',
      health: 'rose',
      personal: 'amber',
      finance: 'violet',
      social: 'sky',
    }[domain] || 'muted'
  );
}

export function kindTone(kind) {
  return (
    {
      exam: 'rose',
      essay: 'amber',
      quiz: 'amber',
      project: 'indigo',
      reading: 'sky',
      homework: 'muted',
    }[kind] || 'muted'
  );
}

export function pageHead({ eyebrow, title, sub = '', actionsHtml = '' }) {
  return html`<header class="page-head">
    <div class="page-head-main">
      <p class="eyebrow">${eyebrow}</p>
      <h1>${title}</h1>
      ${sub ? html`<p class="page-sub">${sub}</p>` : ''}
    </div>
    ${actionsHtml ? raw(`<div class="page-actions">${actionsHtml}</div>`) : ''}
  </header>`;
}

export function segmented(items, activeKey, attribute = 'data-filter') {
  return html`<div class="segmented" role="tablist">
    ${items.map(
      (item) => html`<button
        type="button"
        role="tab"
        aria-selected="${item.key === activeKey ? 'true' : 'false'}"
        class="segment ${item.key === activeKey ? 'active' : ''}"
        ${raw(`${attribute}="${item.key}"`)}
      >${item.label}${item.count !== undefined ? html`<span class="count">${item.count}</span>` : ''}</button>`,
    )}
  </div>`;
}

export function weekStripHeader(days, today) {
  return html`<div class="week-strip">
    ${days.map(
      (day) => html`<div class="week-cell ${day.iso === today ? 'is-today' : ''} ${day.hasActivity ? 'has-activity' : ''}">
        <span class="week-day">${day.label}</span>
        <span class="week-date">${day.dateNumber}</span>
        <span class="week-dot"></span>
        <span class="week-amount">${day.hasActivity ? day.amount : ''}</span>
      </div>`,
    )}
  </div>`;
}

export function sectionLabel(textValue, actionHtml = '') {
  return html`<div class="section-label">
    <span>${textValue}</span>
    ${actionHtml ? raw(actionHtml) : ''}
  </div>`;
}

export function meterRow(label, value, max, { sub = '', tone = 'accent' } = {}) {
  return html`<div class="meter-row">
    <div class="meter-head">
      <span class="meter-label">${label}</span>
      <span class="meter-value">${value}</span>
    </div>
    ${bar(Number(String(value).replace(/[^\d.]/g, '')) || 0, max, tone, { small: true })}
    ${sub ? html`<span class="meter-sub">${sub}</span>` : ''}
  </div>`;
}

export function dots(count, total, tone = 'accent') {
  return html`<span class="dots" aria-label="${count} of ${total}">
    ${Array.from({ length: total }, (_, index) => html`<i class="dot ${index < count ? `dot-${tone}` : 'dot-empty'}"></i>`)}
  </span>`;
}
