import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import {webcrypto} from 'node:crypto';

class Element {
  constructor(tag='div', doc){this.tagName=tag.toUpperCase();this.doc=doc;this.children=[];this.attributes={};this.dataset={};this.value='';this.hidden=false;this.disabled=false;this.checked=false;this.scrollTop=0;this.className='';this._text='';this.listeners=new Map();this.classList={contains:n=>this.className.split(/\s+/).includes(n),toggle:(n,force)=>{const names=new Set(this.className.split(/\s+/).filter(Boolean));(force??!names.has(n))?names.add(n):names.delete(n);this.className=[...names].join(' ');}};}
  set textContent(v){this._text=String(v);this.children=[];} get textContent(){return this._text+this.children.map(n=>n.textContent).join('');}
  append(...nodes){for(const n of nodes){if(n.tagName==='#FRAGMENT')this.append(...n.children);else{this.children.push(n);n.parentNode=this;}}}
  replaceChildren(...nodes){this._text='';this.children=[];this.append(...nodes);}
  setAttribute(k,v){this.attributes[k]=String(v);} getAttribute(k){return this.attributes[k]??null;} removeAttribute(k){delete this.attributes[k];}
  addEventListener(k,fn){if(!this.listeners.has(k))this.listeners.set(k,new Set());this.listeners.get(k).add(fn);} removeEventListener(k,fn){this.listeners.get(k)?.delete(fn);}
  contains(n){return this===n||this.children.some(c=>c.contains(n));} focus(){this.doc.activeElement=this;}
  emit(k,extra={}){if(k==='click'&&this.disabled)return Promise.resolve();const e={target:this,preventDefault(){},stopPropagation(){},...extra};return Promise.all([...(this.listeners.get(k)||[])].map(fn=>fn(e)));}
}
const walk=n=>[n,...n.children.flatMap(walk)],clone=v=>structuredClone(v);
const notesSource=fs.readFileSync(new URL('../static/notes.js',import.meta.url),'utf8'),refsSource=fs.readFileSync(new URL('../static/references.js',import.meta.url),'utf8');
function runtime(language='en'){
 const catalogue={}; const i18n={language,locale:language==='en'?'en-GB':'zh-CN',get isEnglish(){return this.language==='en';},register(values){Object.assign(catalogue,values);},t(key,params={}){return String(language==='en'?catalogue[key]??key:key).replace(/\{(\w+)\}/g,(_m,k)=>String(params[k]??'{'+k+'}'));},error(value){return this.t(value);}};
 const document={querySelector:selector=>selector==='meta[name="atlas-timezone"]'?{content:'Europe/London'}:null,createElement:tag=>new Element(tag,document),createElementNS:(_ns,tag)=>new Element(tag,document),createDocumentFragment:()=>new Element('#fragment',document),createTextNode:text=>{const n=new Element('#text',document);n.textContent=text;return n;},addEventListener(){},removeEventListener(){}};
 const window={AtlasI18n:i18n,confirm:()=>true};
 const context=vm.createContext({window,document,console,URLSearchParams,TextEncoder,TextDecoder,Uint8Array,crypto:webcrypto,setTimeout(){return 1;},clearTimeout(){}});
 vm.runInContext(refsSource,context);vm.runInContext(notesSource,context);
 return {window,document,i18n,context};
}
const note={domains:['阅读'],id:'note-real',title:'编辑',content:'# 我的想法\n\n原文与标签不因界面语言改变。',tags:['文学','标签'],updated_at:'2026-12-02T10:01:00Z'};
function notesFixture(language='en'){
 const r=runtime(language),root=r.document.createElement('div'),requests=[],data=clone(note);let tagConfig;
 // A widget is enough to check locale wiring and untouched custom vocabulary.
 r.window.SharedTagInput={attach(input,config){if(input.id==='notes-item-tags')tagConfig=config;return {setValues(v){input.value=v.join(', ');},refreshSuggestions(){},hasDraft:()=>false,flush(){},destroy(){}};}};
 const api=async(path,options={})=>{requests.push({path,...options});if(path==='/api/preferences')return {};if(path.startsWith('/api/notes?'))return {items:[clone(data)],revision:'r1'};if(path==='/api/notes/'+note.id)return {item:clone(data),revision:'r1'};if(path.startsWith('/api/references?'))return {items:[],revision:'edge1'};throw new Error('unexpected '+path);};
 const handle=r.window.AtlasNotes.create(root,{api});
 return {...r,root,requests,data,handle,get tagConfig(){return tagConfig;},cls:name=>walk(root).find(n=>n.classList.contains(name)),label:name=>walk(root).find(n=>n.attributes['aria-label']===name)};
}

