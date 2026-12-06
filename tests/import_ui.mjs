import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.attributes = {}; this.dataset = {}; this.value = ''; this.hidden = false; this.listeners = {}; this.style = {};
    const classes = new Set(); this.classList = { toggle(name, force) { if (force) classes.add(name); else classes.delete(name); }, contains: name => classes.has(name) };
  }
  append(...items) { for (const item of items) item.tagName === '#FRAGMENT' ? this.append(...item.children) : this.children.push(item); }
  replaceChildren(...items) { this.children = []; this.append(...items); }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  querySelectorAll(selector) { return this.children.flatMap(child => [child, ...child.querySelectorAll(selector)]).filter(child => selector === 'input' && child.tagName === 'INPUT'); }
  contains(item) { return item === this || this.children.some(child => child.contains(item)); }
  focus() {}
  reportValidity() { return true; }
}
const ids = new Map(), requests = [];
const get = id => { if (!ids.has(id)) ids.set(id, new Element()); return ids.get(id); };
const duplicateId = '86c452ac-78b5-4860-91b8-9430fc6caec0';
let allowLeave = true, conflict = false, holdPreview = false, holdCommit = false;
let resolvePreview, resolveCommit;
const response = (value, status = 200) => ({ ok: status < 400, status, json: async () => value });
function preview(document) {
  const items = document.items.map((item, index) => ({ index: index + 1, status: item.text === 'bad' ? 'error' : item.id === duplicateId ? 'duplicate' : 'new', item, errors: item.text === 'bad' ? ['正文格式错误'] : [] }));
  const counts = Object.fromEntries(['new', 'duplicate', 'error'].map(name => [name, items.filter(item => item.status === name).length]));
  return { schema: 'atlas-import-preview/v1', entity: document.entity, revision: 'base', canImport: !counts.error && counts.new > 0, items, counts };
}
const context = vm.createContext({ console, URLSearchParams, TextEncoder, crypto: webcrypto, Node: Element, HTMLInputElement: Element, setTimeout, clearTimeout, setInterval() {},
  document: { hidden: false, getElementById: get, createElement: tag => new Element(tag), createDocumentFragment: () => new Element('#fragment'), addEventListener() {} },
  window: { confirm: () => allowLeave, addEventListener() {} },
  fetch: async (path, options = {}) => {
    requests.push({ path, options });
    if (path === '/api/session') return response({ token: 'test' });
    if (path === '/api/taxonomy') return response({ domains: [], tags: [], kinds: [] });
    if (path === '/api/import/preview') {
      const value = preview(JSON.parse(options.body).document);
      if (holdPreview) return new Promise(resolve => { resolvePreview = () => resolve(response(value)); });
      return response(value);
    }
    if (path === '/api/import') {
      if (conflict) return response({ error: 'stale' }, 409);
      const document = JSON.parse(options.body).document, imported = document.items.filter(item => item.id !== duplicateId);
      const value = { entity: document.entity, imported, skipped: [], counts: { imported: imported.length, skipped: document.items.length - imported.length }, revision: 'next' };
      if (holdCommit) return new Promise(resolve => { resolveCommit = () => resolve(response(value)); });
      return response(value);
    }
    return response({ items: [], records: [], revision: 'base' });
  } });
const code = fs.readFileSync(new URL('../static/app.js', import.meta.url), 'utf8');
vm.runInContext(code.replace(/\}\)\(\);\s*$/, 'globalThis.unit={state,batch,openImport,cancelImport,importExample,readImportFile,previewImport,confirmImport,switchTab,poll};})();'), context);
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };
const doc = (entity = 'journal', items = [{ id: webcrypto.randomUUID(), date: '2026-11-29', title: '<img src=x>', text: '真实日记', durationMinutes: 20 }]) => ({ schema: 'atlas-import/v1', entity, items });
const input = document => { get('import-json').value = JSON.stringify(document); get('import-json').listeners.input(); };
await settle();

