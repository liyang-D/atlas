import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const english = process.env.ATLAS_TEST_LANGUAGE === 'en';
const catalog = Object.create(null);
const AtlasI18n = english ? {
  language: 'en', locale: 'en-GB',
  register(values) { Object.assign(catalog, values); },
  t(key, params = {}) { return (catalog[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? '{' + name + '}')); }
} : undefined;

class Event {
  constructor(type, options = {}) { this.type = type; Object.assign(this, options); }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.stopped = true; }
  stopImmediatePropagation() { this.immediateStopped = true; }
}
class Element {
  constructor(tag = 'span') {
    this.tagName = tag.toUpperCase(); this.children = []; this.listeners = {}; this.dataset = {};
    this.required = false; this.disabled = false; this.readOnly = false; this.min = ''; this.max = ''; this._value = '';
    this.classList = { add() {} }; this.labels = [{ textContent: '日期' }];
  }
  get value() { return this._value; }
  set value(value) { this._value = String(value); }
  before(node) { this.wrapper = node; }
  append(...nodes) { this.children.push(...nodes); }
  setAttribute(name, value) { this[name] = value; }
  setCustomValidity(value) { this.validationMessage = value; }
  reportValidity() { this.reported = true; return !this.validationMessage; }
  addEventListener(name, fn, capture = false) { (this.listeners[name] ||= []).push({ fn, capture }); }
  dispatchEvent(event) {
    const listeners = [...(this.listeners[event.type] || [])].sort((a, b) => Number(b.capture) - Number(a.capture));
    for (const { fn } of listeners) { fn(event); if (event.immediateStopped) break; }
    return !event.defaultPrevented;
  }
}
const context = vm.createContext({
  window: { AtlasI18n }, Event, HTMLInputElement: Element, MutationObserver: class { observe() {} },
  document: { readyState: 'complete', getElementById: () => null, createElement: tag => new Element(tag) }
});
const code = fs.readFileSync(new URL('../static/date-controls.js', import.meta.url), 'utf8');
vm.runInContext(code.replace('  const start =', '  globalThis.unit = { validDate, dateError, enhance };\n  const start ='), context);
const { validDate, dateError, enhance } = context.unit;
for (const value of ['0001-01-01', '2026-12-01', '2024-02-29', '2000-02-29', '9999-12-31']) assert.equal(validDate(value), true, value);
for (const value of ['', '0000-01-01', '2026-2-01', '01/12/2026', '2026-02-29', '1900-02-29', '2026-04-31', '2026-13-01', '2026-01-00', '2026-01-32']) assert.equal(validDate(value), false, value);
assert.equal(dateError(''), '');
assert.ok(dateError('', { required: true }));
assert.equal(dateError('2026-11-30', { min: '2026-11-30', max: '2026-12-01' }), '');
assert.ok(dateError('2026-11-29', { min: '2026-11-30' }));
assert.ok(dateError('2026-12-02', { max: '2026-12-01' }));

const field = new Element('input');
field.value = '2026-12-01';
let changes = 0, inputs = 0;
field.addEventListener('change', () => changes++);
field.addEventListener('input', () => inputs++);
enhance(field);
assert.equal(field.type, 'text'); assert.equal(field.placeholder, 'YYYY-MM-DD'); assert.equal(field.value, '2026-12-01');
field.value = '2026-02-30';
field.dispatchEvent(new Event('change'));
assert.equal(changes, 0, 'invalid dates are stopped before existing change handlers');
assert.equal(field.reported, true);
field.value = '2024-02-29';
assert.equal(field.validationMessage, '', 'programmatic app assignments clear stale custom errors');
field.dispatchEvent(new Event('change'));
assert.equal(changes, 1);
field.max = '2024-02-28';
field.dispatchEvent(new Event('change'));
assert.equal(changes, 1, 'text date input retains max validation');
field.max = '';
const picker = field.wrapper.children.at(-1);
assert.equal(picker.title, english ? 'Open calendar' : '打开日历');
assert.equal(picker['aria-label'], english ? 'Date, open calendar' : '日期，打开日历');
if (english) {
  assert.equal(dateError('', {required: true}), 'Enter a date in YYYY-MM-DD format.');
  assert.equal(dateError('2026-02-30'), 'Enter a valid date in YYYY-MM-DD format.');
  assert.equal(dateError('2026-12-01', {min:'2026-12-02'}), 'The date cannot be before 2026-12-02.');
  assert.equal(dateError('2026-12-03', {max:'2026-12-02'}), 'The date cannot be after 2026-12-02.');
}
picker.value = '2026-12-03';
picker.dispatchEvent(new Event('input'));
picker.dispatchEvent(new Event('change'));
assert.equal(field.value, '2026-12-03');
assert.equal(changes, 2, 'calendar commit invokes an existing change handler exactly once');
assert.equal(inputs, 1, 'calendar commit invokes an existing input handler exactly once');
field.value = '2027-01-01';
assert.equal(picker.value, '2027-01-01');
field.readOnly = true;
picker.dispatchEvent(new Event('focus'));
assert.equal(picker.disabled, true);
picker.value = '2027-02-01';
picker.dispatchEvent(new Event('change'));
assert.equal(field.value, '2027-01-01', 'calendar respects readonly');
field.readOnly = false; field.disabled = true;
picker.dispatchEvent(new Event('focus'));
assert.equal(picker.disabled, true);
console.log('Date controls: ISO display, calendar validation, bounds and event compatibility passed.');
