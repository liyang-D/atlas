import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

class Element {
  constructor(tag='div') {
    this.tagName=tag.toUpperCase(); this.children=[]; this.attributes={}; this.dataset={}; this.value=''; this.hidden=false; this.listeners={}; this.style={};
    const classes=new Set(); this.classList={toggle(name,force){force?classes.add(name):classes.delete(name);},contains:name=>classes.has(name)};
  }
  append(...items){for(const item of items)item.tagName==='#FRAGMENT'?this.append(...item.children):this.children.push(item);}
  replaceChildren(...items){this.children=[];this.append(...items);}
  addEventListener(name,callback){this.listeners[name]=callback;}
  setAttribute(name,value){this.attributes[name]=value;}
  removeAttribute(name){delete this.attributes[name];}
  querySelectorAll(selector){return this.children.flatMap(child=>[child,...child.querySelectorAll(selector)]).filter(child=>selector==='input'&&child.tagName==='INPUT');}
  contains(item){return item===this||this.children.some(child=>child.contains(item));}
  focus(){}
  reportValidity(){return true;}
}
const ids=new Map(),requests=[],motions=[];
const get=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id);};
const columnLabels={title:'名称',kind:'类别',status:'状态',progress:'进度',created_at:'添加时间'};
for(const [field,label] of Object.entries(columnLabels))get(`collection-column-${field}`).textContent=label;
const base={kind:'事项',status:'wishlist',progress:{current:null,total:null,unit:'custom',label:null},tags:[],links:[],sourceRefs:[],notes:'',favourite:false,reviewed:'unknown',scope:null,completed_at:null};
const fixture=[
 {...base,id:'a',title:'中文播客',kind:'播客',status:'in_progress',favourite:true,tags:['文学'],created_at:'2026-11-29T10:00:00Z',updated_at:'2026-11-28T10:00:00Z',progress:{current:3661,total:7200,unit:'second',label:null}},
 {...base,id:'b',title:'历史阅读',kind:'书籍',tags:['文学','历史'],created_at:'2026-11-30T10:00:00Z',updated_at:'2026-11-28T10:00:00Z',progress:{current:null,total:300,unit:'page',label:null}},
 {...base,id:'c',title:'看完的电影',kind:'电影',status:'completed',tags:['历史'],created_at:'2026-11-28T10:00:00Z',updated_at:'2026-11-30T10:00:00Z'},
 {...base,id:'d',title:'课程',kind:'课程',status:'paused',tags:['学习'],created_at:'2026-11-27T10:00:00Z',updated_at:'2026-11-29T10:00:00Z',progress:{current:3,total:8,unit:'chapter',label:null}},
 {...base,id:'e',title:'已放下',status:'dropped'},
 {...base,id:'f',title:'另一个播客',kind:'播客',status:'in_progress',tags:['文学'],created_at:'2026-11-26T10:00:00Z',updated_at:'2026-11-27T10:00:00Z',progress:{current:0,total:4,unit:'episode',label:null}},
];
const fixtureTitleKeys={a:'zhongwenboke',b:'lishiyuedu',c:'kanwandedianying',d:'kecheng',e:'yifangxia',f:'lingyigeboke'};
const journal={id:'j',title:'日记',date:'2026-11-29',text:'记录',domain:'日常',tags:[],links:[],sourceRefs:[]};
let allowLeave=true,confirmations=0,failFavourite=false,fixtureTimezone='Europe/London';
const response=(value,status=200)=>({ok:status<400,status,json:async()=>JSON.parse(JSON.stringify(value))});
const context=vm.createContext({console,URLSearchParams,TextEncoder,Node:Element,HTMLInputElement:Element,setTimeout,clearTimeout,setInterval(){},
 document:{hidden:false,getElementById:get,querySelector:selector=>selector==='meta[name="atlas-timezone"]'?{content:fixtureTimezone}:null,createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#fragment'),addEventListener(){}},
 window:{SharedAppearance:{animate:node=>motions.push(node)},confirm(){confirmations++;return allowLeave;},addEventListener(){}},
 fetch:async(path,options={})=>{
  requests.push({path,options});
  if(path==='/api/session')return response({token:'test'});
  if(path==='/api/taxonomy')return response({kinds:['播客','书籍','电影','课程'],tags:['文学','历史','学习'],domains:[]});
  if(path.startsWith('/api/collection?')){
   const q=new URLSearchParams(path.split('?')[1]);let items=fixture;
   for(const key of ['status','kind'])if(q.get(key))items=items.filter(item=>item[key]===q.get(key));
   if(q.get('q'))items=items.filter(item=>JSON.stringify(item).includes(q.get('q')));
   for(const tag of q.getAll('tag'))items=items.filter(item=>item.tags.includes(tag));
   return response({items,revision:'base',titleSortKeys:Object.fromEntries(items.map(item=>[item.id,{title:item.title,key:fixtureTitleKeys[item.id]}]))});
  }
  if(path.startsWith('/api/collection/')&&options.method==='PATCH'){
   if(failFavourite)return response({error:'stale'},409);
   const item=fixture.find(item=>item.id===path.split('/').at(-1));Object.assign(item,JSON.parse(options.body).changes);return response({item,revision:'next'});
  }
  if(path.endsWith('/activities'))return response({items:[],revision:'base'});
  if(path.startsWith('/api/journal?'))return response({items:[journal],revision:'base'});
  if(path.startsWith('/api/review/summary'))return response({start:'2026-11-23',end:'2026-11-29',title:'本周',stats:{},domains:[],days:[],activities:[],completed:[],ongoing:[],relatedSources:[]});
  if(path.startsWith('/api/review/reflection'))return response({item:null,revision:'base'});
  return response({items:[],records:[],revision:'base'});
 }});
const code=fs.readFileSync(new URL('../static/app.js',import.meta.url),'utf8');
vm.runInContext(code.replace(/\}\)\(\);\s*$/,'globalThis.unit={state,data,filters,setCollectionView,returnToCollection,switchTab,selectItem,renderList,load,editItem};})();'),context);
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
const all=element=>[element,...element.children.flatMap(all)];
const rows=()=>all(get('collection-items')).filter(element=>element.dataset.id);
const idsShown=()=>rows().map(row=>row.dataset.id).sort().join(',');
const orderShown=()=>rows().map(row=>row.dataset.id).join(',');
const texts=element=>all(element).map(item=>item.textContent||'').join(' ');
await settle();await context.unit.switchTab('collection');
assert.equal(motions.length,1,'an intentional tab switch animates once');assert.equal(motions.at(-1),get('main'));
context.unit.setCollectionView('list');await context.unit.load();assert.equal(motions.length,1,'same view and background reload remain still');
assert.equal(context.unit.state.selection,null,'collection opens in overview');
assert.equal(get('collection-browser').hidden,false);assert.equal(get('item-list').hidden,true);assert.equal(get('detail-panel').hidden,true);
assert.equal(get('sidebar').hidden,false);assert.equal(get('collection-sidebar-toggle').hidden,false);assert.equal(get('collection-sidebar-toggle').attributes['aria-expanded'],'true');
const beforeCollapse=requests.length;get('collection-sidebar-toggle').listeners.click();
assert.equal(get('sidebar').hidden,true);assert.equal(get('app-shell').classList.contains('collection-sidebar-collapsed'),true);assert.equal(get('collection-sidebar-toggle').attributes['aria-label'],'展开筛选栏');assert.equal(requests.length,beforeCollapse,'sidebar toggle makes no requests');
assert.equal(get('collection-sidebar-reopen').hidden,false);get('collection-sidebar-reopen').listeners.click();assert.equal(get('sidebar').hidden,false);assert.equal(get('collection-sidebar-reopen').hidden,true);get('collection-sidebar-toggle').listeners.click();
assert.equal(context.unit.state.collectionView,'list');assert.equal(idsShown(),'a,b,c,d,e,f');assert.equal(orderShown(),'b,a,c,d,f,e','default sorts newest additions first, ahead of older favourites');
assert.equal(get('collection-sort-controls').hidden,true,'list sorting lives in the column headers');assert.equal(get('collection-list-scroll').classList.contains('is-list'),true);
const listCells=rows().find(row=>row.dataset.id==='a').children[0].children;
assert.equal(listCells.length,5);assert.equal(listCells.at(-1).className,'collection-list-date');assert.equal(listCells.at(-1).textContent,'2026-11-29');
assert.equal(rows().find(row=>row.dataset.id==='e').children[0].children.at(-1).textContent,'—','missing addition dates stay unknown');
assert.match(texts(rows().find(row=>row.dataset.id==='a')),/01:01:01 \/ 02:00:00/);
const unchanged=JSON.stringify(fixture);
const beforeSort=requests.length;
const sortBy=(field,direction)=>{get('collection-sort').value=field;get('collection-sort').listeners.change();if(context.unit.state.collectionSortDirection!==direction)get('collection-sort-direction').listeners.click();};
assert.equal(get('collection-sort').value,'created_at');assert.equal(get('collection-sort-direction').dataset.direction,'desc');assert.equal(get('collection-sort-direction').attributes['aria-label'],'改为升序');
for(const [field,label] of Object.entries(columnLabels)){
 const header=get(`collection-column-${field}`);assert.equal(header.textContent,label,'render preserves the header labels');assert.equal(header.attributes['aria-pressed'],String(field==='created_at'));assert.equal(header.dataset.direction,field==='created_at'?'desc':'');
}
assert.match(get('collection-column-created_at').attributes['aria-label'],/当前降序.*升序/);
const clickColumn=field=>get(`collection-column-${field}`).listeners.click();
clickColumn('title');assert.equal(orderShown(),'c,d,f,b,e,a');assert.equal(get('collection-sort').value,'title');assert.equal(get('collection-column-title').dataset.direction,'asc');assert.equal(get('collection-column-created_at').dataset.direction,'');assert.equal(get('collection-column-created_at').attributes['aria-pressed'],'false');
clickColumn('title');assert.equal(orderShown(),'a,e,b,f,d,c');assert.equal(get('collection-column-title').dataset.direction,'desc');
clickColumn('kind');assert.equal(orderShown(),'a,f,c,d,e,b');clickColumn('kind');assert.equal(orderShown(),'b,e,d,c,a,f');
clickColumn('status');assert.equal(orderShown(),'b,a,f,c,d,e','statuses follow the same order as the board columns');clickColumn('status');assert.equal(orderShown(),'e,d,c,a,f,b');
clickColumn('progress');assert.equal(orderShown(),'a,d,f,b,c,e');clickColumn('progress');assert.equal(orderShown(),'f,d,a,b,c,e','unknown progress remains last after a header direction change');
clickColumn('created_at');assert.equal(orderShown(),'b,a,c,d,f,e');clickColumn('created_at');assert.equal(orderShown(),'f,d,c,a,b,e');
sortBy('created_at','asc');assert.equal(orderShown(),'f,d,c,a,b,e','missing dates stay last in ascending order');assert.equal(get('collection-sort-direction').attributes['aria-label'],'改为降序');
sortBy('updated_at','desc');assert.equal(orderShown(),'c,d,a,b,f,e','favourites break equal update times without overriding newer updates');
sortBy('updated_at','asc');assert.equal(orderShown(),'f,a,b,d,c,e');
sortBy('kind','asc');assert.equal(orderShown(),'a,f,c,d,e,b','Chinese category ordering keeps favourites within their category');
sortBy('kind','desc');assert.equal(orderShown(),'b,e,d,c,a,f');
sortBy('progress','asc');assert.equal(orderShown(),'f,d,a,b,c,e','known zero progress precedes positive ratios and unknown progress');
sortBy('progress','desc');assert.equal(orderShown(),'a,d,f,b,c,e','unknown progress stays last when descending');
context.unit.setCollectionView('grid');assert.equal(orderShown(),'a,d,f,b,c,e','grid uses the same progress ordering');assert.equal(get('collection-sort-controls').hidden,false);assert.equal(get('collection-list-scroll').classList.contains('is-list'),false);assert.equal(get('collection-list-head').hidden,true);assert.equal(all(get('collection-items')).some(element=>element.className==='collection-list-date'),false,'cards do not gain an extra date column');
sortBy('title','asc');assert.equal(orderShown(),'c,d,f,b,e,a','grid accepts title sorting');sortBy('status','asc');assert.equal(orderShown(),'b,a,f,c,d,e','grid accepts status sorting');sortBy('progress','desc');
context.unit.setCollectionView('board');const sortedActive=get('collection-items').children.find(column=>column.dataset.status==='in_progress');assert.equal(sortedActive.children[1].children.map(row=>row.dataset.id).join(','),'a,f','board cards use the same ordering within each status');assert.equal(get('collection-sort-controls').hidden,false);assert.equal(get('collection-list-scroll').classList.contains('is-list'),false);
assert.equal(requests.length,beforeSort,'sort and view controls make no requests');assert.equal(JSON.stringify(fixture),unchanged,'sorting does not mutate stored records');
const originalItems=context.unit.data.collection.items;
context.unit.data.collection.items=[
 {...base,id:'early',title:'Early',created_at:'2026-07-01T23:15:00Z'},
 {...base,id:'late',title:'Late',created_at:'2026-07-01T23:30:00Z'},
 {...base,id:'unknown',title:'Unknown',created_at:'invalid-date'},
];
context.unit.setCollectionView('list');assert.equal(get('collection-sort-controls').hidden,true);assert.equal(get('collection-list-scroll').classList.contains('is-list'),true);
clickColumn('created_at');assert.equal(orderShown(),'late,early,unknown','addition sorting keeps the full timestamp');
assert.equal(rows()[0].children[0].children.at(-1).textContent,'2026-07-02','addition dates use the London calendar day during BST');assert.equal(rows()[1].children[0].children.at(-1).textContent,'2026-07-02');assert.equal(rows()[2].children[0].children.at(-1).textContent,'—','invalid dates stay unknown');
fixtureTimezone='UTC';context.unit.renderList();assert.equal(rows()[0].children[0].children.at(-1).textContent,'2026-07-01','the configured timezone controls addition dates, independently of the host timezone');assert.equal(orderShown(),'late,early,unknown','changing display timezone preserves timestamp sorting');fixtureTimezone='Europe/London';context.unit.renderList();
clickColumn('created_at');assert.equal(orderShown(),'early,late,unknown','equal displayed dates still sort by their timestamps');
context.unit.data.collection.items=originalItems;context.unit.renderList();
const originalKeys=context.unit.data.collection.titleSortKeys;
const mixedNames=[['cn-b','北京','beijing'],['en-a','Apple','apple'],['cn-c','重庆','chongqing'],['en-b','BETA','beta'],['en-c','cat','cat'],['cn-m','中文播客','zhongwenboke'],['en-z','zebra','zebra']];
context.unit.data.collection.items=mixedNames.map(([id,title])=>({...base,id,title}));
context.unit.data.collection.titleSortKeys=Object.fromEntries(mixedNames.map(([id,title,key])=>[id,{title,key}]));
sortBy('title','asc');assert.equal(orderShown(),'en-a,cn-b,en-b,en-c,cn-c,en-z,cn-m','Chinese pinyin and case-insensitive English share one alphabetic order');
sortBy('title','desc');assert.equal(orderShown(),'cn-m,en-z,cn-c,en-c,en-b,cn-b,en-a');
context.unit.data.collection.items=[{...base,id:'a2',title:'apple 2'},{...base,id:'a10',title:'APPLE 10'}];context.unit.data.collection.titleSortKeys={};
sortBy('title','asc');assert.equal(orderShown(),'a2,a10','Latin fallback is case-insensitive and numeric-aware');
context.unit.data.collection.items=originalItems;context.unit.data.collection.titleSortKeys=originalKeys;context.unit.renderList();
sortBy('created_at','desc');
context.unit.setCollectionView('board');assert.equal(idsShown(),'a,b,c,d,e,f');
assert.deepEqual(get('collection-items').children.map(column=>column.dataset.status),['wishlist','in_progress','completed','paused','dropped']);
const active=get('collection-items').children.find(column=>column.dataset.status==='in_progress');
assert.equal(active.children[0].children[1].textContent,'2');assert.equal(active.children[1].children[0].dataset.id,'a');
context.unit.setCollectionView('grid');assert.equal(idsShown(),'a,b,c,d,e,f');assert.equal(get('collection-view-grid').attributes['aria-pressed'],'true');
assert.equal(JSON.stringify(fixture),unchanged);assert.equal(requests.filter(item=>item.options.method==='PATCH').length,0,'view changes never mutate data');
const unknown=rows().find(row=>row.dataset.id==='b');assert.equal(all(unknown).some(item=>item.attributes.role==='progressbar'),false,'unknown progress has no invented zero bar');
const movie=rows().find(row=>row.dataset.id==='c');assert.equal(all(movie).some(item=>item.attributes.role==='progressbar'),false,'completed film needs no progress bar');
context.unit.filters.collection.tags=['文学','历史'];context.unit.renderList();
for(const view of ['list','board','grid']){context.unit.setCollectionView(view);assert.equal(idsShown(),'b','all views share AND-tag filters');}
context.unit.filters.collection.tags=[];context.unit.filters.collection.status='in_progress';await context.unit.load();
assert.equal(idsShown(),'a,f');context.unit.filters.collection.kind='播客';context.unit.filters.collection.q='中文';await context.unit.load();assert.equal(idsShown(),'a');
Object.assign(context.unit.filters.collection,{q:'',status:'',kind:'',tags:[]});await context.unit.load();
get('favourite-filter').checked=true;get('favourite-filter').listeners.change();assert.equal(idsShown(),'a');
get('favourite-filter').checked=false;get('favourite-filter').listeners.change();
const star=rows().find(row=>row.dataset.id==='b').children[1];await star.listeners.click();assert.equal(fixture.find(item=>item.id==='b').favourite,true);assert.equal(get('collection-browser').hidden,false);
failFavourite=true;await rows().find(row=>row.dataset.id==='b').children[1].listeners.click();assert.match(get('collection-message').textContent,/刷新/);assert.equal(get('collection-message').hidden,false);failFavourite=false;
rows().find(row=>row.dataset.id==='a').children[0].listeners.click();await settle();assert.equal(context.unit.state.selection,'a');assert.equal(get('collection-browser').hidden,true);assert.equal(get('detail-panel').hidden,false);assert.equal(get('collection-return').hidden,false);
context.unit.returnToCollection();assert.equal(context.unit.state.selection,null);assert.equal(context.unit.state.collectionView,'grid');assert.equal(get('collection-browser').hidden,false);
context.unit.selectItem('a');await context.unit.editItem(context.unit.data.collection.items.find(item=>item.id==='a'));
get('collection-title').value='未保存草稿';allowLeave=false;const beforeBlockedMotion=motions.length;context.unit.returnToCollection();assert.equal(context.unit.state.editing,'edit');context.unit.setCollectionView('board');assert.equal(context.unit.state.collectionView,'grid');assert.equal(motions.length,beforeBlockedMotion,'rejected navigation never animates or discards a draft');
const draftConfirmations=confirmations;get('collection-sidebar-toggle').listeners.click();assert.equal(context.unit.state.editing,'edit');assert.equal(get('collection-title').value,'未保存草稿');assert.equal(confirmations,draftConfirmations,'sidebar toggle preserves drafts without a discard prompt');get('collection-sidebar-toggle').listeners.click();
allowLeave=true;const before=confirmations;context.unit.setCollectionView('board');assert.equal(confirmations,before+1,'one discard confirmation');assert.equal(context.unit.state.editing,null);assert.equal(context.unit.state.selection,null);
await context.unit.switchTab('journal');assert.equal(get('collection-browser').hidden,true);assert.equal(get('item-list').hidden,false);assert.equal(context.unit.state.selection,'j');
assert.equal(get('sidebar').hidden,false);assert.equal(get('collection-sidebar-toggle').hidden,true);assert.equal(get('app-shell').classList.contains('collection-sidebar-collapsed'),false);
await context.unit.switchTab('sources');assert.equal(get('collection-browser').hidden,true);
await context.unit.switchTab('review');assert.equal(get('collection-browser').hidden,true);assert.equal(get('review-panel').hidden,false);
await context.unit.switchTab('collection');assert.equal(context.unit.state.collectionView,'board');assert.equal(context.unit.state.selection,null);assert.equal(get('collection-browser').hidden,false);
assert.equal(get('sidebar').hidden,true);assert.equal(get('collection-sidebar-toggle').hidden,false);assert.equal(get('collection-sidebar-toggle').attributes['aria-expanded'],'false');assert.equal(context.unit.state.collectionSidebarCollapsed,true,'returning to collection remembers the collapsed sidebar');
console.log('Atlas collection views passed: shared filters, board groups, favourites, exact progress, detail/back and draft guards.');
