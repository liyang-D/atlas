import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('../static/i18n.js',import.meta.url),'utf8');
class Node {constructor(text='',attributes={}){this.textContent=text;this.attributes={...attributes};this.hidden=false;this.listeners={};}getAttribute(k){return this.attributes[k];}setAttribute(k,v){this.attributes[k]=v;}addEventListener(k,fn){this.listeners[k]=fn;}}
function fixture(language='zh',stored=null){
 const label=new Node('日记',{'data-i18n':'日记'}),user=new Node('日记'),input=new Node('',{'placeholder':'标题','data-i18n-placeholder':'标题'}),button=new Node('EN'),status=new Node();status.hidden=true;
 const events={},requests=[],storage=new Map(stored?[['atlas-language-context',JSON.stringify(stored)]]:[]);let dirty=false,fail=false,reloads=0,flushed=0;
 const document={documentElement:{lang:language==='en'?'en':'zh-CN'},readyState:'loading',getElementById:id=>({'language-switch':button,'language-status':status}[id]),querySelectorAll:q=>q==='[data-i18n]'?[label]:q==='[data-i18n-placeholder]'?[input]:[],addEventListener:(k,fn)=>events[k]=fn};
 const window={atlasFlushBeforeQuit:async()=>{flushed++;},atlasHasUnsavedChanges:()=>dirty,atlasLanguageContext:()=>({tab:'review',review:{period:'day',anchor:'2026-12-06'}}),location:{reload:()=>reloads++}};
 const context=vm.createContext({document,window,sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch:async(path,opts={})=>{requests.push({path,...opts});return {ok:!(fail&&opts.method),json:async()=>path==='/api/session'?{token:'only-this-session'}:{language:'en'}};}});vm.runInContext(code,context);events.DOMContentLoaded();
 return {i18n:window.AtlasI18n,label,user,input,button,status,requests,storage,get reloads(){return reloads;},get flushed(){return flushed;},dirty:v=>dirty=v,fail:v=>fail=v};
}
test('only explicit system labels and attributes translate; user strings stay original',()=>{const h=fixture('en');assert.equal(h.label.textContent,'Journal');assert.equal(h.user.textContent,'日记');assert.equal(h.input.attributes.placeholder,'Title');assert.equal(h.button.textContent,'中');h.i18n.register({'共 {count} 项':'{count} items'});assert.equal(h.i18n.t('共 {count} 项',{count:3}),'3 items');assert.equal(h.i18n.t('我的自定义标签'),'我的自定义标签');assert.equal(h.i18n.locale,'en-GB');assert.equal(h.i18n.error('条目不存在：id-123'),'Item not found: id-123');});
test('language changes persist only preferences and restore navigation context across reload',async()=>{const h=fixture();await h.i18n.switchLanguage();assert.equal(h.flushed,1);assert.equal(h.reloads,1);assert.equal(h.requests.length,2);assert.equal(h.requests[1].path,'/api/preferences');assert.deepEqual(JSON.parse(h.requests[1].body),{language:'en'});assert.equal(h.requests[1].headers['X-Atlas-Token'],'only-this-session');const state=JSON.parse(h.storage.get('atlas-language-context'));assert.equal(state.tab,'review');const restored=fixture('en',state);assert.equal(restored.i18n.context.review.anchor,'2026-12-06');assert.equal(restored.storage.has('atlas-language-context'),false);await restored.i18n.switchLanguage();assert.equal(JSON.parse(restored.requests[1].body).language,'zh');});
test('dirty journal/reflection drafts block reload and any language mutation',async()=>{const h=fixture('en');h.dirty(true);assert.equal(await h.i18n.switchLanguage(),false);assert.equal(h.reloads,0);assert.equal(h.requests.length,0);assert.match(h.status.textContent,/Save or cancel/);assert.equal(h.button.disabled,false);});
test('a preference save failure keeps the page, current language and drafts intact',async()=>{const h=fixture('en');h.fail(true);assert.equal(await h.i18n.switchLanguage(),false);assert.equal(h.reloads,0);assert.equal(h.i18n.language,'en');assert.match(h.status.textContent,/could not be saved/);assert.equal(h.status.hidden,false);assert.equal(h.storage.size,0);});


test('all public static labels and accessibility attributes translate before feature modules register',()=>{
 const h=fixture('en'),source=fs.readFileSync(new URL('../templates/index.html',import.meta.url),'utf8'),lf=source.replace(/\r\n?/g,'\n');
 const decode=value=>value.replaceAll('&quot;','"').replaceAll('&#x27;',"'").replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>');
 let baseline;
 for(const [lineEndings,html] of [['LF',lf],['CRLF',lf.replaceAll('\n','\r\n')]]){
  // HTML input preprocessing normalises CRLF and bare CR before parsing attributes.
  const parsed=html.replace(/\r\n?/g,'\n');
  const keys=[...new Set([...parsed.matchAll(/data-i18n(?:-(?:title|aria-label|placeholder))?="([^"]*)"/g)].map(match=>decode(match[1])))];
  const missing=keys.filter(key=>/[\u3400-\u9fff]/.test(key)&&h.i18n.t(key)===key);
  assert.deepEqual(missing,[],`${lineEndings}: public static strings need translations in the initial shell catalog`);
  assert.ok(keys.some(key=>key.includes('\n')),'the real multiline placeholder is covered');
  if(baseline)assert.deepEqual(keys,baseline,'LF and CRLF HTML produce identical translation keys');
  baseline=keys;
 }
 assert.equal(h.i18n.t('完成日历'),'Completion calendar');
 assert.equal(h.i18n.t('每日完成项目数量日历，点击每日格子查看当天，点击空白返回本周'),'Daily completed items. Select a day; select a gap to return to the week.');
 assert.equal(h.user.textContent,'日记','literal user content remains untouched');
});

test('required-domain and broad-domain-as-tag errors remain actionable in English',()=>{
 const h=fixture('en');
 assert.match(h.i18n.error('请至少选择一个领域；缺少 domains。'),/Choose at least one domain/);
 assert.match(h.i18n.error('请至少选择一个领域；domains 使用非空文字数组。'),/non-empty array/);
 assert.equal(h.i18n.error('艺术 是领域，请放在领域中，不重复作为标签。'),'艺术 is a domain. Add it to domains rather than tags.');
 assert.equal(h.i18n.t('领域（必填，可多选）'),'Domains (required, select one or more)');
 assert.equal(h.i18n.error('请只使用 domains，不同时提交 domain。'),'Use domains only; do not also provide domain.');
});
