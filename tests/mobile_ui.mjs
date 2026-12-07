import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

class Element {
  constructor(tag='div') {
    this.tagName=tag.toUpperCase();this.children=[];this.attributes={};this.dataset={};this.value='';this.hidden=false;this.listeners={};this.style={};
    const classes=new Set();this.classList={toggle(name,force){force?classes.add(name):classes.delete(name);},contains:name=>classes.has(name)};
  }
  append(...items){for(const item of items)if(item.tagName==='#FRAGMENT')this.append(...item.children);else {item.parentElement=this;this.children.push(item);}}
  replaceChildren(...items){this.children=[];this.append(...items);}
  addEventListener(name,callback){this.listeners[name]=callback;}
  setAttribute(name,value){this.attributes[name]=value;}
  removeAttribute(name){delete this.attributes[name];}
  querySelectorAll(selector){return this.children.flatMap(child=>[child,...child.querySelectorAll(selector)]).filter(child=>selector.split(',').includes(child.tagName.toLowerCase()));}
  contains(item){return item===this||this.children.some(child=>child.contains(item));}
  closest(selector){for(let node=this;node;node=node.parentElement)if(selector===`#${node.id}`)return node;return null;}
  focus(){this.focused=true;}
  reportValidity(){return true;}
}
const ids=new Map(),requests=[],opened=[],scrolls=[],windowListeners={},motions=[];
const get=id=>{if(!ids.has(id)){const element=new Element();element.id=id;ids.set(id,element);}return ids.get(id);};
const media={matches:true,listeners:{},addEventListener(name,callback){this.listeners[name]=callback;}};
let allowLeave=true,inactive=false;
const base={domains:['阅读'],kind:'书籍',status:'in_progress',progress:{current:4,total:10,unit:'chapter'},tags:['文学'],links:[],sourceRefs:[],notes:'已有笔记',favourite:false,reviewed:'unknown'};
let collections=[{...base,id:'c',title:'测试书籍',created_at:'2026-11-29T12:00:00Z'}];
let journals=[{id:'j',title:'测试日记',date:'2026-11-29',text:'今天的记录',domain:'阅读',tags:['文学'],links:[],sourceRefs:[]}];
const sources=[{sourceRef:'fixture:1',title:'只读资料',domain:'reading',summary:'示例摘要',links:[{label:'参考网页',uri:'https://example.com/article'},{label:'本地笔记',uri:'/tmp/atlas-example/note.md'}]}];
const response=(value,status=200)=>({ok:status<400,status,json:async()=>structuredClone(value)});
const context=vm.createContext({console,URLSearchParams,TextEncoder,Node:Element,HTMLInputElement:Element,setTimeout,clearTimeout,setInterval(){},
  document:{hidden:false,getElementById:get,createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#fragment'),addEventListener(){}},
  window:{SharedAppearance:{animate:node=>motions.push(node.id)},AtlasRuntime:{isLAN:true,inactive:()=>inactive},matchMedia:()=>media,confirm:()=>allowLeave,scrollTo:value=>scrolls.push(value),open:(...args)=>opened.push(args),addEventListener(name,callback){windowListeners[name]=callback;}},
  fetch:async(path,options={})=>{
    requests.push({path,options});
    if(path==='/api/session')return response({token:'test'});
    if(path==='/api/taxonomy')return response({kinds:['书籍'],tags:['文学'],domains:['阅读']});
    if(path==='/api/sources')return response({records:sources,sources:[],warnings:[]});
    if(path==='/api/open-link')return response({ok:true});
    if(path.endsWith('/activities'))return response({items:[]});
    const entity=path.startsWith('/api/collection')?'collection':'journal';
    let items=entity==='collection'?collections:journals;
    if(options.method){
      const body=JSON.parse(options.body),id=path.split('/').at(-1);
      if(options.method==='DELETE')items=items.filter(item=>item.id!==id);
      else if(options.method==='PATCH')items=items.map(item=>item.id===id?{...item,...body.changes}:item);
      else items=[...items,{...body.item,id:'new'}];
      if(entity==='collection')collections=items;else journals=items;
      return response({revision:'next',item:options.method==='DELETE'?undefined:items.find(item=>item.id===(options.method==='POST'?'new':id))});
    }
    return response({items,revision:'base'});
  }});
const code=fs.readFileSync(new URL('../static/app.js',import.meta.url),'utf8');
vm.runInContext(code.replace(/\}\)\(\);\s*$/,'globalThis.unit={state,data,filters,load,switchTab,selectItem,editItem,save,remove,renderDetail,renderList,poll,openLink,appendLinks,returnToMobileList,syncMobileNavigation};})();'),context);
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
const all=element=>[element,...element.children.flatMap(all)];
await settle();
assert.equal(motions.length,0,'initial mobile loading stays still');
assert.equal(context.unit.state.selection,null,'phone starts with a readable list rather than an automatically selected detail');
assert.equal(get('app-shell').classList.contains('mobile-detail'),false);
assert.equal(get('mobile-count').textContent,'1 条');
assert.equal(get('app-shell').classList.contains('lan-mode'),true);
get('mobile-filter').listeners.click();
assert.equal(get('mobile-filter').attributes['aria-expanded'],'true');
get('item-list').children[0].children[0].listeners.click();
assert.equal(motions.at(-1),'main','selecting a note animates the content pane');
assert.equal(context.unit.state.selection,'j');assert.equal(get('mobile-back').hidden,false);
assert.equal(get('app-shell').classList.contains('mobile-detail'),true);assert.equal(get('mobile-filter').attributes['aria-expanded'],'false');
assert.ok(scrolls.length,'entering details returns to the top of the phone screen');
await get('mobile-back').listeners.click();assert.equal(context.unit.state.selection,null);
assert.equal(motions.at(-1),'item-list','Back animates the visible library, not the hidden content pane');

