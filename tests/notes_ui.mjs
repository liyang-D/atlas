process.env.TZ = 'Europe/London';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

// Deliberately small DOM: tests exercise the public module and user events,
// without depending on internals or bringing a browser into data-only tests.
class Element {
  constructor(tag = 'div', document) {
    this.tagName = tag.toUpperCase(); this.document = document; this.children = []; this.attributes = {}; this.dataset = {};
    this.value = ''; this.hidden = false; this.disabled = false; this.checked = false; this.scrollTop = 0; this.listeners = new Map(); this._text = '';
    this.className = ''; this.classList = {
      contains: name => this.className.split(/\s+/).includes(name),
      toggle: (name, force) => { const names = new Set(this.className.split(/\s+/).filter(Boolean)); const add = force ?? !names.has(name); add ? names.add(name) : names.delete(name); this.className = [...names].join(' '); return add; }
    };
  }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  append(...items) { for (const item of items) { this.children.push(item); item.parentNode = this; } }
  replaceChildren(...items) { this.children = []; this._text = ''; this.append(...items); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  addEventListener(name, fn) { if (!this.listeners.has(name)) this.listeners.set(name, new Set()); this.listeners.get(name).add(fn); }
  removeEventListener(name, fn) { this.listeners.get(name)?.delete(fn); }
  contains(node) { return this === node || this.children.some(child => child.contains(node)); }
  focus() { this.document.activeElement = this; }
  emit(type, extra = {}) {
    const event = { type, target: this, preventDefault() {}, stopPropagation() {}, ...extra };
    return Promise.all([...(this.listeners.get(type) || [])].map(fn => fn(event)));
  }
  click() { return this.disabled ? Promise.resolve() : this.emit('click'); }
}
const source = fs.readFileSync(new URL('../static/notes.js', import.meta.url), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));
const id = 'd2af730d-7ecf-49e8-a708-c28f561c37ea';
const original = { id, title: '一个想法', content: '# 记下\n\n一些真实的内容', domains: ['阅读'], tags: ['文学'], updated_at: '2026-12-02T10:01:00Z' };
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };
function deferred() { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }
function error(status, message = '暂时失败') { return Object.assign(new Error(message), { status }); }
function nodes(root) { return [root, ...root.children.flatMap(nodes)]; }
function fixture(initial = [], preferences = {}, useTagInputs = false, useReferences = false, domainOptions = {}) {
  const document = new Element('#document'); document.document = document; document.createElement = tag => new Element(tag, document); document.createElementNS = (_namespace, tag) => new Element(tag, document); document.createTextNode = text => { const node = new Element('#text', document); node.textContent = text; return node; };
  const root = document.createElement('section'); const calls = [], timers = new Map(); let nextTimer = 1, revision = 1, changes = 0, notifications = 0;
  const server = { items: clone(initial), preferences: clone(preferences), before: null, calls, get revision() { return 'r' + revision; }, mutate(fn) { fn(this.items); revision++; } };
  const api = async (path, options = {}) => {
    const method = options.method || 'GET', body = options.body ? JSON.parse(options.body) : undefined;
    const request = { path, method, body }; calls.push(request);
    if (server.before) { const custom = await server.before(request); if (custom !== undefined) return custom; }
    const url = new URL(path, 'http://atlas.test'), identifier = decodeURIComponent(url.pathname.split('/')[3] || '');
    if (url.pathname === '/api/preferences') {
      if (method === 'GET') return clone(server.preferences);
      if (method !== 'PUT') throw error(405);
      Object.assign(server.preferences, clone(body)); return clone(server.preferences);
    }
    if (method === 'GET' && url.pathname === '/api/notes') {
      const q = (url.searchParams.get('q') || '').toLowerCase(), tags = url.searchParams.getAll('tag'), domains = url.searchParams.getAll('domain');
      let items = server.items.filter(item => (!q || (item.title + item.content).toLowerCase().includes(q)) && tags.every(tag => item.tags.includes(tag)) && (!domains.length || domains.some(domain => item.domains.includes(domain))));
      items = [...items].sort((a, b) => a.updated_at.localeCompare(b.updated_at) * (url.searchParams.get('order') === 'asc' ? 1 : -1));
      return { items: clone(items), revision: server.revision };
    }
    if (method === 'GET') { const item = server.items.find(item => item.id === identifier); if (!item) throw error(404); return { item: clone(item), revision: server.revision }; }
    if (body.revision !== server.revision) throw error(409, '便签已变化');
    if (url.pathname === '/api/notes/import') {
      const imported = body.files.map(file => ({ id: webcrypto.randomUUID(), title: file.name.replace(/\.[^.]+$/, ''), content: file.text, domains: body.domains || [], tags: [], updated_at: '2026-12-02T12:01:00Z' }));
      server.items.push(...imported); revision++; return { items: clone(imported), imported: imported.length, revision: server.revision };
    }
    if (method === 'POST') {
      if (server.items.some(item => item.id === body.item.id)) throw error(409);
      const item = { ...clone(body.item), updated_at: '2026-12-02T11:01:00Z' }; server.items.push(item); revision++; return { item: clone(item), revision: server.revision };
    }
    const index = server.items.findIndex(item => item.id === identifier); if (index < 0) throw error(404);
    if (method === 'DELETE') { server.items.splice(index, 1); revision++; return { deleted: identifier, revision: server.revision }; }
    server.items[index] = { ...server.items[index], ...clone(body.changes), updated_at: '2026-12-02T11:02:00Z' }; revision++;
    return { item: clone(server.items[index]), revision: server.revision };
  };
  const widgets = new Map();
  const SharedTagInput = useTagInputs ? { attach(input, config) {
    let values = [], draft = '';
    const widget = { config,
      setValues(next) { values = Array.isArray(next) ? [...next] : [next].filter(Boolean); draft = ''; input.value = values.join(', '); },
      getValues: () => [...values], hasDraft: () => !!draft.trim(),
      refreshSuggestions() { widget.refreshed = (widget.refreshed || 0) + 1; },
      flush() { if (draft.trim()) { values = [...new Set([...values, draft.trim()])]; draft = ''; input.value = values.join(', '); input.emit('input'); } return [...values]; },
      focus() { input.focus(); }, setDisabled(value) { widget.disabled = value; }, destroy() { widget.destroyed = true; },
      async type(value) { draft = value; await input.emit('shared-tag-draft', { detail: { hasDraft: !!draft } }); },
      draft: () => draft,
    }; widgets.set(input.id, widget); return widget;
  } } : undefined;
  const referenceEvents = [];
  const AtlasReferences = useReferences ? { create(host, config) {
    referenceEvents.push(['create', config.type]);
    return {
      show(item) { host.hidden = false; referenceEvents.push(['show', item.id]); return Promise.resolve(); },
      hide() { host.hidden = true; referenceEvents.push(['hide']); },
      flush: () => Promise.resolve(), busy: () => false,
      destroy() { host.hidden = true; referenceEvents.push(['destroy']); },
    };
  } } : undefined;
  const context = vm.createContext({ console, document, URLSearchParams, TextEncoder, TextDecoder, Uint8Array, crypto: webcrypto,
    setTimeout(fn, delay) { const key = nextTimer++; timers.set(key, { fn, delay }); return key; }, clearTimeout(key) { timers.delete(key); },
    window: { confirm: () => true, SharedAppearance: { animate() {} }, SharedTagInput, AtlasReferences } });
  vm.runInContext(source, context);
  const handle = context.window.AtlasNotes.create(root, { api, onChange: () => { changes++; }, onDirty: () => { notifications++; }, ...domainOptions });
  const find = predicate => nodes(root).find(predicate);
  const byClass = name => find(node => node.classList.contains(name));
  const byLabel = label => find(node => node.attributes['aria-label'] === label);
  const button = label => find(node => node.tagName === 'BUTTON' && (node.attributes['aria-label'] === label || node.textContent === label));
  const input = async (label, value) => { const node = byLabel(label); node.value = value; await node.emit('input'); return node; };
  const writes = () => calls.filter(call => call.method !== 'GET');
  const runTimers = async maxDelay => { for (const [key, timer] of [...timers]) if (timer.delay <= maxDelay) { timers.delete(key); timer.fn(); } await settle(); };
  const file = (name, text) => { const bytes = new TextEncoder().encode(text); return { name, size: bytes.length, arrayBuffer: async () => bytes.buffer }; };
  const upload = async (files, domains = ['阅读']) => { const field = byLabel('上传领域'); field.value = domains.join(', '); byClass('notes-file').files = files; await byClass('notes-file').emit('change'); };
  return { root, document, handle, server, byClass, byLabel, button, input, writes, runTimers, timers, file, upload, widgets, referenceEvents, get changes() { return changes; }, get notifications() { return notifications; } };
}

