import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const code=readFileSync(new URL('../static/app.js',import.meta.url),'utf8');
class Element {
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.attributes={};this.dataset={};this.listeners={};this.value='';this.textContent='';this.hidden=false;this.style={};const classes=new Set();this.classList={toggle:(key,enabled)=>enabled?classes.add(key):classes.delete(key),contains:key=>classes.has(key)};}
  append(...nodes){for(const node of nodes){if(node.tagName==='#FRAGMENT')this.append(...node.children);else{node.parentElement=this;this.children.push(node);}}}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  addEventListener(name,fn){this.listeners[name]=fn;}
  setAttribute(name,value){this.attributes[name]=String(value);}
  removeAttribute(name){delete this.attributes[name];}
  querySelectorAll(selector){return this.children.flatMap(node=>[node,...node.querySelectorAll(selector)]).filter(node=>selector.split(',').includes(node.tagName.toLowerCase()));}
  closest(selector){for(let node=this;node;node=node.parentElement)if(selector==='#'+node.id)return node;return null;}
  contains(node){return node===this||this.children.some(child=>child.contains(node));}
  focus(){} reportValidity(){return true;}
}
const clone=value=>JSON.parse(JSON.stringify(value));
const textTree=node=>[node.textContent,...node.children.map(textTree)].filter(Boolean).join(' ');
const settle=async()=>{for(let i=0;i<12;i++)await new Promise(resolve=>setImmediate(resolve));};
function summary(period='day',anchor='2026-12-03'){
 const start=period==='day'?anchor:'2026-11-30',end=period==='day'?anchor:'2026-12-06';
 return {period,start,end,title:period==='day'?anchor:`${start} 至 ${end}`,days:[{date:anchor,count:1,minutes:90,knownDurationCount:1,domains:[{domain:'阅读',count:1,minutes:90,knownDurationCount:1}]}],activities:[{id:'j',title:'编辑',text:'阅读是我的爱好',date:anchor,domain:'reading',durationMinutes:90}],domains:[{domain:'reading',count:1,minutes:90,knownDurationCount:1}],stats:{activityCount:1,domainCount:1,activeDays:1,recordedMinutes:90,knownDurationCount:1,unknownDurationCount:0},completed:[],ongoing:[],relatedSources:[],warnings:[]};
}
async function fixture(language='en',navigation){
 const ids=new Map(),requests=[],catalog={},notesEvents=[];
 const get=id=>{if(!ids.has(id)){const node=new Element();node.id=id;ids.set(id,node);}return ids.get(id);};
 const collections=[{id:'c',title:'编辑',kind:'电影',status:'in_progress',tags:['阅读'],notes:'不要翻译这段文字',links:[],sourceRefs:[],progress:{current:2,total:3,unit:'episode'},created_at:'2026-12-03T00:00:00Z',updated_at:'2026-12-03T00:00:00Z'}];
 const journals=[{id:'j',title:'编辑',text:'阅读是我的爱好',date:'2026-12-03',domain:'reading',tags:['阅读'],links:[],sourceRefs:[],durationMinutes:90}];
 const notes={show:async()=>notesEvents.push('show'),hide(){},refresh:async()=>{},flush:async()=>{},busy:()=>false,dirty:()=>false,hasDraft:()=>false,setTags(){},viewContext:()=>({id:'note-id',editing:true}),open:async(id,opts)=>notesEvents.push({id,opts})};
 const i18n={language,context:navigation,register(value){Object.assign(catalog,value);},t(key,params={}){return String(language==='en'?(catalog[key]??key):key).replace(/\{(\w+)\}/g,(_,key)=>String(params[key]??''));},error:value=>value};
 const context=vm.createContext({console,URLSearchParams,TextEncoder,AbortController,setTimeout,clearTimeout,setInterval(){},Node:Element,HTMLInputElement:Element,
 document:{hidden:false,getElementById:get,createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#fragment'),addEventListener(){}},
 window:{AtlasI18n:i18n,AtlasNotes:{create:()=>notes},addEventListener(){},confirm:()=>true,scrollTo(){}},
 fetch:async(path,opts={})=>{requests.push({path,opts});let value={items:[],records:[],warnings:[],revision:'rev'};
  if(path==='/api/session')value={token:'isolated'};
  else if(path==='/api/taxonomy')value={kinds:['电影'],domains:['reading','阅读'],tags:['阅读']};
  else if(path.startsWith('/api/collection?'))value={items:clone(collections),revision:'rev'};
  else if(path.startsWith('/api/journal?'))value={items:clone(journals),revision:'rev'};
  else if(path.startsWith('/api/review/summary')){const q=new URLSearchParams(path.split('?')[1]);value=summary(q.get('period'),q.get('anchor'));}
  else if(path.startsWith('/api/review/reflection'))value={item:null,revision:'reflection'};
  return {ok:true,status:200,json:async()=>clone(value)};
 }});
 vm.runInContext(code.replace(/\}\)\(\);\s*$/,'globalThis.unit={state,data,filters,review,domainLabel,domainTone,canonicalDomain,formValues,renderReview,progressLabel,activityProgress,durationLabel,statusPill,renderCollectionBrowser,editItem,renderImportPreview,syncFilters,switchTab,restoreLanguageContext,openImport};})();'),context);await settle();
 return {unit:context.unit,window:context.window,get,requests,collections,journals,catalog,notesEvents};
}

