// Implements: FR-FOUND-05, FR-FOUND-08, AC-FOUND-05
// Native <dialog> based forms and confirmations: focus management, Escape and
// backdrop clicks come from the platform, so there is no focus-trap code to get wrong.

import { formValues, html, qs, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { DAYS } from '../core/reducer.js';

let active = null;

/** Detach a dialog without leaving focus on a node that is about to be removed. */
function detach(element) {
  if (element.contains(document.activeElement)) document.activeElement.blur();
  if (element.open) element.close();
  element.remove();
}

export function closeDialog() {
  if (!active) return;
  const { element } = active;
  active = null;
  detach(element);
}

function optionMarkup(options = [], selected = '') {
  return options
    .map((option) => {
      const value = typeof option === 'string' ? option : option.value;
      const label = typeof option === 'string' ? option : option.label;
      const isSelected = String(value) === String(selected) ? ' selected' : '';
      return `<option value="${String(value).replace(/"/g, '&quot;')}"${isSelected}>${label}</option>`;
    })
    .join('');
}

function fieldMarkup(field) {
  const {
    name,
    label,
    type = 'text',
    placeholder = '',
    required = false,
    half = false,
    help = '',
    rows = 3,
    options = [],
    min,
    max,
    step,
    autofocus = false,
  } = field;

  const attrs = [
    `name="${name}"`,
    `id="f-${name}"`,
    required ? 'required' : '',
    placeholder ? `placeholder="${placeholder.replace(/"/g, '&quot;')}"` : '',
    autofocus ? 'autofocus' : '',
    min !== undefined ? `min="${min}"` : '',
    max !== undefined ? `max="${max}"` : '',
    step !== undefined ? `step="${step}"` : '',
  ]
    .filter(Boolean)
    .join(' ');

  let control = '';
  if (type === 'textarea') {
    control = `<textarea id="f-${name}" name="${name}" rows="${rows}" ${attrs}>${field.value || ''}</textarea>`;
  } else if (type === 'select') {
    control = `<select id="f-${name}" name="${name}" ${attrs}>${field.empty ? `<option value="">${field.empty}</option>` : ''}${optionMarkup(options, field.value)}</select>`;
  } else if (type === 'days') {
    control = `<div class="day-picker">${DAYS.map(
      (day) => `<label class="day-toggle"><input type="checkbox" name="meetingDays" value="${day}" ${
        (field.value || []).includes(day) ? 'checked' : ''
      }><span>${day}</span></label>`,
    ).join('')}</div>`;
  } else {
    control = `<input type="${type}" ${attrs} value="${String(field.value ?? '').replace(/"/g, '&quot;')}">`;
  }

  return `<div class="field ${half ? 'field-half' : ''} ${type === 'days' ? 'field-full' : ''}">
    <label for="f-${name}">${label}${required ? ' <span class="req">*</span>' : ''}</label>
    ${control}
    ${help ? `<p class="help">${help}</p>` : ''}
  </div>`;
}

export function openForm({
  title,
  description = '',
  fields = [],
  submitLabel = 'Save',
  values = {},
  onSubmit,
  wide = false,
}) {
  closeDialog();

  const element = document.createElement('dialog');
  element.className = 'dialog';
  element.innerHTML = html`
    <div class="dialog-card ${wide ? 'dialog-wide' : ''}">
      <header class="dialog-head">
        <div>
          <h2>${title}</h2>
          ${description ? html`<p>${description}</p>` : ''}
        </div>
        <button type="button" class="icon-btn" data-close aria-label="Close dialog">
          ${raw(icon('close', { size: 18 }))}
        </button>
      </header>
      <form class="form" novalidate>
        <div class="dialog-body form-grid">
          ${raw(
            fields
              .map((field) =>
                fieldMarkup({
                  ...field,
                  // `field.name`, not a bare `name`: that identifier resolves to
                  // window.name, which is a non-empty string, and every prefill
                  // was silently dropped.
                  value: field.name in values ? values[field.name] : field.value,
                }),
              )
              .join(''),
          )}
        </div>
        <p class="form-error" hidden></p>
        <footer class="dialog-foot">
          <button type="button" class="btn btn-ghost" data-close>Cancel</button>
          <button type="submit" class="btn btn-primary">${submitLabel}</button>
        </footer>
      </form>
    </div>`;

  document.body.appendChild(element);
  const form = qs('form', element);
  const errorBox = qs('.form-error', element);

  element.addEventListener('click', (event) => {
    if (event.target === element) closeDialog();
    if (event.target.closest('[data-close]')) closeDialog();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = formValues(form);
    const result = onSubmit ? onSubmit(data, form) : null;
    if (typeof result === 'string' && result) {
      errorBox.textContent = result;
      errorBox.hidden = false;
      return;
    }
    if (result && result.error) {
      errorBox.textContent = result.error;
      errorBox.hidden = false;
      return;
    }
    closeDialog();
  });

  active = { element };
  element.showModal();

  const first = qs('input:not([type=hidden]), select, textarea', element);
  if (first) {
    first.focus();
    if (first.select && first.type === 'text') first.select();
  }
  return element;
}

export function confirmDialog({ title, body, confirmLabel = 'Delete', tone = 'danger' }) {
  closeDialog();
  return new Promise((resolve) => {
    const element = document.createElement('dialog');
    element.className = 'dialog';
    element.innerHTML = html`
      <div class="dialog-card dialog-small">
        <header class="dialog-head">
          <div><h2>${title}</h2></div>
        </header>
        <div class="dialog-body"><p class="confirm-body">${body}</p></div>
        <footer class="dialog-foot">
          <button type="button" class="btn btn-ghost" data-no>Cancel</button>
          <button type="button" class="btn btn-${tone === 'danger' ? 'danger' : 'primary'}" data-yes>${confirmLabel}</button>
        </footer>
      </div>`;

    const finish = (answer) => {
      if (!element.open) return;
      active = null;
      detach(element);
      resolve(answer);
    };

    element.addEventListener('click', (event) => {
      if (event.target === element) finish(false);
      if (event.target.closest('[data-no]')) finish(false);
      if (event.target.closest('[data-yes]')) finish(true);
    });
    element.addEventListener('cancel', (event) => {
      event.preventDefault();
      finish(false);
    });

    document.body.appendChild(element);
    active = { element };
    element.showModal();
    qs('[data-yes]', element)?.focus();
  });
}

export function readFile(accept = '.json,application/json') {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, text: String(reader.result || '') });
      reader.onerror = () => resolve(null);
      reader.readAsText(file);
    });
    input.click();
  });
}
