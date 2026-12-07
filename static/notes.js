'use strict';

(() => {
  window.AtlasI18n?.register({
  " [代码] ": " [Code] ",
  "未命名便签": "Untitled note",
  "便签需要页面容器和 API。": "Notes need a container and an API.",
  "便签": "Notes",
  "搜索便签": "Search notes",
  "标签": "Tags",
  "领域": "Domains",
  "领域（必填）": "Domains (required)",
  "便签领域": "Note domains",
  "添加领域": "Add domains",
  "任一匹配": "Match any",
  "请选择至少一个领域。": "Choose at least one domain.",
  "上传领域": "Upload domains",
  "文件自有领域优先": "Domains in each file take precedence",
  "选择文件": "Choose files",
  "取消上传": "Cancel upload",
  "全部": "All",
  "全部包含": "Match all",
  "便签时间排序": "Sort notes by edit time",
  "最近编辑": "Recently edited",
  "最早编辑": "Oldest edited",
  "便签视图": "Notes view",
  "网格视图": "Grid view",
  "列表视图": "List view",
  "上传": "Upload",
  "新增": "New",
  "上传 Markdown 便签": "Upload Markdown notes",
  "便签板": "Notes board",
  "视图已切换，暂未保存偏好。": "View changed; preference could not be saved.",
  "还没有便签": "No notes yet",
  "写一条": "Write a note",
  "便签内容": "Note content",
  "返回便签": "Back to notes",
  "重试保存": "Retry save",
  "编辑": "Edit",
  "删除": "Delete",
  "放弃修改": "Discard changes",
  "标题": "Title",
  "便签标题": "Note title",
  "便签标签": "Note tags",
  "用逗号分隔": "Separate with commas",
  "Markdown 正文": "Markdown content",
  "记下一点想法…": "Write down an idea…",
  "Markdown 预览": "Markdown preview",
  "这条便签已在别处修改": "This note was changed elsewhere",
  "对照最新内容": "Compare latest",
  "使用最新版本": "Use latest version",
  "保留我的版本": "Keep my version",
  "关联日记时间轴": "Linked journal timeline",
  "添加标签": "Add tags",
  "清空": "Clear",
  "暂时无法读取便签。": "Notes could not be loaded.",
  " 条": " notes",
  "没有匹配的便签": "No matching notes",
  "预览": "Preview",
  "已保存": "Saved",
  "尚未保存": "Not saved",
  "请保留标题或正文": "Keep a title or some content",
  "有冲突，草稿已保留": "Conflict; draft kept",
  "未保存": "Unsaved",
  "便签已有其他修改，请先对照。": "This note was changed elsewhere. Compare versions first.",
  "请保留标题或正文。": "Keep a title or some content.",
  "保存中…": "Saving…",
  "保存失败，草稿已保留": "Save failed; draft kept",
  "请先完成标签输入。": "Finish entering the tag first.",
  "便签尚未保存。": "The note has not been saved.",
  "暂时无法保存，草稿已保留": "Could not save; draft kept",
  "草稿已保留，请选择版本": "Draft kept; choose a version",
  "暂时无法保存。": "Could not save.",
  "暂时无法读取最新版本。": "The latest version could not be loaded.",
  "放弃这次未保存的修改？": "Discard these unsaved changes?",
  "放弃这条未保存的便签？": "Discard this unsaved note?",
  "删除这条便签？": "Delete this note?",
  "暂时无法删除。": "Could not delete the note.",
  "一次最多上传 50 个 Markdown 文件。": "Upload up to 50 Markdown files at a time.",
  "请选择 Markdown 或 TXT 文件。": "Choose Markdown or TXT files.",
  "上传文件合计不能超过 1 MB。": "Uploaded files must total no more than 1 MB.",
  " 不是有效的 UTF-8 文本。": " is not valid UTF-8 text.",
  " 文件内容过长。": " contains too much text.",
  "上传内容合计不能超过 1 MB。": "Uploaded content must total no more than 1 MB.",
  "正在上传…": "Uploading…",
  "已导入 ": "Imported ",
  " 条便签": " notes",
  "1 条便签": "1 note",
  "{count} 条便签": "{count} notes",
  "已导入 1 条便签": "Imported 1 note",
  "已导入 {count} 条便签": "Imported {count} notes"
});
  const t = (key, params = {}) => window.AtlasI18n?.t(key, params) ?? String(key).replace(/\{(\w+)\}/g, (_match, name) => String(params[name] ?? '{' + name + '}'));
  const localError = value => window.AtlasI18n?.error?.(value) ?? t(value);
  const MAX_CONTENT = 100000, MAX_MARKDOWN_SOURCE = 200000, MAX_IMPORT = 1000000;
  const unique = values => [...new Set(values.filter(value => typeof value === 'string' && value.trim()).map(value => value.trim()))];
  const parseTags = value => unique(String(value || '').split(/[,，\n]/).map(tag => tag.replace(/^#+\s*/, '').trim()));
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  const recordDomains = item => unique(Array.isArray(item?.domains) ? item.domains : item?.domain ? [item.domain] : []);
  const values = item => ({title:item?.title || '', content:item?.content || '', domains:recordDomains(item), tags:[...(item?.tags || [])]});
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function stamp(value) {
    if (!value || !Number.isFinite(new Date(value).getTime())) return '';
    return new Intl.DateTimeFormat('sv-SE', {timeZone:document.querySelector?.('meta[name="atlas-timezone"]')?.content || window.AtlasRuntime?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(value));
  }
  function uuid() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    const bytes = new Uint8Array(16);
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
    else for (let i=0;i<bytes.length;i++) bytes[i] = Math.floor(Math.random()*256);
    bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2,'0')).join('');
    return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
  }
  function safeURL(value) {
    return /^(https?:\/\/|\/|file:\/\/)/i.test(value) && !/[\u0000-\u001f]/.test(value) ? value : null;
  }
  function inline(parent, text, openLink) {
    const pattern = /(\x60[^\x60\n]+\x60|\[[^\]\n]+\]\([^\s)]+\)|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_)/g;
    let previous = 0;
    for (const match of text.matchAll(pattern)) {
      if (match.index > previous) parent.append(document.createTextNode(text.slice(previous,match.index)));
      const token = match[0]; let child;
      if (token[0] === '\x60') child = element('code','',token.slice(1,-1));
      else if (token.startsWith('**') || token.startsWith('__')) child = element('strong','',token.slice(2,-2));
      else if (token[0] === '*' || token[0] === '_') child = element('em','',token.slice(1,-1));
      else {
        const parts = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/),url = parts && safeURL(parts[2]);
        child = element(url ? 'a' : 'span','',parts?.[1] || token);
        if (url && openLink) {
          child.href = url; child.addEventListener('click',event => { event.preventDefault(); openLink(url); });
        } else if (url && /^https?:\/\//i.test(url)) {
          child.href = url; child.target = '_blank'; child.rel = 'noopener noreferrer';
        } else child = element('span','',parts?.[1] || token);
      }
      parent.append(child); previous = match.index + token.length;
    }
    if (previous < text.length) parent.append(document.createTextNode(text.slice(previous)));
  }
  function markdown(target, text, openLink) {
    target.replaceChildren();
    const lines = String(text || '').replace(/\r\n?/g,'\n').split('\n');
    let index = 0;
    const special = line => /^#{1,6}\s|^>\s?|^\s*[-*+]\s+|^\s*\d+[.)]\s+|^\x60{3}|^~~~|^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line);
    while (index < lines.length) {
      const line = lines[index];
      if (!line.trim()) { index++; continue; }
      const fence = line.match(/^\s*(\x60{3,}|~~~+)(.*)$/);
      if (fence) {
        const content = []; index++;
        while (index < lines.length && !lines[index].trimStart().startsWith(fence[1])) content.push(lines[index++]);
        if (index < lines.length) index++;
        const pre = element('pre'); pre.append(element('code','',content.join('\n'))); target.append(pre); continue;
      }
      const heading = line.match(/^(#{1,6})\s+(.+)$/);
      if (heading) { const node = element('h'+heading[1].length); inline(node,heading[2],openLink);target.append(node);index++;continue; }
      if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) {target.append(element('hr'));index++;continue;}
      if (/^>\s?/.test(line)) {
        const content = [];
        while (index < lines.length && /^>\s?/.test(lines[index])) content.push(lines[index++].replace(/^>\s?/,''));
        const node = element('blockquote'); inline(node,content.join('\n'),openLink);target.append(node);continue;
      }
      if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) {
        const list = element(/^\s*\d/.test(line)?'ol':'ul');
        while (index < lines.length && /^\s*(?:[-*+]|\d+[.)])\s+/.test(lines[index])) {
          const node = element('li'), content = lines[index++].replace(/^\s*(?:[-*+]|\d+[.)])\s+/,'').replace(/^\[([ xX])\]\s*/,(_,checked)=>checked===' '?'☐ ':'☑ ');
          inline(node,content,openLink);list.append(node);
        }
        target.append(list);continue;
      }
      if (index+1 < lines.length && line.includes('|') && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[index+1]) && lines[index+1].includes('-')) {
        const table=element('table'), head=element('thead'), body=element('tbody');
        const row = (source,tag) => { const tr=element('tr'); for(const cell of source.replace(/^\s*\||\|\s*$/g,'').split('|')) {const td=element(tag);inline(td,cell.trim(),openLink);tr.append(td);}return tr;};
        head.append(row(line,'th'));index+=2;
        while(index<lines.length && lines[index].includes('|') && lines[index].trim())body.append(row(lines[index++],'td'));
        table.append(head,body);const wrap=element('div','notes-table');wrap.append(table);target.append(wrap);continue;
      }
      const content = [line]; index++;
      while (index < lines.length && lines[index].trim() && !special(lines[index])) content.push(lines[index++]);
      const node=element('p');inline(node,content.join('\n'),openLink);target.append(node);
    }
  }
  function snippet(content) {
    return String(content || '').replace(/^---\n[\s\S]*?\n---\n/,'').replace(/\x60{3}[\s\S]*?\x60{3}|~~~[\s\S]*?~~~/g,t(' [代码] ')).replace(/!\[([^\]]*)\]\([^)]+\)/g,'$1').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/^[#>*+\-\s\d.)]+/gm,'').replace(/[\x60*_~]/g,'').replace(/\s+/g,' ').trim().slice(0,210);
  }
  function title(item) { return item.title || snippet(item.content).slice(0,38) || t('未命名便签'); }

  function create(root, options) {
    if (!root || typeof options?.api !== 'function') throw new Error(t('便签需要页面容器和 API。'));
    let shown=false,dead=false,items=[],revision=null,tags=[],domains=[],filterDomains=[],filterTags=[],query='',order='desc',loadEpoch=0;
    let current=null,draftID=null,baseline=values(null),editing=false,saving=null,operation=false,blocked=false,error=null,conflictLatest=null;
    let saveTimer,searchTimer,lastSaveFailure=null,operationPromise=null,tagSignature='',domainSignature='',boardSignature='';
    let view='grid',viewTouched=false,preferenceRead=null,preferenceSave=Promise.resolve();
    const globalDisposers=[];
    const shell=element('section','notes-workspace');shell.setAttribute('aria-label',t('便签'));
    const browse=element('div','notes-browse'), toolbar=element('div','notes-toolbar'), search=element('input','notes-search');
    search.type='search';search.placeholder=t('搜索便签');search.setAttribute('aria-label',t('搜索便签'));search.maxLength=300;
    const tagPicker=element('details','notes-tag-picker'),tagSummary=element('summary'),tagLabel=element('span','',t('标签')),tagCount=element('span','notes-tag-count',t('全部')),tagRule=element('span','filter-rule',t('全部包含'));
    tagSummary.append(tagLabel,tagCount,tagRule);tagPicker.append(tagSummary);const tagOptions=element('div','notes-tag-options');tagPicker.append(tagOptions);
    const domainPicker=element('details','notes-tag-picker notes-domain-picker'),domainSummary=element('summary'),domainCount=element('span','notes-tag-count',t('全部'));
    domainSummary.append(element('span','',t('领域')),domainCount,element('span','filter-rule filter-rule-any',t('任一匹配')));domainPicker.append(domainSummary);
    const domainOptions=element('div','notes-tag-options');domainPicker.append(domainOptions);
    const sort=element('select','notes-sort');sort.setAttribute('aria-label',t('便签时间排序'));
    for(const [value,label] of [['desc',t('最近编辑')],['asc',t('最早编辑')]]) {const opt=element('option','',label);opt.value=value;sort.append(opt);}sort.value='desc';
    function button(label,cls,action) {const node=element('button',cls,label);node.type='button';node.addEventListener('click',action);return node;}
    function actionIcon(node,label,kind) {
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      for(const [name,value] of Object.entries({viewBox:'0 0 24 24',width:'18',height:'18',fill:'none',stroke:'currentColor','stroke-width':'1.65','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(name,value);
      const paths={back:['M19 12H5','m12 19-7-7 7-7'],upload:['M12 16V3','m7 8 5-5 5 5','M4 16v5h16v-5'],add:['M12 5v14','M5 12h14'],edit:['M12 20h9','m16.5 3.5 4 4L8 20l-5 1 1-5Z','m14 6 4 4'],preview:['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z','M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0'],remove:['M3 6h18','M9 6V3h6v3','m5 6 1 15h12l1-15','M10 10v7','M14 10v7'],grid:['M3 3h7v7H3Z','M14 3h7v7h-7Z','M3 14h7v7H3Z','M14 14h7v7h-7Z'],list:['M8 6h13','M8 12h13','M8 18h13','M3 6h.01','M3 12h.01','M3 18h.01']};
      for(const value of paths[kind]){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',value);svg.append(path);}
      node.replaceChildren(svg);node.setAttribute('aria-label',label);node.title=label;
    }
    function actionButton(label,cls,action,kind) {const node=button('',cls+' notes-icon-button',action);actionIcon(node,label,kind);return node;}
    const viewSwitch=element('div','notes-view-switch');viewSwitch.setAttribute('role','group');viewSwitch.setAttribute('aria-label',t('便签视图'));
    const gridView=actionButton(t('网格视图'),'notes-view-button',()=>setView('grid'),'grid'),listView=actionButton(t('列表视图'),'notes-view-button',()=>setView('list'),'list');
    viewSwitch.append(gridView,listView);
    const upload=actionButton(t('上传'),'notes-toolbar-button',()=>{uploadOptions.hidden=!uploadOptions.hidden;if(!uploadOptions.hidden)uploadDomainsEditor?.focus();},'upload'),add=actionButton(t('新增'),'notes-toolbar-button notes-add',()=>openNew(),'add');
    const files=element('input','notes-file');files.type='file';files.accept='.md,.markdown,.txt,text/markdown,text/plain';files.multiple=true;files.hidden=true;files.setAttribute('aria-label',t('上传 Markdown 便签'));
    const count=element('span','notes-count');
    toolbar.append(search,domainPicker,tagPicker,sort,viewSwitch,count,upload,add,files);
    const uploadOptions=element('div','notes-upload-options');uploadOptions.hidden=true;
    const uploadLabel=element('label','',t('上传领域')),uploadDomains=element('input','notes-upload-domains');uploadDomains.id='notes-upload-domains';uploadLabel.setAttribute('for',uploadDomains.id);uploadDomains.setAttribute('aria-label',t('上传领域'));uploadDomains.autocomplete='off';uploadLabel.title=t('文件自有领域优先');
    const chooseFiles=button(t('选择文件'),'notes-toolbar-button',()=>files.click()),cancelUpload=button('×','notes-toolbar-button',()=>{uploadOptions.hidden=true;});cancelUpload.setAttribute('aria-label',t('取消上传'));
    uploadOptions.append(uploadLabel,uploadDomains,chooseFiles,cancelUpload);
    const board=element('div','notes-board');board.setAttribute('role','list');board.setAttribute('aria-label',t('便签板'));
    function setView(next,persist=true) {
      if(next!=='grid'&&next!=='list')return;
      view=next;board.dataset.view=view;
      gridView.setAttribute('aria-pressed',String(view==='grid'));listView.setAttribute('aria-pressed',String(view==='list'));
      if(!persist)return;
      viewTouched=true;
      preferenceSave=preferenceSave.then(()=>options.api('/api/preferences',{method:'PUT',body:JSON.stringify({notesView:next})})).catch(()=>{if(!dead)message(t('视图已切换，暂未保存偏好。'),true);});
    }
    function loadView() {
      if(!preferenceRead)preferenceRead=options.api('/api/preferences').then(result=>{if(!dead&&!viewTouched)setView(result.notesView,false);}).catch(()=>{});
      return preferenceRead;
    }
    setView('grid',false);
    const notice=element('p','notes-notice');notice.hidden=true;notice.setAttribute('role','status');
    const empty=element('div','notes-empty');empty.hidden=true;
    const emptyLabel=element('p','',t('还没有便签')),emptyAdd=button(t('写一条'),'notes-empty-add',()=>openNew());empty.append(emptyLabel,emptyAdd);
    browse.append(toolbar,uploadOptions,notice,board,empty);
    const editor=element('section','notes-editor');editor.hidden=true;editor.setAttribute('aria-label',t('便签内容'));
    const editorHead=element('header','notes-editor-header'),back=actionButton(t('返回便签'),'notes-back',()=>leaveEditor(),'back'),editorActions=element('div','notes-editor-actions');
    const updated=element('time','notes-updated'),status=element('span','notes-save-status');status.setAttribute('role','status');
    const retry=button(t('重试保存'),'notes-retry',()=>retrySave());retry.hidden=true;
    const mode=actionButton(t('编辑'),'notes-edit-toggle',()=>toggleMode(),'edit'),remove=actionButton(t('删除'),'notes-delete',()=>runOperation(deleteNote),'remove'),discard=button(t('放弃修改'),'notes-discard',()=>discardChanges());discard.hidden=true;
    editorActions.append(updated,status,retry,discard,mode,remove);editorHead.append(back,editorActions);
    const titleInput=element('input','notes-title-input');titleInput.type='text';titleInput.placeholder=t('标题');titleInput.setAttribute('aria-label',t('便签标题'));titleInput.maxLength=500;
    const tagsWrap=element('div','notes-editor-tags'),tagsLabel=element('label','',t('标签')),tagsInput=element('input','notes-tags-input');
    tagsLabel.setAttribute('for','notes-item-tags');tagsInput.id='notes-item-tags';tagsInput.setAttribute('aria-label',t('便签标签'));tagsInput.setAttribute('list','notes-tag-suggestions');tagsInput.placeholder=t('用逗号分隔');tagsInput.autocomplete='off';tagsWrap.append(tagsLabel,tagsInput);
    const domainsWrap=element('div','notes-editor-tags notes-editor-domains'),domainsLabel=element('label','',t('领域（必填）')),domainsInput=element('input','notes-domains-input');
    domainsLabel.setAttribute('for','notes-item-domains');domainsInput.id='notes-item-domains';domainsInput.setAttribute('aria-label',t('便签领域'));domainsInput.setAttribute('aria-required','true');domainsInput.autocomplete='off';domainsWrap.append(domainsLabel,domainsInput);
    const suggestions=element('datalist');suggestions.id='notes-tag-suggestions';
    const text=element('textarea','notes-content-input');text.setAttribute('aria-label',t('Markdown 正文'));text.placeholder=t('记下一点想法…');text.maxLength=MAX_CONTENT;text.spellcheck=false;
    const preview=element('article','notes-prose');preview.setAttribute('aria-label',t('Markdown 预览'));
    const heading=element('h2','notes-reading-title'),readingTags=element('div','notes-reading-tags');
    const fields=element('div','notes-edit-fields');fields.append(titleInput,domainsWrap,tagsWrap,text);
    const reading=element('div','notes-reading');reading.append(heading,readingTags,preview);
    const conflict=element('section','notes-conflict');conflict.hidden=true;
    const conflictTitle=element('strong','',t('这条便签已在别处修改')),conflictBody=element('pre','notes-conflict-latest'),conflictActions=element('div','notes-conflict-actions');
    const compare=button(t('对照最新内容'),'',()=>compareLatest()),useLatest=button(t('使用最新版本'),'',()=>acceptLatest()),keepMine=button(t('保留我的版本'),'',()=>keepLocal());
    useLatest.hidden=keepMine.hidden=true;conflictActions.append(compare,useLatest,keepMine);conflict.append(conflictTitle,conflictBody,conflictActions);
    const detailLayout=element('div','notes-detail-layout'),detailContent=element('div','notes-detail-content');
    detailContent.append(conflict,fields,reading);
    const referenceHost=element('aside','reference-host notes-timeline');referenceHost.hidden=true;referenceHost.setAttribute('aria-label',t('关联日记时间轴'));
    const references=window.AtlasReferences?.create(referenceHost,{type:'note',api:options.api,onOpen:(_type,item)=>options.openJournal?.(item),onBusy:()=>notify()});
    detailLayout.append(detailContent,referenceHost);editor.append(editorHead,detailLayout,suggestions);shell.append(browse,editor);root.replaceChildren(shell);
    const tagsEditor=window.SharedTagInput?.attach(tagsInput,{multiple:true,suggestions:allTags,locale:window.AtlasI18n?.language || 'zh',placeholder:t('添加标签')});
    const domainsEditor=window.SharedTagInput?.attach(domainsInput,{multiple:true,suggestions:()=>allDomains().map(domainLabel),locale:window.AtlasI18n?.language || 'zh',placeholder:t('添加领域')});
    const uploadDomainsEditor=window.SharedTagInput?.attach(uploadDomains,{multiple:true,suggestions:()=>allDomains().map(domainLabel),locale:window.AtlasI18n?.language || 'zh',placeholder:t('添加领域')});
    const canonicalDomain = value => options.canonicalDomain?.(value) || value;
    const domainLabel = value => options.domainLabel?.(value) || value;
    function domainPill(value) {return options.domainPill?.(value) || element('span','pill domain-pill',options.domainLabel?.(value)||value);}
    function onGlobal(node,type,fn) {node.addEventListener(type,fn);globalDisposers.push(()=>node.removeEventListener(type,fn));}
    function notify() {try {options.onDirty?.();}catch(_){}}
    function changed() {try {Promise.resolve(options.onChange?.()).catch(()=>{});}catch(_){}}
    function form() {return {title:titleInput.value,content:text.value,domains:unique(parseTags(domainsInput.value).map(canonicalDomain)),tags:parseTags(tagsInput.value)};}
    function nonblank(value=form()) {return !!(value.title.trim()||value.content.trim());}
    function contentDirty() {return !editor.hidden && (!!current||nonblank()) && !same(form(),baseline);}
    function dirty() {return contentDirty()||!editor.hidden&&(!!tagsEditor?.hasDraft()||!!domainsEditor?.hasDraft());}
    function hasDraft() {return dirty()||!!saving||!!lastSaveFailure;}
    function setStatus(label,failed=false) {status.textContent=localError(label);status.classList.toggle('error',failed);retry.hidden=!failed;discard.hidden=!dirty()&&!lastSaveFailure;notify();}
    function message(label='',failed=false) {notice.textContent=localError(label);notice.hidden=!label;notice.classList.toggle('error',failed);}
    function animate(node) {window.SharedAppearance?.animate?.(node);}
    function allTags() {return unique([...tags,...items.flatMap(item=>item.tags||[]),...filterTags,...(current?.tags||[]),...parseTags(tagsInput.value)]).sort((a,b)=>a.localeCompare(b,'zh-CN'));}
    function setTags(next) {tags=unique(next||[]);paintTagOptions();suggestions.replaceChildren();for(const tag of allTags()){const option=element('option');option.value=tag;suggestions.append(option);}tagsEditor?.refreshSuggestions();}
    function allDomains() {return unique([...domains,...items.flatMap(recordDomains),...filterDomains,...recordDomains(current),...parseTags(domainsInput.value)].map(canonicalDomain)).sort((a,b)=>a.localeCompare(b,'zh-CN'));}
    function setDomains(next) {domains=unique((next||[]).map(canonicalDomain));paintDomainOptions();domainsEditor?.refreshSuggestions();uploadDomainsEditor?.refreshSuggestions();}
    function paintDomainOptions() {
      const signature=JSON.stringify([allDomains(),filterDomains]);if(signature===domainSignature)return;domainSignature=signature;
      const scroll=domainOptions.scrollTop;domainOptions.replaceChildren();
      for(const domain of allDomains()) {
        const label=element('label','notes-tag-option'),input=element('input');input.type='checkbox';input.value=domain;input.checked=filterDomains.includes(domain);
        input.addEventListener('change',()=>{filterDomains=input.checked?unique([...filterDomains,domain]):filterDomains.filter(value=>value!==domain);domainCount.textContent=filterDomains.length?filterDomains.map(value=>options.domainLabel?.(value)||value).join(window.AtlasI18n?.language === 'en' ? ', ' : '、'):t('全部');refresh().catch(showError);});
        label.append(input,domainPill(domain));domainOptions.append(label);
      }
      const clear=button(t('清空'),'notes-tags-clear',()=>{filterDomains=[];domainCount.textContent=t('全部');paintDomainOptions();refresh().catch(showError);});clear.disabled=!filterDomains.length;domainOptions.append(clear);domainOptions.scrollTop=scroll;
    }
    function paintTagOptions() {
      const signature=JSON.stringify([allTags(),filterTags]);if(signature===tagSignature)return;tagSignature=signature;
      const scroll=tagOptions.scrollTop;tagOptions.replaceChildren();
      for(const tag of allTags()) {
        const label=element('label','notes-tag-option'),input=element('input');input.type='checkbox';input.value=tag;input.checked=filterTags.includes(tag);
        input.addEventListener('change',()=>{filterTags=input.checked?unique([...filterTags,tag]):filterTags.filter(value=>value!==tag);tagCount.textContent=filterTags.length?filterTags.join(window.AtlasI18n?.language === 'en' ? ', ' : '、'):t('全部');refresh().catch(showError);});
        label.append(input,element('span','',tag));tagOptions.append(label);
      }
      const clear=button(t('清空'),'notes-tags-clear',()=>{filterTags=[];tagCount.textContent=t('全部');paintTagOptions();refresh().catch(showError);});clear.disabled=!filterTags.length;tagOptions.append(clear);tagOptions.scrollTop=scroll;
    }
    function showError(cause) {if(!dead)message(cause.message||t('暂时无法读取便签。'),true);}
    function paintBoard() {
      const signature=JSON.stringify([items,query,filterTags,filterDomains]);if(signature===boardSignature){paintTagOptions();paintDomainOptions();return;}boardSignature=signature;
      const scroll=board.scrollTop;board.replaceChildren();count.textContent=window.AtlasI18n?.language === 'en' ? items.length===1?t('1 条便签'):t('{count} 条便签',{count:items.length}) : items.length+t(' 条');
      empty.hidden=!!items.length;emptyLabel.textContent=query||filterTags.length||filterDomains.length?t('没有匹配的便签'):t('还没有便签');emptyAdd.hidden=!!query||!!filterTags.length||!!filterDomains.length;
      for(const item of items) {
        const card=button('','notes-card',()=>openExisting(item.id).catch(showError));card.setAttribute('aria-label',title(item));
        let tone=0;for(const char of item.id||'')tone=(tone+char.charCodeAt(0))%4;card.dataset.tone=String(tone);
        const body=element('div','notes-card-body');body.append(element('h3','notes-card-title',title(item)),element('p','notes-card-excerpt',snippet(item.content)));
        const bottom=element('div','notes-card-bottom'),pills=element('div','notes-card-tags');
        for(const domain of recordDomains(item))pills.append(domainPill(domain));
        for(const tag of item.tags||[])pills.append(element('span','notes-tag',tag));
        const time=element('time','notes-card-time',stamp(item.updated_at));time.dateTime=item.updated_at||'';
        bottom.append(pills,time);card.append(body,bottom);const slot=element('div','notes-card-slot');slot.setAttribute('role','listitem');slot.append(card);board.append(slot);
      }
      board.scrollTop=scroll;paintTagOptions();paintDomainOptions();
    }
    async function refresh() {
      if(dead||!shown||saving||operation||references?.busy()||dirty())return;
      const epoch=++loadEpoch,params=new URLSearchParams();
      if(query)params.set('q',query);params.set('order',order);for(const tag of filterTags)params.append('tag',tag);for(const domain of filterDomains)params.append('domain',domain);
      const result=await options.api('/api/notes?'+params);
      if(dead||!shown||epoch!==loadEpoch||dirty()||saving||operation)return;
      items=result.items||[];revision=result.revision;paintBoard();
      if(current&&!editor.hidden) {
        const latest=await options.api('/api/notes/'+encodeURIComponent(current.id));
        if(dead||epoch!==loadEpoch||dirty()||saving||operation)return;
        revision=latest.revision;current=latest.item;baseline=values(current);writeFields(baseline);paintReader();paintStamp();paintReferences();
      }
    }
    function writeFields(value) {titleInput.value=value.title; text.value=value.content; if(domainsEditor)domainsEditor.setValues(value.domains.map(domainLabel));else domainsInput.value=value.domains.map(domainLabel).join('，'); if(tagsEditor)tagsEditor.setValues(value.tags);else tagsInput.value=value.tags.join('，');}
    function paintStamp() {updated.dateTime=current?.updated_at||'';updated.textContent=stamp(current?.updated_at);updated.hidden=!current?.updated_at;}
    function paintReader() {
      const value=form();heading.textContent=value.title||snippet(value.content).slice(0,38)||t('未命名便签');
      readingTags.replaceChildren();for(const domain of value.domains)readingTags.append(domainPill(domain));for(const tag of value.tags)readingTags.append(element('span','notes-tag',tag));
      markdown(preview,value.content,options.openLink);
    }
    function paintReferences() {
      const available=!!references&&!!current?.id&&!editor.hidden;
      detailLayout.classList.toggle('has-timeline',available);
      if(available)references.show(current);else {references?.hide();referenceHost.hidden=true;}
    }
    function paintMode() {
      fields.hidden=!editing;reading.hidden=editing;actionIcon(mode,editing?t('预览'):t('编辑'),editing?'preview':'edit');mode.setAttribute('aria-pressed',String(editing));
      paintReader();paintStamp();paintReferences();remove.hidden=!current&&!nonblank();
    }
    function resetConflict() {blocked=false;error=null;lastSaveFailure=null;conflictLatest=null;conflict.hidden=true;conflictBody.textContent='';useLatest.hidden=keepMine.hidden=true;compare.hidden=false;retry.hidden=true;}
    async function openExisting(id) {
      if(operation)return;
      if(current?.id===id&&!editor.hidden)return;
      await flush();
      const epoch=++loadEpoch,result=await options.api('/api/notes/'+encodeURIComponent(id));
      if(dead||!shown||epoch!==loadEpoch)return;
      current=result.item;revision=result.revision;draftID=null;baseline=values(current);writeFields(baseline);editing=false;resetConflict();
      browse.hidden=true;editor.hidden=false;setStatus(t('已保存'));paintMode();animate(editor);
    }
    async function openNew() {
      if(operation)return;
      try {await flush();if(dead)return;if(!revision)await refresh();current=null;draftID=uuid();baseline={...values(null),domains:[...filterDomains]};writeFields(baseline);editing=true;resetConflict();browse.hidden=true;editor.hidden=false;setStatus('');paintMode();titleInput.focus();animate(editor);}catch(cause){showError(cause);}
    }
    function toggleMode() {editing=!editing;paintMode();if(editing)text.focus();animate(editing?fields:reading);}
    async function leaveEditor() {
      try {await flush();if(dead)return;editor.hidden=true;browse.hidden=false;references?.hide();current=null;draftID=null;resetConflict();notify();await refresh();animate(board);}catch(cause){setStatus(cause.message||t('尚未保存'),true);}
    }
    function schedule() {
      clearTimeout(saveTimer);lastSaveFailure=null;remove.hidden=!current&&!nonblank();
      if(!nonblank()) {setStatus(current&&dirty()?t('请保留标题或正文'):'',!!current&&dirty());notify();return;}
      if(!form().domains.length){setStatus(t('请选择至少一个领域。'));notify();return;}
      setStatus(blocked?t('有冲突，草稿已保留'):t('未保存'),blocked);
      if(!blocked&&shown)saveTimer=setTimeout(()=>save().catch(()=>{}),700);
    }
    async function save() {
      clearTimeout(saveTimer);
      if(dead)return;
      if(saving)return saving;
      if(blocked)throw error||new Error(t('便签已有其他修改，请先对照。'));
      if(!contentDirty())return;
      if(!nonblank()){const cause=new Error(t('请保留标题或正文。'));lastSaveFailure=cause;setStatus(cause.message,true);throw cause;}
      if(!form().domains.length){const cause=new Error(t('请选择至少一个领域。'));lastSaveFailure=cause;setStatus(cause.message,true);if(domainsEditor)domainsEditor.focus();else domainsInput.focus();throw cause;}
      const snapshot=form(),id=current?.id||draftID||(draftID=uuid()),wasNew=!current,operationRevision=revision;
      setStatus(t('保存中…'));lastSaveFailure=null;
      saving=(async()=>{
        await Promise.resolve();
        try {
          const result=await options.api(wasNew?'/api/notes':'/api/notes/'+encodeURIComponent(id),{method:wasNew?'POST':'PATCH',body:JSON.stringify(wasNew?{item:{id,...snapshot},revision:operationRevision}:{changes:snapshot,revision:operationRevision})});
          if(dead)return;
          current=result.item;revision=result.revision;baseline=snapshot;draftID=null;resetConflict();
          const index=items.findIndex(item=>item.id===current.id);if(index<0)items.unshift(current);else items[index]=current;
          paintStamp();paintReferences();setStatus(dirty()?t('未保存'):t('已保存'));changed();
        } catch(cause) {
          if(!dead){error=cause;lastSaveFailure=cause;blocked=cause.status===409;conflict.hidden=!blocked;setStatus(blocked?t('有冲突，草稿已保留'):t('保存失败，草稿已保留'),true);}
          throw cause;
        } finally {saving=null;notify();if(!dead&&contentDirty()&&!blocked&&!lastSaveFailure&&shown)saveTimer=setTimeout(()=>save().catch(()=>{}),100);}
      })();
      return saving;
    }
    async function flush() {
      clearTimeout(saveTimer);
      await preferenceSave;
      await references?.flush();
      if(operationPromise)await operationPromise;
      // The editor remains usable during a pending save. Drain tags typed while
      // awaiting that save as well as committed title/body changes before leaving.
      while(!dead) {
        if(!editor.hidden){tagsEditor?.flush();domainsEditor?.flush();}
        clearTimeout(saveTimer);
        if(!editor.hidden&&domainsEditor?.hasDraft())throw new Error(t('请选择至少一个领域。'));
        if(!editor.hidden&&tagsEditor?.hasDraft())throw new Error(t('请先完成标签输入。'));
        if(saving){await saving;continue;}
        if(!contentDirty())break;
        await save();if(blocked)throw error;
      }
      if(blocked)throw error||new Error(t('便签尚未保存。'));
    }
    async function retrySave() {try {if(blocked){await compareLatest();return;}lastSaveFailure=null;await flush();}catch(cause){setStatus(cause.message||t('暂时无法保存，草稿已保留'),true);}}
    async function compareLatest() {
      if(!blocked)return;
      try {
        const id=current?.id||draftID,result=await options.api('/api/notes/'+encodeURIComponent(id));
        if(dead)return;
        conflictLatest=result;
        if(same(values(result.item),form())) {
          current=result.item;revision=result.revision;baseline=form();draftID=null;resetConflict();paintStamp();setStatus(t('已保存'));changed();return;
        }
        conflictBody.textContent=(result.item.title||t('未命名便签'))+'\n\n'+result.item.content;
        useLatest.hidden=keepMine.hidden=false;compare.hidden=true;setStatus(t('草稿已保留，请选择版本'));
      } catch(cause) {
        if(!current&&cause.status===404) {
          try {const result=await options.api('/api/notes?order=desc');revision=result.revision;blocked=false;error=null;conflict.hidden=true;lastSaveFailure=null;await flush();return;}
          catch(next){setStatus(next.message||t('暂时无法保存。'),true);return;}
        }
        setStatus(cause.message||t('暂时无法读取最新版本。'),true);
      }
    }
    function acceptLatest() {
      if(!conflictLatest)return;
      current=conflictLatest.item;revision=conflictLatest.revision;baseline=values(current);writeFields(baseline);draftID=null;resetConflict();paintMode();setStatus(t('已保存'));
    }
    async function keepLocal() {
      if(!conflictLatest)return;
      revision=conflictLatest.revision;current=conflictLatest.item;blocked=false;error=null;lastSaveFailure=null;conflict.hidden=true;
      try {await flush();}catch(cause){setStatus(cause.message||t('暂时无法保存，草稿已保留'),true);}
    }
    function runOperation(work) {
      if(operationPromise)return operationPromise;
      const result=work();
      operationPromise=Promise.resolve(result).finally(()=>{operationPromise=null;});
      return operationPromise;
    }
    async function discardChanges() {
      if(saving)try{await saving;}catch(_){}
      if(dirty()&&!window.confirm(t('放弃这次未保存的修改？')))return;
      writeFields(baseline);resetConflict();setStatus(current?t('已保存'):'');paintMode();if(!current)await leaveEditor();
    }
    async function deleteNote() {
      if(!current){if((nonblank()||dirty())&&!window.confirm(t('放弃这条未保存的便签？')))return;writeFields(values(null));baseline=values(null);editor.hidden=true;browse.hidden=false;references?.hide();current=null;draftID=null;resetConflict();notify();await refresh();return;}
      if(!window.confirm(t('删除这条便签？')))return;
      try {
        tagsEditor?.flush();domainsEditor?.flush();clearTimeout(saveTimer);if(saving)await saving;while(contentDirty())await save();operation=true;const id=current.id;
        const result=await options.api('/api/notes/'+encodeURIComponent(id),{method:'DELETE',body:JSON.stringify({revision})});
        if(dead)return;revision=result.revision;items=items.filter(item=>item.id!==id);current=null;draftID=null;baseline=values(null);writeFields(baseline);resetConflict();editor.hidden=true;browse.hidden=false;paintBoard();changed();notify();
      } catch(cause){setStatus(cause.message||t('暂时无法删除。'),true);}finally{operation=false;}
    }
    async function uploadFiles(list) {
      if(!list.length)return;
      try {
        if(!editor.hidden){tagsEditor?.flush();domainsEditor?.flush();}clearTimeout(saveTimer);if(saving)await saving;while(contentDirty())await save();operation=true;upload.disabled=add.disabled=true;
        if(list.length>50)throw new Error(t('一次最多上传 50 个 Markdown 文件。'));
        let size=0;const incoming=[];
        for(const file of list) {
          if(!/\.(?:md|markdown|txt)$/i.test(file.name))throw new Error(t('请选择 Markdown 或 TXT 文件。'));
          size+=file.size||0;if(size>MAX_IMPORT)throw new Error(t('上传文件合计不能超过 1 MB。'));
          let content;
          if(typeof file.arrayBuffer==='function') {try {content=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}catch(_){throw new Error(file.name+t(' 不是有效的 UTF-8 文本。'));}}
          else content=await file.text();
          if(content.length>MAX_MARKDOWN_SOURCE)throw new Error(file.name+t(' 文件内容过长。'));
          incoming.push({name:file.name,text:content});
        }
        uploadDomainsEditor?.flush();
        const defaults=unique(parseTags(uploadDomains.value).map(canonicalDomain));
        if(!defaults.length&&incoming.some(file=>!/^---\r?\n[\s\S]*?^domains?:\s*\S[\s\S]*?^---(?:\r?\n|$)/m.test(file.text))){uploadOptions.hidden=false;uploadDomainsEditor?.focus();throw new Error(t('请选择至少一个领域。'));}
        const payload={files:incoming,domains:defaults,revision};
        if(new TextEncoder().encode(JSON.stringify(payload)).length>MAX_IMPORT)throw new Error(t('上传内容合计不能超过 1 MB。'));
        operation=true;upload.disabled=add.disabled=true;message(t('正在上传…'));
        const result=await options.api('/api/notes/import',{method:'POST',body:JSON.stringify(payload)});
        if(dead)return;revision=result.revision;uploadOptions.hidden=true;editor.hidden=true;browse.hidden=false;references?.hide();current=null;draftID=null;resetConflict();changed();
        operation=false;await refresh();const imported=result.imported??result.items?.length??incoming.length;message(t(imported===1?'已导入 1 条便签':'已导入 {count} 条便签',{count:imported}));
      } catch(cause){showError(cause);}finally{operation=false;upload.disabled=add.disabled=false;files.value='';}
    }
    search.addEventListener('input',()=>{query=search.value.trim();clearTimeout(searchTimer);searchTimer=setTimeout(()=>refresh().catch(showError),180);});
    sort.addEventListener('change',()=>{order=sort.value;refresh().catch(showError);});
    files.addEventListener('change',()=>runOperation(()=>uploadFiles(Array.from(files.files||[]))));
    for(const input of [titleInput,domainsInput,tagsInput,text])input.addEventListener('input',schedule);
    tagsInput.addEventListener('shared-tag-draft',()=>{setStatus(dirty()?t('未保存'):current?t('已保存'):'');});
    domainsInput.addEventListener('shared-tag-draft',()=>{setStatus(dirty()?t('未保存'):current?t('已保存'):'');});
    shell.addEventListener('keydown',event=>{
      if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='s'){event.preventDefault();event.stopPropagation();flush().catch(cause=>setStatus(cause.message||t('暂时无法保存。'),true));}
    });
    onGlobal(document,'click',event=>{if(!tagPicker.contains(event.target))tagPicker.open=false;if(!domainPicker.contains(event.target))domainPicker.open=false;});
    function show() {if(dead)return;shown=true;root.hidden=false;if(dirty()){if(!blocked&&!lastSaveFailure)schedule();return Promise.resolve();}return Promise.all([loadView(),refresh().catch(showError)]);}
    function hide() {references?.hide();shown=false;++loadEpoch;clearTimeout(saveTimer);clearTimeout(searchTimer);tagPicker.open=domainPicker.open=false;root.hidden=true;}
    function destroy() {if(dead)return;clearTimeout(saveTimer);clearTimeout(searchTimer);dead=true;++loadEpoch;references?.destroy();tagsEditor?.destroy();domainsEditor?.destroy();uploadDomainsEditor?.destroy();globalDisposers.splice(0).forEach(fn=>fn());root.replaceChildren();}
    async function open(id, context = {}) {
      if(dead||operation)return false;
      try { await openExisting(id); if (current?.id===id&&!editor.hidden&&context.editing) {editing=true;paintMode();} return current?.id===id&&!editor.hidden; }
      catch(cause) { if(!dirty()){editor.hidden=true;browse.hidden=false;references?.hide();}showError(cause);return false; }
    }
    setTags([]);
    return Object.freeze({show,hide,refresh,open,viewContext:()=>({id:!editor.hidden?current?.id||null:null,editing:!editor.hidden&&editing}),dirty,busy:()=>!!saving||operation||!!operationPromise||!!references?.busy(),flush,hasDraft,destroy,setTags,setDomains});
  }
  window.AtlasNotes=Object.freeze({create});
})();
