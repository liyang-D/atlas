/* Layout only: this controller never rerenders content or edits records. */
(() => {
  'use strict';

  const i18n = typeof window === 'undefined' ? null : window.AtlasI18n;
  i18n?.register({
    "无法读取会话。": "Could not load the session.",
    "侧栏宽度未能保存。": "Could not save the sidebar width.",
    "拖动调整宽度，双击恢复默认": "Drag to resize; double-click to reset",
    "宽度尚未保存，下次调整时重试": "Width not saved; resize again to retry",
    "无法读取界面设置。": "Could not load display preferences.",
    "无法读取已保存的宽度，可拖动调整；文件错误需先修复": "Could not load the saved width; you can resize, but repair the preferences file before saving"
  });
  const t = (key, params = {}) => i18n?.t(key, params) ?? key.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? '{' + name + '}'));
  const shell = document.getElementById('app-shell');
  const sidebar = document.getElementById('sidebar');
  const handle = document.getElementById('sidebar-resizer');
  const MIN = 220, MAX = 440, DEFAULT = 305, MAIN_MIN = 420, STACKED = 720;
  let preferred = DEFAULT, displayed = DEFAULT, drag = null, saveTimer = null;
  let changed = false, needsSave = false, saveQueue = Promise.resolve();
  let sessionToken = null, closing = false, activeSave = null, pendingSaves = 0, lastSaved = DEFAULT, lifecycle = 0;
  const session = fetch('/api/session').then(response => {
    if (!response.ok) throw new Error(t('无法读取会话。'));
    return response.json();
  }).then(value => { sessionToken = value.token; return value; });
  // Handle a failed initial session even before the first save.
  session.catch(() => {});
  const width = () => shell.getBoundingClientRect().width;
  const upper = () => Math.max(MIN, Math.min(MAX, Math.floor(width() - MAIN_MIN)));
  const clamp = value => Math.max(MIN, Math.min(upper(), Math.round(value)));
  const enabled = () => width() > STACKED && !sidebar.hidden && !shell.classList.contains('review-mode') && !shell.classList.contains('notes-mode') && !shell.classList.contains('collection-sidebar-collapsed');

  function save() {
    clearTimeout(saveTimer); saveTimer = null;
    if (closing) return;
    const value = preferred;
    const generation = lifecycle;
    needsSave = false;
    pendingSaves++;
    // Serialize saves so a slower old request cannot replace the newest width.
    saveQueue = saveQueue.catch(() => {}).then(async () => {
      try {
        if (closing || generation !== lifecycle) return;
        const {token} = await session;
        if (closing || generation !== lifecycle) return;
        activeSave = new AbortController();
        const response = await fetch('/api/preferences', {method:'PUT', headers:{'Content-Type':'application/json', 'X-Atlas-Token':token}, body:JSON.stringify({sidebarWidth:value}), signal:activeSave.signal});
        if (!response.ok) throw new Error(t('侧栏宽度未能保存。'));
        lastSaved = value;
        handle.removeAttribute('data-save-error');
        handle.title = t('拖动调整宽度，双击恢复默认');
      } catch (error) {
        if (closing || generation !== lifecycle) return;
        handle.setAttribute('data-save-error', 'true');
        handle.title = t('宽度尚未保存，下次调整时重试');
      } finally {
        activeSave = null; pendingSaves--;
      }
    });
  }

  function endDrag(persist) {
    if (!drag) return;
    const active = drag; drag = null;
    document.body.classList.remove('sidebar-resizing');
    if (handle.hasPointerCapture(active.id)) handle.releasePointerCapture(active.id);
    if (persist && needsSave) save();
  }

  function apply() {
    const active = enabled();
    if (!active) endDrag(true);
    displayed = clamp(preferred);
    const cssWidth = displayed + 'px';
    if (shell.style.getPropertyValue('--sidebar-width') !== cssWidth) shell.style.setProperty('--sidebar-width', cssWidth);
    handle.hidden = !active;
    handle.tabIndex = active ? 0 : -1;
    handle.setAttribute('aria-disabled', String(!active));
    handle.setAttribute('aria-valuemax', String(upper()));
    handle.setAttribute('aria-valuenow', String(displayed));
  }

  handle.addEventListener('pointerdown', event => {
    if (!enabled() || event.button !== 0 || event.isPrimary === false) return;
    event.preventDefault();
    clearTimeout(saveTimer); saveTimer = null;
    drag = {id:event.pointerId, x:event.clientX, width:displayed};
    handle.setPointerCapture(event.pointerId);
    handle.focus({preventScroll:true});
    document.body.classList.add('sidebar-resizing');
  });
  handle.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    event.preventDefault();
    const next = clamp(drag.width + event.clientX - drag.x);
    if (next !== displayed) { changed = needsSave = true; preferred = next; apply(); }
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) handle.addEventListener(name, event => {
    if (drag && event.pointerId === drag.id) endDrag(true);
  });
  window.addEventListener('blur', () => endDrag(true));
  handle.addEventListener('keydown', event => {
    if (!enabled() || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    endDrag(false);
    const step = event.shiftKey ? 40 : 10;
    const value = event.key === 'Home' ? MIN : event.key === 'End' ? upper() : displayed + (event.key === 'ArrowLeft' ? -step : step);
    const next = clamp(value);
    if (next === displayed) { if (needsSave && saveTimer === null) saveTimer = setTimeout(save, 250); return; }
    changed = needsSave = true; preferred = next; apply();
    clearTimeout(saveTimer); saveTimer = setTimeout(save, 250);
  });
  handle.addEventListener('dblclick', event => {
    if (!enabled()) return;
    event.preventDefault(); endDrag(false);
    changed = needsSave = true; preferred = DEFAULT; apply(); save();
  });
  window.addEventListener('resize', apply);
  new ResizeObserver(apply).observe(shell);
  new MutationObserver(apply).observe(shell, {attributes:true, attributeFilter:['class']});
  new MutationObserver(apply).observe(sidebar, {attributes:true, attributeFilter:['hidden']});
  window.addEventListener('pagehide', () => {
    closing = true;
    lifecycle++;
    endDrag(false);
    const pending = needsSave || saveTimer !== null || pendingSaves > 0 || preferred !== lastSaved;
    clearTimeout(saveTimer); saveTimer = null;
    if (activeSave) activeSave.abort();
    // Do not wait for a Promise queue while the document is being discarded.
    // Earlier queued saves see `closing` and cannot overwrite this final value.
    if (pending && sessionToken) {
      fetch('/api/preferences', {method:'PUT', headers:{'Content-Type':'application/json', 'X-Atlas-Token':sessionToken}, body:JSON.stringify({sidebarWidth:preferred}), keepalive:true}).catch(() => {});
    }
  });
  window.addEventListener('pageshow', () => { closing = false; });
  apply();
  fetch('/api/preferences').then(response => {
    if (!response.ok) throw new Error(t('无法读取界面设置。'));
    return response.json();
  }).then(value => {
    if (!changed && !drag && Number.isInteger(value.sidebarWidth) && value.sidebarWidth >= MIN && value.sidebarWidth <= MAX) {
      preferred = lastSaved = value.sidebarWidth; apply();
    }
  }).catch(() => { handle.title = t('无法读取已保存的宽度，可拖动调整；文件错误需先修复'); });
})();
