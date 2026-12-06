import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
class Element {
  constructor(tag='div',doc){this.tagName=tag.toUpperCase();this.doc=doc;this.children=[];this.attributes={};this.hidden=false;this.disabled=false;this.value='';this._text='';this.className='';this.listeners=new Map();const classes=new Set();this.classList={toggle(name,value){value?classes.add(name):classes.delete(name);},contains:name=>classes.has(name)};}
  set textContent(value){this._text=String(value);this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
  append(...nodes){for(const node of nodes){if(node.tagName==='#FRAGMENT')this.append(...node.children);else{node.parentNode=this;this.children.push(node);}}}
  replaceChildren(...nodes){this.children=[];this._text='';this.append(...nodes);}
  setAttribute(k,v){this.attributes[k]=String(v);}getAttribute(k){return this.attributes[k]??null;}removeAttribute(k){delete this.attributes[k];}
  addEventListener(k,fn){if(!this.listeners.has(k))this.listeners.set(k,new Set());this.listeners.get(k).add(fn);}
  focus(){this.doc.activeElement=this;}
  emit(type,extra={}){if(this.disabled&&type==='click')return Promise.resolve();const e={target:this,type,preventDefault(){this.prevented=true;},stopPropagation(){},...extra};return Promise.all([...(this.listeners.get(type)||[])].map(fn=>fn(e)));}
}
const clone=value=>JSON.parse(JSON.stringify(value));
const source=fs.readFileSync(new URL('../static/references.js',import.meta.url),'utf8');
const pinyin=fs.readFileSync(new URL('../shared_ui/search.js',import.meta.url),'utf8');
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
const walk=root=>[root,...root.children.flatMap(walk)];
const byClass=(root,name)=>walk(root).find(node=>node.className.split(' ').includes(name));
const byLabel=(root,name)=>walk(root).find(node=>node.getAttribute('aria-label')===name);
function fixture(type='journal'){
 const document={createElement:tag=>new Element(tag,document),createElementNS:(_ns,tag)=>new Element(tag,document),createDocumentFragment:()=>new Element('#fragment',document)};
 const root=document.createElement('div'),requests=[],opens=[],busy=[];
 const journals=[{id:'j1',title:'示例事项',date:'2026-12-03',text:'旧记录',durationMinutes:120},{id:'external:stable',title:'阅读红楼梦',date:'2026-12-02',readonly:true}];
 const notes=[{id:'n1',title:'示例想法',content:'原便签',updated_at:'2026-12-02T00:00:00Z'},{id:'n2',title:'红楼梦',content:'其他便签',updated_at:'2026-12-03T00:00:00Z'}];
 let edges=[],revision=1,hold=null,conflict=false;
 const decorate=edge=>({...edge,journal:journals.find(x=>x.id===edge.journalId)||{id:edge.journalId,missing:true},note:notes.find(x=>x.id===edge.noteId)||{id:edge.noteId,missing:true}});
 const api=async(path,options={})=>{
  requests.push({path,...options});if(hold){const result=await hold(path,options);if(result!==undefined)return result;}
  if(path.startsWith('/api/references?')){const params=new URLSearchParams(path.split('?')[1]);return {items:clone(edges.filter(e=>(!params.has('journal_id')||e.journalId===params.get('journal_id'))&&(!params.has('note_id')||e.noteId===params.get('note_id'))).map(decorate)),revision:'r'+revision};}
  if(path==='/api/references'){
   const value=JSON.parse(options.body);if(conflict){conflict=false;throw Object.assign(new Error('conflict'),{status:409});}assert.equal(value.revision,'r'+revision);
   const same=e=>e.journalId===value.journalId&&e.noteId===value.noteId,index=edges.findIndex(same);
   if(options.method==='POST'&&index<0){edges.push({journalId:value.journalId,noteId:value.noteId,created_at:'now'});revision++;}
   if(options.method==='DELETE'&&index>=0){edges.splice(index,1);revision++;}
   return {revision:'r'+revision};
  }
  if(path.startsWith('/api/notes?'))return {items:clone(notes),revision:'notes-rev'};
  if(path==='/api/journal')return {items:clone(journals),revision:'journal-rev'};
  throw new Error('Unexpected API '+path);
 };
 const window={};vm.runInContext(pinyin,vm.createContext({window}));vm.runInContext(source,vm.createContext({window,document,URLSearchParams,console}));
 const panel=window.AtlasReferences.create(root,{type,api,onOpen:(kind,item)=>opens.push({kind,item}),onBusy:()=>busy.push(panel.busy())});
 return {root,panel,requests,opens,busy,journals,notes,get edges(){return edges;},seed(value){edges=clone(value);},hold(fn){hold=fn;},conflict(){conflict=true;revision++;},byClass:name=>byClass(root,name),byLabel:name=>byLabel(root,name)};
}
test('one central edge renders both directions, date/ID distinguishes items, and opening uses the correct target',async()=>{
 const a=fixture();a.seed([{journalId:'j1',noteId:'n1'}]);await a.panel.show(a.journals[0]);assert.match(a.byClass('reference-list').textContent,/示例想法/);await a.byClass('reference-open').emit('click');assert.equal(a.opens[0].kind,'note');assert.equal(a.opens[0].item.id,'n1');assert.equal(a.byClass('reference-meta'),undefined);assert.ok(a.byClass('reference-open').className.includes('link-button'));assert.ok(a.byClass('reference-journal').className.includes('detail-section'));assert.equal(a.byClass('reference-open').title,'n1');
 const b=fixture('note');b.seed([{journalId:'j1',noteId:'n1'}]);await b.panel.show(b.notes[0]);assert.match(b.byClass('reference-list').textContent,/示例事项/);await b.byClass('reference-open').emit('click');assert.equal(b.opens[0].kind,'journal');
});
test('picker searches pinyin, links stable IDs, allows many references, and never writes contents or duration',async()=>{
 const f=fixture();const protectedData=JSON.stringify([f.journals,f.notes]);await f.panel.show(f.journals[0]);await f.byLabel('引用便签').emit('click');const search=f.byClass('reference-search');search.value='hlm';await search.emit('input');assert.equal(f.byClass('reference-choices').children.length,1);assert.match(f.byClass('reference-choices').textContent,/红楼梦/);
 await f.byClass('reference-choice').emit('click');assert.deepEqual(f.edges.map(x=>[x.journalId,x.noteId]),[['j1','n2']]);search.value='';await search.emit('input');const first=f.byClass('reference-choices').children[0];await first.emit('click');assert.equal(f.edges.length,2);assert.equal(f.byClass('reference-choices').children[0].disabled,true);
 assert.equal(JSON.stringify([f.journals,f.notes]),protectedData);assert.ok(f.requests.filter(r=>r.method).every(r=>r.path==='/api/references'));
});
test('missing targets stay visible and removable, while their open action remains disabled',async()=>{
 const f=fixture();f.seed([{journalId:'j1',noteId:'missing-note'}]);await f.panel.show(f.journals[0]);assert.match(f.byClass('reference-open').textContent,/暂不可用/);assert.equal(f.byClass('reference-open').disabled,true);await f.byClass('reference-open').emit('click');assert.equal(f.opens.length,0);await f.byLabel('解除引用：便签暂不可用').emit('click');assert.equal(f.edges.length,0);
});
test('same-owner refresh preserves an open picker and unfinished search, including busy navigation guard',async()=>{
 const f=fixture();await f.panel.show(f.journals[0]);await f.byLabel('引用便签').emit('click');f.byClass('reference-search').value='hl';await f.byClass('reference-search').emit('input');const count=f.requests.length;await f.panel.show(f.journals[0]);assert.equal(f.byClass('reference-search').value,'hl');assert.equal(f.requests.length,count);
 let release;f.hold((path,options)=>options.method==='POST'?new Promise(resolve=>release=()=>resolve({revision:'r1'})):undefined);
 const pending=f.byClass('reference-choice').emit('click');await settle();assert.equal(f.panel.busy(),true);let flushed=false;const flush=f.panel.flush().then(()=>flushed=true);await settle();assert.equal(flushed,false);release();await pending;await flush;assert.equal(f.panel.busy(),false);assert.equal(flushed,true);
});
test('a late response from a previous owner cannot replace the current reference list',async()=>{
 const f=fixture();f.seed([{journalId:'j1',noteId:'n1'},{journalId:'external:stable',noteId:'n2'}]);let release;
 f.hold(path=>path.includes('journal_id=j1')?new Promise(resolve=>release=()=>resolve({items:[{journalId:'j1',noteId:'n1',note:f.notes[0]}],revision:'old'})):undefined);
 const old=f.panel.show(f.journals[0]);await settle();await f.panel.show(f.journals[1]);assert.match(f.byClass('reference-list').textContent,/红楼梦/);release();await old;assert.match(f.byClass('reference-list').textContent,/红楼梦/);assert.doesNotMatch(f.byClass('reference-list').textContent,/示例想法/);
});
test('revision conflict refreshes and asks for a deliberate retry without overwriting the other writer',async()=>{
 const f=fixture();await f.panel.show(f.journals[0]);await f.byLabel('引用便签').emit('click');f.conflict();await f.byClass('reference-choice').emit('click');assert.equal(f.edges.length,0);assert.match(f.byClass('reference-status').textContent,/请重试/);await f.byClass('reference-choice').emit('click');assert.equal(f.edges.length,1);
});
test('destroy and hide ignore late reads and leave no new background work',async()=>{
 const f=fixture();let release;f.hold(path=>path.startsWith('/api/references?')?new Promise(resolve=>release=()=>resolve({items:[],revision:'r1'})):undefined);const pending=f.panel.show(f.journals[0]);await settle();f.panel.destroy();release();await pending;assert.equal(f.root.children.length,0);assert.equal(f.root.hidden,true);assert.equal(f.requests.length,1);
});

test('technical IDs stay in tooltips; only duplicate title/date choices expose a short disambiguator',async()=>{
 const f=fixture();f.notes.push({id:'note-duplicate',title:'示例想法',updated_at:'2026-12-02T12:00:00Z'});await f.panel.show(f.journals[0]);await f.byLabel('引用便签').emit('click');const rows=f.byClass('reference-choices').children;assert.equal(rows[0].title,'n1');assert.match(rows[0].textContent,/2026-12-02 · n1/);assert.match(rows[2].textContent,/2026-12-02 · uplicate/);assert.equal(rows[1].children[1].textContent,'2026-12-03');
});


test('note timeline groups business dates newest first regardless of link creation order and opens each actual journal',async()=>{
 const f=fixture('note');f.journals.push({id:'j3',title:'同日后续',date:'2026-12-03',durationMinutes:30});
 f.seed([{journalId:'external:stable',noteId:'n1',created_at:'2030-01-01T00:00:00Z'},{journalId:'j1',noteId:'n1',created_at:'2020-01-01T00:00:00Z'},{journalId:'j3',noteId:'n1',created_at:'2022-01-01T00:00:00Z'}]);
 const protectedData=JSON.stringify([f.journals,f.notes,f.edges]);await f.panel.show(f.notes[0]);
 const groups=walk(f.root).filter(x=>x.className==='reference-timeline-day');assert.equal(groups.length,2);
 assert.equal(byClass(groups[0],'reference-timeline-date').textContent,'2026-12-03');assert.equal(byClass(groups[1],'reference-timeline-date').textContent,'2026-12-02');
 const rows=walk(groups[0]).filter(x=>x.className.split(' ').includes('reference-timeline-entry'));assert.equal(rows.length,2);assert.match(rows[0].textContent,/示例事项/);assert.match(rows[1].textContent,/同日后续/);
 assert.equal(byClass(groups[0],'reference-timeline-date').children[0].getAttribute('datetime'),'2026-12-03');
 await byClass(rows[1],'reference-open').emit('click');assert.equal(f.opens[0].item.id,'j3');assert.equal(JSON.stringify([f.journals,f.notes,f.edges]),protectedData);assert.equal(f.requests.length,1);
});

test('timeline displays known durations including zero and seconds without inventing missing duration or date',async()=>{
 const f=fixture('note');f.journals[0].durationMinutes=25+15/60;
 f.journals.push({id:'zero',title:'零时长',date:'2026-12-01',durationMinutes:0},{id:'unknown',title:'未知用时',date:'2026-11-30',durationMinutes:null});
 f.seed([{journalId:'j1',noteId:'n1'},{journalId:'zero',noteId:'n1'},{journalId:'unknown',noteId:'n1'},{journalId:'gone',noteId:'n1',created_at:'2026-12-09T00:00:00Z'}]);await f.panel.show(f.notes[0]);
 const groups=walk(f.root).filter(x=>x.className==='reference-timeline-day');assert.equal(groups.length,4);
 assert.equal(byClass(groups[0],'reference-duration').textContent,'25分15秒');assert.equal(byClass(groups[1],'reference-duration').textContent,'0秒');assert.equal(byClass(groups[2],'reference-duration'),undefined);assert.equal(byClass(groups[3],'reference-duration'),undefined);
 assert.equal(byClass(groups[3],'reference-timeline-date').textContent,'日期未记录');assert.equal(byClass(groups[3],'reference-open').disabled,true);
 assert.doesNotMatch(groups[3].textContent,/2026-12-09/);await f.byLabel('解除引用：日记暂不可用').emit('click');assert.equal(f.edges.length,3);
});

test('empty note timeline has a concise state and retains add search for existing journal IDs',async()=>{
 const f=fixture('note');await f.panel.show(f.notes[0]);assert.equal(f.byClass('reference-empty').textContent,'暂无记录');assert.equal(f.byClass('reference-timeline').children[0].children[0].textContent,'时间轴');
 await f.byLabel('引用日记').emit('click');f.byClass('reference-search').value='hlm';await f.byClass('reference-search').emit('input');assert.equal(f.byClass('reference-choices').children.length,1);await f.byClass('reference-choice').emit('click');assert.deepEqual(f.edges.map(x=>[x.journalId,x.noteId]),[['external:stable','n1']]);assert.match(f.byClass('reference-timeline-list').textContent,/阅读红楼梦/);
});