test('tag search drafts are protected from refresh and excluded from ordinary autosave', async () => {
  const f = fixture([original], {}, true); await f.handle.show(); await f.byClass('notes-card').click(); await f.button('编辑').click();
  const widget = f.widgets.get('notes-item-tags');
  assert.deepEqual(widget.getValues(), ['文学']); assert.equal(widget.config.multiple, true);
  await widget.type('古典文');
  assert.equal(f.handle.dirty(), true); assert.equal(f.handle.hasDraft(), true);
  assert.equal(f.byClass('notes-save-status').textContent, '未保存');
  await f.runTimers(1000); assert.equal(f.writes().length, 0, 'a tag query never schedules a write');
  const reads = f.server.calls.length; await f.handle.refresh(); assert.equal(f.server.calls.length, reads); assert.equal(widget.draft(), '古典文');
  await f.input('Markdown 正文', '正文正常自动保存'); await f.runTimers(700);
  assert.deepEqual(f.server.items[0].tags, ['文学']); assert.equal(widget.draft(), '古典文');
  assert.equal(f.handle.dirty(), true); assert.equal(f.byClass('notes-save-status').textContent, '未保存');
  f.handle.setTags(['文学', '古典文学']); assert.equal(widget.draft(), '古典文');
  await f.handle.flush(); assert.deepEqual(f.server.items[0].tags, ['文学', '古典文']); assert.equal(f.handle.dirty(), false);
  assert.equal(f.writes().length, 2, 'only an explicit flush commits the typed tag');
});

