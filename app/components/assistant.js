// Implements: FR-ASST-01, FR-ASST-07, FR-ASST-09, FR-ASST-11, FR-ASST-12, FR-ASST-13,
// AC-ASST-06, AC-ASST-07, NFR-ASST-02, NFR-ASST-03, FR-ASST-14, FR-ASST-15, FR-ASST-16
// The assistant drawer: one sentence in, validated actions out. Always says which
// layer answered, and always falls back to the local engine.

import { html, raw } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { interpret } from '../assistant/engine.js';
import { suggestions } from '../assistant/insights.js';
import { askModel, bridgeStatus } from '../assistant/llm.js';

export function createAssistant(ctx) {
  const element = document.createElement('aside');
  element.className = 'assistant';
  element.id = 'assistant';
  element.setAttribute('aria-label', 'Compass assistant');
  element.setAttribute('aria-hidden', 'true');

  element.innerHTML = html`
    <header class="assistant-head">
      <div class="assistant-title">
        <span class="assistant-mark">${raw(icon('spark', { size: 16 }))}</span>
        <div>
          <h2>Compass</h2>
          <p>One sentence in, one action out</p>
        </div>
      </div>
      <div class="inline">
        <span class="badge" data-badge title="Local engine works with no network or key">Local engine</span>
        <button type="button" class="icon-btn" data-act="clear-chat" aria-label="Clear chat history" title="Clear chat history">
          ${raw(icon('trash', { size: 15 }))}
        </button>
        <button type="button" class="icon-btn" data-act="close-assistant" aria-label="Close assistant">
          ${raw(icon('close', { size: 17 }))}
        </button>
      </div>
    </header>

    <div class="assistant-body">
      <div class="chat" data-chat></div>
    </div>

    <div class="suggestions" data-suggestions></div>

    <form class="composer" data-composer>
      <div class="composer-row">
        <label class="sr-only" for="assistant-input">Message the assistant</label>
        <textarea
          id="assistant-input"
          data-input
          rows="1"
          placeholder="studied 45 min for CS201"
          autocomplete="off"
        ></textarea>
        <button class="send-btn" type="submit" aria-label="Send message">
          ${raw(icon('send', { size: 15 }))}
        </button>
      </div>
      <span class="composer-hint">Enter to send · Shift + Enter for a new line · works offline</span>
    </form>
  `;

  const backdrop = document.createElement('div');
  backdrop.className = 'assistant-backdrop';
  backdrop.dataset.assistantBackdrop = '';

  const chatEl = element.querySelector('[data-chat]');
  const suggestEl = element.querySelector('[data-suggestions]');
  const input = element.querySelector('[data-input]');
  const badge = element.querySelector('[data-badge]');
  const form = element.querySelector('[data-composer]');
  let pending = false;
  let answeredBy = { source: 'local', model: '' };
  let bridgeStatusValue = null;
  let modelErrorNote = null;
  let pendingConfirmActions = [];
  let pendingConfirmSnapshot = null;

  function describeAction(action) {

    if (!action || typeof action !== 'object') return String(action || '');
    if (action.type === 'task.create') return `Task: ${action.title || 'new task'} (${action.domain || 'classes'})`;
    if (action.type === 'task.complete') return `Complete task: ${action.title || action.id || 'task'}`;
    if (action.type === 'food.log') return `Log food: ${action.quantity} ${action.foodName || ''}`;
    return action.type || '';
  }

  function renderConfirmCard(actions) {

    const box = document.createElement('div');
    box.className = 'confirm-card';
    const items = actions.map((action) => `<div>${escapeText(describeAction(action))}</div>`).join('');
    box.innerHTML = `<div class="confirm-card-body">${items}</div>
      <div class="confirm-card-actions">
        <button type="button" class="confirm-btn" data-act="confirm-pending">Confirm</button>
        <button type="button" class="confirm-btn" data-act="cancel-pending">Cancel</button>
      </div>`;
    chatEl.insertAdjacentHTML('beforeend', box.outerHTML);
  }

  function scrollToBottom() {
    const body = element.querySelector('.assistant-body');
    if (body) body.scrollTop = body.scrollHeight;
  }

  function renderChat() {
    const messages = ctx.state.chat || [];
    if (!messages.length) {
      chatEl.innerHTML = html`
        <div class="msg">
          <div class="msg-bubble">
            Tell me what happened and I will log it. Anything I cannot place, I will ask about — never guess.
            Try “studied 2h for CS201”, “read 30 pages of Dune”, “gym 45 min hard” or “what's due this week?”.
          </div>
          <span class="msg-meta">Local engine</span>
        </div>
      `;
    } else {
      chatEl.innerHTML = messages
        .map((message, index) => {
          const isLast = index === messages.length - 1;
          const chips = (message.actions || [])
            .map((action) => {
              const label = typeof action === 'string' ? action : action.text || '';
              const failed = typeof action === 'object' && action && action.ok === false;
              return `<span class="applied-chip ${failed ? 'is-error' : ''}">${label}</span>`;
            })
            .join('');
          const hasApplied = (message.actions || []).some(
            (action) => action && (typeof action === 'string' ? true : action.ok !== false && (action.text || '')),
          );
          const showUndo =
            isLast &&
            message.role !== 'user' &&
            hasApplied &&
            typeof ctx.canUndo === 'function' &&
            ctx.canUndo();
          const undoBtn = showUndo
            ? `<button type="button" class="undo-btn" data-act="undo-last" title="Revert the actions from this reply">Undo</button>`
            : '';
          const time = message.at
            ? new Date(message.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : '';
          return `
            <div class="msg ${message.role === 'user' ? 'user' : ''}">
              <div class="msg-bubble">${escapeText(message.content)}</div>
              ${chips || undoBtn ? `<div class="applied">${chips}${undoBtn}</div>` : ''}
              <span class="msg-meta">${message.role === 'user' ? 'You' : message.source === 'model' ? 'Model' : 'Local engine'}${time ? ` · ${time}` : ''}</span>
            </div>`;
        })
        .join('');
    }

    if (modelErrorNote) {
      chatEl.insertAdjacentHTML('beforeend', `<div class="msg"><div class="msg-bubble">${escapeText(modelErrorNote)}</div></div>`);
    }

    if (pending) {
      chatEl.insertAdjacentHTML(
        'beforeend',
        '<div class="msg"><div class="msg-bubble"><span class="typing"><i></i><i></i><i></i></span></div><span class="msg-meta">Thinking</span></div>',
      );
    }

    scrollToBottom();
  }

  function renderSuggestions() {
    const items = suggestions(ctx.state);
    suggestEl.innerHTML = items
      .map((text) => html`<button type="button" class="suggest" data-suggest="${text}">${text}</button>`)
      .join('');
  }

  function updateBadge() {
    if (bridgeStatusValue && bridgeStatusValue.available) {
      badge.textContent = bridgeStatusValue.model || 'Model';
      badge.classList.add('is-live');
      badge.title = 'Answered by the model bridge';
    } else if (answeredBy.source === 'model') {
      badge.textContent = answeredBy.model ? `Model · ${answeredBy.model}` : 'Model';
      badge.classList.add('is-live');
      badge.title = 'Answered by the configured model bridge, then validated locally';
    } else {
      badge.textContent = 'Local engine';
      badge.classList.remove('is-live');
      badge.title = 'Deterministic local engine — no network, no key';
    }
  }

  function refresh() {
    renderChat();
    renderSuggestions();
  }

  function open() {
    element.classList.add('open');
    backdrop.classList.add('open');
    document.body.classList.add('assistant-open');
    element.setAttribute('aria-hidden', 'false');
    refresh();
    setTimeout(() => {
      input.focus();
      scrollToBottom();
    }, 60);
  }

  function close() {
    if (!element.classList.contains('open')) return;
    // Move focus out first: hiding a subtree that still holds focus is hidden from
    // assistive tech and is blocked by the browser.
    if (element.contains(document.activeElement)) document.activeElement.blur();
    element.classList.remove('open');
    backdrop.classList.remove('open');
    document.body.classList.remove('assistant-open');
    element.setAttribute('aria-hidden', 'true');
  }

  function toggle() {
    if (element.classList.contains('open')) close();
    else open();
  }

  async function send(rawText) {
    const text = String(rawText || '').trim();
    if (!text || pending) return;
    input.value = '';
    pending = true;

    // Snapshot the store before this turn so a later Undo can revert data and transcript together.
    const beforeTurn =
      typeof structuredClone === 'function' ? structuredClone(ctx.state) : JSON.parse(JSON.stringify(ctx.state));

    ctx.dispatch({ type: 'chat.append', role: 'user', content: text });
    refresh();

    let reply = '';
    let actions = [];
    let source = 'local';
    let model = '';

    modelErrorNote = null;
    const status = await bridgeStatus();
    bridgeStatusValue = status;
    if (status.available) {
      try {
        const answer = await askModel(text, ctx.state, ctx.state.chat || []);
        reply = answer.reply;
        actions = answer.actions || [];
        source = 'model';
        model = answer.model || '';
      } catch (error) {
        const statusText = error && error.status ? `HTTP ${error.status}` : 'network';
        const bodyText = error && error.body ? ` ${error.body}` : '';
        console.error(`/api/assistant failed: ${statusText}${bodyText}`);
        modelErrorNote = `AI unavailable (${statusText}) — fell back to local engine`;
      }
    }

    if (!reply) {
      const local = interpret(text, ctx.state);
      reply = local.reply;
      actions = local.actions || [];
      source = 'local';
    }

    const WRITE_TYPES = ['task.create', 'task.complete', 'food.log'];
    const confirmActions = actions.filter((a) => a && typeof a === 'object' && WRITE_TYPES.includes(a.type));
    const immediateActions = actions.filter((a) => !(a && typeof a === 'object' && WRITE_TYPES.includes(a.type)));
    const contextActions = immediateActions.filter((a) => a && a.type === 'chat.setContext');
    const visibleActions = immediateActions.filter((a) => !(a && a.type === 'chat.setContext'));
    if (contextActions.length) ctx.applyActions(contextActions);
    const applied = ctx.applyActions(visibleActions);
    if (applied.errors.length) {
      reply += `\n\nNot applied: ${applied.errors.join(' ')}`;
    }

    const chips = [
      ...applied.applied.map((summary) => ({ text: summary, ok: true })),
      ...applied.errors.map((error) => ({ text: error, ok: false })),
    ];

    pending = false;
    answeredBy = { source, model };
    ctx.dispatch({ type: 'chat.append', role: 'assistant', content: reply, actions: chips, source });
    if (applied.applied.length && typeof ctx.pushUndo === 'function') {
      ctx.pushUndo(beforeTurn, applied.applied.join(' · '));
    }
    updateBadge();
    refresh();
    if (confirmActions.length) {
      pendingConfirmActions = confirmActions;
      pendingConfirmSnapshot = beforeTurn;
      renderConfirmCard(confirmActions);
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    send(input.value);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
  });

  suggestEl.addEventListener('click', (event) => {
    const target = event.target.closest('[data-suggest]');
    if (!target) return;
    send(target.dataset.suggest);
  });

  element.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-act]');
    if (!target) return;
    const act = target.dataset.act;
    if (act === 'close-assistant') close();
    if (act === 'undo-last') {
      ctx.undoLast();
      return;
    }
    if (act === 'confirm-pending') {
      if (!pendingConfirmActions.length) return;
      const result = ctx.applyActions(pendingConfirmActions);
      if (result.applied.length) {
        for (const item of result.applied) ctx.toast(item.text || '');
        if (typeof ctx.pushUndo === 'function') {
          ctx.pushUndo(pendingConfirmSnapshot, result.applied.map((item) => item.text).join(' '));
        }
      }
      if (result.errors.length) {
        for (const error of result.errors) ctx.toast(error, 'error');
      }
      pendingConfirmActions = [];
      refresh();
      return;
    }
    if (act === 'cancel-pending') {
      pendingConfirmActions = [];
      refresh();
      return;
    }
    if (act === 'clear-chat') {
      const ok = await ctx.confirm({
        title: 'Clear chat history?',
        body: 'The transcript is removed. Everything you logged through the assistant stays.',
        confirmLabel: 'Clear chat',
      });
      if (ok) {
        ctx.dispatch({ type: 'chat.clear' });
        answeredBy = { source: 'local', model: '' };
        updateBadge();
        refresh();
      }
    }
  });

  backdrop.addEventListener('click', close);

  updateBadge();
  bridgeStatus().then((status) => {
    bridgeStatusValue = status;
    updateBadge();
  });

  return { element, backdrop, open, close, toggle, refresh, send };
}

function escapeText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
