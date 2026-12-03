// Implements: NFR-FOUND-02, FR-FOUND-08
// Tiny DOM helpers. Views return strings; everything user-authored goes through
// `html`, which escapes interpolations unless explicitly marked with raw().

const ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

/** A string that is already markup. Subclasses String so `+`, `.join('')` and
 *  `innerHTML =` keep working, while `html` can recognise it and not escape it. */
export class SafeString extends String {}

export function raw(value) {
  return new SafeString(String(value ?? ''));
}

export function isRaw(value) {
  return value instanceof SafeString || Boolean(value && typeof value === 'object' && '__raw' in value);
}

function stringify(value) {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof SafeString) return String(value);
  if (isRaw(value)) return value.__raw;
  if (Array.isArray(value)) return value.map(stringify).join('');
  return esc(value);
}

/** Tagged template that escapes interpolations by default and returns safe markup. */
export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i += 1) {
    out += stringify(values[i]) + strings[i + 1];
  }
  return raw(out);
}

export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function setHTML(target, markup) {
  target.innerHTML = markup;
  return target;
}

export function formValues(form) {
  const data = new FormData(form);
  const values = {};
  for (const [key, value] of data.entries()) {
    const text = typeof value === 'string' ? value.trim() : value;
    if (key in values) {
      values[key] = [].concat(values[key], text);
    } else {
      values[key] = text;
    }
  }
  return values;
}

export function on(target, event, handler, options) {
  target.addEventListener(event, handler, options);
  return () => target.removeEventListener(event, handler, options);
}

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