test('note board retains pinyin matches already selected by the backend', async () => {
  const item = { ...original, title: '红楼梦', content: '观后想法' };
  const f = fixture([item]); await f.handle.show();
  f.server.before = request => {
    if (request.method === 'GET' && request.path.startsWith('/api/notes?') && new URL(request.path, 'http://atlas.test').searchParams.get('q') === 'hlm') return { items: [clone(item)], revision: f.server.revision };
  };
  await f.input('搜索便签', 'hlm'); await f.runTimers(180);
  assert.equal(f.byClass('notes-card-title').textContent, '红楼梦'); assert.equal(f.byClass('notes-empty').hidden, true); assert.equal(f.writes().length, 0);
});

test('tag drafts flush on navigation, and explicit discard resets the shared widget', async () => {
  const f = fixture([original], {}, true); await f.handle.show(); await f.byClass('notes-card').click(); await f.button('编辑').click();
  const widget = f.widgets.get('notes-item-tags'); await widget.type('随笔');
  await f.button('返回便签').click(); assert.deepEqual(f.server.items[0].tags, ['文学', '随笔']); assert.equal(f.byClass('notes-editor').hidden, true);
  await f.byClass('notes-card').click(); await f.button('编辑').click(); await widget.type('不要保存');
  const count = f.writes().length; await f.button('放弃修改').click();
  assert.equal(widget.hasDraft(), false); assert.deepEqual(widget.getValues(), ['文学', '随笔']); assert.equal(f.writes().length, count);
  f.handle.destroy(); assert.equal(widget.destroyed, true);
});

test('leaving waits for tag queries typed while an earlier note save is in flight', async () => {
  const f = fixture([original], {}, true); await f.handle.show(); await f.byClass('notes-card').click(); await f.button('编辑').click();
  const gate = deferred(); let held = false;
  f.server.before = async request => { if (request.method === 'PATCH' && !held) { held = true; await gate.promise; } };
  await f.input('Markdown 正文', '先保存正文'); const leaving = f.button('返回便签').click(); await settle();
  assert.equal(f.handle.busy(), true); await f.widgets.get('notes-item-tags').type('等待中输入');
  gate.resolve(); await leaving;
  assert.deepEqual(f.server.items[0].tags, ['文学', '等待中输入']); assert.equal(f.server.items[0].content, '先保存正文');
  assert.equal(f.writes().length, 2); assert.equal(f.byClass('notes-editor').hidden, true); assert.equal(f.handle.hasDraft(), false);
});

test('opening and toggling a note are read-only and keep its edited time', async () => {
  const f = fixture([original]); await f.handle.show();
  assert.equal(f.byClass('notes-card').tagName, 'BUTTON'); assert.equal(f.byClass('notes-card-slot').attributes.role, 'listitem');
  await f.byClass('notes-card').click();
  assert.equal(f.byLabel('便签标题').value, original.title); assert.equal(f.byClass('notes-updated').dateTime, original.updated_at);
  assert.equal(f.button('编辑').title, '编辑'); assert.equal(f.button('编辑').textContent, '');
  await f.button('编辑').click(); assert.equal(f.button('预览').title, '预览'); assert.equal(f.button('预览').attributes['aria-pressed'], 'true');
  await f.button('预览').click(); assert.equal(f.button('编辑').attributes['aria-pressed'], 'false'); await f.handle.flush();
  assert.equal(f.writes().length, 0); assert.equal(f.handle.dirty(), false); assert.equal(f.changes, 0);
});

test('empty drafts do not create notes; actual edits debounce and save stable ids', async () => {
  const f = fixture(); await f.handle.show(); await f.button('新增').click(); await f.input('便签领域', '阅读');
  await f.input('便签标签', '文学'); await f.handle.flush(); assert.equal(f.writes().length, 0);
  await f.input('便签标题', '灵感'); const textarea = await f.input('Markdown 正文', '第一段'); textarea.selectionStart = 2;
  await f.runTimers(699); assert.equal(f.writes().length, 0); assert.equal(f.handle.dirty(), true);
  await f.runTimers(700); assert.equal(f.writes().length, 1); assert.equal(f.handle.dirty(), false);
  const stableID = f.server.items[0].id; assert.match(stableID, /^[0-9a-f-]{36}$/);
  await f.input('Markdown 正文', '第二段'); await f.handle.flush();
  assert.equal(f.writes()[1].method, 'PATCH'); assert.ok(f.writes()[1].path.endsWith(stableID));
  assert.equal(f.byLabel('Markdown 正文'), textarea); assert.equal(textarea.selectionStart, 2); assert.equal(f.server.items.length, 1);
  assert.equal(f.byClass('notes-save-status').textContent, '已保存');
});

