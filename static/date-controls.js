(() => {
  'use strict';

  const i18n = typeof window === 'undefined' ? null : window.AtlasI18n;
  i18n?.register({
    "请输入日期（YYYY-MM-DD，年-月-日）。": "Enter a date in YYYY-MM-DD format.",
    "请输入有效日期，格式为 YYYY-MM-DD（年-月-日）。": "Enter a valid date in YYYY-MM-DD format.",
    "日期不能早于 {min}。": "The date cannot be before {min}.",
    "日期不能晚于 {max}。": "The date cannot be after {max}.",
    "日期": "Date",
    "{label}，打开日历": "{label}, open calendar",
    "打开日历": "Open calendar"
  });
  const t = (key, params = {}) => i18n?.t(key, params) ?? key.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? '{' + name + '}'));

  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    if (!year || month < 1 || month > 12) return false;
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return day >= 1 && day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  }

  function dateError(value, { required = false, min = '', max = '' } = {}) {
    if (!value) return required ? t('请输入日期（YYYY-MM-DD，年-月-日）。') : '';
    if (!validDate(value)) return t('请输入有效日期，格式为 YYYY-MM-DD（年-月-日）。');
    if (validDate(min) && value < min) return t('日期不能早于 {min}。', {min});
    if (validDate(max) && value > max) return t('日期不能晚于 {max}。', {max});
    return '';
  }

  function enhance(field) {
    if (!field || field.dataset.isoDate) return;
    field.dataset.isoDate = 'true';
    field.type = 'text';
    field.inputMode = 'numeric';
    field.placeholder = 'YYYY-MM-DD';
    field.pattern = '[0-9]{4}-[0-9]{2}-[0-9]{2}';
    field.classList.add('atlas-date-text');

    const wrapper = document.createElement('span');
    wrapper.className = 'atlas-date-control';
    field.before(wrapper);
    wrapper.append(field);
    const icon = document.createElement('span');
    icon.className = 'atlas-date-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16"/></svg>';
    const picker = document.createElement('input');
    picker.type = 'date';
    picker.className = 'atlas-date-picker';
    picker.setAttribute('aria-label', t('{label}，打开日历', {label: t(field.labels?.[0]?.textContent.trim() || '日期')}));
    picker.title = t('打开日历');
    // The visible field owns form validation; this helper has no form owner.
    picker.setAttribute('form', '');
    wrapper.append(icon, picker);

    function refresh() {
      const error = dateError(field.value, field);
      field.setCustomValidity(error);
      picker.disabled = field.disabled || field.readOnly;
      picker.min = field.min;
      picker.max = field.max;
      picker.value = validDate(field.value) ? field.value : '';
      return !error;
    }

    // App rendering assigns .value directly. Keep custom validity and the
    // auxiliary picker current without polling or replacing the original field.
    const valueProperty = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (valueProperty?.get && valueProperty?.set) Object.defineProperty(field, 'value', {
      configurable: true,
      enumerable: valueProperty.enumerable,
      get() { return valueProperty.get.call(this); },
      set(value) { valueProperty.set.call(this, value); refresh(); }
    });

    field.addEventListener('input', refresh);
    field.addEventListener('change', event => {
      if (refresh()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      field.reportValidity();
    }, true);
    picker.addEventListener('pointerdown', refresh);
    picker.addEventListener('focus', refresh);
    picker.addEventListener('click', event => {
      refresh();
      if (picker.disabled) { event.preventDefault(); return; }
      if (typeof picker.showPicker === 'function') {
        try { picker.showPicker(); event.preventDefault(); } catch (_) { /* Use the native click fallback. */ }
      }
    });
    picker.addEventListener('input', event => event.stopPropagation());
    picker.addEventListener('change', event => {
      event.stopPropagation();
      if (field.disabled || field.readOnly || picker.value === field.value) return;
      field.value = picker.value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    });
    new MutationObserver(refresh).observe(field, { attributes: true, attributeFilter: ['required', 'disabled', 'readonly', 'min', 'max'] });
    refresh();
  }

  const start = () => ['journal-date-from', 'journal-date-to', 'journal-date', 'collection-completed', 'review-anchor'].forEach(id => enhance(document.getElementById(id)));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
