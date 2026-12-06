'use strict';

(() => {
  window.AtlasI18n?.register({
  "未命名便签": "Untitled note",
  "日记": "Journal",
  "引用需要容器和 API。": "References need a container and an API.",
  "时间轴": "Timeline",
  "关联便签": "Linked notes",
  "引用日记": "Link journal entry",
  "引用便签": "Link note",
  "搜索便签": "Search notes",
  "搜索日记": "Search journal",
  "收起引用选择": "Close link picker",
  "选择已有便签": "Choose existing notes",
  "选择已有日记": "Choose existing journal entries",
  "便签暂不可用": "Note unavailable",
  "日记暂不可用": "Journal entry unavailable",
  "暂时无法打开引用。": "The linked item could not be opened.",
  "解除引用：": "Unlink: ",
  "日期未记录": "Date not recorded",
  "暂无记录": "No records yet",
  "暂时无法读取引用。": "Links could not be loaded.",
  "没有匹配的条目": "No matching items",
  "暂无便签": "No notes yet",
  "暂无日记": "No journal entries yet",
  "暂时无法读取条目。": "Items could not be loaded.",
  "引用已在别处更改，请重试。": "Links changed elsewhere. Try again.",
  "引用暂时无法保存，请重试。": "The link could not be saved. Try again."
});
  const t = (key, params = {}) => window.AtlasI18n?.t(key, params) ?? String(key).replace(/\{(\w+)\}/g, (_match, name) => String(params[name] ?? '{' + name + '}'));
  const localError = value => window.AtlasI18n?.error?.(value) ?? t(value);
  const PATHS = {
    link: '<path d="m10 13 4-4M8 16l-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0M13 8l1-1a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0"/>',
    unlink: '<path d="m4 4 16 16M8 16l-1 1a3.5 3.5 0 0 1-5-5l3-3M13 8l1-1a3.5 3.5 0 0 1 5 5l-2 2M9 3v3M3 9h3M15 18v3M18 15h3"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
  };
  const label = (item, type) => item?.title || String(type === 'note' ? item?.content || '' : item?.text || '').replace(/[#*_`]/g, '').trim().split('\n')[0].slice(0, 70) || (type === 'note' ? t('未命名便签') : t('日记'));
  const date = value => typeof value === 'string' ? value.slice(0, 10) : '';
  const matches = (text, query) => window.SharedSearch ? window.SharedSearch.matches(text, query) : text.toLocaleLowerCase().includes(query.toLocaleLowerCase());
  function element(tag, className, text) { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; }
  function iconButton(name, kind, handler) {
    const button = element('button', 'reference-icon'); button.type = 'button'; button.setAttribute('aria-label', name); button.title = name;
    // Only fixed, application-owned SVG paths are interpolated.
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.6'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = PATHS[kind]; button.append(svg); button.addEventListener('click', handler); return button;
  }
  function create(root, options) {
    if (!root || typeof options?.api !== 'function') throw new Error(t('引用需要容器和 API。'));
    const ownerType = options.type === 'note' ? 'note' : 'journal', targetType = ownerType === 'note' ? 'journal' : 'note';
    const heading = ownerType === 'note' ? t('时间轴') : t('关联便签');
    let owner = null, items = [], revision = null, candidates = [], visible = [], active = -1;
    let shown = false, expanded = false, dead = false, epoch = 0, candidateEpoch = 0, operation = null;
    const panel = element('section', ownerType === 'note' ? 'reference-panel reference-timeline' : 'reference-panel reference-journal detail-section'), header = element('div', 'reference-heading'), title = element('h3', '', heading);
    const add = iconButton(ownerType === 'note' ? t('引用日记') : t('引用便签'), 'link', () => togglePicker()); add.setAttribute('aria-expanded', 'false');
    header.append(title, add);
    const status = element('p', 'reference-status'); status.hidden = true; status.setAttribute('role', 'status');
    const list = element('div', ownerType === 'note' ? 'reference-list reference-timeline-list' : 'reference-list'); list.setAttribute('aria-label', heading);
    const picker = element('div', 'reference-picker'); picker.hidden = true;
    const searchRow = element('div', 'reference-search-row'), search = element('input', 'reference-search');
    search.type = 'search'; search.placeholder = targetType === 'note' ? t('搜索便签') : t('搜索日记'); search.setAttribute('aria-label', search.placeholder); search.autocomplete = 'off'; search.maxLength = 500;
    const close = iconButton(t('收起引用选择'), 'close', () => closePicker()); searchRow.append(search, close);
    const choices = element('div', 'reference-choices'); choices.setAttribute('role', 'listbox'); choices.setAttribute('aria-multiselectable', 'true'); choices.setAttribute('aria-label', targetType === 'note' ? t('选择已有便签') : t('选择已有日记'));
    const choiceID = 'reference-choices-' + ownerType; choices.id = choiceID; search.setAttribute('role', 'combobox'); search.setAttribute('aria-autocomplete', 'list'); search.setAttribute('aria-controls', choiceID); search.setAttribute('aria-expanded', 'false');
    picker.append(searchRow, choices); panel.append(header, status, list, picker); root.replaceChildren(panel); root.hidden = true;
    function notify() { options.onBusy?.(); }
    function current(version, id) { return !dead && shown && epoch === version && owner?.id === id; }
    function message(text = '', failed = false) { status.textContent = localError(text); status.hidden = !text; status.classList.toggle('error', failed); }
    function other(edge) { return edge[targetType] || {id: edge[targetType + 'Id'], missing: true}; }
    function identity(edge) { return edge[targetType + 'Id']; }
    function metadata(item, disambiguate = false) {
      const when = targetType === 'note' ? date(item.updated_at) : date(item.date);
      return [when, disambiguate ? String(item.id || '').slice(-8) : ''].filter(Boolean).join(' · ');
    }
    function timelineDate(item) {
      const value = item.missing ? '' : date(item.date);
      return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
    }
    function duration(item) {
      if (typeof item.durationMinutes !== 'number' || !Number.isFinite(item.durationMinutes) || item.durationMinutes < 0) return '';
      const total = Math.round(item.durationMinutes * 60), hours = Math.floor(total / 3600), minutes = Math.floor(total % 3600 / 60), seconds = total % 60;
      if (window.AtlasI18n?.language === 'en') return [hours ? `${hours}h` : '', minutes ? `${minutes}m` : '', seconds || !total ? `${seconds}s` : ''].filter(Boolean).join(' ');
      if (hours) return `${hours}小时${minutes ? `${minutes}分` : ''}${seconds ? `${seconds}秒` : ''}`;
      if (minutes) return seconds ? `${minutes}分${seconds}秒` : `${minutes}分钟`;
      return `${seconds}秒`;
    }
    function referenceRow(edge) {
      const item = other(edge), row = element('div', ownerType === 'note' ? 'reference-row reference-timeline-entry' : 'reference-row');
      const name = item.missing ? (targetType === 'note' ? t('便签暂不可用') : t('日记暂不可用')) : label(item, targetType);
      const open = element('button', ownerType === 'journal' ? 'reference-open link-button' : 'reference-open', name);
      open.type = 'button'; open.disabled = !!item.missing || !!operation; open.title = item.id || identity(edge);
      open.addEventListener('click', async () => { if (operation || item.missing) return; try { await options.onOpen?.(targetType, item); } catch (error) { message(error.message || t('暂时无法打开引用。'), true); } });
      const unlink = iconButton(t('解除引用：') + name, 'unlink', () => mutate('DELETE', identity(edge))); unlink.disabled = !!operation;
      if (ownerType === 'note') {
        row.setAttribute('role', 'listitem');
        const body = element('div', 'reference-entry-content'); body.append(open);
        const elapsed = item.missing ? '' : duration(item);
        if (elapsed) body.append(element('span', 'reference-meta reference-duration', elapsed));
        row.append(body, unlink);
      } else row.append(open, unlink);
      return row;
    }
    function paintList() {
      const content = document.createDocumentFragment();
      if (ownerType === 'note') {
        // Business dates describe the work; edge timestamps describe only when it was linked.
        const ordered = items.slice().sort((a, b) => timelineDate(other(b)).localeCompare(timelineDate(other(a))));
        let previous, entries;
        for (const edge of ordered) {
          const when = timelineDate(other(edge));
          if (when !== previous) {
            const group = element('section', 'reference-timeline-day');
            const day = element('h4', 'reference-timeline-date');
            if (when) { const stamp = element('time', '', when); stamp.setAttribute('datetime', when); day.append(stamp); }
            else day.textContent = t('日期未记录');
            entries = element('div', 'reference-timeline-entries'); entries.setAttribute('role', 'list');
            group.append(day, entries); content.append(group); previous = when;
          }
          entries.append(referenceRow(edge));
        }
        if (!ordered.length) content.append(element('p', 'reference-empty', t('暂无记录')));
      } else for (const edge of items) content.append(referenceRow(edge));
      list.replaceChildren(content); add.disabled = !!operation || !owner; paintChoices();
    }
    async function refresh({quiet = false} = {}) {
      if (!owner || !shown || dead) return;
      const version = ++epoch, id = owner.id;
      try {
        const query = new URLSearchParams({[ownerType + '_id']: id});
        const result = await options.api('/api/references?' + query);
        if (!current(version, id)) return;
        items = result.items || []; revision = result.revision; paintList(); if (!quiet) message();
      } catch (error) { if (current(version, id)) message(error.message || t('暂时无法读取引用。'), true); }
    }
    function highlight(index) {
      active = index;
      for (const [position, button] of Array.from(choices.children).entries()) button.classList.toggle('is-active', position === active);
      const selected = choices.children[active];
      if (selected) { search.setAttribute('aria-activedescendant', selected.id); selected.scrollIntoView?.({block: 'nearest'}); } else search.removeAttribute('aria-activedescendant');
    }
    function paintChoices() {
      if (!expanded) return;
      const linked = new Set(items.map(identity)), query = search.value.trim();
      visible = candidates.filter(item => !query || matches([label(item, targetType), targetType === 'note' ? date(item.updated_at) : date(item.date), (item.tags || []).join(' ')].join('\n'), query)).slice(0, 100);
      const duplicateKeys = new Map();
      for (const item of candidates) { const key = label(item, targetType) + '\n' + metadata(item); duplicateKeys.set(key, (duplicateKeys.get(key) || 0) + 1); }
      const content = document.createDocumentFragment();
      visible.forEach((item, index) => {
        const selected = linked.has(item.id), button = element('button', 'reference-choice'); button.type = 'button'; button.id = choiceID + '-' + index; button.setAttribute('role', 'option'); button.setAttribute('aria-selected', String(selected)); button.disabled = !!operation || selected; button.title = item.id;
        button.append(element('span', 'reference-choice-title', label(item, targetType)), element('span', 'reference-meta', metadata(item, duplicateKeys.get(label(item, targetType) + '\n' + metadata(item)) > 1)));
        if (selected) { const check = element('span', 'reference-check', '✓'); check.setAttribute('aria-hidden', 'true'); button.append(check); }
        button.addEventListener('click', () => mutate('POST', item.id)); button.addEventListener('pointermove', () => highlight(index));
        content.append(button);
      });
      if (!visible.length) content.append(element('p', 'reference-empty', query ? t('没有匹配的条目') : targetType === 'note' ? t('暂无便签') : t('暂无日记')));
      choices.replaceChildren(content); active = -1; search.removeAttribute('aria-activedescendant');
    }
    async function loadCandidates() {
      const version = ++candidateEpoch, ownerID = owner?.id;
      try {
        const result = await options.api(targetType === 'note' ? '/api/notes?order=desc' : '/api/journal');
        if (dead || !shown || !expanded || version !== candidateEpoch || owner?.id !== ownerID) return;
        candidates = result.items || []; paintChoices();
      } catch (error) { if (!dead && shown && expanded && version === candidateEpoch && owner?.id === ownerID) message(error.message || t('暂时无法读取条目。'), true); }
    }
    async function togglePicker() {
      if (operation || !owner) return;
      if (expanded) { closePicker(); return; }
      expanded = true; picker.hidden = false; add.setAttribute('aria-expanded', 'true'); search.setAttribute('aria-expanded', 'true'); search.value = ''; message(); choices.replaceChildren(); search.focus();
      await refresh(); if (!expanded || dead) return; await loadCandidates();
    }
    function closePicker() { expanded = false; ++candidateEpoch; picker.hidden = true; add.setAttribute('aria-expanded', 'false'); search.setAttribute('aria-expanded', 'false'); active = -1; search.removeAttribute('aria-activedescendant'); }
    async function mutate(method, targetID) {
      if (operation || !owner || revision == null || !targetID) return;
      const version = epoch, id = owner.id, body = {journalId: ownerType === 'journal' ? id : targetID, noteId: ownerType === 'note' ? id : targetID, revision};
      operation = (async () => {
        await Promise.resolve();
        try {
          const result = await options.api('/api/references', {method, body: JSON.stringify(body)});
          if (!current(version, id)) return;
          revision = result.revision; message(); await refresh();
        } catch (error) {
          if (!current(version, id)) return;
          if (error.status === 409) { await refresh({quiet: true}); message(t('引用已在别处更改，请重试。'), true); }
          else message(error.message || t('引用暂时无法保存，请重试。'), true);
        } finally { operation = null; if (!dead) { paintList(); notify(); } }
      })();
      paintList(); notify(); return operation;
    }
    search.addEventListener('input', paintChoices);
    search.addEventListener('keydown', event => {
      if (event.isComposing) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closePicker(); add.focus(); }
      else if (['ArrowDown', 'ArrowUp'].includes(event.key) && visible.length) { event.preventDefault(); const next = active < 0 ? (event.key === 'ArrowDown' ? 0 : visible.length - 1) : (active + (event.key === 'ArrowDown' ? 1 : visible.length - 1)) % visible.length; highlight(next); }
      else if (event.key === 'Enter' && active >= 0 && visible[active]) { event.preventDefault(); if (!items.some(edge => identity(edge) === visible[active].id)) mutate('POST', visible[active].id); }
    });
    function show(item) {
      if (dead || !item?.id) { hide(); return Promise.resolve(); }
      const same = shown && owner?.id === item.id; shown = true; owner = item; root.hidden = false;
      if (same && (expanded || operation)) return Promise.resolve();
      if (!same) { ++epoch; closePicker(); items = []; candidates = []; revision = null; message(); paintList(); }
      return refresh();
    }
    function hide() { shown = false; ++epoch; closePicker(); owner = null; root.hidden = true; }
    function destroy() { dead = true; hide(); root.replaceChildren(); }
    return Object.freeze({show, hide, refresh, busy: () => !!operation, flush: () => operation || Promise.resolve(), destroy});
  }
  window.AtlasReferences = Object.freeze({create});
})();