test('flush drains changes typed while a save is in flight', async () => {
  const f = fixture([original]); await f.handle.show(); await f.byClass('notes-card').click(); await f.button('编辑').click();
  const gate = deferred(); let held = false;
  f.server.before = async request => { if (request.method === 'PATCH' && !held) { held = true; await gate.promise; } };
  await f.input('Markdown 正文', '正在保存的版本'); const pending = f.handle.flush(); await settle();
  assert.equal(f.handle.busy(), true); await f.input('Markdown 正文', '保存中又新增的完整文本');
  gate.resolve(); await pending;
  assert.equal(f.server.items[0].content, '保存中又新增的完整文本'); assert.equal(f.writes().length, 2); assert.equal(f.handle.dirty(), false);
});

test('existing notes cleared entirely remain protected drafts until discarded', async () => {
  const f = fixture([original]); await f.handle.show(); await f.byClass('notes-card').click(); await f.button('编辑').click();
  await f.input('便签标题', ''); await f.input('Markdown 正文', '');
  assert.equal(f.handle.dirty(), true); assert.equal(f.handle.hasDraft(), true);
  await assert.rejects(f.handle.flush(), /请保留标题或正文/); assert.equal(f.writes().length, 0);
  await f.button('返回便签').click(); assert.equal(f.byClass('notes-editor').hidden, false);
  await f.button('放弃修改').click(); assert.equal(f.byLabel('Markdown 正文').value, original.content); assert.equal(f.handle.dirty(), false);
});

test('revision conflicts preserve all typed text and require an explicit choice', async () => {
  const f = fixture([original]); await f.handle.show(); await f.byClass('notes-card').click(); await f.button('编辑').click();
  await f.input('Markdown 正文', '我的完整草稿'); f.server.mutate(items => { items[0].content = '另一端的正文'; });
  await assert.rejects(f.handle.flush(), error => error.status === 409);
  const count = f.writes().length; await f.runTimers(1000); await f.handle.refresh();
  assert.equal(f.writes().length, count); assert.equal(f.byLabel('Markdown 正文').value, '我的完整草稿'); assert.equal(f.handle.hasDraft(), true);
  await f.button('对照最新内容').click(); assert.match(f.byClass('notes-conflict-latest').textContent, /另一端的正文/);
  assert.equal(f.byLabel('Markdown 正文').value, '我的完整草稿'); assert.equal(f.writes().length, count);
  await f.button('保留我的版本').click(); assert.equal(f.server.items[0].content, '我的完整草稿'); assert.equal(f.handle.dirty(), false);
});

test('accepting the latest version is read-only and replaces the local draft explicitly', async () => {
  const f = fixture([original]); await f.handle.show(); await f.byClass('notes-card').click(); await f.button('编辑').click();
  await f.input('Markdown 正文', '本地'); f.server.mutate(items => { items[0].content = '外部'; }); await assert.rejects(f.handle.flush());
  await f.button('对照最新内容').click(); const count = f.writes().length; await f.button('使用最新版本').click();
  assert.equal(f.byLabel('Markdown 正文').value, '外部'); assert.equal(f.handle.dirty(), false); assert.equal(f.writes().length, count);
});

test('a lost create response is recovered without duplicating a note', async () => {
  const f = fixture(); await f.handle.show(); await f.button('新增').click(); await f.input('便签领域', '阅读'); await f.input('Markdown 正文', '网络中断也要保留');
  let lost = true; f.server.before = async request => {
    if (request.method === 'POST' && request.path === '/api/notes' && lost) {
      lost = false; f.server.mutate(items => { items.push({ ...request.body.item, updated_at: original.updated_at }); }); throw new Error('响应丢失');
    }
  };
  await assert.rejects(f.handle.flush(), /响应丢失/); const stableID = f.writes()[0].body.item.id;
  assert.equal(f.handle.hasDraft(), true); await f.button('重试保存').click(); assert.equal(f.byClass('notes-conflict').hidden, false);
  await f.button('对照最新内容').click(); assert.equal(f.handle.dirty(), false); assert.equal(f.server.items.length, 1);
  assert.equal(f.writes()[1].body.item.id, stableID); assert.equal(f.byClass('notes-save-status').textContent, '已保存');
});

test('search, edited-time sort and multiple AND tags only issue reads', async () => {
  const f = fixture([original, { ...original, id: webcrypto.randomUUID(), title: '别的', tags: ['文学', '古典文学'], updated_at: '2026-12-01T10:01:00Z' }]);
  await f.handle.show(); f.handle.setTags(['文学', '古典文学']);
  let option = nodes(f.root).find(node => node.tagName === 'INPUT' && node.type === 'checkbox' && node.value === '文学'); option.checked = true; await option.emit('change'); await settle();
  option = nodes(f.root).find(node => node.tagName === 'INPUT' && node.type === 'checkbox' && node.value === '古典文学'); option.checked = true; await option.emit('change'); await settle();
  assert.equal(nodes(f.root).filter(node => node.classList.contains('notes-card')).length, 1);
  const last = f.server.calls.at(-1); assert.deepEqual(new URL(last.path, 'http://atlas.test').searchParams.getAll('tag').sort(), ['古典文学', '文学']);
  const sort = f.byLabel('便签时间排序'); sort.value = 'asc'; await sort.emit('change'); await settle(); assert.match(f.server.calls.at(-1).path, /order=asc/);
  await f.input('搜索便签', '不存在'); await f.runTimers(180); assert.equal(f.byClass('notes-empty').hidden, false); assert.equal(f.byClass('notes-empty').textContent, '没有匹配的便签写一条');
  assert.equal(f.writes().length, 0);
});