test('English system labels preserve literal Chinese record titles, categories, tags and content',async()=>{
 const f=await fixture();await f.unit.switchTab('collection');f.unit.state.collectionView='board';f.unit.renderCollectionBrowser();const before=JSON.stringify(f.collections);
 assert.match(textTree(f.get('collection-items')),/In progress/);assert.match(textTree(f.get('collection-items')),/编辑/);
 assert.match(textTree(f.get('collection-items')),/电影/);assert.match(textTree(f.get('collection-items')),/阅读/);
 assert.equal(f.unit.domainLabel('reading'),'Reading');assert.equal(f.unit.domainLabel('阅读'),'Reading');
 assert.match(textTree(f.unit.statusPill('completed')),/Completed/);assert.equal(f.unit.progressLabel(f.collections[0]),'2 / 3 ep');
 assert.equal(JSON.stringify(f.collections),before);assert.equal(f.requests.filter(item=>item.opts.method).length,0);
});

test('English domain editors round-trip canonical enum values and preserve existing custom domains',async()=>{
 const f=await fixture();await f.unit.editItem(f.journals[0]);assert.equal(f.get('item-domains').value,'Reading');assert.deepEqual(Array.from(f.unit.formValues().domains),['reading']);
 f.unit.state.editing=null;const custom={...f.journals[0],domain:'阅读'};await f.unit.editItem(custom);assert.equal(f.get('item-domains').value,'Reading');assert.deepEqual(Array.from(f.unit.formValues().domains),['reading']);
 f.unit.state.editing=null;const englishCustom={...f.journals[0],domain:'Reading'};await f.unit.editItem(englishCustom);assert.deepEqual(Array.from(f.unit.formValues().domains),['reading']);
 assert.equal(f.requests.filter(item=>item.opts.method).length,0);
});

test('domain colours do not depend on language and Chinese default output remains unchanged',async()=>{
 const en=await fixture('en'),zh=await fixture('zh');
 for(const value of ['reading','memory','other','阅读','技术','my domain'])assert.equal(en.unit.domainTone(value),zh.unit.domainTone(value));
 assert.equal(zh.unit.durationLabel({durationMinutes:90}),'1小时30分钟');assert.equal(en.unit.durationLabel({durationMinutes:90}),'1h 30 min');
 assert.equal(zh.unit.progressLabel(zh.collections[0]),'2 / 3 集');
});

test('English review translates system totals, titles, weekdays and chart metadata without translating journal text',async()=>{
 const f=await fixture();f.unit.review.period='week';f.unit.review.summary=summary('week','2026-12-03');f.unit.renderReview();
 assert.equal(f.get('review-title').textContent,'2026-11-30 to 2026-12-06');
 assert.deepEqual(f.get('review-stats').children.map(node=>node.children[0].textContent),['Entries','Time','Domains','Active days','Completed']);assert.equal(f.get('review-stats').children[0].children[1].textContent,'1');assert.match(textTree(f.get('review-stats')),/1h 30 min/);
 assert.deepEqual(f.get('review-output-calendar').children.slice(0,7).map(node=>node.textContent),['Mon','Tue','Wed','Thu','Fri','Sat','Sun']);
 assert.match(f.get('review-trend').children[0].attributes['aria-label'],/entries/);const active=f.get('review-trend').children.find(node=>node.attributes['aria-label'].startsWith('2026-12-03'));assert.match(active.attributes['aria-label'],/1 entry/);assert.doesNotMatch(active.attributes['aria-label'],/1 entries|、|：/);
 assert.match(textTree(f.get('review-activities')),/编辑/);assert.doesNotMatch(f.get('review-output-total').textContent,/[\u3400-\u9fff]/);
 assert.equal(f.requests.filter(item=>item.opts.method).length,0);
});

test('language reload restores review identity and collection filters while snapshotting no record contents',async()=>{
 const f=await fixture('en',{tab:'review',review:{period:'day',anchor:'2026-12-03'},filters:{collection:{q:'我的搜索',status:['in_progress'],tags:['阅读']}}});
 assert.equal(f.unit.state.tab,'review');assert.equal(f.unit.review.period,'day');assert.equal(f.unit.review.anchor,'2026-12-03');assert.equal(f.get('review-title').textContent,'2026-12-03');
 const snapshot=f.window.atlasLanguageContext();assert.equal(snapshot.filters.collection.q,'我的搜索');assert.deepEqual(Array.from(snapshot.filters.collection.tags),['阅读']);
 assert.equal(Object.hasOwn(snapshot,'text'),false);assert.equal(Object.hasOwn(snapshot,'data'),false);assert.equal(JSON.stringify(snapshot).includes('阅读是我的爱好'),false);
 assert.equal(f.requests.filter(item=>item.opts.method).length,0);
});

