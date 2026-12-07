process.env.TZ = 'Europe/London';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';

// Contract double: query changes are separate from committed input/change.
class Element {
  constructor(tag='div') { this.tagName=tag.toUpperCase();this.children=[];this.attributes={};this.dataset={};this.value='';this.hidden=false;this.listeners={};this.style={};const classes=new Set();this.classList={toggle:(name,on)=>on?classes.add(name):classes.delete(name),contains:name=>classes.has(name)}; }
  append(...items){for(const item of items)if(item.tagName==='#FRAGMENT')this.append(...item.children);else {item.parentElement=this;this.children.push(item);}}
  replaceChildren(...items){this.children=[];this.append(...items);}
  addEventListener(name,fn){this.listeners[name]=fn;}
  setAttribute(name,value){this.attributes[name]=value;}
  removeAttribute(name){delete this.attributes[name];}
  querySelectorAll(selector){return this.children.flatMap(child=>[child,...child.querySelectorAll(selector)]).filter(child=>selector.split(',').includes(child.tagName.toLowerCase()));}
  contains(node){return node===this||this.children.some(child=>child.contains(node));}
  closest(selector){for(let node=this;node;node=node.parentElement)if(selector===`#${node.id}`)return node;return null;}
  focus(){this.focused=true;} reportValidity(){return true;}
  emit(type){const event={target:this};for(let node=this;node;node=node.parentElement)node.listeners[type]?.(event);}
}
const source=fs.readFileSync(new URL('../static/app.js',import.meta.url),'utf8');
const searchSource=fs.readFileSync(new URL('../shared_ui/search.js',import.meta.url),'utf8');
const settle=async()=>{for(let i=0;i<6;i++)await new Promise(resolve=>setImmediate(resolve));};
async function fixture() {
  const ids=new Map(),widgets=new Map(),writes=[];let allowLeave=false;
  const node=id=>{if(!ids.has(id)){const item=new Element('input');item.id=id;ids.set(id,item);}return ids.get(id);};
  node('editor-form').append(node('collection-fields'),node('journal-fields'),node('item-domains'),node('item-tags'));
  node('collection-fields').append(node('collection-kind'));
  const SharedTagInput={attach(input,config){let values=[],draft='';const widget={config,setValues(next){values=Array.isArray(next)?[...next]:[next].filter(Boolean);draft='';input.value=values.join(', ');},getValues:()=>[...values],hasDraft:()=>!!draft.trim(),refreshSuggestions(){widget.refreshes++;},refreshes:0,focus(){input.focus();},setDisabled(value){widget.disabled=value;},destroy(){},type(value){draft=value;input.emit('shared-tag-draft');},get draft(){return draft;},flush(){if(draft.trim()){values=config.multiple?[...values,draft.trim()]:[draft.trim()];draft='';input.value=values.join(', ');input.emit('input');input.emit('change');}return [...values];}};widgets.set(input.id,widget);return widget;}};
  const taxonomy={kinds:['书籍','播客'],tags:['文学','Fiction'],domains:['reading','general']};
  const response=value=>({ok:true,status:200,json:async()=>structuredClone(value)});
  const context=vm.createContext({console,URLSearchParams,TextEncoder,Node:Element,HTMLInputElement:Element,setTimeout,clearTimeout,setInterval(){},
    document:{hidden:false,getElementById:node,createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#fragment'),addEventListener(){}},
    window:{SharedTagInput,matchMedia:()=>({matches:true,addEventListener(){}}),confirm:()=>allowLeave,addEventListener(){},scrollTo(){}},
    fetch:async(path,options={})=>{if(path==='/api/session')return response({token:'test'});if(path==='/api/taxonomy')return response(taxonomy);if(options.method){const body=JSON.parse(options.body);writes.push({path,body});return response({revision:'r2',item:{id:'saved',...(body.item||body.changes)}});}return response({items:[],revision:'r1'});}});
  vm.runInContext(searchSource,context);
  vm.runInContext(source.replace(/\}\)\(\);\s*$/,'globalThis.unit={state,data,filters,visibleItems,dirty,editItem,save,cancel,switchTab,taxonomy,formValues,renderDetail,renderList,collectionEntry};})();'),context);await settle();
  return {unit:context.unit,node,widgets,writes,taxonomy,window:context.window,allowLeave(value){allowLeave=value;}};
}

test('explicit Atlas save commits query drafts and preserves Chinese domain mapping',async()=>{
  const f=await fixture();await f.unit.editItem({id:'journal',date:'2026-12-02',title:'阅读',text:'正文',domain:'reading',tags:['Fiction']});
  assert.equal(f.widgets.get('item-domains').config.multiple,true);
  assert.deepEqual(f.widgets.get('item-domains').getValues(),['阅读']);assert.deepEqual(Array.from(f.unit.formValues().domains),['reading']);
  assert.deepEqual(Array.from(f.widgets.get('item-domains').config.suggestions()),['日常','阅读']);
  assert.deepEqual(f.widgets.get('item-tags').getValues(),['Fiction'],'initial spelling is retained');
  f.widgets.get('item-tags').type('文学');assert.equal(f.unit.dirty(),true);assert.equal(f.node('save').disabled,false);assert.equal(f.writes.length,0);
  await f.unit.save();assert.deepEqual(f.writes[0].body.changes.tags,['Fiction','文学']);assert.deepEqual(f.writes[0].body.changes.domains,['reading']);assert.equal(f.unit.dirty(),false);
});