test('a stale refresh cannot replace text being edited', async () => {
  const f = fixture([original]); await f.handle.show(); await f.byClass('notes-card').click(); await f.button('编辑').click();
  const gate = deferred(); f.server.before = request => request.path.startsWith('/api/notes?') ? gate.promise : undefined;
  const refresh = f.handle.refresh(); await settle(); await f.input('Markdown 正文', '刷新期间新增');
  gate.resolve({ items: [clone(original)], revision: f.server.revision }); await refresh;
  assert.equal(f.byLabel('Markdown 正文').value, '刷新期间新增'); assert.equal(f.handle.dirty(), true);
});

test('Markdown is rendered as safe text/DOM, without injected HTML or remote resources', async () => {
  const tick = String.fromCharCode(96), content = '# 标题\n\n<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[恶意](javascript:alert) [安全](https://example.org)\n\n![图片](https://tracking.example/img.png)\n\n' + tick.repeat(3) + '\n<script>code</script>\n' + tick.repeat(3);
  const f = fixture([{ ...original, content }]); await f.handle.show(); await f.byClass('notes-card').click();
  const preview = f.byLabel('Markdown 预览'), all = nodes(preview); assert.ok(all.some(node => node.tagName === 'H1'));
  assert.equal(all.some(node => ['SCRIPT', 'IMG', 'IFRAME', 'STYLE'].includes(node.tagName)), false);
  assert.ok(preview.textContent.includes('<script>alert(1)</script>')); assert.equal(all.some(node => String(node.href).startsWith('javascript:')), false);
  const link = all.find(node => node.href === 'https://example.org'); assert.equal(link.rel, 'noopener noreferrer');
});

test('Markdown and TXT imports submit one batch, validate every file and retain export metadata overhead', async () => {
  const f = fixture(); await f.handle.show();
  assert.match(f.byClass('notes-file').accept, /\.txt/);
  await f.upload([f.file('想法.md', '# 思路'), f.file('片段.txt', '普通文字')]);
  assert.equal(f.writes().length, 1); assert.equal(f.writes()[0].body.files.length, 2); assert.equal(f.server.items.length, 2); assert.match(f.byClass('notes-notice').textContent, /已导入 2 条/);
  await f.upload([f.file('good.md', '正常'), f.file('bad.pdf', '不支持')]); assert.equal(f.writes().length, 1); assert.match(f.byClass('notes-notice').textContent, /Markdown 或 TXT/);
  await f.upload([{ name: 'bad.md', size: 2, arrayBuffer: async () => new Uint8Array([0xc3, 0x28]).buffer }]); assert.equal(f.writes().length, 1); assert.match(f.byClass('notes-notice').textContent, /UTF-8/);
  await f.upload([f.file('export.md', '---\ntitle: 导出\n---\n' + 'a'.repeat(100000))]); assert.equal(f.writes().length, 2, 'valid 100k body plus YAML is not rejected as a 100k source');
});

test('navigation flush waits for file decoding and atomic import to finish', async () => {
  const f = fixture(); await f.handle.show(); const gate = deferred();
  const importPromise = f.upload([{ name: '慢.md', size: 10, arrayBuffer: () => gate.promise }]); await settle();
  assert.equal(f.handle.busy(), true); let flushed = false; const flush = f.handle.flush().then(() => { flushed = true; }); await settle(); assert.equal(flushed, false);
  gate.resolve(new TextEncoder().encode('迟到的正文').buffer); await importPromise; await flush;
  assert.equal(f.server.items.length, 1); assert.equal(f.handle.busy(), false); assert.equal(flushed, true);
});

test('hiding pauses timers while preserving drafts, and destroy removes external listeners', async () => {
  const f = fixture(); await f.handle.show(); await f.button('新增').click(); await f.input('便签领域', '阅读'); await f.input('Markdown 正文', '稍后继续');
  f.handle.hide(); await f.runTimers(1000); assert.equal(f.writes().length, 0); assert.equal(f.handle.hasDraft(), true);
  await f.handle.show(); await f.runTimers(700); assert.equal(f.server.items[0].content, '稍后继续');
  assert.equal(f.document.listeners.get('click').size, 1); f.handle.destroy(); assert.equal(f.document.listeners.get('click').size, 0); assert.equal(f.root.children.length, 0);
});