// The compact + uses the same revision-checked editor and protects drafts on Back.
get('mobile-new').listeners.click();await settle();
assert.equal(context.unit.state.editing,'new');get('journal-text').value='手机草稿';get('item-domains').value='阅读';
allowLeave=false;const beforeBack=requests.length,beforeBlockedMotion=motions.length;await get('mobile-back').listeners.click();
assert.equal(context.unit.state.editing,'new');assert.equal(get('journal-text').value,'手机草稿');assert.equal(requests.length,beforeBack);
assert.equal(motions.length,beforeBlockedMotion,'draft rejection does not animate');
allowLeave=true;await context.unit.save();
const created=requests.find(request=>request.path==='/api/journal'&&request.options.method==='POST');
assert.equal(JSON.parse(created.options.body).item.text,'手机草稿');assert.equal(JSON.parse(created.options.body).revision,'base');
assert.equal(context.unit.state.selection,'new');assert.equal(get('app-shell').classList.contains('mobile-detail'),true);
await get('mobile-back').listeners.click();

await context.unit.switchTab('collection');
assert.equal(get('sidebar').hidden,false);assert.equal(get('collection-browser').hidden,false);
context.unit.state.collectionSidebarCollapsed=true;
media.matches=false;media.listeners.change();assert.equal(get('sidebar').hidden,true,'desktop collapse still works');
media.matches=true;media.listeners.change();assert.equal(get('sidebar').hidden,false,'phone search is usable even with a saved desktop collapse');
const original=JSON.stringify(collections);
get('collection-items').children[0].children[0].listeners.click();await settle();
const listPills=all(get('collection-items')).filter(element=>/^pill (kind|status)-/.test(element.className||''));
const detailPills=[...get('detail-eyebrow').children,...get('detail-meta').children].filter(element=>/^pill (kind|status)-/.test(element.className||''));
for(const pill of detailPills)assert.ok(listPills.some(outer=>outer.className===pill.className&&outer.textContent===pill.textContent),'category/status icons and colours match outside and inside details');
assert.equal(JSON.stringify(collections),original,'navigation never retags or changes records');
get('detail-edit').listeners.click();await settle();get('collection-title').value='修改后的书名';await context.unit.save();
assert.equal(collections[0].title,'修改后的书名');
assert.ok(requests.some(request=>request.path==='/api/collection/c'&&request.options.method==='PATCH'));
await context.unit.remove();assert.equal(collections.length,0);assert.equal(get('app-shell').classList.contains('mobile-detail'),false);

// LAN web links are native phone anchors; local links cannot send a host-open request.
journals[0].links=sources[0].links;await context.unit.switchTab('journal');assert.equal(context.unit.state.selection,null);
context.unit.selectItem('j');
const link=all(get('detail-body')).find(element=>element.tagName==='A');
assert.equal(link.href,'https://example.com/article');assert.equal(link.target,'_blank');assert.equal(link.rel,'noopener noreferrer');
assert.ok(all(get('detail-body')).some(element=>element.className==='local-link-note'&&element.textContent.includes('电脑')));
const beforeLocal=requests.length;await context.unit.openLink('/tmp/atlas-example/note.md');assert.equal(requests.length,beforeLocal);
await context.unit.openLink('https://example.com/article');assert.equal(opened[0][0],'https://example.com/article');
context.window.AtlasRuntime=undefined;await context.unit.openLink('/tmp/atlas-example/note.md');assert.equal(requests.at(-1).path,'/api/open-link','desktop native-open behaviour remains available');
context.window.AtlasRuntime={isLAN:true,inactive:()=>inactive};

inactive=true;let beforePoll=requests.length;await context.unit.poll();assert.equal(requests.length,beforePoll,'idle LAN pages stop background requests');
inactive=false;context.document.hidden=true;await context.unit.poll();assert.equal(requests.length,beforePoll,'hidden pages send no background requests');
context.document.hidden=false;await context.unit.poll();assert.ok(requests.length>beforePoll,'active visible pages can refresh');
console.log('Atlas mobile UI passed: list/detail, draft guard, journal create, collection edit/delete, desktop collapse, shared chips, phone links and inactive polling.');
