process.env.TZ = 'Europe/London';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.attributes = {}; this.dataset = {}; this.value = ''; this.hidden = false; this.listeners = {}; this.style = {}; this.open = false;
    const classes = new Set(); this.classList = { toggle(name, force) { force ? classes.add(name) : classes.delete(name); }, contains: name => classes.has(name) };
  }
  append(...items) { for (const item of items) item.tagName === '#FRAGMENT' ? this.append(...item.children) : this.children.push(item); }
  replaceChildren(...items) { this.children = []; this.append(...items); }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  querySelectorAll(selector) { return this.children.flatMap(child => [child, ...child.querySelectorAll(selector)]).filter(child => selector === 'input' && child.tagName === 'INPUT'); }
  contains(item) { return item === this || this.children.some(child => child.contains(item)); }
  focus() { this.focused = true; }
  reportValidity() { return true; }
}

const html = fs.readFileSync(new URL('../templates/index.html', import.meta.url), 'utf8');
const templateIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));
const ids = new Map(), requests = [], documentListeners = {};
const get = id => { assert.ok(templateIds.has(id), `template contains ${id}`); if (!ids.has(id)) ids.set(id, new Element()); return ids.get(id); };
const base = { domains:['reading'], progress: {}, tags: [], links: [], sourceRefs: [], notes: '', reviewed: 'unknown' };
const collection = [
  { ...base, id: 'a', domains:['reading','arts'], title: '播客进行中', kind: '播客', status: 'in_progress', tags: ['文学', '历史'] },
  { ...base, id: 'b', title: '书籍待探索', kind: '书籍', status: 'wishlist', tags: ['文学', '历史'] },
  { ...base, id: 'c', domains:['research'], title: '书籍已完成', kind: '书籍', status: 'completed', tags: ['文学', '历史'] },
  { ...base, id: 'd', title: '电影待探索', kind: '电影', status: 'wishlist', tags: ['文学', '历史'] },
  { ...base, id: 'e', title: '缺少一个标签', kind: '书籍', status: 'wishlist', tags: ['文学'] },
];
const journal = [
  { ...base, id: 'j1', title: '音乐日记', date: '2026-11-29', domains: ['music','language'], tags: ['文学', '历史'] },
  { ...base, id: 'j2', title: '技术日记', date: '2026-11-30', domains: ['technology'], tags: ['文学', '历史'] },
  { ...base, id: 'j3', title: '阅读日记', date: '2026-11-30', domains: ['reading'], tags: ['文学', '历史'] },
  { ...base, id: 'j4', title: '缺少标签', date: '2026-11-30', domains: ['technology'], tags: ['文学'] },
];
const sources = journal.map(item => ({ ...item, sourceRef: item.id, sourceId: 'fixture' }));
const response = value => ({ ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(value)) });
function filtered(items, query, fields) {
  return items.filter(item => fields.every(field => !query.getAll(field).length || query.getAll(field).some(value=>field==='domain'?(item.domains||[item.domain]).includes(value):value===item[field]))
    && query.getAll('tag').every(tag => item.tags.includes(tag))
    && (!query.get('q') || JSON.stringify(item).includes(query.get('q')))
    && (!query.get('date_from') || item.date >= query.get('date_from'))
    && (!query.get('date_to') || item.date <= query.get('date_to')));
}
const context = vm.createContext({ console, URLSearchParams, TextEncoder, Node: Element, HTMLInputElement: Element, setTimeout, clearTimeout, setInterval() {},
  document: { hidden: false, getElementById: get, createElement: tag => new Element(tag), createDocumentFragment: () => new Element('#fragment'), addEventListener(name, callback) { (documentListeners[name] ||= []).push(callback); } },
  window: { confirm: () => true, addEventListener() {} },
  fetch: async (path, options = {}) => {
    requests.push({ path, options });
    if (path === '/api/taxonomy') return response({ kinds: ['播客', '书籍', '电影'], domains: ['music', 'technology', 'reading'], tags: ['文学', '历史'] });
    if (path.startsWith('/api/collection?')) return response({ items: filtered(collection, new URLSearchParams(path.split('?')[1]), ['status', 'kind', 'domain']), revision: 'base' });
    if (path.startsWith('/api/journal?')) return response({ items: filtered(journal, new URLSearchParams(path.split('?')[1]), ['domain']), revision: 'base' });
    if (path === '/api/sources') return response({ records: sources });
    return response({ items: [], revision: 'base' });
  } });
const code = fs.readFileSync(new URL('../static/app.js', import.meta.url), 'utf8');
vm.runInContext(code.replace(/\}\)\(\);\s*$/, 'globalThis.unit={state,data,filters,switchTab,load,visibleItems,renderList,syncFilters};})();'), context);
const unit = context.unit;
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };
const values = value => Array.from(value);
const shown = () => values(unit.visibleItems()).map(item => item.id).sort();
const query = entity => new URLSearchParams(requests.filter(request => request.path.startsWith(`/api/${entity}?`)).at(-1).path.split('?')[1]);
const inputs = field => get(`${field === 'tags' ? 'tag' : field}-filter-options`).querySelectorAll('input');
async function choose(field, value, checked = true) {
  const prefix = field === 'tags' ? 'tag' : field;
  const input = inputs(field).find(item => item.value === value); assert.ok(input, `${field} option ${value}`); input.checked = checked;
  get(`${prefix}-filter-options`).listeners.change({ target: input }); await settle();
}
async function clear(field) { get(`clear-${field}`).listeners.click(); await settle(); }