test('grid/list icon controls preserve the card DOM and never mutate notes', async () => {
  const f = fixture([original]); await f.handle.show();
  const group = f.byLabel('便签视图'), grid = f.button('网格视图'), list = f.button('列表视图'), board = f.byClass('notes-board'), card = f.byClass('notes-card');
  assert.equal(group.attributes.role, 'group'); assert.ok(group.contains(grid) && group.contains(list));
  assert.equal(grid.textContent, ''); assert.equal(list.textContent, '');
  assert.equal(grid.title, '网格视图'); assert.equal(list.title, '列表视图');
  assert.equal(board.dataset.view, 'grid'); assert.equal(grid.attributes['aria-pressed'], 'true'); assert.equal(list.attributes['aria-pressed'], 'false');
  const reads = f.server.calls.filter(call => call.path.startsWith('/api/notes')).length;
  await list.click(); await f.handle.flush();
  assert.equal(board.dataset.view, 'list'); assert.equal(list.attributes['aria-pressed'], 'true'); assert.equal(grid.attributes['aria-pressed'], 'false');
  assert.equal(f.byClass('notes-card'), card); assert.equal(f.handle.dirty(), false);
  await grid.click(); await f.handle.flush(); assert.equal(board.dataset.view, 'grid');
  const writes = f.writes(); assert.deepEqual(writes.map(call => call.path), ['/api/preferences', '/api/preferences']);
  assert.deepEqual(writes.map(call => call.body), [{notesView:'list'}, {notesView:'grid'}]);
  assert.equal(f.server.calls.filter(call => call.path.startsWith('/api/notes')).length, reads);
  assert.equal(f.server.items[0].updated_at, original.updated_at); assert.equal(f.changes, 0);
});

test('stored view is loaded once and missing or invalid view preferences use the grid', async () => {
  for (const [preference, expected] of [[{notesView:'list'}, 'list'], [{}, 'grid'], [{notesView:'unknown'}, 'grid']]) {
    const f = fixture([original], preference); await f.handle.show();
    assert.equal(f.byClass('notes-board').dataset.view, expected);
    f.handle.hide(); await f.handle.show(); await f.handle.refresh();
    assert.equal(f.server.calls.filter(call => call.path === '/api/preferences' && call.method === 'GET').length, 1);
    assert.equal(f.writes().length, 0);
  }
});

test('a late preference read cannot override a view chosen by the user', async () => {
  const f = fixture([original]); const gate = deferred();
  f.server.before = request => request.path === '/api/preferences' && request.method === 'GET' ? gate.promise : undefined;
  const showing = f.handle.show(); await settle();
  await f.button('列表视图').click(); assert.equal(f.byClass('notes-board').dataset.view, 'list');
  gate.resolve({notesView:'grid'}); await showing; await f.handle.flush();
  assert.equal(f.byClass('notes-board').dataset.view, 'list'); assert.equal(f.server.preferences.notesView, 'list');
  assert.equal(f.server.calls.filter(call => call.path === '/api/preferences' && call.method === 'PUT').length, 1);
});

test('rapid view choices save in order and flush waits for the latest preference', async () => {
  const f = fixture([original]); await f.handle.show(); const gate = deferred(); let held = false;
  f.server.before = async request => { if (request.path === '/api/preferences' && request.method === 'PUT' && !held) { held = true; await gate.promise; } };
  await f.button('列表视图').click(); await settle(); await f.button('网格视图').click(); await settle();
  assert.equal(f.byClass('notes-board').dataset.view, 'grid');
  assert.equal(f.server.calls.filter(call => call.path === '/api/preferences' && call.method === 'PUT').length, 1);
  let flushed = false; const flush = f.handle.flush().then(() => { flushed = true; }); await settle(); assert.equal(flushed, false);
  gate.resolve(); await flush;
  assert.equal(f.server.preferences.notesView, 'grid'); assert.equal(flushed, true);
  assert.deepEqual(f.server.calls.filter(call => call.path === '/api/preferences' && call.method === 'PUT').map(call => call.body.notesView), ['list', 'grid']);
  assert.equal(f.writes().some(call => call.path.startsWith('/api/notes')), false);
});

test('preference failures retain the chosen view without blocking note editing or saving', async () => {
  const f = fixture([original]); f.server.before = request => { if (request.path === '/api/preferences') throw error(503, '设置暂时不可用'); };
  await f.handle.show(); assert.equal(f.byClass('notes-board').dataset.view, 'grid');
  await f.button('列表视图').click(); await f.handle.flush(); assert.equal(f.byClass('notes-board').dataset.view, 'list');
  await f.byClass('notes-card').click(); await f.button('编辑').click(); await f.input('Markdown 正文', '设置失败仍能保存正文'); await f.handle.flush();
  assert.equal(f.server.items[0].content, '设置失败仍能保存正文'); assert.equal(f.handle.dirty(), false);
});

test('view changes retain search, AND tags and edited-time sort without fetching notes again', async () => {
  const other = {...original, id:webcrypto.randomUUID(), title:'另一个', tags:['文学','古典文学']};
  const f = fixture([original, other]); await f.handle.show(); f.handle.setTags(['文学','古典文学']);
  const option = nodes(f.root).find(node => node.tagName === 'INPUT' && node.type === 'checkbox' && node.value === '古典文学');
  option.checked = true; await option.emit('change'); await settle();
  await f.input('搜索便签', '另一个'); await f.runTimers(180);
  const sort = f.byLabel('便签时间排序'); sort.value = 'asc'; await sort.emit('change'); await settle();
  const card = f.byClass('notes-card'); const noteReads = f.server.calls.filter(call => call.path.startsWith('/api/notes'));
  assert.equal(nodes(f.root).filter(node => node.classList.contains('notes-card')).length, 1);
  await f.button('列表视图').click(); await f.handle.flush();
  assert.equal(f.byClass('notes-card'), card); assert.equal(f.byLabel('搜索便签').value, '另一个'); assert.equal(sort.value, 'asc');
  assert.equal(f.server.calls.filter(call => call.path.startsWith('/api/notes')).length, noteReads.length);
  const query = new URL(noteReads.at(-1).path, 'http://atlas.test').searchParams;
  assert.equal(query.get('q'), '另一个'); assert.deepEqual(query.getAll('tag'), ['古典文学']); assert.equal(query.get('order'), 'asc');
});