test('custom category and domain drafts survive taxonomy refresh and protect navigation',async()=>{
  const f=await fixture();await f.unit.switchTab('collection');await f.unit.editItem();
  f.node('collection-title').value='测试';f.widgets.get('item-domains').setValues(['阅读','艺术']);const kind=f.widgets.get('collection-kind');kind.type('随笔');
  assert.equal(kind.config.multiple,false);const before=kind.refreshes;await f.unit.taxonomy();assert.equal(kind.draft,'随笔');assert.ok(kind.refreshes>before);
  await f.unit.switchTab('journal');assert.equal(f.unit.state.tab,'collection','query-only changes participate in leave guards');assert.equal(f.writes.length,0);
  await f.unit.save();assert.equal(f.writes[0].body.item.kind,'随笔');
  f.allowLeave(true);await f.unit.switchTab('journal');await f.unit.editItem();f.node('journal-text').value='新领域';f.widgets.get('item-domains').type('创作');
  await f.unit.save();assert.deepEqual(f.writes.at(-1).body.item.domains,['创作']);
});

test('discard and reopening use setValues rather than reviving an old query',async()=>{
  const f=await fixture();await f.unit.editItem();const tags=f.widgets.get('item-tags');tags.type('丢弃');
  await f.unit.cancel();assert.equal(f.unit.state.editing,'new');
  f.allowLeave(true);await f.unit.cancel();await f.unit.editItem({id:'next',text:'下一条',domain:'general',tags:['文学']});
  assert.equal(tags.hasDraft(),false);assert.deepEqual(tags.getValues(),['文学']);assert.equal(f.writes.length,0);
});

test('removed source pages cannot activate or issue source requests',async()=>{
  const f=await fixture();const before=f.unit.state.tab;await f.unit.switchTab('sources');assert.equal(f.unit.state.tab,before);assert.equal(f.writes.length,0);
});

test('journal and collection require domains and save multiple canonical domains without the legacy scalar',async()=>{
  for(const entity of ['journal','collection']) {
    const f=await fixture();await f.unit.switchTab(entity);await f.unit.editItem();
    f.node(entity==='journal'?'journal-text':'collection-title').value='跨领域记录';
    await f.unit.save();assert.equal(f.writes.length,0);assert.equal(f.node('editor-message').textContent,'请选择至少一个领域。');
    assert.equal(f.node('item-domains').focused,true);
    f.widgets.get('item-domains').setValues(['memory','词汇学习','阅读']);
    await f.unit.save();const saved=f.writes.at(-1).body.item;
    assert.deepEqual(saved.domains,['language','reading']);assert.equal(Object.hasOwn(saved,'domain'),false);
  }
});

test('multi-domain collection cards, journal rows and details retain each domain colour and icon',async()=>{
  const f=await fixture(),walk=node=>[node,...node.children.flatMap(walk)];
  const domains=['阅读','艺术'];
  const item={id:'multi',title:'交叉阅读',domains,tags:['心理学'],kind:'书籍',status:'in_progress',progress:{},links:[],sourceRefs:[]};
  await f.unit.switchTab('collection');f.unit.data.collection.items=[item];f.unit.state.selection=item.id;f.unit.renderDetail();
  const detail=walk(f.node('detail-meta')).filter(node=>(node.className||'').includes('domain-pill'));
  assert.deepEqual(detail.map(node=>node.textContent),['📚 阅读','🖼 艺术']);
  for(const layout of ['list','card']) {
    const pills=walk(f.unit.collectionEntry(item,layout)).filter(node=>(node.className||'').includes('domain-pill'));
    assert.deepEqual(pills.map(node=>node.className),detail.map(node=>node.className));
  }
  await f.unit.switchTab('journal');f.unit.data.journal.items=[{...item,date:'2026-12-02',text:'正文'}];f.unit.state.selection=item.id;f.unit.renderList();f.unit.renderDetail();
  assert.equal(walk(f.node('item-list')).filter(node=>(node.className||'').includes('domain-pill')).length,2);
  assert.equal(walk(f.node('detail-meta')).filter(node=>(node.className||'').includes('domain-pill')).length,2);
});


test('Vocabulary remains a literal topic and a custom vocabulary domain round-trips through details and save',async()=>{
  for(const domain of ['vocabulary','Vocabulary','language']) {
    const f=await fixture(),walk=node=>[node,...node.children.flatMap(walk)];
    const item={id:'literal-topic',title:'Short practice',text:'Keep this literal content.',date:'2026-12-02',domains:[domain],tags:['Vocabulary'],links:[],sourceRefs:[]};
    f.unit.data.journal.items=[item];f.unit.state.selection=item.id;f.unit.renderDetail();
    const pills=walk(f.node('detail-meta')).filter(node=>(node.className||'').includes('domain-pill'));
    assert.equal(pills.length,1);assert.equal(pills[0].textContent,domain==='language'?'🗣 语言':`✦ ${domain}`);
    await f.unit.editItem(item);assert.deepEqual(Array.from(f.unit.formValues().domains),[domain]);
    assert.deepEqual(f.widgets.get('item-tags').getValues(),['Vocabulary']);
    await f.unit.save();const changes=f.writes.at(-1).body.changes;
    assert.deepEqual(changes.domains,[domain]);assert.deepEqual(changes.tags,['Vocabulary']);
  }
});