test('language reload restores the saved note and its clean editing mode',async()=>{
 const f=await fixture('en',{tab:'notes',notes:{id:'note-id',editing:true}});
 assert.equal(f.unit.state.tab,'notes');assert.deepEqual(JSON.parse(JSON.stringify(f.notesEvents.at(-1))),{id:'note-id',opts:{editing:true}});
 assert.equal(f.window.atlasLanguageContext().notes.id,'note-id');assert.equal(f.requests.filter(item=>item.opts.method).length,0);
});


test('new collection defaults use the interface language while stored category values stay verbatim',async()=>{
 const f=await fixture();await f.unit.switchTab('collection');await f.unit.editItem();
 assert.equal(f.get('collection-kind').value,'Other');assert.equal(f.unit.formValues().kind,'Other');
 f.unit.state.editing=null;await f.unit.editItem({...f.collections[0],kind:'其他'});
 assert.equal(f.get('collection-kind').value,'其他');assert.equal(f.unit.formValues().kind,'其他');
 assert.equal(f.requests.filter(item=>item.opts.method).length,0);
});


test('activity progress separates English numbers and units while retaining Chinese and clock formatting',async()=>{
 const en=await fixture('en'),zh=await fixture('zh');
 const activity=(unit,before,after,label)=>({activity:{mode:'progress',before:{progress:{unit,current:before,label}},after:{progress:{unit,current:after,label}}}});
 const pages=activity('page',24,48);const original=JSON.stringify(pages);
 assert.equal(en.unit.activityProgress(pages),'24 pages → 48 pages');
 assert.equal(zh.unit.activityProgress(pages),'24页 → 48页');
 assert.equal(en.unit.activityProgress(activity('custom',2,3,'sessions')),'2 sessions → 3 sessions');
 assert.equal(en.unit.activityProgress(activity('custom',2,3,'')),'2 → 3');
 assert.equal(en.unit.activityProgress(activity('second',3661,3721)),'01:01:01 → 01:02:01');
 assert.equal(JSON.stringify(pages),original);
});

test('entering Review with API domain buckets renders the complete page in both languages',async()=>{
 for(const language of ['en','zh']) for(const period of ['day','week','month']) {
  const f=await fixture(language);f.unit.review.period=period;f.unit.review.anchor='2026-12-03';
  await f.unit.switchTab('review');
  assert.equal(f.get('review-message').hidden,true,`${language} ${period}: no caught render failure`);
  assert.equal(f.get('review-message').textContent,'');
  assert.match(textTree(f.get('review-activities')),/编辑/,`${language} ${period}: entries after both calendars render`);
  assert.ok(f.get('review-output-calendar').children.length>=8,`${language} ${period}: completion calendar renders on first load`);
  assert.ok(f.get('review-ongoing').children.length>0,`${language} ${period}: lower review sections render`);
  assert.equal(f.unit.review.revision,'reflection',`${language} ${period}: reflection response is committed`);
  assert.equal(f.requests.filter(item=>item.opts.method).length,0);
 }
});

test('all seven canonical domains have bilingual labels while user content stays unchanged',async()=>{
 const en=await fixture('en'),zh=await fixture('zh');
 const approved=[['general','日常','General'],['technology','技术','Technology'],['reading','阅读','Reading'],['research','研究','Research'],['music','音乐','Music'],['language','语言','Language'],['arts','艺术','Arts']];
 for(const [domain,chinese,english] of approved){assert.equal(en.unit.domainLabel(domain),english);assert.equal(zh.unit.domainLabel(domain),chinese);assert.equal(en.unit.canonicalDomain(chinese),domain);}
 const item={...en.journals[0],title:'音乐',text:'音乐与艺术',domains:approved.map(([domain])=>domain),tags:['音乐','艺术']};delete item.domain;
 await en.unit.editItem(item);const output=en.unit.formValues();
 assert.deepEqual(Array.from(output.domains),approved.map(([domain])=>domain));assert.deepEqual(Array.from(output.tags),['音乐','艺术']);
 assert.equal(output.title,'音乐');assert.equal(output.text,'音乐与艺术');assert.equal(en.requests.filter(item=>item.opts.method).length,0);
});


test('custom domain vocabulary stays literal across interface languages',async()=>{
 const en=await fixture('en'),zh=await fixture('zh');
 for(const domain of ['learning','travel','cooking','other','vocabulary','Vocabulary','学习','旅行','My Team']){
  assert.equal(en.unit.domainLabel(domain),domain);assert.equal(zh.unit.domainLabel(domain),domain);
  assert.equal(en.unit.canonicalDomain(domain),domain);assert.equal(zh.unit.canonicalDomain(domain),domain);
 }
 const item={...en.journals[0],domains:['My Team','旅行'],tags:['Fiction']};delete item.domain;
 await en.unit.editItem(item);assert.deepEqual(Array.from(en.unit.formValues().domains),['My Team','旅行']);
});