test('explicitly choosing the initial grid persists it when a saved list preference is still loading', async () => {
  const f = fixture([original], {notesView:'list'}); const gate = deferred();
  f.server.before = request => request.path === '/api/preferences' && request.method === 'GET' ? gate.promise : undefined;
  const showing = f.handle.show(); await settle();
  assert.equal(f.byClass('notes-board').dataset.view, 'grid'); await f.button('网格视图').click();
  gate.resolve({notesView:'list'}); await showing; await f.handle.flush();
  assert.equal(f.byClass('notes-board').dataset.view, 'grid'); assert.equal(f.server.preferences.notesView, 'grid');
  assert.deepEqual(f.server.calls.filter(call => call.path === '/api/preferences' && call.method === 'PUT').map(call => call.body.notesView), ['grid']);
});


test('persisted note content and timeline share one detail layout in reading and editing modes', async () => {
  const f = fixture([original], {}, false, true); await f.handle.show(); await f.byClass('notes-card').click();
  const editor = f.byClass('notes-editor'), layout = f.byClass('notes-detail-layout');
  const content = f.byClass('notes-detail-content'), timeline = f.byClass('notes-timeline');
  assert.equal(layout.parentNode, editor);
  assert.equal(content.parentNode, layout); assert.equal(timeline.parentNode, layout);
  assert.equal(timeline.tagName, 'ASIDE'); assert.equal(timeline.attributes['aria-label'], '关联日记时间轴');
  assert.deepEqual(layout.children, [content, timeline], 'narrow layouts retain the timeline after the note');
  for (const name of ['notes-conflict', 'notes-edit-fields', 'notes-reading']) assert.equal(f.byClass(name).parentNode, content);
  assert.equal(layout.classList.contains('has-timeline'), true); assert.equal(timeline.hidden, false);
  assert.equal(f.byClass('notes-reading').hidden, false);
  await f.button('编辑').click();
  assert.equal(f.byClass('notes-edit-fields').hidden, false); assert.equal(timeline.hidden, false);
  assert.equal(f.byClass('notes-timeline'), timeline, 'mode changes preserve the timeline and its picker');
  await f.button('预览').click(); assert.equal(timeline.hidden, false);
  assert.equal(f.writes().length, 0, 'layout and mode switches never update saved note content or time');
});

test('draft notes gain a timeline only after the first successful save', async () => {
  const f = fixture([], {}, false, true); await f.handle.show(); await f.button('新增').click(); await f.input('便签领域', '阅读');
  const layout = f.byClass('notes-detail-layout'), timeline = f.byClass('notes-timeline');
  assert.equal(layout.classList.contains('has-timeline'), false); assert.equal(timeline.hidden, true);
  await f.input('便签标题', '新想法'); assert.equal(timeline.hidden, true);
  await f.handle.flush();
  assert.equal(f.server.items.length, 1); assert.equal(layout.classList.contains('has-timeline'), true); assert.equal(timeline.hidden, false);
  assert.deepEqual(f.referenceEvents.at(-1), ['show', f.server.items[0].id]);
  await f.button('返回便签').click(); assert.equal(timeline.hidden, true); assert.equal(f.byClass('notes-editor').hidden, true);
});

test('a failed draft save or an unavailable reference component keeps the content in one column', async () => {
  const f = fixture([], {}, false, true); await f.handle.show(); await f.button('新增').click(); await f.input('便签领域', '阅读');
  await f.input('Markdown 正文', '保留未保存的草稿');
  f.server.before = request => { if (request.method === 'POST') throw error(503, '暂时无法保存'); };
  await assert.rejects(f.handle.flush(), /暂时无法保存/);
  assert.equal(f.byClass('notes-detail-layout').classList.contains('has-timeline'), false);
  assert.equal(f.byClass('notes-timeline').hidden, true); assert.equal(f.handle.dirty(), true);
  const noReferences = fixture([original]); await noReferences.handle.show(); await noReferences.byClass('notes-card').click();
  assert.equal(noReferences.byClass('notes-detail-layout').classList.contains('has-timeline'), false);
  assert.equal(noReferences.byClass('notes-timeline').hidden, true);
});