context.unit.openImport(); assert.equal(context.unit.batch.open, true); assert.equal(get('detail-panel').hidden, true);
context.unit.importExample(); assert.equal(JSON.parse(get('import-json').value).entity, 'journal');
assert.match(JSON.parse(get('import-json').value).items[0].id, /^[0-9a-f-]{36}$/);
assert.equal(context.window.atlasHasUnsavedChanges(), true);
allowLeave = false; await context.unit.switchTab('collection'); assert.equal(context.unit.state.tab, 'journal');
const beforePoll = requests.length; await context.unit.poll(); assert.equal(requests.length, beforePoll);

const valid = doc(); input(valid); await context.unit.previewImport();
assert.equal(get('import-confirm').disabled, false); assert.equal(context.unit.batch.preview.counts.new, 1);
assert.equal(get('import-preview-list').children[0].children[0].children[0].textContent, '1. <img src=x>');
input(doc('journal', [{ ...valid.items[0], text: '修改后的内容' }])); assert.equal(context.unit.batch.preview, null); assert.equal(get('import-confirm').disabled, true);

holdPreview = true; const pendingPreview = context.unit.previewImport(); await settle();
const newer = doc(); input(newer); resolvePreview(); await pendingPreview;
assert.equal(context.unit.batch.preview, null, 'late preview cannot validate changed input');
holdPreview = false; await context.unit.previewImport();
conflict = true; await context.unit.confirmImport();
assert.equal(get('import-json').value, JSON.stringify(newer)); assert.match(get('import-message').textContent, /重新校验/); assert.equal(get('import-confirm').disabled, true);
conflict = false;

input(doc('collection', [{ id: webcrypto.randomUUID(), title: '事项' }]));
const beforeWrongEntity = requests.length; await context.unit.previewImport(); assert.equal(requests.length, beforeWrongEntity); assert.match(get('import-message').textContent, /当前页面不符/);
await context.unit.readImportFile({ name: 'journal.json', size: 100, text: async () => JSON.stringify(valid) });
assert.equal(JSON.parse(get('import-json').value).entity, 'journal'); assert.equal(context.unit.batch.preview, null);
await context.unit.readImportFile({ name: 'large.json', size: 1_000_001, text: async () => { throw new Error('must not read'); } }); assert.match(get('import-message').textContent, /1 MB/);
let resolveFile;
const pendingFile = context.unit.readImportFile({ name: 'late.json', size: 100, text: () => new Promise(resolve => { resolveFile = resolve; }) });
input(newer); resolveFile(JSON.stringify(valid)); await pendingFile; assert.equal(get('import-json').value, JSON.stringify(newer));

input(doc('journal', [{ ...valid.items[0], text: 'bad' }])); await context.unit.previewImport(); assert.equal(get('import-confirm').disabled, true); assert.match(get('import-preview-list').children[0].children[1].textContent, /正文格式错误/);
input(doc('journal', [{ ...valid.items[0], id: duplicateId }])); await context.unit.previewImport(); assert.equal(get('import-confirm').disabled, true); assert.equal(context.unit.batch.preview.counts.duplicate, 1); assert.match(get('import-message').textContent, /没有需要新增/);

input(valid); await context.unit.previewImport();
holdCommit = true; const saving = context.unit.confirmImport(); await settle();
assert.equal(get('import-json').readOnly, true); await context.unit.switchTab('collection'); assert.equal(context.unit.state.tab, 'journal', 'cannot leave while atomic import saves');
resolveCommit(); await saving; holdCommit = false;
assert.equal(context.unit.batch.open, false); assert.equal(get('import-json').value, ''); assert.match(get('import-result').textContent, /已导入 1 条/); assert.equal(context.window.atlasHasUnsavedChanges(), false);

allowLeave = true; await context.unit.switchTab('collection'); context.unit.openImport(); context.unit.importExample(); assert.equal(JSON.parse(get('import-json').value).entity, 'collection');
await context.unit.switchTab('notes'); assert.equal(context.unit.batch.open, false); assert.equal(get('batch-import').hidden, true);
console.log('Atlas import UI passed: file/paste, preview invalidation, entity checks, conflicts, draft guards and atomic-save navigation.');
