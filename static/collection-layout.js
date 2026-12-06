/* One shared card-column width; resizing never opens or edits a record. */
(() => {
  'use strict';

  const i18n = typeof window === 'undefined' ? null : window.AtlasI18n;
  i18n?.register({
    "无法读取会话": "Could not load the session",
    "拖动调整所有列宽，双击恢复默认": "Drag to resize all columns; double-click to reset",
    "列宽尚未保存，下次调整时重试": "Column width not saved; resize again to retry",
    "列宽未能保存": "Could not save column width",
    "调整所有列宽": "Resize all columns",
    "无法读取列宽": "Could not load column width"
  });
  const t = (key, params = {}) => i18n?.t(key, params) ?? key.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? '{' + name + '}'));
  const items = document.getElementById('collection-items');
  const browser = document.getElementById('collection-browser');
  const MIN = 220, MAX = 520, DEFAULT = 260;
  let preferred = DEFAULT, displayed = DEFAULT, touched = false, dirty = false;
  let drag = null, frame = 0, saveTimer = null, closing = false, lifecycle = 0;
  let queue = Promise.resolve(), activeSave = null, token = null, lastSaved = DEFAULT;
  const handles = new Map();
  const session = fetch('/api/session').then(response => {
    if (!response.ok) throw new Error(t('无法读取会话'));
    return response.json();
  }).then(value => { token = value.token; return token; });
  session.catch(() => {});
  const mode = () => items.classList.contains('collection-view-board') ? 'board' : items.classList.contains('collection-view-grid') ? 'grid' : 'list';
  const available = () => Math.max(0, Math.floor(items.getBoundingClientRect().width));
  const maximum = () => Math.min(MAX, available());
  const enabled = () => !browser.hidden && mode() !== 'list' && maximum() > MIN;
  const clamp = value => Math.max(MIN, Math.min(Math.max(MIN, maximum()), Math.round(value)));
  const hint = t('拖动调整所有列宽，双击恢复默认');

  function markSaved(error = false) {
    for (const handle of handles.values()) {
      handle.title = error ? t('列宽尚未保存，下次调整时重试') : hint;
      if (error) handle.setAttribute('data-save-error', 'true');
      else handle.removeAttribute('data-save-error');
    }
  }
  function save() {
    clearTimeout(saveTimer); saveTimer = null;
    if (closing || !dirty) return;
    const value = preferred, generation = lifecycle;
    queue = queue.catch(() => {}).then(async () => {
      try {
        const sessionToken = await session;
        if (closing || generation !== lifecycle) return;
        activeSave = new AbortController();
        const response = await fetch('/api/preferences', {method:'PUT', headers:{'Content-Type':'application/json','X-Atlas-Token':sessionToken}, body:JSON.stringify({collectionColumnWidth:value}), keepalive:true, signal:activeSave.signal});
        if (!response.ok) throw new Error(t('列宽未能保存'));
        lastSaved = value;
        if (preferred === value) dirty = false;
        markSaved();
      } catch (_) { if (!closing && generation === lifecycle) markSaved(true); }
      finally { activeSave = null; }
    });
  }
  function endDrag(persist = true) {
    if (!drag) return;
    const current = drag; drag = null;
    document.body.classList.remove('collection-columns-resizing');
    current.handle.classList.remove('is-dragging');
    if (current.handle.hasPointerCapture(current.id)) current.handle.releasePointerCapture(current.id);
    if (persist) save();
  }
  function setWidth(value) {
    const next = clamp(value);
    if (next === preferred) return;
    preferred = next; touched = dirty = true; apply();
  }
  function bind(node) {
    const handle = document.createElement('div');
    handle.className = 'collection-column-resizer'; handle.title = hint;
    handle.setAttribute('role','separator'); handle.setAttribute('aria-orientation','vertical');
    handle.setAttribute('aria-label',t('调整所有列宽')); handle.setAttribute('aria-controls','collection-items');
    handle.addEventListener('pointerdown', event => {
      if (!enabled() || event.button !== 0 || event.isPrimary === false || drag) return;
      event.preventDefault(); event.stopPropagation();
      clearTimeout(saveTimer); saveTimer = null;
      // All earlier columns widen too, so scale travel to keep this boundary under the pointer.
      const gap = parseFloat(getComputedStyle(items).columnGap) || 14;
      const column = mode() === 'board' ? [...items.children].indexOf(node) : Math.round((node.getBoundingClientRect().left - items.getBoundingClientRect().left) / (displayed + gap));
      drag = {id:event.pointerId, handle, x:event.clientX, width:displayed, factor:Math.max(1,column + 1), moved:false};
      touched = true;
      handle.setPointerCapture(event.pointerId); handle.focus({preventScroll:true});
      handle.classList.add('is-dragging'); document.body.classList.add('collection-columns-resizing');
    });
    handle.addEventListener('pointermove', event => {
      if (!drag || drag.handle !== handle || event.pointerId !== drag.id) return;
      event.preventDefault(); event.stopPropagation();
      if (event.clientX !== drag.x || drag.moved) {
        drag.moved = true;
        setWidth(drag.width + (event.clientX - drag.x) / drag.factor);
      }
    });
    for (const name of ['pointerup','pointercancel','lostpointercapture']) handle.addEventListener(name, event => {
      if (drag?.handle === handle && event.pointerId === drag.id) endDrag();
    });
    handle.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); });
    handle.addEventListener('keydown', event => {
      if (!enabled() || event.metaKey || event.ctrlKey || event.altKey || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation(); endDrag(false);
      const delta = (event.shiftKey ? 40 : 10) * (event.key === 'ArrowLeft' ? -1 : 1);
      setWidth(event.key === 'Home' ? MIN : event.key === 'End' ? maximum() : displayed + delta);
      clearTimeout(saveTimer); saveTimer = setTimeout(save,250);
    });
    handle.addEventListener('dblclick', event => {
      if (!enabled()) return;
      event.preventDefault(); event.stopPropagation(); endDrag(false);
      preferred = DEFAULT; touched = dirty = true; apply(); save();
    });
    node.append(handle); return handle;
  }
  function apply() {
    const active = enabled(), upper = Math.max(MIN,maximum());
    if (!active) endDrag();
    const width = available();
    displayed = width ? Math.min(preferred, width) : preferred;
    const value = displayed + 'px';
    if (items.style.getPropertyValue('--collection-column-width') !== value) items.style.setProperty('--collection-column-width',value);
    for (const handle of handles.values()) {
      handle.hidden = !active; handle.tabIndex = active ? 0 : -1;
      handle.setAttribute('aria-disabled',String(!active));
      handle.setAttribute('aria-valuemin',String(MIN)); handle.setAttribute('aria-valuemax',String(upper));
      handle.setAttribute('aria-valuenow',String(Math.round(displayed)));
    }
  }
  function refresh() {
    const nodes = new Set(mode() === 'board' ? items.querySelectorAll(':scope > .collection-column') : mode() === 'grid' ? items.querySelectorAll(':scope > .collection-card-entry') : []);
    for (const [node,handle] of handles) if (!nodes.has(node)) {
      if (drag?.handle === handle) endDrag();
      handle.remove(); handles.delete(node);
    }
    for (const node of nodes) if (!handles.has(node)) handles.set(node,bind(node));
    apply();
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; refresh(); }); }
  new MutationObserver(schedule).observe(items,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  new MutationObserver(schedule).observe(browser,{attributes:true,attributeFilter:['hidden']});
  new ResizeObserver(schedule).observe(items);
  window.addEventListener('resize',schedule);
  window.addEventListener('blur',() => endDrag());
  window.addEventListener('pagehide',() => {
    closing = true; lifecycle++; endDrag(false);
    clearTimeout(saveTimer); saveTimer = null;
    if (activeSave) activeSave.abort();
    if ((dirty || preferred !== lastSaved) && token) fetch('/api/preferences',{method:'PUT',headers:{'Content-Type':'application/json','X-Atlas-Token':token},body:JSON.stringify({collectionColumnWidth:preferred}),keepalive:true}).catch(() => {});
  });
  window.addEventListener('pageshow',() => { closing = false; schedule(); });
  refresh();
  fetch('/api/preferences').then(response => {
    if (!response.ok) throw new Error(t('无法读取列宽'));
    return response.json();
  }).then(value => {
    if (!touched && Number.isInteger(value.collectionColumnWidth) && value.collectionColumnWidth >= MIN && value.collectionColumnWidth <= MAX) {
      preferred = lastSaved = value.collectionColumnWidth; apply();
    }
  }).catch(() => markSaved(true));
})();