test('new notes and edits cannot autosave an empty domain list, and the draft survives', async () => {
  const f=fixture();await f.handle.show();await f.button('新增').click();
  await f.input('Markdown 正文','独立灵感');await f.runTimers(1000);
  assert.equal(f.writes().length,0);assert.match(f.byClass('notes-save-status').textContent,/至少一个领域/);
  await assert.rejects(f.handle.flush(),/至少一个领域/);assert.equal(f.handle.hasDraft(),true);
  await f.input('便签领域','艺术, 阅读');await f.handle.flush();
  assert.deepEqual(f.server.items[0].domains,['艺术','阅读']);
  await f.input('便签领域','');await f.runTimers(1000);assert.equal(f.writes().length,1);
  assert.deepEqual(f.server.items[0].domains,['艺术','阅读'],'saved domains survive an incomplete edit');
  await f.button('放弃修改').click();assert.equal(f.byLabel('便签领域').value,'艺术，阅读');
});

test('note domains use OR with AND tags and appear on cards and the reading page',async()=>{
  const data=[{...original,domains:['艺术','阅读']},{...original,id:webcrypto.randomUUID(),domains:['研究'],title:'另一条',tags:['文学','古典文学']},{...original,id:webcrypto.randomUUID(),domains:['语言'],title:'语言记录'}];
  const f=fixture(data);await f.handle.show();f.handle.setDomains(['艺术','阅读','研究','语言']);f.handle.setTags(['文学','古典文学']);
  const select=async(value)=>{const input=nodes(f.root).find(node=>node.tagName==='INPUT'&&node.type==='checkbox'&&node.value===value);input.checked=true;await input.emit('change');await settle();};
  await select('艺术');await select('研究');await select('文学');
  assert.equal(nodes(f.root).filter(node=>node.classList.contains('notes-card')).length,2);
  let params=new URL(f.server.calls.at(-1).path,'http://atlas.test').searchParams;
  assert.deepEqual(params.getAll('domain'),['艺术','研究']);assert.deepEqual(params.getAll('tag'),['文学']);
  await select('古典文学');assert.equal(nodes(f.root).filter(node=>node.classList.contains('notes-card')).length,1);
  assert.match(f.byClass('notes-card-tags').textContent,/研究/);await f.byClass('notes-card').click();
  assert.match(f.byClass('notes-reading-tags').textContent,/研究/);assert.equal(f.writes().length,0);
});

test('domain chip drafts participate in flush, and no-frontmatter uploads require explicit defaults',async()=>{
  const f=fixture([],{},true);await f.handle.show();f.handle.setDomains(['艺术','阅读']);await f.button('新增').click();
  await f.input('Markdown 正文','跨领域想法');const widget=f.widgets.get('notes-item-domains');
  await widget.type('艺术');assert.equal(f.handle.hasDraft(),true);await f.handle.flush();assert.deepEqual(f.server.items[0].domains,['艺术']);
  await f.button('返回便签').click();assert.equal(widget.hasDraft(),false);
  const before=f.writes().length;await f.upload([f.file('未标领域.md','正文')],[]);
  assert.equal(f.writes().length,before);assert.equal(f.byClass('notes-upload-options').hidden,false);assert.match(f.byClass('notes-notice').textContent,/至少一个领域/);
  await f.upload([f.file('未标领域.md','正文')],['阅读','艺术']);
  assert.deepEqual(f.writes().at(-1).body.domains,['阅读','艺术']);assert.equal(f.byClass('notes-upload-options').hidden,true);
  f.handle.destroy();assert.equal(widget.destroyed,true);assert.equal(f.widgets.get('notes-upload-domains').destroyed,true);
});


test('public note chips display labels while edits, filters and upload defaults retain canonical IDs',async()=>{
  const aliases={'阅读':'reading','Reading':'reading','艺术':'arts','Arts':'arts'};
  const options={canonicalDomain:value=>aliases[value]||value,domainLabel:value=>({reading:'阅读',arts:'艺术'})[value]||value};
  const f=fixture([{...original,domains:['reading','arts'],tags:['Fiction']}],{},true,false,options);
  await f.handle.show();f.handle.setDomains(['reading','arts']);await f.byClass('notes-card').click();await f.button('编辑').click();
  assert.deepEqual(f.widgets.get('notes-item-domains').getValues(),['阅读','艺术']);
  assert.deepEqual(Array.from(f.widgets.get('notes-item-domains').config.suggestions()),['艺术','阅读']);
  assert.equal(f.handle.dirty(),false,'translated chips do not dirty an unchanged note');
  await f.input('Markdown 正文','Keep this literal text.');await f.handle.flush();
  assert.deepEqual(f.writes().at(-1).body.changes.domains,['reading','arts']);assert.deepEqual(f.server.items[0].tags,['Fiction']);
  await f.button('返回便签').click();const pick=nodes(f.root).find(node=>node.tagName==='INPUT'&&node.type==='checkbox'&&node.value==='reading');
  pick.checked=true;await pick.emit('change');await settle();
  assert.deepEqual(new URL(f.server.calls.at(-1).path,'http://atlas.test').searchParams.getAll('domain'),['reading']);
  await f.upload([f.file('Plain.md','Independent idea')],['阅读','艺术']);
  assert.deepEqual(f.writes().at(-1).body.domains,['reading','arts']);
});
