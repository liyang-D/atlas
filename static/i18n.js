'use strict';

(() => {
  const language = document.documentElement.lang.toLowerCase().startsWith('en') ? 'en' : 'zh';
  const catalog = Object.create(null);
  const interpolate = (value, params = {}) => String(value).replace(/\{(\w+)\}/g, (match, key) => Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match);
  function register(values) { if (values && typeof values === 'object') Object.assign(catalog, values); }
  function t(key, params) { return interpolate(language === 'en' && Object.prototype.hasOwnProperty.call(catalog, key) ? catalog[key] : key, params); }
  register({
    '‹ 返回清单':'‹ Back to collection','⌘S 保存':'⌘S Save','★ 收藏':'★ Favourite',
    '上一周期':'Previous period','下一周期':'Next period','今天':'Today','从':'From','至':'To',
    '从聊天或文件导入':'Import from a chat or file','任一':'Any','任一匹配':'Match any','便签':'Notes','保存':'Save',
    '全部':'All','全部包含':'Match all','全部日期':'All dates','关联资料':'Linked sources','分钟':'Minutes',
    '列表':'List','列表视图':'List view','删除':'Delete','刷新':'Refresh','加入清单':'Add to collection',
    '单位':'Unit','单位名称':'Unit name','取消':'Cancel','只看收藏':'Favourites only','名称':'Name',
    '周':'Week','周期':'Period','周期复盘':'Reflection','回顾':'Review','回顾日期':'Review date','填入示例':'Use example',
    '复盘':'Reviewed','多':'More','如：第一季、前十讲':'e.g. season one, first ten lessons','完成与整理':'Completed & collected',
    '完成日期':'Completion date','导入内容':'Import content','导入预览':'Import preview','少':'Less',
    '展开筛选':'Show filters','展开筛选栏':'Show filters','应用首页':'Apps home','当前进度':'Current progress',
    '总量':'Total','批量导入':'Import','拖动调整宽度，双击恢复默认':'Drag to resize; double-click to reset',
    '按列排序':'Sort by column','按名称排序':'Sort by name','按添加时间排序':'Sort by date added',
    '按状态排序':'Sort by status','按类别排序':'Sort by category','按进度排序':'Sort by progress','搜索':'Search',
    '收获：这段时间留下了什么？\n问题：还有什么没想明白？\n下一步：想继续做什么？':'What did you learn?\nWhat remains unclear?\nWhat would you like to do next?',
    '收藏':'Favourite','收起筛选栏':'Hide filters','改为升序':'Sort ascending','新增':'New','新增日记':'New journal entry',
    '新增条目':'New item','日':'Day','日期':'Date','日期范围':'Date range','日记':'Journal','显示设置':'Display settings',
    '更多':'More','最近修改':'Recently updated','月':'Month','未修改':'No changes','未知可留空':'Leave blank if unknown',
    '本期完成':'Completed this period','本期整理的资料':'Sources collected','本期统计':'Period summary','本期记录':'Entries',
    '条目列表':'Items','来源索引，用逗号或换行分隔':'Source references, separated by commas or new lines',
    '标签':'Tags','标题':'Title','校验并预览':'Validate & preview',
    '完成日历':'Completion calendar',
    '每日完成项目数量日历，点击每日格子查看当天，点击空白返回本周':'Daily completed items. Select a day; select a gap to return to the week.',
    '每日用时':'Daily time','每日用时，点击柱形或日期查看当天，点击空白返回本周':'Daily time. Select a column or date to view a day; select a gap to return to the week.',
    '每行：名称 | 链接':'One per line: label | link','添加时间':'Date added','清单':'Collection','清单排序':'Sort collection',
    '清单条目':'Collection items','清单浏览':'Browse collection','清单视图':'Collection view','清单还是空的':'Your collection is empty',
    '清空':'Clear','清空日期':'Clear dates','状态':'Status','用时（分钟，可选）':'Time (minutes, optional)',
    '用逗号分隔':'Separate with commas','看板':'Board','看板视图':'Board view','确认导入':'Import',
    '秒（时长）':'Seconds (duration)','章':'Chapters','笔记':'Notes','类别':'Category',
    '粘贴 atlas-import/v2 格式的 JSON；每条记录需要唯一 UUID。':'Paste atlas-import/v2 JSON. Each item needs a unique UUID.',
    '编辑':'Edit','网格':'Grid','网格视图':'Grid view','自定义':'Custom','范围':'Scope','记录':'Entry',
    '记录日历，点击每日格子查看当天，点击空白返回本周':'Activity calendar. Select a day; select a gap to return to the week.',
    '讲、次、节…':'Lessons, sessions…','调整侧栏宽度':'Resize sidebar','资料':'Sources',
    '返回':'Back','返回应用首页':'Back to apps','进度':'Progress','进度按完成比例排序，未知进度排后':'Sort by completion ratio; unknown progress is last',
    '进行中':'In progress','选择 JSON 文件':'Choose a JSON file',
    '选择 JSON 文件或粘贴内容，再校验预览。每批最多 500 条、1 MB，只新增记录；已有 ID 跳过，不覆盖。':'Choose a JSON file or paste content, then preview. Up to 500 items / 1 MB. Existing IDs are skipped, never overwritten.',
    '选择一个条目':'Select an item','选择文件或粘贴 JSON':'Choose a file or paste JSON','链接':'Links','集':'Episodes','页':'Pages',
    '页面':'Pages','领域可交叉，不相加':'Domains overlap; totals are not additive','领域':'Domains','领域（必填，可多选）':'Domains (required, select one or more)','领域用时':'Time by domain','颜色深浅对应数量：0、1、2、3、4项及以上':'Colour intensity: 0, 1, 2, 3, 4 or more items',
    '请先保存或取消当前修改，再切换语言。':'Save or cancel your current changes before switching language.',
    '语言设置未能保存，请重试。':'Language could not be saved. Please try again.',
    '暂时无法切换语言。':'Language could not be changed.',
    '领域应为非空的单行文字。':'Domains must be non-empty, single-line text.',
    '请至少选择一个领域；domains 使用非空文字数组。':'Choose at least one domain; domains must be a non-empty array of text.',
    '请至少选择一个领域；缺少 domains。':'Choose at least one domain; the domains field is missing.',
    '请只使用 domains，不同时提交 domain。':'Use domains only; do not also provide domain.',
    'domain 领域筛选使用文字或文字数组。':'Domain filters must use text or an array of text.',
  });
  let context = null;
  try { const value = sessionStorage.getItem('atlas-language-context'); sessionStorage.removeItem('atlas-language-context'); if (value) { const parsed = JSON.parse(value); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) context = parsed; } } catch (_) { /* Storage may be unavailable; language still works. */ }
  function error(value) {
    const message = String(value?.message || value || '');
    if (language !== 'en' || !/[\u3400-\u9fff]/.test(message)) return message;
    const translated = t(message); if (translated !== message) return translated;
    const fields = [
      [/^(.+) 应为文字或空值。$/, '$1 must be text or empty.'], [/^(.+) 应为文字。$/, '$1 must be text.'],
      [/^(.+) 应为非负有限数字或 null。$/, '$1 must be a non-negative number or null.'],
      [/^(.+) 使用 YYYY-MM-DD。$/, '$1 must use YYYY-MM-DD.'], [/^(.+) 不是有效日期。$/, '$1 is not a valid date.'],
      [/^(.+) 应为列表。$/, '$1 must be a list.'], [/^(.+) 应为 UUID。$/, '$1 must be a UUID.'],
      [/^(.+) 是领域，请放在领域中，不重复作为标签。$/, '$1 is a domain. Add it to domains rather than tags.'],
      [/^条目不存在：(.*)$/, 'Item not found: $1'], [/^便签不存在：(.*)$/, 'Note not found: $1'],
      [/^请求失败（(\d+)）$/, 'Request failed ($1)'],
    ];
    for (const [pattern, replacement] of fields) if (pattern.test(message)) return message.replace(pattern, replacement);
    return 'Could not complete the request. Check the input and try again.';
  }
  function translatePage() {
    for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.getAttribute('data-i18n'));
    for (const attr of ['title', 'aria-label', 'placeholder']) for (const node of document.querySelectorAll('[data-i18n-' + attr + ']')) node.setAttribute(attr, t(node.getAttribute('data-i18n-' + attr)));
    if (language === 'en') { const rule = document.getElementById('tag-filter-rule'); if (rule) rule.textContent = 'Match all'; }
    const mac = /Mac|iPhone|iPad|iPod/.test(window.navigator?.platform || window.navigator?.userAgent || '');
    for (const shortcut of document.querySelectorAll('.desktop-shortcut')) shortcut.textContent = `${mac ? '⌘' : 'Ctrl+'}S ${t('保存')}`;
    const button = document.getElementById('language-switch');
    if (button) { button.textContent = language === 'en' ? '中' : 'EN'; button.title = language === 'en' ? '切换到中文' : 'Switch to English'; button.setAttribute('aria-label', button.title); button.setAttribute('lang', language === 'en' ? 'zh' : 'en'); }
  }
  let changing = false;
  async function switchLanguage() {
    if (changing) return false;
    changing = true;
    const button = document.getElementById('language-switch'), status = document.getElementById('language-status');
    if (button) button.disabled = true;
    const report = message => { if (status) { status.textContent = message; status.hidden = !message; } };
    report('');
    try {
      await window.atlasFlushBeforeQuit?.();
      if (window.atlasHasUnsavedChanges?.()) { report(t('请先保存或取消当前修改，再切换语言。')); return false; }
      const session = await fetch('/api/session', {cache:'no-store'});
      if (!session.ok) throw new Error(t('语言设置未能保存，请重试。'));
      const {token} = await session.json();
      const response = await fetch('/api/preferences', {method:'PUT', cache:'no-store', headers:{'Content-Type':'application/json', 'X-Atlas-Token':token}, body:JSON.stringify({language:language === 'en' ? 'zh' : 'en'})});
      if (!response.ok) { let result; try { result = await response.json(); } catch (_) {} throw new Error(error(result?.error || t('语言设置未能保存，请重试。'))); }
      // Keep location and filters without serialising form drafts or record contents.
      try { const value = window.atlasLanguageContext?.(); if (value) sessionStorage.setItem('atlas-language-context', JSON.stringify(value)); } catch (_) {}
      window.location.reload(); return true;
    } catch (cause) { report(error(cause.message || t('暂时无法切换语言。'))); return false; }
    finally { changing = false; if (button) button.disabled = false; }
  }
  window.AtlasI18n = Object.freeze({register,t,error,translatePage,switchLanguage,context,language,locale:language === 'en' ? 'en-GB' : 'zh-CN',isEnglish:language === 'en'});
  function start() { translatePage(); document.getElementById('language-switch')?.addEventListener('click', switchLanguage); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true}); else start();
})();