test('English note controls and timeline localise while saved titles, Markdown, tags and edit time remain unchanged',async()=>{
 const f=notesFixture();const before=clone(f.data);await f.handle.show();
 assert.equal(f.label('Search notes').placeholder,'Search notes');assert.equal(f.cls('notes-sort').children[0].textContent,'Recently edited');assert.equal(f.cls('notes-tag-count').textContent,'All');assert.equal(f.cls('notes-card-title').textContent,'编辑');assert.equal(f.cls('notes-count').textContent,'1 note');
 await f.handle.open(note.id);assert.equal(f.cls('notes-reading-title').textContent,'编辑');assert.equal(f.cls('notes-prose').textContent,'我的想法原文与标签不因界面语言改变。');assert.equal(f.cls('notes-reading-tags').textContent,'阅读文学标签');assert.equal(f.cls('notes-save-status').textContent,'Saved');assert.equal(f.cls('reference-heading').textContent,'Timeline');assert.equal(f.cls('reference-empty').textContent,'No records yet');assert.equal(f.cls('notes-updated').textContent,'2026-12-02 10:01');assert.equal(f.tagConfig.locale,'en');
 assert.equal(f.label('Note title').value,'编辑');assert.equal(f.label('Markdown content').value,note.content);assert.equal(f.tagConfig.suggestions().includes('文学'),true);assert.deepEqual(f.data,before);assert.equal(f.requests.some(r=>r.method),false);
});

test('language reload context carries only stable note identity and editor mode, never private content',async()=>{
 const f=notesFixture();await f.handle.show();await f.handle.open(note.id,{editing:true});
 assert.equal(f.cls('notes-edit-fields').hidden,false);assert.equal(f.label('Preview').title,'Preview');assert.deepEqual(JSON.parse(JSON.stringify(f.handle.viewContext())),{id:'note-real',editing:true});assert.equal(f.handle.dirty(),false);assert.equal(f.requests.some(r=>r.method),false);
 await f.label('Back to notes').emit('click');assert.deepEqual(JSON.parse(JSON.stringify(f.handle.viewContext())),{id:null,editing:false});
});

test('English reference timeline preserves Chinese activity titles, date ordering, exact duration and missing state',async()=>{
 const r=runtime(),root=r.document.createElement('div'),requests=[],opened=[];
 const rows=[{journalId:'j1',noteId:'n1',journal:{id:'j1',title:'示例事项',date:'2026-12-03',durationMinutes:25+15/60}},{journalId:'missing',noteId:'n1',journal:{id:'missing',missing:true}}];
 const panel=r.window.AtlasReferences.create(root,{type:'note',api:async(path,options={})=>{requests.push({path,...options});return {items:clone(rows),revision:'r1'};},onOpen:(kind,item)=>opened.push([kind,item.id])});await panel.show({id:'n1'});
 const cls=n=>walk(root).find(x=>x.className.split(' ').includes(n));
 assert.equal(cls('reference-heading').textContent,'Timeline');assert.equal(cls('reference-open').textContent,'示例事项');assert.equal(cls('reference-duration').textContent,'25m 15s');assert.equal(walk(root).find(n=>n.textContent==='Date not recorded').textContent,'Date not recorded');assert.ok(walk(root).some(n=>n.attributes['aria-label']==='Unlink: Journal entry unavailable'));assert.ok(walk(root).some(n=>n.attributes['aria-label']==='Link journal entry'));
 await cls('reference-open').emit('click');assert.deepEqual(opened,[['journal','j1']]);assert.equal(requests.some(r=>r.method),false);
});

test('Chinese locale keeps prior labels and never translates a custom English title',async()=>{
 const f=notesFixture('zh');f.data.title='Edit';await f.handle.show();await f.handle.open(note.id);
 assert.equal(f.label('搜索便签').placeholder,'搜索便签');assert.equal(f.cls('notes-reading-title').textContent,'Edit');assert.equal(f.cls('notes-save-status').textContent,'已保存');assert.equal(f.cls('reference-heading').textContent,'时间轴');assert.equal(f.tagConfig.locale,'zh');
});
