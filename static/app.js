'use strict';

(() => {
  // Translate system copy only. Persisted record values remain untouched.
  const t = (key, params = {}) => window.AtlasI18n?.t(key, params) ?? String(key).replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ''));
  const isEnglish = () => window.AtlasI18n?.language === 'en';
  const entryCount = value => isEnglish() ? `${value} ${Number(value) === 1 ? 'entry' : 'entries'}` : t('{x0} 条', {x0:value});
  const errorText = value => window.AtlasI18n?.error?.(String(value || '')) ?? String(value || '');
  window.AtlasI18n?.register({
    "待探索": "To explore",
    "进行中": "In progress",
    "已完成": "Completed",
    "暂停": "Paused",
    "已放下": "Dropped",
    "未确认": "Unknown",
    "未完成": "Not done",
    "不适用": "Not applicable",
    "集": "ep",
    "页": "pages",
    "章": "chapters",
    "分钟": "min",
    "秒": "sec",
    "日常": "General",
    "语言": "Language",
    "音乐": "Music",
    "艺术": "Arts",
    "技术": "Technology",
    "研究": "Research",
    "请选择至少一个领域。": "Choose at least one domain.",
    "添加领域": "Add domains",
    "领域可交叉，不相加": "Domains overlap; totals are not additive",
    "阅读": "Reading",
    "旅行": "Travel",
    "烹饪": "Cooking",
    "其他": "Other",
    "添加标签": "Add tags",
    "未知": "Unknown",
    "有未保存的修改，放弃这些修改？": "Discard unsaved changes?",
    "全部": "All",
    "全部包含": "Match all",
    "任一匹配": "Match any",
    "状态": "Status",
    "类别": "Category",
    "领域": "Domains",
    "标签": "Tags",
    "日记": "Journal",
    "清单": "Collections",
    "回顾": "Review",
    "便签": "Notes",
    "资料": "Sources",
    "新增日记": "New journal entry",
    "新增清单条目": "New collection item",
    "展开筛选": "Show filters",
    "展开筛选栏": "Expand filters",
    "收起筛选栏": "Collapse filters",
    "新增记录": "New entry",
    "新增": "New",
    "记录": "Entries",
    "未命名": "Untitled",
    "来源活动": "External activity",
    "取消收藏": "Unstar",
    "收藏": "Star",
    "暂无条目": "No items",
    "的进度": " progress",
    "改为升序": "Sort ascending",
    "改为降序": "Sort descending",
    "名称": "Name",
    "进度": "Progress",
    "添加时间": "Added",
    "升序": "ascending",
    "降序": "descending",
    "没有符合筛选的条目": "No matching items",
    "清单还是空的": "Your collection is empty",
    "整理": "Recorded",
    "体验": "Experienced",
    "文件": "File",
    "出发": "Departure",
    "返回": "Return",
    "复盘": "Reflection",
    "开始": "Started",
    "便签 · Atlas": "Notes · Atlas",
    "便签未能加载，请重新打开 Atlas。": "Notes could not load. Please reopen Atlas.",
    "回顾 · Atlas": "Review · Atlas",
    "链接": "Links",
    "本地文件": "Local file",
    "关联记录暂不可用。": "The linked entry is unavailable.",
    "关联记录已移除，当前条目仍然保留。": "The linked entry was removed. This entry is unchanged.",
    "用时未记录": "Time not recorded",
    "暂无关联活动，历史进度不会补成日记。": "No linked activities. Past progress does not create journal entries.",
    "清单条目已移除，活动日记不会随之删除。": "The collection item was removed. Its journal entries are preserved.",
    "清单 · Atlas": "Collections · Atlas",
    "选择一条资料": "Select a source",
    "暂无资料": "No sources",
    "选择一个条目": "Select an item",
    "修改状态": "Change status",
    "笔记": "Notes",
    "范围": "Scope",
    "完成日期": "Completed on",
    "📝 复盘": "📝 Reflection",
    "读取活动记录…": "Loading activities…",
    "活动记录": "Activity history",
    "活动": "Activity",
    "关联清单": "Linked collection",
    "查看关联清单": "Open linked collection",
    "用时按进度差估算": "Time estimated from progress",
    "用时由本人记录": "Time recorded manually",
    "类型": "Type",
    "作品": "Work",
    "目的地": "Destinations",
    "食材": "Ingredients",
    "结果": "Result",
    "关联资料": "Linked sources",
    "保存中…": "Saving…",
    "未保存": "Unsaved",
    "未修改": "No changes",
    "暂时无法读取数据，请刷新后重试。": "Could not load data. Refresh and try again.",
    "新增条目": "New item",
    "编辑": "Edit",
    "请填写有效的进度。": "Enter valid progress.",
    "记录已在别处修改。当前编辑仍保留，请复制需要保留的内容，再取消编辑并重新打开。": "This entry changed elsewhere. Your draft is preserved. Copy it before cancelling and reopening.",
    "记录已在别处修改，已刷新。请重试。": "This entry changed elsewhere and was refreshed. Please try again.",
    "这条记录": "this entry",
    "记录已在别处修改，请刷新后重试。": "This entry changed elsewhere. Refresh and try again.",
    "这是主机上的本地文件，请在主机上打开。": "This file is on the host computer. Open it there.",
    "日期范围": "Date range",
    "载入中…": "Loading…",
    " · 未填用时不计入柱高": " · Unrecorded time is excluded",
    "尚无已记录用时，未填用时不计入柱高": "No recorded time; entries without time are excluded",
    "本期暂无记录用时": "No time recorded in this period",
    "领域用时": "Time by domain",
    "领域记录": "Entries by domain",
    "本期没有记录": "No entries in this period",
    "一": "Mon",
    "二": "Tue",
    "三": "Wed",
    "四": "Thu",
    "五": "Fri",
    "六": "Sat",
    "日": "Sun",
    "（用时未记录）": " (time not recorded)",
    "，用时未记录": ", time not recorded",
    "该记录暂不可用，可能已被修改或移除。": "This entry is unavailable. It may have changed or been removed.",
    "这一天没有记录": "No entries on this day",
    "本期记录": "Entries in this period",
    "返回本周": "Back to week",
    "全部日期": "All dates",
    "未记录": "Not recorded",
    "0 分钟": "0 min",
    "已记录用时": "Recorded time",
    "活跃天数": "Active days",
    "本期完成": "Completed in this period",
    "本期整理资料": "Sources recorded",
    "本期没有明确记录的完成项目": "No completed items recorded in this period",
    "本期暂无记录过的进行中项目": "No active items recorded in this period",
    "本期没有整理的资料": "No sources recorded in this period",
    "已保存": "Saved",
    "复盘已在别处修改，当前草稿已保留。请先复制草稿，再重新载入对照。": "This reflection changed elsewhere. Your draft is preserved. Copy it before reloading to compare.",
    "校验中…": "Checking…",
    "校验并预览": "Validate & preview",
    "导入中…": "Importing…",
    "确认导入": "Import",
    "读取文件中…": "Reading file…",
    "已预览，修改内容后需重新校验": "Preview ready; validate again after editing",
    "待校验": "Ready to validate",
    "选择文件或粘贴 JSON": "Choose a file or paste JSON",
    "用示例替换当前导入内容？": "Replace the current import with an example?",
    "日记标题": "Journal title",
    "请替换为实际发生的事情。": "Replace this with what actually happened.",
    "待办事项名称": "Item title",
    "事项": "Task",
    "请替换为自己的待办事项。": "Replace this with your own task.",
    "文件不能超过 1 MB。": "The file must be 1 MB or smaller.",
    "请选择 .json 文件。": "Choose a .json file.",
    "将新增": "New",
    "已存在，跳过": "Exists; skip",
    "请修正": "Needs correction",
    "状态未知": "Unknown status",
    "完整字段": "All fields",
    "有条目需要修正，本次不会写入任何记录。": "Some items need correction. Nothing will be saved.",
    "这些 ID 已存在，没有需要新增的记录。": "These IDs already exist. There is nothing to add.",
    "暂时不能导入，请重新校验。": "Cannot import yet. Validate again.",
    "确认后一次性新增；已存在的 ID 会跳过，不覆盖原记录。": "Import adds all new items together. Existing IDs are skipped without overwriting.",
    "JSON 不能超过 1 MB。": "JSON must be 1 MB or smaller.",
    "请使用 atlas-import/v2 格式。": "Use the atlas-import/v2 format.",
    "对应": "matching",
    "items 需要包含 1–500 条记录。": "items must contain 1–500 entries.",
    "记录已在别处修改，输入内容已保留。请重新校验并预览后再导入。": "The records changed elsewhere. Your input is preserved. Validate and preview again before importing.",
    "请求失败（{x0}）": "Request failed ({x0})",
    "{x0}分钟": " {x0} min",
    "{x0}小时{x1}": "{x0}h{x1}",
    "{x0} 分钟": "{x0} min",
    "{x0} 秒": "{x0} sec",
    "暂无{x0}": "No {x0}",
    "{x0} 个已选": "{x0} selected",
    "全部{x0}": "All {x0}",
    "{x0} 条": "{x0} entries",
    "返回{x0}": "Back to {x0}",
    "筛选，已选 {x0} 项": "Filters, {x0} selected",
    "{x0} 个来源需要检查": "{x0} sources need attention",
    "查看：{x0}": "Open: {x0}",
    "点击按{x0}{x1}排列": "Sort {x0}, {x1}",
    "{x0}当前{x1}，{x2}": "{x0}, currently {x1}; {x2}",
    "{x0}（请在这台电脑上打开）": "{x0} (open on the host computer)",
    "暂时无法读取活动记录：{x0}": "Could not load activity history: {x0}",
    "删除「{x0}」？": "Delete “{x0}”?",
    "{x0} 至 {x1}": "{x0} to {x1}",
    "{x0} 起": "From {x0}",
    "至 {x0}": "Until {x0}",
    "最高 {x0}{x1}": "Peak {x0}{x1}",
    "{x0} 条 · {x1}": "{x0} entries · {x1}",
    "{x0} {x1} 条{x2}": "{x0}: {x1} entries{x2}",
    "，已记录 {x0}": ", {x0} recorded",
    "{x0}：{x1} 条记录{x2}{x3}": "{x0}: {x1} entries{x2}{x3}",
    "{x0}：共{x1}项，完成{x2}个项目，整理{x3}份资料": "{x0}: {x1} total, {x2} completed items, {x3} sources recorded",
    "共 {x0} 项 · 完成 {x1} 个项目 · 整理 {x2} 份资料": "{x0} total · {x1} completed · {x2} sources recorded",
    "资料 {x0}": "Source {x0}",
    "{x0} 的记录": "Entries for {x0}",
    "{x0} 个": "{x0}",
    "{x0} 天": "{x0}",
    "{x0} 份": "{x0}",
    "{x0} 条记录未填写用时": "{x0} entries have no recorded time",
    "整理 {x0}": "Recorded {x0}",
    "{x0} 个来源暂不可用，回顾仅显示当前可读取的记录。": "{x0} sources are unavailable. The review includes only readable records.",
    "批量导入{x0}": "Import {x0}",
    "无法读取文件：{x0}": "Could not read the file: {x0}",
    "新增 {x0} 条 · 已存在 {x1} 条 · 错误 {x2} 条": "{x0} new · {x1} existing · {x2} errors",
    "文件类型与当前页面不符，请在{x0}页面导入。": "The file does not match this page. Import it from the {x0} page.",
    "无法预览：{x0}": "Could not preview: {x0}",
    "已导入 {x0} 条，跳过 {x1} 条已存在记录。": "Imported {x0}; skipped {x1} existing entries.",
    "{x0} 输入内容已保留，请重新校验。": "{x0} Your input is preserved. Validate again."
});
  const $ = id => document.getElementById(id);
  window.AtlasI18n?.register({'学习':'Learning','聆听':'Listening','练习':'Practice','外部活动':'External activity','↗ 外部活动':'↗ External activity','完成日历':'Completion calendar','本期完成 {x0} 个项目':'{x0} completed this period','{x0}：完成{x1}个项目':'{x0}: {x1} completed items','每日完成项目数量日历，点击每日格子查看当天，点击空白返回本周':'Daily completed items. Select a day; select a gap to return to the week.'});
  const mobileQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 760px)') : null;
  const mobileViewport = () => !!mobileQuery?.matches;
  const lanClient = () => window.AtlasRuntime?.isLAN === true;
  const statuses = { wishlist: ['☆', t('待探索')], in_progress: ['◉', t('进行中')], completed: ['✓', t('已完成')], paused: ['Ⅱ', t('暂停')], dropped: ['○', t('已放下')] };
  const flagNames = { unknown: t('未确认'), yes: t('已完成'), no: t('未完成'), not_applicable: t('不适用') };
  const unitNames = { episode: t('集'), page: t('页'), chapter: t('章'), minute: t('分钟'), second: t('秒') };
  const collectionNameCollator = new Intl.Collator('en', { sensitivity: 'base', numeric: true, ignorePunctuation: true });
  const state = { tab: 'journal', mobileFiltersOpen: false, collectionView: 'list', collectionSidebarCollapsed: false, collectionSort: 'created_at', collectionSortDirection: 'desc', selection: null, editing: null, editId: null, baseline: '', baseItem: null, busy: false, loadSequence: 0, polling: false, taxonomy: { kinds: [], tags: [], domains: [] }, taxonomySignature: '' };
  const data = { collection: { items: [], revision: null }, journal: { items: [], revision: null } };
  const review = { period: 'week', anchor: today(), summary: null, revision: null, baseline: '', saving: false, loading: false, sequence: 0, selectedDay: null, weekSummary: null };
  const batch = { open: false, entity: null, preview: null, document: null, sequence: 0, reading: false, previewing: false, saving: false };
  let reviewChartFingerprint = '', reviewOutputFingerprint = '', reviewRollback = null;
  const reviewGeometry = new Map();
  const domainNames = { general: '日常', technology: '技术', reading: '阅读', research: '研究', music: '音乐', language: '语言', arts: '艺术' };
  const activityNames = { listen: t('聆听'), read: t('阅读'), practice: t('练习'), study: t('学习'), external: t('外部活动') };
  const scopeNames = {};
  const filters = { collection: { q: '', status: [], kind: [], domain: [], tags: [], favourite: false }, journal: { q: '', domain: [], tags: [], date_from: '', date_to: '' } };
  let sessionPromise;
  let searchTimer;
  const pickerOptionsSignatures = {};
  let detailSequence = 0;
  let linkedNavigationSequence = 0;
  let navigationMotion = 0;
  const tagInputs = new Map();
  function setupTagInputs() {
    if (!window.SharedTagInput) return;
    for (const [id, multiple, suggestions] of [
      ['item-tags', true, () => state.taxonomy.tags],
      ['collection-kind', false, () => state.taxonomy.kinds],
      ['item-domains', true, () => unique(state.taxonomy.domains.map(domainLabel))],
    ]) tagInputs.set(id, window.SharedTagInput.attach($(id), { multiple, suggestions, locale: window.AtlasI18n?.language || 'zh', placeholder: id === 'item-domains' ? t('添加领域') : multiple ? t('添加标签') : '' }));
  }
  function setTagValues(id, value) { if (id === 'item-domains' && Array.isArray(value)) value = value.map(domainLabel); const input = tagInputs.get(id); if (input) input.setValues(value); else $(id).value = Array.isArray(value) ? value.join(', ') : value; }
  function activeTagInputs() { return ['item-tags', 'item-domains', ...(state.tab === 'collection' ? ['collection-kind'] : [])].map(id => tagInputs.get(id)).filter(Boolean); }

  let journalReferences = null, journalReferenceHost = null;
  function referenceBusy() { return !!journalReferences?.busy(); }
  function journalReferencePanel() {
    if (!journalReferences && window.AtlasReferences) {
      journalReferenceHost = document.createElement('div'); journalReferenceHost.className = 'reference-host';
      journalReferences = window.AtlasReferences.create(journalReferenceHost, { type: 'journal', api, onOpen: async (_type, item) => {
        if (!canLeave()) return;
        await switchTab('notes');
        if (state.tab === 'notes') await noteController()?.open?.(item.id);
      }});
    }
    return journalReferences;
  }

  let notesBoard = null;
  function noteController() {
    if (!notesBoard && window.AtlasNotes && $('notes-panel')) {
      notesBoard = window.AtlasNotes.create($('notes-panel'), {
        api: async (path, options = {}) => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 10000);
          try { return await api(path, { ...options, signal: controller.signal }); }
          finally { clearTimeout(timer); }
        },
        onChange: () => taxonomy(),
        domainPill, domainLabel, canonicalDomain,
        openLink,
        openJournal: async item => {
          await notesBoard.flush();
          if (!notesBoard.dirty() && !notesBoard.busy()) await openLinkedRecord('journal', item.id);
        },
      });
      notesBoard.setTags(state.taxonomy.tags); notesBoard.setDomains?.(state.taxonomy.domains);
    }
    return notesBoard;
  }
  function animateNavigation() {
    const library = mobileViewport() && !['collection', 'review'].includes(state.tab) && !state.selection && !state.editing && !batch.open;
    window.SharedAppearance?.animate?.($(library ? 'item-list' : 'main'));
  }

  async function sessionToken() {
    if (!sessionPromise) sessionPromise = api('/api/session').catch(error => { sessionPromise = null; throw error; });
    return (await sessionPromise).token;
  }
  window.SharedAppearanceOptions = { csrfHeader: 'X-Atlas-Token', csrfToken: sessionToken };

  async function api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (options.method && !['GET', 'HEAD'].includes(options.method.toUpperCase())) {
      headers['X-Atlas-Token'] = await sessionToken();
    }
    const response = await fetch(path, { cache: 'no-store', ...options, headers: { ...headers, ...(options.headers || {}) } });
    let result;
    try { result = await response.json(); } catch (_) { result = {}; }
    if (!response.ok) { const error = new Error(errorText(result.error || result.message || t("请求失败（{x0}）", {x0: response.status}))); error.status = response.status; throw error; }
    return result;
  }
  function textElement(tag, text, className = '') { const element = document.createElement(tag); element.textContent = text == null ? '' : String(text); if (className) element.className = className; return element; }
  function message(text = '', error = false) {
    text = errorText(text);
    for (const id of ['editor-message', 'detail-message', 'collection-message']) { $(id).textContent = text; $(id).hidden = !text; $(id).classList.toggle('error', error); }
  }
  function splitList(value) { return [...new Set(String(value || '').split(/[,，\n]/).map(item => item.trim()).filter(Boolean))]; }
  function linksText(links) { return (Array.isArray(links) ? links : []).map(link => [link.label || '', link.uri || link.url || '', link.relation || ''].join(' | ').replace(/\s*\|\s*$/, '')).join('\n'); }
  function parseLinks(value) {
    return String(value || '').split('\n').filter(line => line.trim()).map(line => {
      const parts = line.split('|').map(part => part.trim());
      return parts.length === 1 ? { label: '', uri: parts[0], relation: 'resource' } : { label: parts[0], uri: parts[1], relation: parts.slice(2).join(' | ') || 'resource' };
    });
  }
  function today() {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: document.querySelector?.('meta[name="atlas-timezone"]')?.content || window.AtlasRuntime?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type).value).join('-');
  }
  function category(value) {
    const kind = String(value || '').toLowerCase();
    if (/film|movie|电影|剧集|英剧|美剧/.test(kind)) return ['🎬', 'film'];
    if (/theatre|theater|戏剧|话剧/.test(kind)) return ['🎭', 'theatre'];
    if (/performance|演出|杂技/.test(kind)) return ['🎪', 'performance'];
    if (/course|课程|学习/.test(kind)) return ['🎓', 'course'];
    if (/book|reading|书|阅读|文学/.test(kind)) return ['📚', 'book'];
    if (/music|album|音乐|歌曲|专辑/.test(kind)) return ['🎵', 'music'];
    if (/art|exhibition|展览|美术/.test(kind)) return ['🖼', 'art'];
    return ['✦', 'other'];
  }
  function canonicalDomain(value) { const name = String(value || '').trim(), lower = name.toLowerCase(); return state.taxonomy.domainAliases?.[name] || state.taxonomy.domainAliases?.[lower] || ({memory:'language','词汇学习':'language',tech:'technology',art:'arts'})[lower] || (Object.hasOwn(domainNames, lower) ? lower : Object.entries(domainNames).find(([, label]) => label === name)?.[0]) || name; }
  function recordDomains(item) { return [...new Set((Array.isArray(item?.domains) ? item.domains : item?.domain ? [item.domain] : []).map(canonicalDomain).filter(Boolean))]; }
  function domainLabel(value) { const name = canonicalDomain(value); return Object.hasOwn(domainNames, name) ? t(domainNames[name]) : name; }
  function domainTone(value) {
    const name = canonicalDomain(value || 'other').normalize('NFC');
    const fixed = { technology: 0, music: 1, reading: 2, language: 3, learning: 3, travel: 4, cooking: 5, general: 6, arts: 7, other: 8 };
    if (Object.prototype.hasOwnProperty.call(fixed, name)) return `domain-tone-${fixed[name]}`;
    let hash = 2166136261;
    for (const char of name) hash = Math.imul(hash ^ char.codePointAt(0), 16777619) >>> 0;
    return `domain-tone-${hash % 9}`;
  }
  function domainPill(value) { const icon = ({general:'✦',technology:'⌘',reading:'📚',research:'🔬',music:'🎵',language:'🗣',arts:'🖼'})[canonicalDomain(value)] || category(value)[0]; return textElement('span', `${icon} ${domainLabel(value) || t('其他')}`, `pill domain-pill ${domainTone(value)}`); }
  function tagLabel(value) { return activityNames[value] || scopeNames[value] || value; }
  function categoryPill(kind) { const [icon, colour] = category(kind); return textElement('span', `${icon} ${kind || t('其他')}`, `pill kind-${colour}`); }
  function statusPill(status) { const [icon, label] = statuses[status] || ['○', status || t('待探索')]; return textElement('span', `${icon} ${label}`, `pill status-${status || 'wishlist'}`); }
  function dateLabel(value) { return value ? String(value).slice(0, 10) : ''; }
  function collectionDateLabel(value) {
    const timestamp = Date.parse(value || '');
    if (!Number.isFinite(timestamp)) return '—';
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: document.querySelector?.('meta[name="atlas-timezone"]')?.content || window.AtlasRuntime?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(timestamp));
    return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type).value).join('-');
  }
  function durationLabel(item) {
    let seconds = item.duration_seconds ?? (item.duration_ms != null ? item.duration_ms / 1000 : item.durationMinutes != null ? item.durationMinutes * 60 : null);
    if (seconds == null && item.details && typeof item.details === 'object') seconds = item.details.duration_seconds ?? (item.details.duration_ms != null ? item.details.duration_ms / 1000 : null);
    if (seconds == null || !Number.isFinite(Number(seconds))) return '';
    const minutes = Math.round(Number(seconds) / 60);
    if (minutes >= 60) { const hours = Math.floor(minutes / 60); const remainder = minutes % 60; return t("{x0}小时{x1}", {x0: hours, x1: remainder ? t("{x0}分钟", {x0: remainder}) : ''}); }
    return minutes > 0 ? t("{x0} 分钟", {x0: minutes}) : t("{x0} 秒", {x0: Math.max(0, Math.round(Number(seconds)))});
  }
  function progressLabel(item) {
    const progress = item.progress || {};
    if (progress.current == null && progress.total == null) return '';
    if (progress.unit === 'second') return `${clockProgress(progress.current)}${progress.total != null ? ` / ${clockProgress(progress.total)}` : ''}`;
    const label = progress.unit === 'custom' ? progress.label || '' : unitNames[progress.unit] || progress.label || progress.unit || '';
    return `${progress.current ?? t('未知')}${progress.total != null ? ` / ${progress.total}` : ''}${label ? ` ${label}` : ''}`;
  }
  function clockProgress(value) {
    if (value == null || !Number.isFinite(Number(value)) || Number(value) < 0) return t('未知');
    const seconds = Math.floor(Number(value));
    return [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60].map(part => String(part).padStart(2, '0')).join(':');
  }
  function activityProgress(item) {
    const activity = item.activity;
    if (!activity || typeof activity !== 'object' || activity.mode !== 'progress') return '';
    const position = progress => {
      if (progress?.unit === 'second') return clockProgress(progress.current);
      if (progress?.current == null) return t('未知');
      const label = unitNames[progress.unit] || progress.label || '';
      return `${progress.current}${label && isEnglish() ? ' ' : ''}${label}`;
    };
    return `${position(activity.before?.progress)} → ${position(activity.after?.progress)}`;
  }
  function selected() {
    if (['review', 'notes'].includes(state.tab)) return null;
    return data[state.tab].items.find(item => item.id === state.selection);
  }
  function formValues() {
    const common = { domains: [...new Set(splitList($('item-domains').value).map(canonicalDomain))], tags: splitList($('item-tags').value), links: parseLinks($('item-links').value), sourceRefs: state.baseItem?.sourceRefs || [] };
    if (state.tab === 'journal') return { date: $('journal-date').value, title: $('journal-title').value, text: $('journal-text').value, durationMinutes: $('journal-duration').value === '' ? null : Number($('journal-duration').value), ...common };
    const current = $('progress-current').value;
    const total = $('progress-total').value;
    return { title: $('collection-title').value.trim(), kind: $('collection-kind').value.trim(), status: $('collection-status').value, progress: { current: current === '' ? null : Number(current), total: total === '' ? null : Number(total), unit: $('progress-unit').value, label: $('progress-label').value.trim() || null }, scope: $('collection-scope').value, completed_at: $('collection-completed').value || null, reviewed: $('collection-reviewed').value, favourite: $('collection-favourite').checked, notes: $('collection-notes').value, ...common };
  }
  function reviewDirty() { return state.tab === 'review' && $('review-text').value !== review.baseline; }
  function dirty() { return !!notesBoard?.dirty() || batch.open && !!$('import-json').value.trim() || reviewDirty() || !!state.editing && (activeTagInputs().some(input => input.hasDraft()) || JSON.stringify(formValues()) !== state.baseline); }
  function canLeave() { return !notesBoard?.busy() && !referenceBusy() && !state.busy && !review.saving && !batch.saving && (!dirty() || window.confirm(t('有未保存的修改，放弃这些修改？'))); }
  function setOptions(element, values, selectedValue = '', includeAll = false, labels = null) {
    const fragment = document.createDocumentFragment();
    if (includeAll) { const option = textElement('option', t('全部')); option.value = ''; fragment.append(option); }
    for (const value of values) { const option = textElement('option', labels ? labels[value] : value); option.value = value; fragment.append(option); }
    element.replaceChildren(fragment); element.value = selectedValue;
  }
  function fillDatalist(element, values) { const fragment = document.createDocumentFragment(); for (const value of values) { const option = document.createElement('option'); option.value = value; fragment.append(option); } element.replaceChildren(fragment); }
  function unique(values) { return [...new Set(values.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b))); }
  function filterValues(value) { return [...new Set((Array.isArray(value) ? value : [value]).filter(item => typeof item === 'string' && item))]; }
  function matchesAny(value, chosen) { const values = filterValues(chosen); return !values.length || (Array.isArray(value) ? value.some(item => values.includes(item)) : values.includes(value)); }
  function matchesDomains(item, chosen) { return matchesAny(recordDomains(item), filterValues(chosen).map(canonicalDomain)); }
  function matchesTags(item, tags) { return filterValues(tags).every(tag => (item.tags || []).includes(tag)); }
  function searchMatches(text, query) { return window.SharedSearch ? window.SharedSearch.matches(text, query) : String(text).toLowerCase().includes(String(query).toLowerCase()); }
  function pickerFilter(field) { return ['status', 'kind'].includes(field) ? filters.collection : filters[state.tab]; }
  function renderFilterPicker(field, values, label, renderValue = value => textElement('span', value)) {
    const chosen = filterValues(pickerFilter(field)[field]);
    const available = [...new Set([...values, ...chosen])];
    const all = field === 'tags', prefix = all ? 'tag' : field;
    const signature = JSON.stringify([state.tab, available]);
    if (signature !== pickerOptionsSignatures[field]) {
      const options = document.createDocumentFragment();
      options.append(textElement('legend', all ? t('全部包含') : t('任一匹配')));
      for (const value of available) {
        const option = document.createElement('label'); option.className = 'tag-filter-option';
        const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.value = value; checkbox.name = `filter-${field}`;
        option.append(checkbox, renderValue(value)); options.append(option);
      }
      if (!available.length) options.append(textElement('p', t("暂无{x0}", {x0: label}), 'tag-filter-empty'));
      $(`${prefix}-filter-options`).replaceChildren(options); pickerOptionsSignatures[field] = signature;
    }
    for (const checkbox of $(`${prefix}-filter-options`).querySelectorAll('input')) checkbox.checked = chosen.includes(checkbox.value);
    $(`${prefix}-filter-summary-text`).textContent = chosen.length ? t("{x0} 个已选", {x0: chosen.length}) : t('全部');
    const labels = chosen.map(value => field === 'status' ? statuses[value]?.[1] || value : field === 'domain' ? domainLabel(value) : field === 'tags' ? tagLabel(value) : value);
    $(`${prefix}-filter-summary`).title = chosen.length ? `${all ? t('全部包含') : t('任一匹配')}${isEnglish() ? ': ' : '：'}${labels.join(isEnglish() ? ', ' : '、')}` : t("全部{x0}", {x0: label});
    $(`clear-${field}`).disabled = chosen.length === 0;
  }
  function renderFilterPickers() {
    renderFilterPicker('status', Object.keys(statuses), t('状态'), statusPill);
    renderFilterPicker('kind', unique([...state.taxonomy.kinds, ...data.collection.items.map(item => item.kind)]), t('类别'), categoryPill);
    const domainItems = data[state.tab]?.items || [];
    const domains = unique([...state.taxonomy.domains.map(canonicalDomain), ...domainItems.flatMap(recordDomains)]);
    renderFilterPicker('domain', domains, t('领域'), domainPill);
    renderFilterPicker('tags', unique([...state.taxonomy.tags, ...data.collection.items.flatMap(item => item.tags || []), ...data.journal.items.flatMap(item => item.tags || [])]), t('标签'), value => textElement('span', tagLabel(value)));
  }
  function applyPickerFilter() { renderFilterPickers(); load(); }
  function syncMobileNavigation() {
    const names = { journal: t('日记'), collection: t('清单'), review: t('回顾'), notes: t('便签') };
    const detail = !['review', 'notes'].includes(state.tab) && !!(state.editing || batch.open || selected());
    const shell = $('app-shell');
    shell.dataset.tab = state.tab;
    shell.classList.toggle('mobile-detail', detail);
    shell.classList.toggle('mobile-filters-open', state.mobileFiltersOpen);
    shell.classList.toggle('lan-mode', lanClient());
    $('mobile-page-title').textContent = names[state.tab];
    $('mobile-count').textContent = ['review', 'notes'].includes(state.tab) || detail ? '' : entryCount(visibleItems().length);
    $('mobile-back').hidden = !detail;
    $('mobile-back-label').textContent = t("返回{x0}", {x0: names[state.tab]});
    $('mobile-back').disabled = state.busy || batch.saving;
    $('mobile-browse-actions').hidden = detail || ['review', 'notes'].includes(state.tab);
    $('mobile-new').hidden = !['journal', 'collection'].includes(state.tab);
    $('mobile-new').disabled = state.busy;
    $('mobile-new').setAttribute('aria-label', state.tab === 'journal' ? t('新增日记') : t('新增清单条目'));
    const count = Object.entries(filters[state.tab] || {}).filter(([key]) => key !== 'q').reduce((total, [,value]) => total + (Array.isArray(value) ? value.length : value ? 1 : 0), 0);
    $('mobile-filter').setAttribute('aria-expanded', String(state.mobileFiltersOpen));
    $('mobile-filter').setAttribute('aria-label', count ? t("筛选，已选 {x0} 项", {x0: count}) : t('展开筛选'));
    $('mobile-filter-count').textContent = count ? String(count) : '';
    $('mobile-filter-count').hidden = !count;
  }
  function mobileScrollTop() { if (mobileViewport()) window.scrollTo?.({ top: 0, behavior: 'auto' }); }
  async function returnToMobileList() {
    if (!canLeave()) return;
    const motion = ++navigationMotion;
    resetImport(); state.editing = null; state.editId = null; state.selection = null; ++state.loadSequence;
    state.mobileFiltersOpen = false;
    message(); renderList(); renderDetail(); mobileScrollTop(); await load();
    if (motion === navigationMotion) animateNavigation();
  }
  function syncFilters() {
    for (const name of ['journal', 'collection', 'review', 'notes']) { $(`tab-${name}`).classList.toggle('active', state.tab === name); $(`tab-${name}`).setAttribute('aria-pressed', String(state.tab === name)); }
    const collectionSidebarCollapsed = state.tab === 'collection' && state.collectionSidebarCollapsed && !mobileViewport();
    $('app-shell').classList.toggle('review-mode', state.tab === 'review'); $('app-shell').classList.toggle('notes-mode', state.tab === 'notes'); $('notes-panel').hidden = state.tab !== 'notes'; $('sidebar').hidden = ['review', 'notes'].includes(state.tab) || collectionSidebarCollapsed; $('review-panel').hidden = state.tab !== 'review';
    $('app-shell').classList.toggle('collection-sidebar-collapsed', collectionSidebarCollapsed);
    const sidebarToggle = $('collection-sidebar-toggle'), sidebarLabel = state.collectionSidebarCollapsed ? t('展开筛选栏') : t('收起筛选栏');
    $('collection-sidebar-reopen').hidden = !collectionSidebarCollapsed;
    sidebarToggle.hidden = state.tab !== 'collection'; sidebarToggle.setAttribute('aria-expanded', String(!state.collectionSidebarCollapsed)); sidebarToggle.title = sidebarLabel; sidebarToggle.setAttribute('aria-label', sidebarLabel);
    $('app-shell').classList.toggle('collection-mode', state.tab === 'collection');
    $('item-list').hidden = state.tab === 'collection';
    $('collection-browser').hidden = state.tab !== 'collection' || state.editing || batch.open || !!selected();
    $('collection-return').hidden = state.tab !== 'collection' || batch.open || !state.selection;
    $('import-panel').hidden = !batch.open;
    $('batch-import').hidden = !['collection', 'journal'].includes(state.tab);
    syncMobileNavigation();
    if (['review', 'notes'].includes(state.tab)) { for (const id of ['empty-state', 'detail-panel', 'editor-panel', 'import-panel']) $(id).hidden = true; return; }
    const filter = filters[state.tab];
    $('search').value = filter.q;
    $('collection-filters').hidden = state.tab !== 'collection';
    $('domain-filter-wrap').hidden = false;
    $('favourite-filter-wrap').hidden = state.tab !== 'collection';
    $('journal-date-wrap').hidden = state.tab !== 'journal';
    $('journal-date-from').value = filters.journal.date_from; $('journal-date-to').value = filters.journal.date_to; updateJournalDates();
    $('new-item').hidden = !['journal','collection'].includes(state.tab);
    $('empty-new').hidden = !['journal','collection'].includes(state.tab);
    $('new-item').textContent = state.tab === 'journal' ? t('新增记录') : t('新增');
    renderFilterPickers();
    $('favourite-filter').checked = filters.collection.favourite;
  }
  function collectionSortValue(item, field) {
    if (field === 'title') {
      const title = String(item.title || '').trim();
      if (!title) return null;
      const cached = data.collection.titleSortKeys?.[item.id];
      return cached?.title === item.title && typeof cached.key === 'string' ? cached.key : title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
    }
    if (field === 'kind') return String(item.kind || '').trim() || null;
    if (field === 'status') { const index = Object.keys(statuses).indexOf(item.status); return index < 0 ? null : index; }
    if (field === 'progress') {
      const { current, total } = item.progress || {};
      return Number.isFinite(current) && current >= 0 && Number.isFinite(total) && total > 0 ? current / total : null;
    }
    const timestamp = Date.parse(item[field] || '');
    return Number.isFinite(timestamp) ? timestamp : null;
  }
  function compareCollectionValues(a, b, direction, field = '') {
    if (a == null || b == null) return a == null ? b == null ? 0 : 1 : -1;
    const difference = typeof a === 'string' ? field === 'title' ? collectionNameCollator.compare(a, b) : a.localeCompare(b, 'zh-CN') : a - b;
    return direction === 'asc' ? difference : -difference;
  }
  function compareCollectionItems(a, b) {
    return compareCollectionValues(collectionSortValue(a, state.collectionSort), collectionSortValue(b, state.collectionSort), state.collectionSortDirection, state.collectionSort)
      || Number(!!b.favourite) - Number(!!a.favourite)
      || compareCollectionValues(collectionSortValue(a, 'created_at'), collectionSortValue(b, 'created_at'), 'desc')
      || String(a.id || '').localeCompare(String(b.id || ''));
  }
  function visibleItems() {
    if (['review', 'notes'].includes(state.tab)) return [];
    if (state.tab === 'collection') return data.collection.items.filter(item => matchesAny(item.status, filters.collection.status) && matchesDomains(item, filters.collection.domain) && matchesAny(item.kind, filters.collection.kind) && (!filters.collection.favourite || item.favourite) && matchesTags(item, filters.collection.tags)).sort(compareCollectionItems);
    if (state.tab === 'journal') return data.journal.items.filter(item => matchesDomains(item, filters.journal.domain) && matchesTags(item, filters.journal.tags)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
    return [];
  }
  function renderList() {
    syncMobileNavigation();
    if (['review', 'notes'].includes(state.tab)) return;
    if (state.tab === 'collection') {
      $('item-list').replaceChildren(); $('item-count').textContent = entryCount(visibleItems().length);
      $('list-message').textContent = ''; $('list-message').removeAttribute('title');
      renderCollectionBrowser(); return;
    }
    const items = visibleItems(); const fragment = document.createDocumentFragment();
    for (const item of items) {
      const key = item.id;
      const row = document.createElement('div'); row.className = `item-row${key === state.selection ? ' active' : ''}${state.tab === 'collection' ? ' with-star' : ''}`;
      const button = document.createElement('button'); button.type = 'button'; button.className = 'item-button';
      if (key === state.selection) button.setAttribute('aria-current', 'page');
      const title = item.title || (state.tab === 'journal' ? String(item.text || '').split('\n')[0].slice(0, 45) || activityNames[item.activity] || item.activity || t('记录') : t('未命名'));
      button.append(textElement('span', title, 'item-title'));
      const meta = document.createElement('span'); meta.className = 'item-meta';
      if (state.tab === 'collection') { for (const domain of recordDomains(item)) meta.append(domainPill(domain)); meta.append(statusPill(item.status)); if (item.kind) meta.append(categoryPill(item.kind)); }
      else { meta.append(textElement('span', dateLabel(item.date))); for (const domain of recordDomains(item)) meta.append(domainPill(domain)); if (item.readonly) meta.append(textElement('span', t('来源活动'), 'pill')); }
      button.append(meta);
      const excerpt = state.tab === 'collection' ? progressLabel(item) || item.notes : state.tab === 'journal' ? [durationLabel(item), item.text].filter(Boolean).join(' · ') : item.summary;
      if (excerpt) button.append(textElement('span', excerpt, 'item-excerpt'));
      button.addEventListener('click', () => selectItem(key)); row.append(button);
      if (state.tab === 'collection') {
        const star = textElement('button', item.favourite ? '★' : '☆', 'star-button'); star.type = 'button'; star.disabled = state.busy;
        star.setAttribute('aria-label', `${item.favourite ? t('取消收藏') : t('收藏')}${isEnglish() ? ': ' : '：'}${item.title}`); star.setAttribute('aria-pressed', String(!!item.favourite));
        star.addEventListener('click', () => quickChange(item, { favourite: !item.favourite })); row.append(star);
      }
      fragment.append(row);
    }
    $('item-list').replaceChildren(fragment); $('item-count').textContent = entryCount(items.length);
    $('list-message').textContent = items.length ? '' : t('暂无条目');
    $('list-message').removeAttribute('title');
  }
  function collectionFavourite(item) {
    const button = textElement('button', item.favourite ? '★' : '☆', 'star-button collection-star'); button.type = 'button';
    button.disabled = state.busy; button.setAttribute('aria-label', `${item.favourite ? t('取消收藏') : t('收藏')}${isEnglish() ? ': ' : '：'}${item.title}`); button.setAttribute('aria-pressed', String(!!item.favourite));
    button.addEventListener('click', () => quickChange(item, { favourite: !item.favourite })); return button;
  }
  function collectionTags(item, includeDomains = false) {
    const tags = document.createElement('span'); tags.className = 'collection-tags';
    if (includeDomains) for (const domain of recordDomains(item)) tags.append(domainPill(domain));
    for (const tag of (item.tags || []).slice(0, 3)) tags.append(textElement('span', tagLabel(tag), 'collection-tag'));
    if ((item.tags || []).length > 3) { const more = textElement('span', `+${item.tags.length - 3}`, 'collection-tag'); more.title = item.tags.slice(3).join(isEnglish() ? ', ' : '、'); tags.append(more); }
    return tags;
  }
  function collectionProgress(item) {
    const block = document.createElement('span'); block.className = 'collection-card-progress';
    const label = progressLabel(item); if (label) block.append(textElement('span', label, 'collection-progress-label'));
    const progress = item.progress || {};
    if (progress.current != null && Number.isFinite(progress.current) && progress.total > 0 && Number.isFinite(progress.total)) {
      const track = document.createElement('span'); track.className = 'progress-track'; const fill = document.createElement('span'); fill.className = 'progress-fill';
      fill.style.width = `${Math.min(100, Math.max(0, progress.current / progress.total * 100))}%`;
      track.setAttribute('role', 'progressbar'); track.setAttribute('aria-label', item.title + t('的进度')); track.setAttribute('aria-valuemin', '0'); track.setAttribute('aria-valuemax', String(progress.total)); track.setAttribute('aria-valuenow', String(progress.current)); track.setAttribute('aria-valuetext', label);
      track.append(fill); block.append(track);
    }
    return block;
  }
  function collectionEntry(item, layout) {
    const row = document.createElement('article'); row.className = `collection-entry collection-${layout}-entry collection-status-${item.status}`; row.dataset.id = item.id; row.setAttribute('role', 'listitem');
    const button = document.createElement('button'); button.type = 'button'; button.className = 'collection-open'; button.setAttribute('aria-label', t("查看：{x0}", {x0: item.title}));
    const heading = textElement('span', '', 'collection-entry-heading'); heading.append(textElement('span', item.title, 'collection-entry-title'), collectionTags(item, true));
    if (layout === 'list') {
      const kind = document.createElement('span'); kind.className = 'collection-list-kind'; if (item.kind) kind.append(categoryPill(item.kind));
      const status = document.createElement('span'); status.className = 'collection-list-status'; status.append(statusPill(item.status));
      button.append(heading, kind, status, collectionProgress(item), textElement('span', collectionDateLabel(item.created_at), 'collection-list-date'));
    } else {
      const meta = document.createElement('span'); meta.className = 'collection-entry-meta'; meta.append(statusPill(item.status)); if (item.kind) meta.append(categoryPill(item.kind));
      button.append(textElement('span', item.title, 'collection-entry-title'), meta, collectionProgress(item), collectionTags(item, true));
      if (item.notes) button.append(textElement('span', item.notes, 'collection-entry-note'));
    }
    button.addEventListener('click', () => selectItem(item.id)); row.append(button, collectionFavourite(item)); return row;
  }
  function renderCollectionBrowser() {
    if (state.tab !== 'collection') return;
    const items = visibleItems(), fragment = document.createDocumentFragment();
    $('collection-sort-controls').hidden = state.collectionView === 'list';
    $('collection-list-scroll').classList.toggle('is-list', state.collectionView === 'list');
    $('collection-sort').value = state.collectionSort;
    const directionButton = $('collection-sort-direction'), directionLabel = state.collectionSortDirection === 'desc' ? t('改为升序') : t('改为降序');
    directionButton.dataset.direction = state.collectionSortDirection; directionButton.title = directionLabel; directionButton.setAttribute('aria-label', directionLabel);
    for (const [field, label] of Object.entries({ title: t('名称'), kind: t('类别'), status: t('状态'), progress: t('进度'), created_at: t('添加时间') })) {
      const button = $(`collection-column-${field}`), active = state.collectionSort === field;
      const nextDirection = active ? state.collectionSortDirection === 'desc' ? 'asc' : 'desc' : ['progress', 'created_at'].includes(field) ? 'desc' : 'asc';
      const action = t("点击按{x0}{x1}排列", {x0: label, x1: nextDirection === 'asc' ? t('升序') : t('降序')});
      button.setAttribute('aria-pressed', String(active)); button.dataset.direction = active ? state.collectionSortDirection : ''; button.disabled = state.busy;
      button.title = active ? t("{x0}当前{x1}，{x2}", {x0: label, x1: state.collectionSortDirection === 'asc' ? t('升序') : t('降序'), x2: action}) : action;
      button.setAttribute('aria-label', button.title);
    }
    for (const view of ['list', 'board', 'grid']) { $(`collection-view-${view}`).setAttribute('aria-pressed', String(state.collectionView === view)); $(`collection-view-${view}`).disabled = state.busy; }
    $('collection-count').textContent = entryCount(items.length);
    $('collection-items').className = `collection-items collection-view-${state.collectionView}`;
    $('collection-items').setAttribute('role', state.collectionView === 'board' ? 'region' : 'list');
    $('collection-list-head').hidden = state.collectionView !== 'list' || !items.length;
    $('collection-empty').hidden = !!items.length;
    $('collection-empty-label').textContent = Object.values(filters.collection).some(value => Array.isArray(value) ? value.length : value) ? t('没有符合筛选的条目') : t('清单还是空的');
    if (state.collectionView === 'board') {
      for (const [status, [icon, label]] of Object.entries(statuses)) {
        const entries = items.filter(item => item.status === status), column = document.createElement('section'); column.className = `collection-column collection-status-${status}`; column.dataset.status = status;
        const header = document.createElement('header'); header.className = 'collection-column-header'; header.append(textElement('h3', `${icon} ${label}`), textElement('span', String(entries.length), 'collection-column-count')); column.append(header);
        const cards = document.createElement('div'); cards.className = 'collection-column-items'; cards.setAttribute('role', 'list'); cards.setAttribute('aria-label', label);
        for (const item of entries) cards.append(collectionEntry(item, 'card'));
        if (!entries.length) cards.append(textElement('p', t('暂无条目'), 'collection-column-empty'));
        column.append(cards); fragment.append(column);
      }
    } else for (const item of items) fragment.append(collectionEntry(item, state.collectionView === 'list' ? 'list' : 'card'));
    $('collection-items').replaceChildren(fragment);
  }
  function returnToCollection({ guard = true, animate = true } = {}) {
    if (state.tab !== 'collection' || guard && !canLeave()) return;
    ++navigationMotion;
    resetImport(); state.editing = null; state.editId = null; state.selection = null; ++state.loadSequence;
    message(); renderList(); renderDetail(); $('main').scrollTop = 0; mobileScrollTop();
    if (animate) animateNavigation();
  }
  function setCollectionView(view) {
    if (!['list', 'board', 'grid'].includes(view) || state.tab !== 'collection' || !canLeave()) return;
    const changed = state.collectionView !== view || state.selection != null || state.editing || batch.open;
    state.collectionView = view; returnToCollection({ guard: false, animate: !!changed });
  }
  async function taxonomy() {
    try { const result = await api('/api/taxonomy'); state.taxonomy = { kinds: result.kinds || [], tags: result.tags || [], domains: unique((result.domains || []).map(canonicalDomain)), domainAliases: result.domainAliases || {}, tagAliases: result.tagAliases || {} }; fillDatalist($('kind-suggestions'), state.taxonomy.kinds); fillDatalist($('domain-suggestions'), state.taxonomy.domains.map(domainLabel)); fillDatalist($('tag-suggestions'), state.taxonomy.tags); for (const input of tagInputs.values()) input.refreshSuggestions(); notesBoard?.setTags(state.taxonomy.tags); notesBoard?.setDomains?.(state.taxonomy.domains); } catch (_) { /* Existing entries remain available. */ }
  }
  async function load({ initial = false } = {}) {
    if (state.tab === 'notes') { await noteController()?.refresh(); return; }
    if (state.tab === 'review') { await loadReview(); return; }
    if (state.editing || state.busy || batch.open) return;
    const tab = state.tab; const sequence = ++state.loadSequence; const filter = filters[tab];
    try {
      const query = new URLSearchParams();
      for (const key of ['q', 'date_from', 'date_to']) if (filter[key]) query.set(key, filter[key]);
      for (const key of ['status', 'kind', 'domain']) for (const value of filterValues(filter[key])) query.append(key, value);
      for (const tag of filterValues(filter.tags)) query.append('tag', tag);
      const result = await api(`/api/${tab}?${query}`);
      if (sequence !== state.loadSequence || state.tab !== tab || state.editing || state.busy || batch.open) return;
      data[tab] = { items: result.items || [], revision: result.revision, ...(tab === 'collection' ? { titleSortKeys: result.titleSortKeys || {} } : {}) };
      syncFilters(); renderList();
      if (state.selection && !selected()) state.selection = null;
      if (initial && !mobileViewport() && tab !== 'collection' && !state.selection && visibleItems().length) state.selection = visibleItems()[0].id;
      renderDetail();
    } catch (error) { if (sequence === state.loadSequence) $('list-message').textContent = errorText(error.message); }
  }
  async function switchTab(tab, { guard = true } = {}) {
    if (!['journal', 'collection', 'review', 'notes'].includes(tab) || tab === state.tab) return;
    if (state.tab === 'notes' && notesBoard) {
      try { await notesBoard.flush(); } catch (_) { return; }
      if (notesBoard.dirty() || notesBoard.busy()) return;
    }
    if (guard && !canLeave()) return;
    const motion = ++navigationMotion;
    if (state.tab === 'notes') notesBoard?.hide();
    resetImport(); $('import-result').hidden = true;
    if (state.tab === 'review') $('review-text').value = review.baseline;
    ++review.sequence;
    journalReferences?.hide();
    state.editing = null; state.editId = null; state.tab = tab; state.selection = null; state.mobileFiltersOpen = false; ++state.loadSequence;
    for (const prefix of ['status', 'kind', 'domain', 'tag']) $(`${prefix}-picker`).open = false;
    $('editor-panel').hidden = true; message(); syncFilters(); mobileScrollTop();
    if (tab === 'notes') {
      document.title = t('便签 · Atlas'); $('main').scrollTop = 0;
      const controller = noteController();
      if (controller) await controller.show();
      else $('notes-panel').textContent = t('便签未能加载，请重新打开 Atlas。');
      if (motion === navigationMotion) animateNavigation();
      return;
    }
    if (tab === 'review') { document.title = t('回顾 · Atlas'); $('main').scrollTop = 0; await loadReview(); if (motion === navigationMotion) animateNavigation(); return; }
    renderList(); renderDetail(); await load({ initial: true });
    if (motion === navigationMotion) animateNavigation();
  }
  function selectItem(id) {
    if (state.selection === id && !state.editing && !batch.open) return;
    if (!canLeave()) return;
    ++navigationMotion;
    resetImport();
    state.editing = null; state.editId = null; state.selection = id; state.mobileFiltersOpen = false; message(); renderList(); renderDetail(); mobileScrollTop();
    animateNavigation();
  }
  function section(title, value, { prose = false } = {}) {
    if (value === undefined || value === null || value === '') return null;
    const block = document.createElement('section'); block.className = 'detail-section'; if (title) block.append(textElement('h3', title));
    block.append(textElement('div', typeof value === 'object' ? JSON.stringify(value, null, 2) : value, prose ? 'prose' : ''));
    return block;
  }
  function appendSection(parent, title, value, options) { const block = section(title, value, options); if (block) parent.append(block); }
  function appendLinks(parent, links) {
    if (!Array.isArray(links) || !links.length) return;
    const block = document.createElement('section'); block.className = 'detail-section'; block.append(textElement('h3', t('链接')));
    for (const link of links) {
      const uri = typeof link === 'string' ? link : link.uri || link.url;
      if (!uri) continue;
      const line = document.createElement('div'), label = typeof link === 'string' ? uri : link.label || uri;
      if (lanClient()) {
        if (/^https?:\/\//i.test(uri)) {
          const anchor = textElement('a', label, 'link-button'); anchor.href = uri; anchor.target = '_blank'; anchor.rel = 'noopener noreferrer'; line.append(anchor);
        } else line.append(textElement('span', t("{x0}（请在这台电脑上打开）", {x0: label === uri ? t('本地文件') : label}), 'local-link-note'));
      } else {
        const button = textElement('button', label, 'link-button'); button.type = 'button'; button.addEventListener('click', () => openLink(uri)); line.append(button);
      }
      block.append(line);
    }
    parent.append(block);
  }
  function appendTags(parent, tags) { if (Array.isArray(tags)) for (const tag of tags) parent.append(textElement('span', tagLabel(tag), 'pill')); }
  async function openLinkedRecord(tab, identifier) {
    if (state.busy || review.saving || batch.saving) return;
    const sequence = ++linkedNavigationSequence, detailVersion = detailSequence, fromTab = state.tab, fromSelection = state.selection;
    const current = () => sequence === linkedNavigationSequence && detailVersion === detailSequence && state.tab === fromTab && state.selection === fromSelection;
    try {
      const result = await api(`/api/${tab}/${encodeURIComponent(identifier)}`);
      if (!current()) return;
      if (!result.item) throw new Error(t('关联记录暂不可用。'));
      await openReviewRecord(tab, result.item);
    } catch (error) { if (current()) message(error.status === 404 ? t('关联记录已移除，当前条目仍然保留。') : error.message, true); }
  }
  async function loadCollectionActivities(item, target, sequence) {
    const current = () => sequence === detailSequence && state.tab === 'collection' && state.selection === item.id && !state.editing && !batch.open && $('detail-body').contains(target);
    try {
      const result = await api(`/api/collection/${encodeURIComponent(item.id)}/activities`);
      if (!current()) return;
      const fragment = document.createDocumentFragment();
      for (const entry of result.items || []) {
        const row = document.createElement('div'); row.className = 'review-record';
        const button = textElement('button', entry.title || String(entry.text || '').split('\n')[0] || t('日记'), 'review-record-title'); button.type = 'button';
        button.addEventListener('click', () => openLinkedRecord('journal', entry.id));
        row.append(button, textElement('span', [dateLabel(entry.date), durationLabel(entry) || t('用时未记录'), activityProgress(entry)].filter(Boolean).join(' · '), 'review-record-meta'));
        fragment.append(row);
      }
      if (!(result.items || []).length) fragment.append(textElement('p', t('暂无关联活动，历史进度不会补成日记。'), 'review-empty'));
      target.replaceChildren(fragment);
    } catch (error) { if (current()) target.replaceChildren(textElement('p', error.status === 404 ? t('清单条目已移除，活动日记不会随之删除。') : t("暂时无法读取活动记录：{x0}", {x0: error.message}), 'review-empty')); }
  }
  function renderDetail() {
    syncMobileNavigation();
    const detailVersion = ++detailSequence;
    if (state.tab !== 'journal' || state.editing || batch.open || !selected()) journalReferences?.hide();
    const collectionOverview = state.tab === 'collection' && !state.editing && !batch.open && !selected();
    $('collection-browser').hidden = !collectionOverview;
    $('collection-return').hidden = state.tab !== 'collection' || batch.open || !state.selection;
    $('import-panel').hidden = !batch.open;
    if (batch.open) { for (const id of ['empty-state', 'detail-panel', 'editor-panel']) $(id).hidden = true; return; }
    if (['review', 'notes'].includes(state.tab)) { for (const id of ['empty-state', 'detail-panel', 'editor-panel']) $(id).hidden = true; return; }
    if (['review', 'notes'].includes(state.tab)) return;
    if (state.editing) { $('empty-state').hidden = true; $('detail-panel').hidden = true; $('editor-panel').hidden = false; return; }
    $('editor-panel').hidden = true; const item = selected();
    if (collectionOverview) { $('empty-state').hidden = true; $('detail-panel').hidden = true; renderCollectionBrowser(); document.title = t('清单 · Atlas'); return; }
    $('empty-state').hidden = !!item; $('detail-panel').hidden = !item;
    if (!item) { $('empty-label').textContent = t('选择一个条目'); return; }
    $('detail-title').textContent = item.title || (state.tab === 'journal' ? activityNames[item.activity] || item.activity || t('记录') : t('未命名'));
    if (state.tab === 'collection') $('detail-eyebrow').replaceChildren(...(item.kind ? [categoryPill(item.kind)] : []));
    else $('detail-eyebrow').textContent = state.tab === 'journal' ? item.readonly ? t('↗ 外部活动') : dateLabel(item.date) : recordDomains(item).map(domainLabel).join(' · ');
    $('detail-favourite').hidden = state.tab !== 'collection';
    $('detail-delete').hidden = !!item.readonly; $('detail-edit').hidden = !!item.readonly;
    for (const id of ['detail-favourite', 'detail-delete', 'detail-edit']) $(id).disabled = state.busy;
    $('detail-favourite').textContent = item.favourite ? '★' : '☆'; $('detail-favourite').setAttribute('aria-pressed', String(!!item.favourite)); $('detail-favourite').setAttribute('aria-label', item.favourite ? t('取消收藏') : t('收藏'));
    const meta = document.createDocumentFragment();
    if (state.tab === 'collection') { meta.append(statusPill(item.status)); for (const domain of recordDomains(item)) meta.append(domainPill(domain)); }
    else if (state.tab === 'journal') { meta.append(textElement('span', dateLabel(item.date))); if (durationLabel(item)) meta.append(textElement('span', durationLabel(item))); for (const domain of recordDomains(item)) meta.append(domainPill(domain)); }
    appendTags(meta, item.tags); $('detail-meta').replaceChildren(meta);
    const body = document.createDocumentFragment(); let activitiesTarget = null;
    if (state.tab === 'collection') {
      const progress = item.progress || {};
      if (progressLabel(item)) {
        const block = document.createElement('section'); block.className = 'detail-section'; block.append(textElement('h3', t('进度')), textElement('p', progressLabel(item), 'progress-text'));
        if (progress.total > 0) { const track = document.createElement('div'); track.className = 'progress-track'; const fill = document.createElement('div'); fill.className = 'progress-fill'; fill.style.width = `${Math.min(100, Math.max(0, Number(progress.current || 0) / Number(progress.total) * 100))}%`; track.append(fill); block.append(track); }
        body.append(block);
      }
      const statusBlock = document.createElement('section'); statusBlock.className = 'detail-section'; statusBlock.append(textElement('h3', t('状态')));
      const statusSelect = document.createElement('select'); statusSelect.className = `quick-status pill status-${item.status || 'wishlist'}`; statusSelect.setAttribute('aria-label', t('修改状态')); statusSelect.disabled = state.busy;
      setOptions(statusSelect, Object.keys(statuses), item.status || 'wishlist', false, Object.fromEntries(Object.entries(statuses).map(([key, value]) => [key, value.join(' ')])));
      statusSelect.addEventListener('change', () => quickChange(item, { status: statusSelect.value })); statusBlock.append(statusSelect); body.append(statusBlock);
      appendSection(body, t('笔记'), item.notes, { prose: true }); appendSection(body, t('范围'), item.scope); appendSection(body, t('完成日期'), dateLabel(item.completed_at));
      const flags = document.createElement('section'); flags.className = 'detail-section';
      for (const [key, name] of [['reviewed', t('📝 复盘')]]) flags.append(textElement('span', `${name} · ${flagNames[item[key]] || t('未确认')}`, `pill flag-${item[key] || 'unknown'}`));
      body.append(flags);
      const activitySection = document.createElement('section'); activitySection.className = 'detail-section';
      activitiesTarget = document.createElement('div'); activitiesTarget.append(textElement('p', t('读取活动记录…'), 'review-empty'));
      activitySection.append(textElement('h3', t('活动记录')), activitiesTarget); body.append(activitySection);
    } else if (state.tab === 'journal') {
      appendSection(body, item.readonly ? t('活动') : '', item.text, { prose: true });
      if (item.collectionId) {
        const linked = document.createElement('section'); linked.className = 'detail-section'; linked.append(textElement('h3', t('关联清单')));
        const button = textElement('button', typeof item.activity === 'object' && item.activity?.collectionTitle || t('查看关联清单'), 'link-button'); button.type = 'button';
        button.addEventListener('click', () => openLinkedRecord('collection', item.collectionId)); linked.append(button);
        const transition = activityProgress(item); if (transition) linked.append(textElement('p', transition, 'detail-value'));
        const basis = { progress_delta: t('用时按进度差估算'), manual: t('用时由本人记录'), unknown: t('用时未记录') };
        if (typeof item.activity === 'object' && basis[item.activity?.durationBasis]) linked.append(textElement('p', basis[item.activity.durationBasis], 'review-record-meta'));
        body.append(linked);
      }
      if (item.readonly && item.activity) appendSection(body, t('类型'), activityNames[item.activity] || item.activity);

    }
    appendLinks(body, item.links);

    if (state.tab === 'journal') { const references = journalReferencePanel(); if (references) { body.append(journalReferenceHost); references.show(item); } }
    $('detail-body').replaceChildren(body); document.title = `${item.title || 'Atlas'} · Atlas`;
    if (activitiesTarget) loadCollectionActivities(item, activitiesTarget, detailVersion);
  }
  function fillForm(item = {}) {
    const isJournal = state.tab === 'journal'; $('collection-fields').hidden = isJournal; $('journal-fields').hidden = !isJournal;
    if (isJournal) { $('journal-date').value = dateLabel(item.date) || today(); $('journal-title').value = item.title || ''; $('journal-text').value = item.text || ''; $('journal-duration').value = item.durationMinutes ?? ''; }
    else {
      $('collection-title').value = item.title || ''; setTagValues('collection-kind', item.kind || t('其他')); $('collection-status').value = item.status || 'wishlist';
      const progress = item.progress || {}; $('progress-current').value = progress.current ?? ''; $('progress-total').value = progress.total ?? ''; $('progress-unit').value = progress.unit || 'episode'; $('progress-label').value = progress.label || '';
      $('progress-label-wrap').hidden = $('progress-unit').value !== 'custom'; $('collection-scope').value = item.scope || ''; $('collection-completed').value = dateLabel(item.completed_at);
      $('collection-reviewed').value = item.reviewed || 'unknown'; $('collection-favourite').checked = !!item.favourite; $('collection-notes').value = item.notes || '';
      $('more-fields').open = false;
    }
    setTagValues('item-domains', recordDomains(item).length ? recordDomains(item) : item.id ? [] : filterValues(filters[state.tab]?.domain).map(canonicalDomain)); setTagValues('item-tags', item.tags || []); $('item-links').value = linksText(item.links);
    $('collection-title').required = !isJournal; $('journal-date').required = isJournal; $('journal-text').required = isJournal;
  }
  function updateEditStatus() {
    const changed = dirty(); $('edit-status').textContent = state.busy ? t('保存中…') : changed ? t('未保存') : t('未修改'); $('edit-status').classList.toggle('dirty', changed);
    $('save').disabled = state.busy || state.editing === 'edit' && !changed; $('cancel').disabled = state.busy;
    for (const input of $('editor-form').querySelectorAll('input,textarea,select')) {
      input.disabled = state.busy || !!input.closest('#collection-fields') && state.tab !== 'collection' || !!input.closest('#journal-fields') && state.tab !== 'journal';
    }
    for (const [id, input] of tagInputs) input.setDisabled(state.busy || id === 'collection-kind' && state.tab !== 'collection');
  }
  async function editItem(item = null, prefilling = false) {
    if (!canLeave() || item && item.readonly) return;
    resetImport();
    if (data[state.tab].revision == null) { await load(); if (data[state.tab].revision == null) { message(t('暂时无法读取数据，请刷新后重试。'), true); return; } }
    ++state.loadSequence;
    ++navigationMotion;
    state.editing = item && !prefilling ? 'edit' : 'new'; state.editId = state.editing === 'edit' ? item.id : null; state.baseItem = item || {}; state.mobileFiltersOpen = false;
    fillForm(item || {}); state.baseline = JSON.stringify(formValues());
    $('editor-title').textContent = state.editing === 'new' ? state.tab === 'journal' ? t('新增记录') : t('新增条目') : t('编辑'); $('editor-eyebrow').textContent = state.tab === 'journal' ? t('日记') : t('清单');
    message(); renderDetail(); updateEditStatus(); mobileScrollTop(); (state.tab === 'journal' ? $('journal-text') : $('collection-title')).focus(); $('main').scrollTop = 0;
    animateNavigation();
  }
  async function save() {
    if (!state.editing || state.busy) return;
    for (const input of activeTagInputs()) input.flush();
    if (!$('editor-form').reportValidity()) return;
    const tab = state.tab; const values = formValues();
    if (!values.domains.length) { message(t('请选择至少一个领域。'), true); const domainInput = tagInputs.get('item-domains'); if (domainInput) domainInput.focus(); else $('item-domains').focus(); return; }
    if (tab === 'collection' && (values.progress.current != null && (!Number.isFinite(values.progress.current) || values.progress.current < 0) || values.progress.total != null && (!Number.isFinite(values.progress.total) || values.progress.total < 0))) { message(t('请填写有效的进度。'), true); return; }
    ++state.loadSequence;
    state.busy = true; updateEditStatus();
    try {
      const editing = state.editing === 'edit';
      const result = await api(editing ? `/api/${tab}/${encodeURIComponent(state.editId)}` : `/api/${tab}`, { method: editing ? 'PATCH' : 'POST', body: JSON.stringify({ revision: data[tab].revision, [editing ? 'changes' : 'item']: values }) });
      data[tab].revision = result.revision; state.busy = false; state.editing = null; state.editId = null;
      if (result.item) { const index = data[tab].items.findIndex(item => item.id === result.item.id); if (index < 0) data[tab].items.push(result.item); else data[tab].items[index] = result.item; state.selection = result.item.id; }
      message(); await taxonomy(); renderList(); renderDetail(); await load();
    } catch (error) { state.busy = false; updateEditStatus(); message(error.status === 409 ? t('记录已在别处修改。当前编辑仍保留，请复制需要保留的内容，再取消编辑并重新打开。') : error.message, true); }
  }
  async function cancel() { if (!canLeave()) return; state.editing = null; state.editId = null; message(); renderDetail(); await load(); }
  async function quickChange(item, changes) {
    if (state.busy || state.editing || batch.open || state.tab !== 'collection') return;
    ++state.loadSequence;
    state.busy = true; renderList(); renderDetail();
    try {
      const result = await api(`/api/collection/${encodeURIComponent(item.id)}`, { method: 'PATCH', body: JSON.stringify({ revision: data.collection.revision, changes }) });
      data.collection.revision = result.revision; const index = data.collection.items.findIndex(candidate => candidate.id === item.id); if (index >= 0 && result.item) data.collection.items[index] = result.item; message();
    } catch (error) { message(error.status === 409 ? t('记录已在别处修改，已刷新。请重试。') : error.message, true); }
    finally { state.busy = false; renderList(); renderDetail(); await load(); }
  }
  async function remove() {
    const item = selected(); if (!item || item.readonly || state.busy || !window.confirm(t("删除「{x0}」？", {x0: item.title || t('这条记录')}))) return;
    const tab = state.tab; state.busy = true; renderDetail();
    try { const result = await api(`/api/${tab}/${encodeURIComponent(item.id)}`, { method: 'DELETE', body: JSON.stringify({ revision: data[tab].revision }) }); data[tab].revision = result.revision; data[tab].items = data[tab].items.filter(candidate => candidate.id !== item.id); state.selection = null; message(); }
    catch (error) { message(error.status === 409 ? t('记录已在别处修改，请刷新后重试。') : error.message, true); }
    finally { state.busy = false; renderList(); renderDetail(); await load(); }
  }
  async function openLink(uri) {
    if (lanClient()) {
      if (/^https?:\/\//i.test(uri)) window.open?.(uri, '_blank', 'noopener,noreferrer');
      else message(t('这是主机上的本地文件，请在主机上打开。'));
      return;
    }
    try { await api('/api/open-link', { method: 'POST', body: JSON.stringify({ uri }) }); } catch (error) { message(error.message, true); }
  }
  function updateJournalDates() {
    const value = filters.journal;
    $('journal-date-from').max = value.date_to; $('journal-date-to').min = value.date_from;
    $('journal-date-summary').textContent = value.date_from && value.date_to ? t("{x0} 至 {x1}", {x0: value.date_from, x1: value.date_to}) : value.date_from ? t("{x0} 起", {x0: value.date_from}) : value.date_to ? t("至 {x0}", {x0: value.date_to}) : t('日期范围');
    $('journal-date-clear').disabled = !value.date_from && !value.date_to;
  }
  function reviewMessage(value = '', error = false) { value = errorText(value); $('review-message').textContent = value; $('review-message').hidden = !value; $('review-message').classList.toggle('error', error); }
  function reviewMinutes(value) {
    const minutes = Math.round(Math.max(0, Number(value) || 0) * 10) / 10;
    return minutes >= 60 ? t("{x0}小时{x1}", {x0: Math.floor(minutes / 60), x1: minutes % 60 ? t("{x0}分钟", {x0: Math.round(minutes % 60 * 10) / 10}) : ''}) : t("{x0} 分钟", {x0: minutes});
  }
  function shiftReviewAnchor(period, anchor, delta) {
    const [year, month, day] = anchor.split('-').map(Number);
    let stamp;
    if (period === 'month') { stamp = new Date(Date.UTC(year, month - 1 + delta, 1)); stamp.setUTCDate(Math.min(day, new Date(Date.UTC(stamp.getUTCFullYear(), stamp.getUTCMonth() + 1, 0)).getUTCDate())); }
    else stamp = new Date(Date.UTC(year, month - 1, day + delta * (period === 'week' ? 7 : 1)));
    return stamp.toISOString().slice(0, 10);
  }
  function updateReviewControls() {
    $('review-anchor').value = review.anchor;
    for (const period of ['day', 'week', 'month']) { $(`review-${period}`).setAttribute('aria-pressed', String(review.period === period)); $(`review-${period}`).disabled = review.saving; }
    for (const id of ['review-anchor', 'review-previous', 'review-next', 'review-today', 'review-refresh']) $(id).disabled = review.saving;
    $('review-text').readOnly = review.saving || review.loading;
    $('review-save').disabled = review.saving || review.loading || review.revision == null || !reviewDirty();
    $('review-save-status').textContent = review.saving ? t('保存中…') : reviewDirty() ? t('未保存') : review.loading ? t('载入中…') : t('未修改');
    $('review-save-status').classList.toggle('dirty', reviewDirty());
    $('review-panel').setAttribute('aria-busy', String(review.loading));
  }
  function dateRows(summary) {
    const values = new Map((summary.days || []).map(day => [day.date, day]));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(summary.start || '') || !/^\d{4}-\d{2}-\d{2}$/.test(summary.end || '')) return summary.days || [];
    const result = []; let day = summary.start;
    while (day <= summary.end && result.length < 32) { result.push(values.get(day) || { date: day, count: 0, minutes: 0, knownDurationCount: 0 }); day = shiftReviewAnchor('day', day, 1); }
    return result;
  }
  function reviewWeekStart(anchor) {
    const [year, month, day] = anchor.split('-').map(Number), stamp = new Date(Date.UTC(year, month - 1, day));
    stamp.setUTCDate(stamp.getUTCDate() - (stamp.getUTCDay() + 6) % 7);
    return stamp.toISOString().slice(0, 10);
  }
  function reviewChartSummary() {
    return review.period === 'day' && review.weekSummary?.start === reviewWeekStart(review.anchor) ? review.weekSummary : review.summary;
  }
  function selectReviewDay(day) {
    if (review.period !== 'month') {
      if (review.period === 'day' && review.anchor === day) return;
      return changeReviewPeriod('day', day);
    }
    review.selectedDay = review.selectedDay === day ? null : day; renderReviewCharts(); renderReviewActivities();
  }
  function returnToReviewWeek() {
    if (review.period === 'day') return changeReviewPeriod('week', reviewWeekStart(review.anchor));
  }
  function activityMinutes(item) {
    const value = item.readonly ? item.duration_ms : item.durationMinutes;
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value / (item.readonly ? 60000 : 1) : null;
  }
  function syncReviewDaySelection() {
    const selected = review.period === 'day' ? review.anchor : review.selectedDay;
    for (const id of ['review-trend', 'review-calendar', 'review-output-calendar']) {
      for (const cell of Array.from($(id).children)) {
        if (cell.dataset?.reviewDate && (id !== 'review-output-calendar' || cell.tagName === 'BUTTON')) cell.setAttribute('aria-pressed', String(cell.dataset.reviewDate === selected));
      }
    }
    $('review-trend').dataset.period = review.period;
  }
  function retainReviewGeometry(id) {
    const container = $(id), box = container.getBoundingClientRect?.();
    if (!box || !(box.width > 0)) return;
    const key = review.period === 'month' ? `month:${review.anchor.slice(0, 7)}` : `week:${reviewWeekStart(review.anchor)}`;
    let geometry = reviewGeometry.get(id);
    if (!geometry || geometry.key !== key || Math.abs(geometry.width - box.width) > 1) {
      container.style.minHeight = '';
      geometry = { key, width: box.width, height: 0 };
      reviewGeometry.set(id, geometry);
    }
    // Hold the containing period's comparison frame. Smaller daily totals or
    // fewer domains must not pull the calendars upward after a response arrives.
    const height = container.getBoundingClientRect().height;
    geometry.height = Math.max(geometry.height, height);
    container.style.minHeight = `${Math.ceil(geometry.height)}px`;
  }
  function renderReviewCharts() {
    if (!review.summary) return;
    const summary = review.summary, chart = reviewChartSummary(), domains = document.createDocumentFragment(), rows = dateRows(chart), maxCount = Math.max(1, ...rows.map(day => day.count || 0));
    $('review-trend').dataset.period = review.period;
    const peakMinutes = Math.max(0, ...rows.map(day => Number(day.minutes) || 0));
    $('review-trend-scale').textContent = peakMinutes > 0 ? t("最高 {x0}{x1}", {x0: reviewMinutes(peakMinutes), x1: chart.stats?.unknownDurationCount ? t(' · 未填用时不计入柱高') : ''}) : chart.stats?.unknownDurationCount ? t('尚无已记录用时，未填用时不计入柱高') : t('本期暂无记录用时');
    const domainMinutes = (summary.stats?.knownDurationCount || 0) > 0;
    const domainValue = row => Math.max(0, Number(domainMinutes ? row.minutes : row.count) || 0);
    const domainMax = Math.max(1, ...(summary.domains || []).map(domainValue));
    $('review-domain-heading').textContent = domainMinutes ? t('领域用时') : t('领域记录');
    $('review-domain-heading').title = t('领域可交叉，不相加');
    for (const row of summary.domains || []) {
      const block = document.createElement('div'); block.className = `review-domain-row ${domainTone(row.domain)}`;
      const title = document.createElement('div'); title.className = 'review-domain-label'; title.append(textElement('span', domainLabel(row.domain), 'domain-swatch'), textElement('span', isEnglish() ? `${entryCount(row.count || 0)} · ${row.knownDurationCount ? reviewMinutes(row.minutes) : t('用时未记录')}` : t("{x0} 条 · {x1}", {x0: row.count || 0, x1: row.knownDurationCount ? reviewMinutes(row.minutes) : t('用时未记录')})));
      const track = document.createElement('div'); track.className = 'review-domain-track'; track.setAttribute('aria-hidden', 'true'); const fill = document.createElement('span'); fill.style.width = `${domainValue(row) / domainMax * 100}%`; track.append(fill); block.append(title, track); domains.append(block);
    }
    if (!(summary.domains || []).length) domains.append(textElement('p', t('本期没有记录'), 'review-empty'));
    $('review-domains').replaceChildren(domains); retainReviewGeometry('review-domains');
    const fingerprint = JSON.stringify([chart.start, chart.end, chart.days, chart.activities, chart.domainTimeAllocation, chart.stats?.unknownDurationCount]);
    if (fingerprint === reviewChartFingerprint && $('review-trend').children.length === rows.length && $('review-calendar').children.length >= rows.length + 7) { syncReviewDaySelection(); return; }
    const trend = document.createDocumentFragment(), calendar = document.createDocumentFragment();
    const dayDomains = new Map();
    for (const item of chart.activities || []) {
      const groups = dayDomains.get(item.date) || new Map(), assigned = recordDomains(item);
      const itemDomains = assigned.length ? assigned : ['其他'], minutes = activityMinutes(item);
      for (const domain of itemDomains) {
        const group = groups.get(domain) || { count: 0, minutes: 0, known: 0 };
        group.count += 1;
        if (minutes !== null) { group.minutes += minutes; group.known += 1; }
        groups.set(domain, group);
      }
      dayDomains.set(item.date, groups);
    }
    for (const day of rows) if (Array.isArray(day.domains)) dayDomains.set(day.date, new Map(day.domains.map(row => [canonicalDomain(row.domain), {count:row.count || 0, minutes:Number(row.minutes) || 0, known:row.knownDurationCount || 0}])));
    for (const name of [t('一'), t('二'), t('三'), t('四'), t('五'), t('六'), t('日')]) calendar.append(textElement('span', name, 'review-weekday'));
    if (rows.length) { const offset = (new Date(`${rows[0].date}T12:00:00Z`).getUTCDay() + 6) % 7; for (let i = 0; i < offset; i++) calendar.append(textElement('span', '', 'review-calendar-gap')); }
    for (const day of rows) {
      const count = Number(day.count) || 0, selected = day.date === (review.period === 'day' ? review.anchor : review.selectedDay);
      const groups = [...(dayDomains.get(day.date) || new Map())].sort(([a], [b]) => domainLabel(a).localeCompare(domainLabel(b), 'zh-CN'));
      const groupedCount = groups.reduce((sum, [, value]) => sum + value.count, 0), groupedMinutes = groups.reduce((sum, [, value]) => sum + Math.max(0, value.minutes), 0);
      if (count > groupedCount) groups.push(['other', { count: count - groupedCount, minutes: 0, known: 0 }]);
      const domainDescription = groups.map(([domain, value]) => isEnglish() ? `${domainLabel(domain)}: ${entryCount(value.count)}${value.known ? ` (${reviewMinutes(value.minutes)})` : ' (time not recorded)'}` : t("{x0} {x1} 条{x2}", {x0: domainLabel(domain), x1: value.count, x2: value.known ? `（${reviewMinutes(value.minutes)}）` : t('（用时未记录）')})).join(isEnglish() ? ', ' : '、');
      const label = isEnglish() ? `${day.date}: ${entryCount(count)}${day.knownDurationCount ? `, ${reviewMinutes(day.minutes)} recorded` : count ? ', time not recorded' : ''}${domainDescription ? `; ${domainDescription}` : ''}` : t("{x0}：{x1} 条记录{x2}{x3}", {x0: day.date, x1: count, x2: day.knownDurationCount ? t("，已记录 {x0}", {x0: reviewMinutes(day.minutes)}) : count ? t('，用时未记录') : '', x3: domainDescription ? `；${domainDescription}` : ''});
      const button = document.createElement('button'); button.type = 'button'; button.dataset.reviewDate = day.date; button.className = 'review-trend-day'; button.setAttribute('aria-label', label); button.setAttribute('aria-pressed', String(selected));
      const track = document.createElement('span'); track.className = 'review-trend-track'; const bar = document.createElement('span'); bar.className = 'review-trend-stack'; bar.style.height = `${peakMinutes > 0 ? Math.max(0, Number(day.minutes) || 0) / peakMinutes * 100 : 0}%`;
      const markers = document.createElement('span'); markers.className = 'review-calendar-markers'; markers.setAttribute('aria-hidden', 'true');
      for (const [domain, value] of groups) {
        if (value.minutes > 0 && day.minutes > 0) { const segment = document.createElement('span'); segment.className = `review-trend-segment ${domainTone(domain)}`; segment.style.height = `${value.minutes / groupedMinutes * 100}%`; bar.append(segment); }
        const marker = document.createElement('span'); marker.className = domainTone(domain); marker.style.flexGrow = String(value.count); markers.append(marker);
      }
      track.append(bar); button.append(track, textElement('span', day.date.slice(8), 'review-trend-date')); button.title = label; button.addEventListener('click', event => {
        // The whole daily column is one target; only gaps outside it reset to week.
        event?.stopPropagation();
        selectReviewDay(day.date);
      }); trend.append(button);
      const cell = textElement('button', '', `review-calendar-day heat-${count ? Math.ceil(count / maxCount * 4) : 0}`); cell.append(textElement('span', day.date.slice(8).replace(/^0/, '')), markers); cell.type = 'button'; cell.dataset.reviewDate = day.date; cell.setAttribute('aria-label', label); cell.setAttribute('aria-pressed', String(selected)); cell.title = label; cell.addEventListener('click', event => { event?.stopPropagation(); selectReviewDay(day.date); }); calendar.append(cell);
    }
    $('review-trend').replaceChildren(trend); $('review-calendar').replaceChildren(calendar); reviewChartFingerprint = fingerprint;
  }
  function renderReviewOutputCalendar() {
    const summary = review.summary; if (!summary) return;
    const chart = reviewChartSummary(), completed = chart.completed || [], rows = dateRows(chart), counts = new Map(rows.map(day => [day.date, { completed: 0 }]));
    const actualDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number(value.slice(0, 4)) > 0 && Number.isFinite(new Date(`${value}T00:00:00Z`).getTime()) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
    const count = (date, type) => { if (actualDate(date) && date >= chart.start && date <= chart.end && counts.has(date)) counts.get(date)[type] += 1; };
    completed.forEach(item => count(item.completed_at, 'completed'));
    $('review-output-total').textContent = t("本期完成 {x0} 个项目", {x0: (summary.completed || []).length});
    const fingerprint = JSON.stringify([review.period === 'month', rows.map(day => day.date), Array.from(counts)]);
    if (fingerprint === reviewOutputFingerprint && $('review-output-calendar').children.length >= rows.length + 7) { syncReviewDaySelection(); return; }
    const calendar = document.createDocumentFragment();
    for (const name of [t('一'), t('二'), t('三'), t('四'), t('五'), t('六'), t('日')]) calendar.append(textElement('span', name, 'review-weekday'));
    if (rows.length) { const offset = (new Date(`${rows[0].date}T12:00:00Z`).getUTCDay() + 6) % 7; for (let i = 0; i < offset; i++) calendar.append(textElement('span', '', 'review-calendar-gap')); }
    for (const day of rows) {
      const value = counts.get(day.date), total = value.completed, label = t("{x0}：完成{x1}个项目", {x0: day.date, x1: total});
      const cell = textElement(review.period === 'month' ? 'span' : 'button', day.date.slice(8).replace(/^0/, ''), `review-output-day output-heat-${Math.min(total, 4)}`); cell.dataset.reviewDate = day.date; cell.setAttribute('aria-label', label); cell.title = label;
      if (review.period !== 'month') {
        cell.type = 'button'; cell.setAttribute('aria-pressed', String(review.period === 'day' && day.date === review.anchor));
        cell.addEventListener('click', event => { event?.stopPropagation(); selectReviewDay(day.date); });
      }
      calendar.append(cell);
    }
    $('review-output-calendar').replaceChildren(calendar); reviewOutputFingerprint = fingerprint;
  }
  async function openReviewRecord(tab, item) {
    if (!canLeave()) return;
    if (tab === 'journal') Object.assign(filters.journal, { q: '', domain: [], tags: [], date_from: '', date_to: '' });
    else if (tab === 'collection') Object.assign(filters.collection, { q: '', status: [], kind: [], domain: [], tags: [], favourite: false });
    await switchTab(tab, { guard: false });
    if (state.tab !== tab) return;
    const key = item.id;
    if (data[tab].items.some(value => value.id === key)) selectItem(key);
    else { state.selection = null; renderList(); renderDetail(); $('list-message').textContent = t('该记录暂不可用，可能已被修改或移除。'); }
  }
  function reviewRecord(item, tab, subtitle = '') {
    const row = document.createElement('div'); row.className = `review-record${recordDomains(item).length ? ` review-domain-record ${domainTone(recordDomains(item)[0])}` : ''}`;
    const button = textElement('button', item.title || item.activity && activityNames[item.activity] || t('记录'), 'review-record-title'); button.type = 'button'; button.addEventListener('click', () => openReviewRecord(tab, item)); row.append(button);
    if (subtitle) row.append(textElement('span', subtitle, 'review-record-meta'));
    return row;
  }
  function renderReviewActivities() {
    const rows = (review.summary?.activities || []).filter(item => !review.selectedDay || item.date === review.selectedDay), fragment = document.createDocumentFragment();
    for (const item of rows) fragment.append(reviewRecord(item, 'journal', [item.date, recordDomains(item).map(domainLabel).join(' / '), durationLabel(item) || t('用时未记录')].filter(Boolean).join(' · ')));
    if (!rows.length) fragment.append(textElement('p', review.selectedDay ? t('这一天没有记录') : t('本期没有记录'), 'review-empty'));
    $('review-activities').replaceChildren(fragment); $('review-activity-heading').textContent = review.selectedDay ? t("{x0} 的记录", {x0: review.selectedDay}) : t('本期记录');
    $('review-all-days').textContent = review.period === 'day' ? t('返回本周') : t('全部日期');
    $('review-all-days').hidden = review.period !== 'day' && !review.selectedDay;
  }
  function renderReview() {
    const summary = review.summary; if (!summary) return;
    $('review-title').textContent = isEnglish() ? summary.start === summary.end ? summary.start : t("{x0} 至 {x1}", {x0: summary.start, x1: summary.end}) : summary.title || t("{x0} 至 {x1}", {x0: summary.start, x1: summary.end});
    const stats = summary.stats || {}, fragment = document.createDocumentFragment();
    const minutes = stats.knownDurationCount ? reviewMinutes(stats.recordedMinutes) : stats.activityCount ? t('未记录') : t('0 分钟');
    const statistics = isEnglish() ? [['Entries', String(stats.activityCount || 0), 0], ['Time', minutes, 2], ['Domains', String(stats.domainCount || 0), 6], ['Active days', String(stats.activeDays || 0), 3], ['Completed', String((summary.completed || []).length), 6]] : [[t('记录'), entryCount(stats.activityCount || 0), 0], [t('已记录用时'), minutes, 2], [t('领域'), t("{x0} 个", {x0: stats.domainCount || 0}), 6], [t('活跃天数'), t("{x0} 天", {x0: stats.activeDays || 0}), 3], [t('本期完成'), t("{x0} 个", {x0: (summary.completed || []).length}), 6]];
    for (const [label, value, tone] of statistics) { const row = document.createElement('div'); row.className = `review-stat domain-tone-${tone}`; row.append(textElement('span', label), textElement('strong', value)); fragment.append(row); }
    if (stats.unknownDurationCount) fragment.append(textElement('p', isEnglish() ? `${entryCount(stats.unknownDurationCount)} ${stats.unknownDurationCount === 1 ? 'has' : 'have'} no recorded time` : t("{x0} 条记录未填写用时", {x0: stats.unknownDurationCount}), 'review-stat-note'));
    $('review-stats').replaceChildren(fragment); retainReviewGeometry('review-stats'); renderReviewCharts(); renderReviewOutputCalendar(); renderReviewActivities();
    for (const [id, items, tab, emptyText] of [['review-completed', summary.completed || [], 'collection', t('本期没有明确记录的完成项目')], ['review-ongoing', summary.ongoing || [], 'collection', t('本期暂无记录过的进行中项目')]]) {
      const list = document.createDocumentFragment();
      for (const item of items) list.append(reviewRecord(item, tab, [item.kind, tab === 'collection' && item.status === 'completed' ? dateLabel(item.completed_at) : progressLabel(item)].filter(Boolean).join(' · ')));
      if (!items.length) list.append(textElement('p', emptyText, 'review-empty')); $(id).replaceChildren(list);
    }
    const warnings = summary.warnings || []; reviewMessage(warnings.length ? t("{x0} 个来源暂不可用，回顾仅显示当前可读取的记录。", {x0: warnings.length}) : '');
    if (warnings.length) $('review-message').title = warnings.map(value => errorText(typeof value === 'string' ? value : value.message || JSON.stringify(value))).join('\n');
    else $('review-message').removeAttribute('title');
  }
  async function loadReview({ reuseWeek = false } = {}) {
    if (review.saving || reviewDirty()) return;
    const sequence = ++review.sequence, period = review.period, anchor = review.anchor, draft = $('review-text').value;
    review.loading = true; updateReviewControls();
    try {
      const query = new URLSearchParams({ period, anchor });
      const weekStart = reviewWeekStart(anchor), cachedWeek = reuseWeek && review.weekSummary?.start === weekStart ? review.weekSummary : null;
      const weekRequest = period === 'day' ? cachedWeek || api(`/api/review/summary?${new URLSearchParams({ period: 'week', anchor: weekStart })}`) : null;
      const [summary, reflection, weekSummary] = await Promise.all([api(`/api/review/summary?${query}`), api(`/api/review/reflection?${query}`), weekRequest]);
      if (sequence !== review.sequence || state.tab !== 'review' || review.period !== period || review.anchor !== anchor) return;
      review.summary = summary; if (period === 'week') review.weekSummary = summary; else if (period === 'day') review.weekSummary = weekSummary; reviewRollback = null; renderReview();
      if (!reviewDirty() && $('review-text').value === draft) { review.baseline = reflection.item?.text || ''; review.revision = reflection.revision; $('review-text').value = review.baseline; }
    } catch (error) {
      if (sequence === review.sequence && state.tab === 'review') {
        if (reviewRollback) {
          const previous = reviewRollback; reviewRollback = null;
          Object.assign(review, { period: previous.period, anchor: previous.anchor, summary: previous.summary, weekSummary: previous.weekSummary, selectedDay: previous.selectedDay, revision: previous.revision, baseline: previous.baseline });
          if ($('review-text').value === draft) $('review-text').value = previous.text;
          syncReviewDaySelection();
        }
        reviewMessage(error.message, true);
      }
    }
    finally { if (sequence === review.sequence) { review.loading = false; updateReviewControls(); } }
  }
  async function changeReviewPeriod(period, anchor, { refreshWeek = false } = {}) {
    if (!['day', 'week', 'month'].includes(period) || !/^\d{4}-\d{2}-\d{2}$/.test(anchor || '') || !canLeave()) { updateReviewControls(); return false; }
    const reuseWeek = !refreshWeek && review.period !== 'month' && period !== 'month';
    if (!reviewRollback && review.summary) reviewRollback = { period: review.period, anchor: review.anchor, summary: review.summary, weekSummary: review.weekSummary, selectedDay: review.selectedDay, revision: review.revision, baseline: review.baseline, text: review.baseline };
    // Keep the committed view in place during I/O. A successful response swaps
    // data once; a failed response restores the matching controls and draft.
    if (reviewDirty()) $('review-text').value = review.baseline;
    review.period = period; review.anchor = anchor; review.selectedDay = null; ++review.sequence;
    syncReviewDaySelection();
    reviewMessage(); await loadReview({ reuseWeek }); return true;
  }
  async function saveReflection() {
    if (state.tab !== 'review' || review.saving || review.loading || review.revision == null || !reviewDirty()) return;
    const text = $('review-text').value, period = review.period, anchor = review.anchor;
    review.saving = true; updateReviewControls(); reviewMessage();
    try {
      const result = await api('/api/review/reflection', { method: 'PUT', body: JSON.stringify({ period, anchor, text, revision: review.revision }) });
      review.revision = result.revision; review.baseline = result.item?.text ?? text; $('review-text').value = review.baseline;
      review.saving = false; updateReviewControls(); $('review-save-status').textContent = t('已保存');
    } catch (error) { review.saving = false; updateReviewControls(); reviewMessage(error.status === 409 ? t('复盘已在别处修改，当前草稿已保留。请先复制草稿，再重新载入对照。') : error.message, true); }
  }

  function importMessage(value = '', error = false) { value = errorText(value); $('import-message').textContent = value; $('import-message').hidden = !value; $('import-message').classList.toggle('error', error); }
  function updateImportControls() {
    $('import-json').readOnly = batch.saving;
    for (const id of ['import-file', 'import-example', 'import-cancel']) $(id).disabled = batch.saving;
    $('import-preview').disabled = batch.saving || batch.reading || batch.previewing || !$('import-json').value.trim();
    $('import-confirm').disabled = batch.saving || batch.reading || batch.previewing || !batch.preview?.canImport || !(batch.preview.counts?.new > 0);
    $('import-preview').textContent = batch.previewing ? t('校验中…') : t('校验并预览');
    $('import-confirm').textContent = batch.saving ? t('导入中…') : t('确认导入');
    $('import-status').textContent = batch.reading ? t('读取文件中…') : batch.saving ? t('保存中…') : batch.preview ? t('已预览，修改内容后需重新校验') : $('import-json').value.trim() ? t('待校验') : t('选择文件或粘贴 JSON');
  }
  function invalidateImport() {
    ++batch.sequence; batch.preview = null; batch.document = null; batch.reading = false; batch.previewing = false;
    $('import-preview-list').replaceChildren(); $('import-summary').textContent = ''; importMessage(); updateImportControls();
  }
  function resetImport() {
    batch.open = false; batch.entity = null; batch.preview = null; batch.document = null; batch.reading = false; batch.previewing = false;
    ++batch.sequence; $('import-json').value = ''; $('import-file').value = ''; $('import-preview-list').replaceChildren(); $('import-summary').textContent = ''; $('import-panel').hidden = true; importMessage();
  }
  function openImport() {
    if (batch.open || !['collection', 'journal'].includes(state.tab) || !canLeave()) return;
    resetImport(); ++state.loadSequence; state.editing = null; state.editId = null;
    ++navigationMotion;
    batch.open = true; batch.entity = state.tab; $('import-title').textContent = t("批量导入{x0}", {x0: state.tab === 'journal' ? t('日记') : t('清单')});
    $('import-result').hidden = true; renderDetail(); updateImportControls(); $('import-json').focus(); $('main').scrollTop = 0;
    document.title = `${$('import-title').textContent} · Atlas`;
    animateNavigation();
  }
  async function cancelImport() { if (!canLeave()) return; resetImport(); renderDetail(); await load(); }
  function importUUID() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => { const value = Math.floor(Math.random() * 16); return (char === 'x' ? value : (value & 3) | 8).toString(16); });
  }
  function importExample() {
    if (!batch.open || batch.saving || $('import-json').value.trim() && !window.confirm(t('用示例替换当前导入内容？'))) return;
    const item = batch.entity === 'journal' ? { id: importUUID(), date: today(), title: t('日记标题'), text: t('请替换为实际发生的事情。'), domains: ['日常'], durationMinutes: null, tags: [], links: [] } : { id: importUUID(), title: t('待办事项名称'), domains: ['日常'], kind: t('事项'), status: 'wishlist', notes: t('请替换为自己的待办事项。'), tags: [], links: [] };
    $('import-json').value = JSON.stringify({ schema: 'atlas-import/v2', entity: batch.entity, items: [item] }, null, 2); $('import-file').value = ''; invalidateImport();
  }
  async function readImportFile(file) {
    if (!batch.open || batch.saving || !file) return;
    invalidateImport(); const sequence = batch.sequence, entity = batch.entity;
    if (file.size > 1_000_000) { importMessage(t('文件不能超过 1 MB。'), true); return; }
    if (file.name && !/\.json$/i.test(file.name)) { importMessage(t('请选择 .json 文件。'), true); return; }
    batch.reading = true; updateImportControls();
    try {
      const content = await file.text();
      if (!batch.open || sequence !== batch.sequence || entity !== batch.entity) return;
      if (new TextEncoder().encode(content).length > 1_000_000) throw new Error(t('文件不能超过 1 MB。'));
      $('import-json').value = content; batch.reading = false; invalidateImport();
    } catch (error) { if (batch.open && sequence === batch.sequence && entity === batch.entity) { batch.reading = false; importMessage(t("无法读取文件：{x0}", {x0: error.message}), true); updateImportControls(); } }
  }
  function renderImportPreview(result) {
    const counts = result.counts || {}; $('import-summary').textContent = t("新增 {x0} 条 · 已存在 {x1} 条 · 错误 {x2} 条", {x0: counts.new || 0, x1: counts.duplicate || 0, x2: counts.error || 0});
    const fragment = document.createDocumentFragment(), labels = { new: t('将新增'), duplicate: t('已存在，跳过'), error: t('请修正') };
    for (const row of result.items || []) {
      const block = document.createElement('section'); block.className = `import-preview-row import-row-${row.status}`;
      const heading = document.createElement('div'); heading.className = 'import-preview-heading';
      heading.append(textElement('strong', `${row.index}. ${row.item?.title || String(row.item?.text || '').split('\n')[0].slice(0, 45) || t('未命名')}`), textElement('span', labels[row.status] || t('状态未知'), 'pill'));
      block.append(heading);
      if (row.status === 'error') for (const error of row.errors || []) block.append(textElement('p', errorText(error), 'import-row-error'));
      else {
        const item = row.item || {}, meta = batch.entity === 'journal' ? [item.date, recordDomains(item).map(domainLabel).join(' / '), durationLabel(item) || t('用时未记录')] : [statuses[item.status]?.[1], item.kind, progressLabel(item)];
        block.append(textElement('p', meta.filter(Boolean).join(' · '), 'import-row-meta'));
        if (item.text || item.notes) block.append(textElement('p', item.text || item.notes, 'import-row-text'));
        const details = document.createElement('details'); details.append(textElement('summary', t('完整字段')), textElement('pre', JSON.stringify(item, null, 2))); block.append(details);
      }
      fragment.append(block);
    }
    $('import-preview-list').replaceChildren(fragment);
    if (counts.error > 0) importMessage(t('有条目需要修正，本次不会写入任何记录。'), true);
    else if (!(counts.new > 0)) importMessage(t('这些 ID 已存在，没有需要新增的记录。'));
    else if (!result.canImport) importMessage(t('暂时不能导入，请重新校验。'), true);
    else importMessage(t('确认后一次性新增；已存在的 ID 会跳过，不覆盖原记录。'));
  }
  async function previewImport() {
    if (!batch.open || batch.saving || batch.reading || batch.previewing) return;
    invalidateImport(); const raw = $('import-json').value, entity = batch.entity, sequence = batch.sequence;
    let document;
    try {
      if (new TextEncoder().encode(raw).length > 1_000_000) throw new Error(t('JSON 不能超过 1 MB。'));
      document = JSON.parse(raw);
      if (!document || Array.isArray(document) || !['atlas-import/v1','atlas-import/v2'].includes(document.schema)) throw new Error(t('请使用 atlas-import/v2 格式。'));
      if (document.entity !== entity) throw new Error(t("文件类型与当前页面不符，请在{x0}页面导入。", {x0: document.entity === 'collection' ? t('清单') : document.entity === 'journal' ? t('日记') : t('对应')}));
      if (!Array.isArray(document.items) || document.items.length < 1 || document.items.length > 500) throw new Error(t('items 需要包含 1–500 条记录。'));
    } catch (error) { importMessage(t("无法预览：{x0}", {x0: error.message}), true); return; }
    batch.previewing = true; updateImportControls();
    try {
      const result = await api('/api/import/preview', { method: 'POST', body: JSON.stringify({ document, entity }) });
      if (!batch.open || sequence !== batch.sequence || entity !== batch.entity || raw !== $('import-json').value) return;
      batch.preview = result; batch.document = document; renderImportPreview(result);
    } catch (error) { if (batch.open && sequence === batch.sequence && entity === batch.entity) importMessage(error.message, true); }
    finally { if (batch.open && sequence === batch.sequence && entity === batch.entity) { batch.previewing = false; updateImportControls(); } }
  }
  async function confirmImport() {
    if (!batch.open || batch.saving || batch.reading || batch.previewing || !batch.preview?.canImport || !(batch.preview.counts?.new > 0) || !batch.document) return;
    const entity = batch.entity, sequence = batch.sequence, document = batch.document, revision = batch.preview.revision;
    batch.saving = true; updateImportControls(); importMessage();
    try {
      const result = await api('/api/import', { method: 'POST', body: JSON.stringify({ document, entity, revision }) });
      if (!batch.open || sequence !== batch.sequence || entity !== batch.entity) return;
      const label = t("已导入 {x0} 条，跳过 {x1} 条已存在记录。", {x0: result.counts?.imported ?? result.imported?.length ?? 0, x1: result.counts?.skipped ?? result.skipped?.length ?? 0});
      batch.saving = false; resetImport(); state.selection = result.imported?.[0]?.id || state.selection;
      if (result.revision) data[entity].revision = result.revision;
      await taxonomy(); if (state.tab !== entity || batch.open || state.editing) return;
      await load(); if (state.tab !== entity || batch.open || state.editing) return;
      renderDetail(); $('import-result').textContent = label; $('import-result').hidden = false; $('main').scrollTop = 0;
    } catch (error) {
      if (batch.open && sequence === batch.sequence && entity === batch.entity) { batch.saving = false; batch.preview = null; batch.document = null; updateImportControls(); importMessage(error.status === 409 ? t('记录已在别处修改，输入内容已保留。请重新校验并预览后再导入。') : t("{x0} 输入内容已保留，请重新校验。", {x0: error.message}), true); }
    } finally { batch.saving = false; if (batch.open) updateImportControls(); }
  }

  async function poll() { if (referenceBusy() || notesBoard?.dirty() || notesBoard?.busy() || document.hidden || window.AtlasRuntime?.inactive?.() || state.editing || state.busy || batch.open || batch.saving || review.saving || reviewDirty() || state.polling) return; state.polling = true; try { await taxonomy(); await load(); } finally { state.polling = false; } }

  $('mobile-back').addEventListener('click', returnToMobileList);
  $('mobile-new').addEventListener('click', () => editItem());
  $('mobile-filter').addEventListener('click', () => { state.mobileFiltersOpen = !state.mobileFiltersOpen; syncMobileNavigation(); });
  if (mobileQuery) {
    const updateMobile = () => { syncFilters(); syncMobileNavigation(); };
    if (mobileQuery.addEventListener) mobileQuery.addEventListener('change', updateMobile);
    else mobileQuery.addListener?.(updateMobile);
  }

  for (const tab of ['journal', 'collection', 'review', 'notes']) $(`tab-${tab}`).addEventListener('click', () => switchTab(tab));
  for (const view of ['list', 'board', 'grid']) $(`collection-view-${view}`).addEventListener('click', () => setCollectionView(view));
  $('collection-sort').addEventListener('change', () => { if (state.tab !== 'collection' || !['title', 'created_at', 'updated_at', 'kind', 'status', 'progress'].includes($('collection-sort').value)) return; state.collectionSort = $('collection-sort').value; renderList(); });
  $('collection-sort-direction').addEventListener('click', () => { if (state.tab !== 'collection') return; state.collectionSortDirection = state.collectionSortDirection === 'desc' ? 'asc' : 'desc'; renderList(); });
  for (const field of ['title', 'kind', 'status', 'progress', 'created_at']) $(`collection-column-${field}`).addEventListener('click', () => {
    if (state.tab !== 'collection' || state.busy) return;
    state.collectionSortDirection = state.collectionSort === field ? state.collectionSortDirection === 'desc' ? 'asc' : 'desc' : ['progress', 'created_at'].includes(field) ? 'desc' : 'asc';
    state.collectionSort = field; renderList();
  });
  for (const id of ['collection-sidebar-toggle', 'collection-sidebar-reopen']) $(id).addEventListener('click', () => { if (state.tab !== 'collection') return; state.collectionSidebarCollapsed = !state.collectionSidebarCollapsed; syncFilters(); });
  $('collection-back').addEventListener('click', returnToCollection); $('collection-refresh').addEventListener('click', poll); $('collection-empty-new').addEventListener('click', () => editItem());
  for (const period of ['day', 'week', 'month']) $(`review-${period}`).addEventListener('click', () => changeReviewPeriod(period, review.anchor));
  $('review-anchor').addEventListener('change', () => changeReviewPeriod(review.period, $('review-anchor').value));
  $('review-previous').addEventListener('click', () => changeReviewPeriod(review.period, shiftReviewAnchor(review.period, review.anchor, -1)));
  $('review-next').addEventListener('click', () => changeReviewPeriod(review.period, shiftReviewAnchor(review.period, review.anchor, 1)));
  $('review-today').addEventListener('click', () => changeReviewPeriod(review.period, today()));
  $('review-refresh').addEventListener('click', () => changeReviewPeriod(review.period, review.anchor, { refreshWeek: true }));
  $('review-text').addEventListener('input', updateReviewControls); $('review-save').addEventListener('click', saveReflection);
  $('review-all-days').addEventListener('click', () => {
    if (review.period === 'day') returnToReviewWeek();
    else { review.selectedDay = null; renderReviewCharts(); renderReviewActivities(); }
  });
  for (const [id, dayTarget] of [['review-trend', '.review-trend-day'], ['review-calendar', '.review-calendar-day'], ['review-output-calendar', '.review-output-day']]) {
    const chart = $(id);
    chart.addEventListener('click', event => {
      if (!event.target?.closest?.(dayTarget)) returnToReviewWeek();
    });
    chart.addEventListener('keydown', event => {
      if (review.period === 'day' && !event.defaultPrevented && !event.isComposing && !event.metaKey && !event.ctrlKey && !event.altKey && (event.key === 'Escape' || event.target === chart && ['Enter', ' '].includes(event.key))) { event.preventDefault(); event.stopPropagation(); returnToReviewWeek(); }
    });
  }
  for (const id of ['journal-date-from', 'journal-date-to']) $(id).addEventListener('change', () => { filters.journal.date_from = $('journal-date-from').value; filters.journal.date_to = $('journal-date-to').value; updateJournalDates(); load(); });
  $('journal-date-clear').addEventListener('click', () => { filters.journal.date_from = ''; filters.journal.date_to = ''; $('journal-date-from').value = ''; $('journal-date-to').value = ''; updateJournalDates(); load(); });
  $('search').addEventListener('input', () => { filters[state.tab].q = $('search').value.trim(); clearTimeout(searchTimer); searchTimer = setTimeout(load, 180); });
  for (const field of ['status', 'kind', 'domain', 'tags']) {
    const prefix = field === 'tags' ? 'tag' : field;
    $(`${prefix}-filter-options`).addEventListener('change', event => {
      if (!(event.target instanceof HTMLInputElement) || event.target.type !== 'checkbox') return;
      const filter = pickerFilter(field), chosen = filterValues(filter[field]);
      filter[field] = event.target.checked ? unique([...chosen, event.target.value]) : chosen.filter(value => value !== event.target.value);
      applyPickerFilter();
    });
    $(`clear-${field}`).addEventListener('click', () => { pickerFilter(field)[field] = []; applyPickerFilter(); });
    document.addEventListener('click', event => { if (event.target instanceof Node && !$(`${prefix}-picker`).contains(event.target)) $(`${prefix}-picker`).open = false; });
    $(`${prefix}-picker`).addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); $(`${prefix}-picker`).open = false; $(`${prefix}-filter-summary`).focus(); } });
  }
  $('favourite-filter').addEventListener('change', () => { filters.collection.favourite = $('favourite-filter').checked; renderList(); });
  $('new-item').addEventListener('click', () => editItem()); $('empty-new').addEventListener('click', () => editItem());
  $('batch-import').addEventListener('click', openImport); $('import-cancel').addEventListener('click', cancelImport); $('import-example').addEventListener('click', importExample);
  $('import-json').addEventListener('input', invalidateImport); $('import-file').addEventListener('change', () => readImportFile($('import-file').files?.[0]));
  $('import-preview').addEventListener('click', previewImport); $('import-confirm').addEventListener('click', confirmImport);
  $('detail-edit').addEventListener('click', () => editItem(selected())); $('detail-delete').addEventListener('click', remove);
  $('detail-favourite').addEventListener('click', () => { const item = selected(); if (item) quickChange(item, { favourite: !item.favourite }); });
  $('save').addEventListener('click', save); $('cancel').addEventListener('click', cancel); $('refresh').addEventListener('click', poll);
  $('editor-form').addEventListener('input', updateEditStatus); $('editor-form').addEventListener('change', updateEditStatus); $('editor-form').addEventListener('submit', event => { event.preventDefault(); save(); });
  $('editor-form').addEventListener('shared-tag-draft', updateEditStatus);
  $('progress-unit').addEventListener('change', () => { $('progress-label-wrap').hidden = $('progress-unit').value !== 'custom'; });
  window.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); if (batch.open) return; if (state.tab === 'review') saveReflection(); else save(); return; }
    if (state.tab !== 'review' || $('review-panel').hidden || !['ArrowLeft', 'ArrowRight'].includes(event.key) || event.defaultPrevented || event.isComposing || event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || review.saving || review.loading || state.busy || batch.open) return;
    // Preserve caret movement and the native keyboard controls of focused widgets.
    if (event.target?.isContentEditable || event.target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="separator"], [role="slider"], [role="textbox"], [role="combobox"], [role="spinbutton"], [role="listbox"], [role="menu"], [role="tablist"], summary')) return;
    event.preventDefault();
    changeReviewPeriod(review.period, shiftReviewAnchor(review.period, review.anchor, event.key === 'ArrowLeft' ? -1 : 1));
  });
  window.addEventListener('beforeunload', event => { if (dirty() || referenceBusy() || state.busy || batch.saving || review.saving) { event.preventDefault(); event.returnValue = ''; } });
  window.atlasHasUnsavedChanges = () => dirty() || referenceBusy() || !!notesBoard?.busy() || state.busy || batch.saving || review.saving;
  window.atlasFlushBeforeQuit = async () => { if (notesBoard) await notesBoard.flush(); if (journalReferences) await journalReferences.flush(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  setOptions($('collection-status'), Object.keys(statuses), 'wishlist', false, Object.fromEntries(Object.entries(statuses).map(([key, value]) => [key, value[1]])));
  for (const id of ['collection-reviewed']) setOptions($(id), Object.keys(flagNames), 'unknown', false, flagNames);
  setupTagInputs();
  // A language change reloads the shell, retaining navigation but never record
  // bodies, edit drafts or import documents in browser storage.
  window.atlasLanguageContext = () => ({
    tab: state.tab, selection: state.selection,
    filters: JSON.parse(JSON.stringify(filters)),
    collectionView: state.collectionView, collectionSidebarCollapsed: state.collectionSidebarCollapsed,
    collectionSort: state.collectionSort, collectionSortDirection: state.collectionSortDirection,
    review: { period: review.period, anchor: review.anchor },
    notes: notesBoard?.viewContext?.() || null,
    editing: state.editing,
    importOpen: batch.open,
  });
  async function restoreLanguageContext(context) {
    if (!context || typeof context !== 'object') { syncFilters(); await load({initial:true}); return; }
    if (context.filters && typeof context.filters === 'object') for (const entity of ['journal', 'collection']) {
      const values = context.filters[entity]; if (!values || typeof values !== 'object') continue;
      for (const key of Object.keys(filters[entity])) {
        if (Array.isArray(filters[entity][key]) && Array.isArray(values[key])) filters[entity][key] = values[key].filter(value => typeof value === 'string');
        else if (typeof filters[entity][key] === typeof values[key]) filters[entity][key] = values[key];
      }
    }
    if (['list','board','grid'].includes(context.collectionView)) state.collectionView = context.collectionView;
    if (typeof context.collectionSidebarCollapsed === 'boolean') state.collectionSidebarCollapsed = context.collectionSidebarCollapsed;
    if (['title','kind','status','progress','created_at','updated_at'].includes(context.collectionSort)) state.collectionSort = context.collectionSort;
    if (['asc','desc'].includes(context.collectionSortDirection)) state.collectionSortDirection = context.collectionSortDirection;
    if (context.review && ['day','week','month'].includes(context.review.period) && /^\d{4}-\d{2}-\d{2}$/.test(context.review.anchor || '')) {
      review.period = context.review.period; review.anchor = context.review.anchor;
    }
    const tab = ['journal','collection','review','notes'].includes(context.tab) ? context.tab : 'journal';
    if (tab !== state.tab) await switchTab(tab, {guard:false});
    else { state.selection = typeof context.selection === 'string' ? context.selection : null; syncFilters(); await load({initial:!state.selection}); }
    if (tab === 'notes' && typeof context.notes?.id === 'string') {
      await noteController()?.open?.(context.notes.id, {editing:context.notes.editing === true});
    } else if (!['review','notes'].includes(tab)) {
      if (typeof context.selection === 'string' && data[tab].items.some(item => item.id === context.selection)) {
        state.selection = context.selection; renderList(); renderDetail();
      }
      if (context.editing === 'edit' && selected() && !selected().readonly) await editItem(selected());
      else if (context.editing === 'new' && ['journal','collection'].includes(tab)) await editItem();
      else if (context.importOpen === true && ['journal','collection'].includes(tab)) openImport();
    }
  }
  taxonomy().then(async () => { await restoreLanguageContext(window.AtlasI18n?.context); }); setInterval(poll, 5000);
})();
