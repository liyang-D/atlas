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
const ids=new Map(),requests=[];
const get=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id);};
const c1='f0846336-ebdf-439e-b138-33796cf8c55a', c2='c1b5c34b-a33a-4daa-b0e8-193fe3b240de', j1='2c57fbd2-bb30-41c7-af22-3112d75b0caf';
const collection={id:c1,title:'Listening notebook',kind:'播客',status:'in_progress',progress:{current:3661,total:7200,unit:'second',label:null},tags:[],links:[],sourceRefs:[],reviewed:'unknown'};
const other={...collection,id:c2,title:'其他事项'};
const entry={id:j1,date:'2026-11-30',title:'听播客',text:'活动记录',domain:'阅读',durationMinutes:1,tags:[],links:[],sourceRefs:[],collectionId:c1,
  activity:{schema:'atlas-activity-record/v1',mode:'progress',collectionTitle:collection.title,durationBasis:'progress_delta',before:{progress:collection.progress},after:{progress:{...collection.progress,current:3721}}}};
let allowLeave=true, holdHistory=false, holdNavigation=false, missing=false;
let resolveHistory,resolveNavigation;
const response=(value,status=200)=>({ok:status<400,status,json:async()=>value});
const context=vm.createContext({console,URLSearchParams,TextEncoder,Node:Element,HTMLInputElement:Element,setTimeout,clearTimeout,setInterval(){},
  document:{hidden:false,getElementById:get,createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#fragment'),addEventListener(){}},
  window:{confirm:()=>allowLeave,addEventListener(){}},
  fetch:async(path,options={})=>{
    requests.push({path,options});
    if(path==='/api/taxonomy')return response({kinds:[],tags:[],domains:[]});
    if(path==='/api/session')return response({token:'token'});
    if(path===`/api/collection/${c1}/activities`){if(holdHistory)return new Promise(resolve=>{resolveHistory=()=>resolve(response({items:[entry]}));});return response({items:[entry]});}
    if(path===`/api/collection/${c2}/activities`)return response({items:[]});
    if(path===`/api/collection/${c1}`){if(missing)return response({error:'missing'},404);if(holdNavigation)return new Promise(resolve=>{resolveNavigation=()=>resolve(response({item:collection}));});return response({item:collection});}
    if(path===`/api/journal/${j1}`)return response({item:entry});
    if(path.startsWith('/api/journal?'))return response({items:[entry],revision:'base'});
    if(path.startsWith('/api/collection?'))return response({items:new URLSearchParams(path.split('?')[1]).get('q')?[]:[collection,other],revision:'base'});
    return response({items:[],records:[],revision:'base'});
  }});
const code=fs.readFileSync(new URL('../static/app.js',import.meta.url),'utf8');
vm.runInContext(code.replace(/\}\)\(\);\s*$/,'globalThis.unit={state,batch,filters,clockProgress,progressLabel,activityProgress,openLinkedRecord,switchTab,selectItem,renderDetail};})();'),context);
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
const history=()=>get('detail-body').children.find(section=>section.children[0]?.textContent==='活动记录')?.children[1];
await settle();
assert.equal(context.unit.progressLabel(collection),'01:01:01 / 02:00:00');
assert.equal(context.unit.clockProgress(360000),'100:00:00');
assert.equal(context.unit.progressLabel({progress:{current:3,total:8,unit:'minute'}}),'3 / 8 分钟');
assert.equal(context.unit.activityProgress(entry),'01:01:01 → 01:02:01');
assert.ok(get('detail-body').children.some(section=>section.children[0]?.textContent==='关联清单'));

context.unit.filters.collection.q='hidden by old filter';
await context.unit.openLinkedRecord('collection',c1);await settle();
assert.equal(context.unit.state.selection,c1);assert.equal(context.unit.filters.collection.q,'');
assert.ok(requests.some(request=>request.path===`/api/collection/${c1}`),'reference resolves directly instead of guessing from filtered items');
assert.equal(history().children[0].children[0].textContent,'听播客');
assert.match(history().children[0].children[1].textContent,/01:01:01 → 01:02:01/);
await history().children[0].children[0].listeners.click();await settle();
assert.equal(context.unit.state.tab,'journal');assert.equal(context.unit.state.selection,j1);

context.unit.batch.open=true;get('import-json').value='草稿';allowLeave=false;
await context.unit.openLinkedRecord('collection',c1);assert.equal(context.unit.state.tab,'journal');assert.equal(get('import-json').value,'草稿');
context.unit.batch.open=false;get('import-json').value='';allowLeave=true;
missing=true;await context.unit.openLinkedRecord('collection',c1);
assert.equal(context.unit.state.tab,'journal');assert.match(get('detail-message').textContent,/已移除/);missing=false;

await context.unit.switchTab('collection');context.unit.selectItem(c1);await settle();
holdHistory=true;context.unit.renderDetail();const obsolete=history();
context.unit.selectItem(c2);await settle();resolveHistory();await settle();
assert.equal(context.unit.state.selection,c2);assert.match(history().children[0].textContent,/暂无关联活动/);
assert.equal(obsolete.children[0].textContent,'读取活动记录…','late history cannot update detached details');holdHistory=false;

await context.unit.switchTab('journal');holdNavigation=true;
const pending=context.unit.openLinkedRecord('collection',c1);await settle();
await context.unit.switchTab('notes');resolveNavigation();await pending;await settle();
assert.equal(context.unit.state.tab,'notes','late linked navigation cannot pull the user away from another page');
console.log('Atlas linked UI passed: second precision, linked history/navigation, missing targets and stale response guards.');