await settle();
assert.ok(Array.isArray(unit.filters.journal.domain));
await unit.switchTab('collection');
assert.ok(Array.isArray(unit.filters.collection.status)); assert.ok(Array.isArray(unit.filters.collection.kind));
assert.equal(get('status-filter-options').children[0].textContent, '任一匹配');
assert.equal(get('tag-filter-options').children[0].textContent, '全部包含');
assert.match(get('status-filter-options').children[1].children[1].className, /status-wishlist/);
assert.match(get('kind-filter-options').children.find(option => option.children[0]?.value === '书籍').children[1].className, /kind-book/);
get('status-picker').open = true;
await choose('status', 'wishlist'); await choose('status', 'in_progress');
assert.equal(get('status-picker').open, true, 'multiple choices and reloads keep the menu open');
assert.equal(get('status-filter-summary-text').textContent, '2 个已选');
await choose('kind', '播客'); await choose('kind', '书籍');
await choose('tags', '文学'); await choose('tags', '历史');
assert.deepEqual(shown(), ['a', 'b'], 'OR within status and kind, AND between fields and all selected tags');
assert.deepEqual(query('collection').getAll('status').sort(), ['in_progress', 'wishlist']);
assert.deepEqual(query('collection').getAll('kind').sort(), ['书籍', '播客']);
assert.deepEqual(query('collection').getAll('tag').sort(), ['历史', '文学']);
assert.equal(query('collection').has('tags'), false);
assert.equal(query('collection').getAll('status').some(value => value.includes(',')), false, 'arrays are repeated parameters');
for (const view of ['list', 'board', 'grid']) { unit.state.collectionView = view; unit.renderList(); assert.deepEqual(shown(), ['a', 'b']); }
await choose('status', 'in_progress', false); assert.deepEqual(shown(), ['b']);
await clear('status'); assert.equal(get('status-picker').open, true); assert.equal(get('status-filter-summary-text').textContent, '全部'); assert.equal(get('clear-status').disabled, true);
assert.equal(query('collection').has('status'), false); assert.deepEqual(shown(), ['a', 'b', 'c']);
await clear('kind'); await clear('tags'); assert.deepEqual(shown(), ['a', 'b', 'c', 'd', 'e']);

unit.filters.collection.status = 'in_progress'; unit.filters.collection.kind = '播客'; await unit.load();
assert.deepEqual(query('collection').getAll('status'), ['in_progress'], 'legacy string filters stay whole');
assert.deepEqual(query('collection').getAll('kind'), ['播客']); assert.deepEqual(shown(), ['a']);
await clear('status'); await clear('kind');
await choose('status', 'wishlist'); await choose('kind', '书籍');
await unit.switchTab('journal');
assert.equal(get('status-picker').open, false, 'switching tabs closes menus');
get('domain-picker').open = true; await choose('domain', 'music'); await choose('domain', 'technology');
await choose('tags', '文学'); await choose('tags', '历史');
assert.equal(get('domain-picker').open, true); assert.deepEqual(shown(), ['j1', 'j2']);
assert.deepEqual(query('journal').getAll('domain').sort(), ['music', 'technology']);
unit.filters.journal.q = '日记'; unit.filters.journal.date_from = '2026-11-29'; unit.filters.journal.date_to = '2026-11-30'; await unit.load();
for (const key of ['q', 'date_from', 'date_to']) assert.equal(query('journal').getAll(key).length, 1, `${key} is a scalar`);
await unit.switchTab('collection'); assert.deepEqual(shown(), ['b', 'e']);
assert.deepEqual(values(unit.filters.collection.status), ['wishlist']); assert.deepEqual(values(unit.filters.collection.kind), ['书籍']);
assert.equal(inputs('status').find(input => input.value === 'wishlist').checked, true);
await unit.switchTab('journal'); assert.deepEqual(shown(), ['j1', 'j2']); assert.equal(get('domain-filter-summary-text').textContent, '2 个已选');
const beforeUnavailable=requests.length;await unit.switchTab('sources');assert.equal(unit.state.tab,'journal');assert.equal(requests.length,beforeUnavailable,'an unavailable page cannot activate or fetch data');
console.log('Atlas multi-filter UI passed: OR fields, AND tags, repeated parameters, open menus, clearing, tab retention and legacy strings.');

await unit.switchTab('collection');
Object.assign(unit.filters.collection,{status:[],kind:[],domain:['arts','research'],tags:['文学','历史'],q:''});await unit.load();
assert.deepEqual(shown(),['a','c'],'collection domains are OR across each item domain, selected tags stay AND');
assert.deepEqual(query('collection').getAll('domain').sort(),['arts','research']);
unit.filters.collection.tags.push('不存在');await unit.load();assert.deepEqual(shown(),[]);
