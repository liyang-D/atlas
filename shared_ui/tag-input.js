/* Shared, dependency-free tag/category picker. Drafts never emit input/change. */
(function (global) {
  'use strict';
  let nextId = 0;
  const normalize = value => String(value ?? '').normalize('NFKC').trim().toLocaleLowerCase();
  const clean = value => String(value ?? '').trim();
  const unique = values => {
    const seen = new Set();
    return values.map(clean).filter(value => {
      const key = normalize(value);
      if (!key || seen.has(key)) return false;
      seen.add(key); return true;
    });
  };
  function distance(left, right, limit) {
    const a = Array.from(left), b = Array.from(right);
    if (Math.abs(a.length - b.length) > limit || Math.max(a.length, b.length) > 64) return limit + 1;
    let previous = b.map((_, i) => i + 1); previous.unshift(0);
    for (let i = 0; i < a.length; i++) {
      const row = [i + 1]; let minimum = row[0];
      for (let j = 0; j < b.length; j++) {
        row[j + 1] = Math.min(row[j] + 1, previous[j + 1] + 1, previous[j] + (a[i] === b[j] ? 0 : 1));
        minimum = Math.min(minimum, row[j + 1]);
      }
      if (minimum > limit) return limit + 1;
      previous = row;
    }
    return previous[b.length];
  }
  function match(values, query, selected = []) {
    const needle = normalize(query), excluded = new Set(selected.map(normalize));
    const length = Array.from(needle).length, limit = length >= 6 ? 2 : 1;
    return unique(values).map((value, index) => {
      const key = normalize(value);
      if (excluded.has(key)) return null;
      if (!needle) return {value, score: 3, index};
      if (key === needle) return {value, score: 0, index};
      if (key.startsWith(needle)) return {value, score: 1, index};
      if (key.includes(needle)) return {value, score: 2, index};
      if (global.SharedSearch?.matches(value, query)) return {value, score: 3, index};
      if (length >= 2 && index < 400) {
        const difference = distance(needle, key, limit);
        if (difference <= limit) return {value, score: 4 + difference, index, similar: true};
      }
      return null;
    }).filter(Boolean).sort((a, b) => a.score - b.score || a.index - b.index).slice(0, 8);
  }
  function attach(original, options = {}) {
    if (!original || !original.ownerDocument) throw new TypeError('SharedTagInput requires an input element');
    if (original.__sharedTagInput) return original.__sharedTagInput;
    const document = original.ownerDocument, window = document.defaultView || global;
    const multiple = options.multiple !== false, zh = options.locale !== 'en';
    const id = `shared-tag-${++nextId}`;
    // type=hidden inputs cease being labelable, so retain these before hiding.
    const labels = Array.from(original.labels || []);
    const saved = Object.fromEntries(['type', 'hidden', 'aria-hidden', 'tabindex', 'list'].map(name => [name, original.getAttribute(name)]));
    const wrapper = document.createElement('div'); wrapper.className = 'shared-tag-input';
    const chips = document.createElement('div'); chips.className = 'shared-tag-chips';
    const query = document.createElement('input'); query.type = 'text'; query.className = 'shared-tag-query';
    query.id = `${id}-query`; query.autocomplete = 'off'; query.spellcheck = false;
    query.setAttribute('role', 'combobox'); query.setAttribute('aria-autocomplete', 'list');
    query.setAttribute('aria-haspopup', 'listbox'); query.setAttribute('aria-expanded', 'false');
    if (saved.tabindex !== null) query.setAttribute('tabindex', saved.tabindex);
    const popup = document.createElement('div'); popup.id = `${id}-list`; popup.className = 'shared-tag-popup';
    popup.setAttribute('role', 'listbox'); popup.hidden = true;
    query.setAttribute('aria-controls', popup.id);
    wrapper.append(chips, query); original.parentNode.insertBefore(wrapper, original);
    (original.closest('dialog') || document.body).append(popup);
    // A hidden *type*, rather than only display:none, keeps native form validation
    // on the visible proxy and cannot block a form before its submit handler flushes.
    original.type = 'hidden'; original.hidden = true; original.setAttribute('aria-hidden', 'true'); original.setAttribute('tabindex', '-1');
    original.removeAttribute('list');
    let values = [], rows = [], active = -1, opened = false, destroyed = false, composing = false;
    const listeners = [];
    const on = (node, type, fn, config) => { node.addEventListener(type, fn, config); listeners.push(() => node.removeEventListener(type, fn, config)); };
    const source = () => {
      try { const result = typeof options.suggestions === 'function' ? options.suggestions() : options.suggestions; return unique(Array.isArray(result) ? result.filter(value => typeof value === 'string') : []); }
      catch (_) { return []; }
    };
    // Initial selections are historical data: retain spelling and even existing
    // case variants. Only newly accepted values are normalized for deduplication.
    const parse = input => (Array.isArray(input) ? input.map(value => String(value ?? '')) : (multiple ? String(input ?? '').split(/[,，\r\n]+/) : [clean(input)]).map(clean)).filter(value => clean(value)).slice(0, multiple ? Infinity : 1);
    const editable = () => !original.disabled && !original.readOnly;
    const draftChanged = () => original.dispatchEvent(new window.CustomEvent('shared-tag-draft', {bubbles: true, detail: {hasDraft: !!clean(query.value)}}));
    function syncAttributes() {
      query.disabled = original.disabled; query.readOnly = original.readOnly;
      query.required = original.required && values.length === 0;
      for (const name of ['pattern', 'minlength', 'maxlength']) {
        const value = original.getAttribute(name);
        if (value !== null) query.setAttribute(name, value); else query.removeAttribute(name);
      }
      query.placeholder = options.placeholder ?? original.getAttribute('placeholder') ?? (zh ? '添加标签' : 'Add tags');
      for (const name of ['aria-label', 'aria-labelledby', 'aria-describedby']) {
        const value = original.getAttribute(name);
        if (value !== null) query.setAttribute(name, value); else query.removeAttribute(name);
      }
      if (!query.hasAttribute('aria-label') && !query.hasAttribute('aria-labelledby')) {
        const label = labels.map(item => item.textContent.trim()).join(' ');
        query.setAttribute('aria-label', label || query.placeholder || (zh ? '标签' : 'Tags'));
      }
      wrapper.classList.toggle('is-disabled', !!original.disabled);
      wrapper.classList.toggle('is-readonly', !!original.readOnly);
      for (const button of chips.querySelectorAll('button')) button.disabled = !editable();
      if (!editable()) close();
    }
    function renderChips() {
      chips.replaceChildren();
      for (const value of values) {
        const chip = document.createElement('span'); chip.className = 'shared-tag-chip';
        const text = document.createElement('span'); text.className = 'shared-tag-chip-text'; text.textContent = value; text.title = value;
        const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'shared-tag-remove'; remove.textContent = '×';
        remove.setAttribute('aria-label', `${zh ? '移除' : 'Remove'} ${value}`); remove.disabled = !editable();
        remove.addEventListener('click', event => { event.preventDefault(); if (editable()) { commit(values.filter(item => item !== value)); query.focus(); show(); } });
        chip.append(text, remove); chips.append(chip);
      }
      syncAttributes();
    }
    function commit(next) {
      const result = parse(next), text = result.join(', '), changed = text !== original.value;
      values = result; original.value = text; query.setCustomValidity(''); renderChips();
      if (changed) {
        original.dispatchEvent(new window.Event('input', {bubbles: true}));
        original.dispatchEvent(new window.Event('change', {bubbles: true}));
      }
      return values.slice();
    }
    function accept(terms) {
      if (!editable()) return values.slice();
      const previous = query.value;
      for (const term of terms) {
        const value = clean(term); if (!value) continue;
        query.value = value; query.setCustomValidity('');
        const minimum = original.getAttribute('minlength'), maximum = original.getAttribute('maxlength');
        if ((minimum !== null && value.length < Number(minimum)) || (maximum !== null && value.length > Number(maximum))) {
          query.setCustomValidity(zh ? '标签长度不符合要求' : 'Tag length does not meet the requirement');
        }
        const valid = query.checkValidity();
        if (!valid) { const message = query.validationMessage; query.value = previous || value; query.setCustomValidity(message); query.reportValidity(); return false; }
      }
      query.value = previous; query.setCustomValidity('');
      const dictionary = source();
      const next = multiple ? values.slice() : [];
      for (const term of terms) {
        const value = clean(term); if (!value) continue;
        const exact = values.find(item => normalize(item) === normalize(value)) || dictionary.find(item => normalize(item) === normalize(value));
        const selected = exact || value;
        if (!next.some(item => normalize(item) === normalize(selected))) next.push(selected);
        if (!multiple) break;
      }
      return commit(next);
    }
    function flush() {
      if (destroyed || !editable() || !clean(query.value)) return values.slice();
      const draft = query.value; const result = accept(parse(draft));
      if (result === false) return values.slice();
      query.value = '';
      draftChanged(); active = -1; if (opened) renderPopup(); return result;
    }
    function position() {
      if (!opened || destroyed) return;
      const rect = wrapper.getBoundingClientRect(), viewport = window.visualViewport;
      const leftEdge = (viewport?.offsetLeft || 0) + 8, topEdge = (viewport?.offsetTop || 0) + 8;
      const rightEdge = leftEdge + (viewport?.width || window.innerWidth) - 16;
      const bottomEdge = topEdge + (viewport?.height || window.innerHeight) - 16;
      const width = Math.min(Math.max(rect.width, 200), rightEdge - leftEdge);
      const left = Math.max(leftEdge, Math.min(rect.left, rightEdge - width));
      const below = Math.max(0, bottomEdge - Math.max(rect.bottom, topEdge) - 5), above = Math.max(0, Math.min(rect.top, bottomEdge) - topEdge - 5);
      const down = below >= 120 || below >= above, available = down ? below : above;
      popup.style.width = `${width}px`; popup.style.left = `${left}px`; popup.style.maxHeight = `${Math.min(280, available)}px`;
      const height = Math.min(popup.scrollHeight, 280, available);
      const preferredTop = down ? rect.bottom + 5 : rect.top - height - 5;
      popup.style.top = `${Math.max(topEdge, Math.min(preferredTop, bottomEdge - height))}px`;
    }
    function highlight(index) {
      active = index;
      Array.from(popup.children).forEach((node, i) => { node.setAttribute('aria-selected', String(i === active)); node.classList.toggle('is-active', i === active); });
      if (active >= 0 && popup.children[active]) {
        query.setAttribute('aria-activedescendant', popup.children[active].id);
        popup.children[active].scrollIntoView({block: 'nearest'});
      } else query.removeAttribute('aria-activedescendant');
    }
    function choose(index) {
      if (!rows[index] || !editable()) return;
      const value = rows[index].value; if (accept([value]) === false) return; query.value = ''; draftChanged(); active = -1;
      query.focus(); renderPopup();
    }
    function renderPopup() {
      const dictionary = source(), text = clean(query.value), selected = new Set(values.map(normalize));
      rows = match(dictionary, text, values);
      if (text && !dictionary.some(value => normalize(value) === normalize(text)) && !selected.has(normalize(text))) rows.push({value: text, create: true});
      popup.replaceChildren(); active = -1; query.removeAttribute('aria-activedescendant');
      rows.forEach((row, index) => {
        const node = document.createElement('div'); node.className = 'shared-tag-option'; node.id = `${id}-option-${index}`;
        node.setAttribute('role', 'option'); node.setAttribute('aria-selected', 'false');
        const label = document.createElement('span'); label.className = 'shared-tag-option-text';
        label.textContent = row.create ? (zh ? `新建「${row.value}」` : `Create “${row.value}”`) : row.value;
        node.append(label);
        if (row.similar) { const hint = document.createElement('span'); hint.className = 'shared-tag-hint'; hint.textContent = zh ? '相似' : 'Similar'; node.append(hint); }
        node.addEventListener('pointerdown', event => event.preventDefault());
        node.addEventListener('mousedown', event => event.preventDefault());
        node.addEventListener('pointermove', () => highlight(index));
        node.addEventListener('click', event => { event.preventDefault(); choose(index); }); popup.append(node);
      });
      popup.hidden = !opened || rows.length === 0; query.setAttribute('aria-expanded', String(opened && rows.length > 0)); position();
    }
    function show() { if (editable() && !destroyed) { opened = true; renderPopup(); } }
    function close() { opened = false; active = -1; popup.hidden = true; query.setAttribute('aria-expanded', 'false'); query.removeAttribute('aria-activedescendant'); }
    on(query, 'focus', show);
    on(query, 'click', show);
    on(query, 'input', event => {
      event.stopPropagation(); query.setCustomValidity('');
      if (!composing && multiple && /[,，\r\n]/.test(query.value)) {
        const parts = query.value.split(/[,，\r\n]+/), last = parts.pop(); if (accept(parts) !== false) query.value = last;
      }
      draftChanged(); show();
    });
    on(query, 'change', event => event.stopPropagation());
    on(query, 'compositionstart', () => { composing = true; });
    on(query, 'compositionend', () => { composing = false; query.dispatchEvent(new window.Event('input', {bubbles: true})); });
    on(query, 'keydown', event => {
      if (event.isComposing || composing) return;
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && editable()) {
        event.preventDefault(); event.stopPropagation(); if (!opened) show();
        if (rows.length) highlight(event.key === 'ArrowDown' ? (active + 1) % rows.length : (active < 0 ? rows.length - 1 : (active + rows.length - 1) % rows.length));
      } else if (event.key === 'Enter' && editable() && (clean(query.value) || (opened && active >= 0))) {
        event.preventDefault(); event.stopPropagation(); if (opened && active >= 0) choose(active); else { flush(); close(); }
      } else if (event.key === 'Escape' && opened) {
        event.preventDefault(); event.stopPropagation(); close();
      } else if (event.key === 'Tab') { flush(); close(); }
      else if (event.key === 'Backspace' && !query.value && values.length && editable()) { event.preventDefault(); commit(values.slice(0, -1)); show(); }
      else if (multiple && (event.key === ',' || event.key === '，') && editable()) { event.preventDefault(); flush(); show(); }
    });
    on(query, 'paste', event => {
      const text = event.clipboardData?.getData('text');
      if (!editable() || !multiple || !text || !/[,，\r\n]/.test(text)) return;
      event.preventDefault(); const start = query.selectionStart ?? query.value.length, end = query.selectionEnd ?? start;
      const draft = query.value.slice(0, start) + text + query.value.slice(end); query.value = draft;
      if (accept(parse(draft)) !== false) query.value = ''; draftChanged(); show();
    });
    // Do not add chips between pointerdown and click: wrapping can move the
    // clicked Save button before pointerup and cause the first click to miss.
    // Programmatic focus changes also retain drafts until an explicit commit.
    on(query, 'blur', event => { if (!wrapper.contains(event.relatedTarget) && !popup.contains(event.relatedTarget)) close(); });
    on(wrapper, 'click', event => { if (event.target === wrapper || event.target === chips) query.focus(); });
    // Capture click after its target is fixed, before the target's Save handler.
    // Blur may already have closed the popup, so draft state, not opened, matters.
    on(document, 'click', event => { if (!wrapper.contains(event.target) && !popup.contains(event.target)) { flush(); close(); } }, true);
    on(original, 'invalid', event => { event.preventDefault(); query.focus(); query.reportValidity(); });
    for (const label of labels) on(label, 'click', event => { if (!wrapper.contains(event.target)) { event.preventDefault(); query.focus(); } });
    on(window, 'resize', position); on(document, 'scroll', position, true);
    if (window.visualViewport) { on(window.visualViewport, 'resize', position); on(window.visualViewport, 'scroll', position); }
    const observer = window.MutationObserver ? new window.MutationObserver(syncAttributes) : null;
    observer?.observe(original, {attributes: true, attributeFilter: ['disabled', 'readonly', 'required', 'pattern', 'minlength', 'maxlength', 'aria-label', 'aria-labelledby', 'aria-describedby', 'placeholder']});
    const controller = {
      setValues(input) {
        values = parse(input); query.value = ''; original.value = values.join(', '); query.setCustomValidity(''); renderChips(); if (opened) renderPopup();
      },
      getValues: () => values.slice(), refreshSuggestions: () => { if (opened) renderPopup(); }, flush,
      hasDraft: () => !!clean(query.value), focus: () => query.focus(),
      setDisabled(disabled) { original.disabled = !!disabled; syncAttributes(); },
      destroy() {
        if (destroyed) return; destroyed = true; observer?.disconnect(); listeners.forEach(remove => remove());
        // Restore the editable text, including an uncommitted draft, without firing save events.
        if (clean(query.value)) original.value = (multiple ? [...values, clean(query.value)] : [clean(query.value)]).join(', ');
        wrapper.remove(); popup.remove();
        for (const [name, value] of Object.entries(saved)) { if (value === null) original.removeAttribute(name); else original.setAttribute(name, value); }
        delete original.__sharedTagInput;
      }
    };
    original.__sharedTagInput = controller; values = parse(original.value); original.value = values.join(', '); renderChips();
    return controller;
  }
  global.SharedTagInput = Object.freeze({attach, normalize, match});
})(typeof window !== 'undefined' ? window : globalThis);
