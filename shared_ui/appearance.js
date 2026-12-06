'use strict';

(() => {
  if (window.SharedAppearance) return;
  const defaults = Object.freeze({ version: 1, revision: 0, ui_scale: 1, reading_scale: 1, reading_font: 'app', density: 'standard' });
  const editable = ['ui_scale', 'reading_scale', 'reading_font', 'density'];
  const labels = {
    zh: { title: '显示设置', close: '关闭显示设置', ui: '界面字号', reading: '阅读字号', font: '正文字体', density: '界面密度', app: '应用默认', system: '系统字体', serif: '衬线字体', standard: '标准', compact: '紧凑', reset: '恢复默认', error: '保存失败', retry: '重试' },
    en: { title: 'Display settings', close: 'Close display settings', ui: 'Interface size', reading: 'Reading size', font: 'Reading font', density: 'Density', app: 'App default', system: 'System font', serif: 'Serif', standard: 'Standard', compact: 'Compact', reset: 'Reset to defaults', error: 'Unable to save', retry: 'Retry' },
  };
  const text = key => labels[(window.SharedAppearanceOptions?.locale || document.documentElement.lang || 'zh').toLowerCase().startsWith('en') ? 'en' : 'zh'][key];
  let saved = { ...defaults }, pending = {}, sending = {}, failed = {}, preview = {};
  let saving = null, refreshing = null, saveTimer, lastRefresh = -Infinity;
  let dialog, controls = {}, previousFocus, previousSelection;
  const transitions = new WeakMap();
  const hasFields = value => Object.keys(value).length > 0;
  const effective = () => ({ ...saved, ...failed, ...sending, ...pending, ...preview });
  const inactive = () => window.AtlasRuntime?.inactive?.() === true;

  function animate(element) {
    if (!element || typeof element !== 'object') return;
    const previous = transitions.get(element);
    if (previous) { previous.cancel(); transitions.delete(element); }
    if (typeof element.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    try {
      const motion = element.animate([{ opacity: .8, transform: 'translateY(2px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 120, easing: 'ease-out' });
      transitions.set(element, motion);
      Promise.resolve(motion.finished).catch(() => {}).finally(() => {
        if (transitions.get(element) === motion) transitions.delete(element);
      });
      return motion;
    } catch (_) { /* View changes remain immediate without WAAPI support. */ }
  }

  function normalise(value) {
    const settings = value?.settings || value;
    if (!settings || typeof settings !== 'object' || Array.isArray(settings) || Object.keys(settings).some(key => !Object.prototype.hasOwnProperty.call(defaults, key))) throw new Error('显示设置无效。');
    const result = { ...defaults, ...settings };
    if (result.version !== 1 || !Number.isInteger(result.revision) || result.revision < 0) throw new Error('显示设置版本无效。');
    for (const [field, max] of [['ui_scale', 1.25], ['reading_scale', 1.3]]) {
      if (typeof result[field] !== 'number' || !Number.isFinite(result[field]) || result[field] < .9 || result[field] > max) throw new Error('字号范围无效。');
    }
    if (!['app', 'system', 'serif'].includes(result.reading_font) || !['standard', 'compact'].includes(result.density)) throw new Error('显示设置选项无效。');
    return result;
  }

  function paint() {
    const settings = effective(), root = document.documentElement;
    root.style.setProperty('--app-ui-scale', String(settings.ui_scale));
    root.style.setProperty('--app-reading-scale', String(settings.reading_scale));
    root.dataset.appDensity = settings.density;
    root.dataset.appReadingFont = settings.reading_font;
    for (const field of editable) {
      if (!controls[field]) continue;
      controls[field].value = String(settings[field]);
      if (controls[field + '_value']) {
        const percentage = `${Math.round(settings[field] * 100)}%`;
        controls[field + '_value'].textContent = percentage;
        controls[field].setAttribute('aria-valuetext', percentage);
      }
    }
    if (dialog) {
      dialog.setAttribute('aria-busy', String(!!saving));
      controls.error.hidden = !hasFields(failed);
      controls.retry.hidden = !hasFields(failed);
    }
    return { ...settings };
  }

  function apply(value) {
    const settings = normalise(value);
    // A delayed GET must not undo a newer native or browser revision.
    if (settings.revision >= saved.revision) saved = settings;
    return paint();
  }

  async function request(method, patch) {
    const headers = { Accept: 'application/json' };
    if (method === 'PUT') {
      headers['Content-Type'] = 'application/json';
      const options = window.SharedAppearanceOptions || {};
      let token = typeof options.csrfToken === 'function' ? await options.csrfToken() : options.csrfToken;
      token ||= document.querySelector('meta[name="csrf-token"]')?.content || document.querySelector('meta[name="csrf"]')?.content || document.body?.dataset.csrfToken || document.body?.dataset.csrf;
      if (token) headers[options.csrfHeader || 'X-CSRF-Token'] = token;
    }
    const response = await fetch('/api/appearance', { method, cache: 'no-store', credentials: 'same-origin', headers, ...(patch ? { body: JSON.stringify(patch) } : {}) });
    let body;
    try { body = await response.json(); } catch (_) { throw new Error('显示设置无法保存。'); }
    if (!response.ok || body?.ok !== true) throw new Error(body?.error || '显示设置无法保存。');
    return normalise(body.settings);
  }

  function refresh() {
    if (document.hidden || inactive() || saving || hasFields(pending) || hasFields(preview)) return Promise.resolve(effective());
    if (refreshing) return refreshing;
    if (Date.now() - lastRefresh < 1000) return Promise.resolve(effective());
    lastRefresh = Date.now();
    const operation = request('GET').then(apply).catch(() => effective());
    refreshing = operation;
    operation.finally(() => { if (refreshing === operation) refreshing = null; });
    return operation;
  }

  function flush() {
    clearTimeout(saveTimer);
    if (saving) return saving;
    if (!hasFields(pending)) return Promise.resolve(effective());
    const patch = { ...failed, ...pending };
    pending = {}; failed = {}; sending = patch;
    const operation = (async () => {
      try {
        const settings = await request('PUT', patch);
        sending = {};
        apply(settings);
      } catch (error) {
        failed = { ...patch, ...failed }; sending = {};
        if (controls.error) controls.error.title = error.message;
      }
    })();
    saving = operation; paint();
    operation.finally(() => {
      if (saving === operation) saving = null;
      paint();
      if (hasFields(pending)) flush();
    });
    return operation;
  }

  function change(field, value, commit) {
    const next = normalise({ ...effective(), [field]: value });
    preview[field] = next[field];
    if (commit) {
      pending[field] = next[field]; delete preview[field];
      clearTimeout(saveTimer); saveTimer = setTimeout(flush, 120);
    }
    paint();
  }

  function fontShortcut(event) {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.isComposing || event.isTrusted === false || document.hidden) return;
    const direction = event.key === '+' || event.key === '=' ? 1 : event.key === '-' ? -1 : event.key === '0' ? 0 : null;
    if (direction === null || (event.shiftKey && direction !== 1)) return;
    // Native windows consume this key before it reaches WebKit. In a browser,
    // change the shared font scales instead of also applying browser zoom.
    event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation?.();
    window.AtlasRuntime?.touch?.();
    const current = effective();
    const patch = {};
    for (const [field, maximum] of [['ui_scale', 1.25], ['reading_scale', 1.3]]) {
      const next = direction === 0 ? 1 : Math.min(maximum, Math.max(.9, Math.round((current[field] + direction * .05) * 100) / 100));
      if (next !== current[field] || Object.prototype.hasOwnProperty.call(preview, field)) patch[field] = next;
    }
    if (!hasFields(patch)) return;
    for (const [field, value] of Object.entries(patch)) { pending[field] = value; delete preview[field]; }
    clearTimeout(saveTimer); saveTimer = setTimeout(flush, 120);
    paint();
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function finishClose() {
    preview = {}; paint(); flush();
    if (previousFocus?.isConnected !== false) {
      previousFocus?.focus?.({ preventScroll: true });
      if (previousSelection && typeof previousFocus?.setSelectionRange === 'function') {
        previousFocus.setSelectionRange(...previousSelection);
      }
    }
  }

  function close() {
    if (!dialog?.hasAttribute('open')) return;
    if (typeof dialog.close === 'function') dialog.close();
    else { dialog.removeAttribute('open'); finishClose(); }
  }

  function buildDialog() {
    dialog = element('dialog', 'shared-appearance-dialog');
    dialog.id = 'shared-appearance-dialog';
    dialog.setAttribute('aria-labelledby', 'shared-appearance-title');
    dialog.setAttribute('aria-modal', 'true');
    const header = element('header', 'shared-appearance-header');
    const title = element('h2', '', text('title')); title.id = 'shared-appearance-title';
    const dismiss = element('button', 'shared-appearance-close', '×'); dismiss.type = 'button'; dismiss.setAttribute('aria-label', text('close'));
    dismiss.addEventListener('click', close); header.append(title, dismiss); dialog.append(header);
    for (const [field, labelText, maximum] of [['ui_scale', text('ui'), 1.25], ['reading_scale', text('reading'), 1.3]]) {
      const row = element('div', 'shared-appearance-row');
      const label = element('label', '', labelText); label.htmlFor = 'shared-appearance-' + field;
      const output = element('output'); output.setAttribute('for', label.htmlFor);
      const input = element('input'); input.type = 'range'; input.id = label.htmlFor; input.min = '.9'; input.max = String(maximum); input.step = '.01';
      input.addEventListener('input', () => change(field, Number(input.value), false));
      input.addEventListener('change', () => change(field, Number(input.value), true));
      controls[field] = input; controls[field + '_value'] = output;
      row.append(label, output, input); dialog.append(row);
    }
    for (const [field, labelText, choices] of [['reading_font', text('font'), [['app', text('app')], ['system', text('system')], ['serif', text('serif')]]], ['density', text('density'), [['standard', text('standard')], ['compact', text('compact')]]]]) {
      const row = element('div', 'shared-appearance-row shared-appearance-select-row');
      const label = element('label', '', labelText); label.htmlFor = 'shared-appearance-' + field;
      const select = element('select'); select.id = label.htmlFor;
      for (const [value, name] of choices) { const option = element('option', '', name); option.value = value; select.append(option); }
      select.addEventListener('change', () => change(field, select.value, true));
      controls[field] = select; row.append(label, select); dialog.append(row);
    }
    const footer = element('footer', 'shared-appearance-footer');
    const reset = element('button', 'shared-appearance-reset', text('reset')); reset.type = 'button';
    reset.addEventListener('click', () => {
      preview = {}; pending = { ...pending, ...Object.fromEntries(editable.map(field => [field, defaults[field]])) };
      paint(); flush();
    });
    const error = element('span', 'shared-appearance-error', text('error')); error.setAttribute('role', 'alert'); error.hidden = true;
    const retry = element('button', 'shared-appearance-retry', text('retry')); retry.type = 'button'; retry.hidden = true;
    retry.addEventListener('click', () => { pending = { ...failed, ...pending }; failed = {}; flush(); });
    controls.error = error; controls.retry = retry;
    footer.append(reset, error, retry); dialog.append(footer);
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    dialog.addEventListener('close', finishClose);
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
    });
    dialog.addEventListener('keydown', event => {
      // Dialog controls keep their native keyboard defaults, while app-wide
      // save/navigation/review shortcuts must never act on the page behind it.
      event.stopPropagation();
      if (event.key === 'Escape') { event.preventDefault(); close(); return; }
      if (event.key !== 'Tab') return;
      const targets = [...dialog.querySelectorAll('button, input, select')].filter(node => !node.disabled && !node.hidden);
      const first = targets[0], last = targets[targets.length - 1];
      if ((event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) {
        event.preventDefault(); (event.shiftKey ? last : first)?.focus();
      }
    });
    document.body.append(dialog);
  }

  function open(trigger) {
    if (!document.body) return;
    window.AtlasRuntime?.touch?.();
    if (!dialog) buildDialog();
    if (!dialog.hasAttribute('open')) {
      previousFocus = document.activeElement || trigger;
      previousSelection = typeof previousFocus?.selectionStart === 'number' ? [previousFocus.selectionStart, previousFocus.selectionEnd, previousFocus.selectionDirection || 'none'] : null;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      paint(); controls.ui_scale.focus();
      animate(dialog);
    }
    refresh();
  }

  function decorate(trigger) {
    trigger.classList.add('shared-appearance-trigger');
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', 'shared-appearance-dialog');
    if (!trigger.getAttribute('aria-label')) trigger.setAttribute('aria-label', text('title'));
  }

  window.SharedAppearance = Object.freeze({ open, apply, refresh, animate });
  document.addEventListener('keydown', fontShortcut, { capture: true });
  document.addEventListener('shared-appearance-changed', event => {
    try { apply(event.detail); } catch (_) { /* Ignore malformed native events; retain the current display. */ }
  });
  document.addEventListener('click', event => {
    const trigger = event.target.closest?.('[data-appearance-settings]');
    if (!trigger || trigger.disabled || trigger.getAttribute('aria-disabled') === 'true') return;
    event.preventDefault(); decorate(trigger); open(trigger);
  });
  function gestureRefresh(event) {
    if (event.isTrusted === false || Date.now() - lastRefresh < 30000) return;
    if (inactive()) window.AtlasRuntime?.touch?.();
    refresh();
  }
  document.addEventListener('pointerdown', gestureRefresh, { passive: true });
  document.addEventListener('keydown', gestureRefresh);
  window.addEventListener('focus', refresh);
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  function start() {
    document.querySelectorAll('[data-appearance-settings]').forEach(decorate);
    paint(); refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
