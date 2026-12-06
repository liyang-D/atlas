import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';

const code=await readFile(new URL('../static/app.js',import.meta.url),'utf8');
const html=await readFile(new URL('../templates/index.html',import.meta.url),'utf8');
const mobileCSS=await readFile(new URL('../static/mobile.css',import.meta.url),'utf8');

class Element {
  constructor(tag='div') {
    this.tagName=tag.toUpperCase();this.children=[];this.attributes={};this.dataset={};this.value='';this.hidden=false;this.listeners={};this.style={};this.textContent='';
    const classes=new Set();this.classList={toggle(name,force){force?classes.add(name):classes.delete(name);},contains:name=>classes.has(name)};
  }
  append(...items){for(const item of items){if(item.tagName==='#FRAGMENT')this.append(...item.children);else {item.parentElement=this;this.children.push(item);}}}
  replaceChildren(...items){this.children=[];this.append(...items);}
  addEventListener(name,fn){this.listeners[name]=fn;}
  setAttribute(name,value){this.attributes[name]=value;}
  removeAttribute(name){delete this.attributes[name];}
  querySelectorAll(selector){return this.children.flatMap(child=>[child,...child.querySelectorAll(selector)]).filter(child=>selector.split(',').includes(child.tagName.toLowerCase()));}
  contains(item){return item===this||this.children.some(child=>child.contains(item));}
  focus(){} reportValidity(){return true;}
}
const response=value=>({ok:true,status:200,json:async()=>structuredClone(value)});
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};

async function harness({mobile=false}={}) {
  const ids=new Map(),requests=[],events=[],listeners=new Map(),taxonomy={kinds:[],tags:['文学'],domains:['general']};
  const node=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id);};
  let hasDirty=false,hasBusy=false,failFlush=false,flushImpl=null,createCount=0,options,controller;
  const notes={
    show:async()=>{events.push('show');},
    hide:()=>events.push('hide'),
    refresh:async()=>events.push('refresh'),
    dirty:()=>hasDirty,busy:()=>hasBusy,hasDraft:()=>hasDirty,
    flush:async()=>{events.push('flush');if(flushImpl)return flushImpl();if(failFlush)throw new Error('Write failed');hasDirty=false;},
    destroy:()=>events.push('destroy'),
    setTags:tags=>events.push(['tags',Array.from(tags)]),
  };
  const window={
    AtlasNotes:{create(root,value){assert.equal(root,node('notes-panel'));createCount++;options=value;controller=notes;events.push('create');return notes;}},
    SharedAppearance:{animate:()=>events.push('animate')},
    matchMedia:()=>({matches:mobile,addEventListener(){}}),
    confirm(){events.push('confirm');return true;},
    addEventListener(name,fn){listeners.set(name,fn);},scrollTo(){},
  };
  const context=vm.createContext({
    console,URLSearchParams,TextEncoder,AbortController,setTimeout,clearTimeout,setInterval(){},Node:Element,HTMLInputElement:Element,
    window,document:{hidden:false,title:'Atlas',getElementById:node,createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#fragment'),addEventListener(name,fn){listeners.set(name,fn);}},
    fetch:async(path,opts={})=>{
      requests.push({path,opts});
      if(path==='/api/session')return response({token:'isolated-session'});
      if(path==='/api/taxonomy')return response(taxonomy);
      if(path.startsWith('/api/review/summary'))return response({start:'2026-11-30',end:'2026-12-06',title:'本周',stats:{},domains:[],days:[],activities:[],completed:[],ongoing:[],relatedSources:[]});
      if(path.startsWith('/api/review/reflection'))return response({item:null,revision:'review-revision'});
      return response({items:[],records:[],warnings:[],sources:[],revision:'independent-revision'});
    },
  });
  vm.runInContext(code.replace(/\}\)\(\);\s*$/,'globalThis.integration={state,dirty,poll,switchTab,taxonomy,noteController};})();'),context);
  await settle();
  return {api:context.integration,context,window,node,requests,events,taxonomy,listeners,get options(){return options;},get createCount(){return createCount;},get controller(){return controller;},
    dirty(value){hasDirty=value;},busy(value){hasBusy=value;},fail(value){failFlush=value;},flushWith(value){flushImpl=value;}};
}

test('The four-tab shell keeps notes after review on desktop and mobile',()=>{
  const matches=[...html.matchAll(/id="tab-([^"]+)"/g)].map(value=>value[1]);
  assert.deepEqual(matches,['journal','collection','review','notes']);
  assert.match(mobileCSS,/grid-template-columns:\s*repeat\(4,/);
  assert.ok(html.indexOf('/static/notes.js')<html.indexOf('/static/app.js'),'notes controller is available before shell initialisation');
});

test('Entering notes mounts the independent board once and hides normal record panels',async()=>{
  const h=await harness();const before=h.requests.length;
  await h.api.switchTab('notes');
  assert.equal(h.api.state.tab,'notes');assert.equal(h.createCount,1);
  assert.equal(h.node('notes-panel').hidden,false);assert.equal(h.node('sidebar').hidden,true);
  assert.equal(h.node('review-panel').hidden,true);assert.equal(h.node('detail-panel').hidden,true);
  assert.equal(h.node('tab-notes').attributes['aria-pressed'],'true');
  assert.equal(h.context.document.title,'便签 · Atlas');
  assert.equal(h.events.filter(value=>value==='show').length,1);
  assert.equal(h.requests.length,before,'the shell does not fetch journal, collection or sources when the independent board opens');
  await h.api.switchTab('journal');
  assert.ok(h.events.includes('flush'));assert.ok(h.events.includes('hide'));
  assert.equal(h.node('notes-panel').hidden,true);
  await h.api.switchTab('notes');
  assert.equal(h.createCount,1,'re-entry preserves the note controller and draft ownership');
  assert.equal(h.events.filter(value=>value==='show').length,2);
});

test('Dirty and in-flight notes are exposed to native quit protection and pause background polling',async()=>{
  const h=await harness();await h.api.switchTab('notes');
  h.dirty(true);const before=h.requests.length,refreshes=h.events.filter(value=>value==='refresh').length;
  assert.equal(h.api.dirty(),true);assert.equal(h.window.atlasHasUnsavedChanges(),true);
  await h.api.poll();assert.equal(h.requests.length,before);assert.equal(h.events.filter(value=>value==='refresh').length,refreshes);
  h.dirty(false);h.busy(true);
  assert.equal(h.window.atlasHasUnsavedChanges(),true);
  await h.api.poll();assert.equal(h.requests.length,before);
  h.busy(false);await h.api.poll();
  assert.ok(h.requests.some((value,index)=>index>=before&&value.path==='/api/taxonomy'));
  assert.equal(h.events.filter(value=>value==='refresh').length,refreshes+1);
  assert.equal(h.window.atlasHasUnsavedChanges(),false);
});

test('Failed note flush retains the tab and draft, while successful flush allows leaving without discard confirmation',async()=>{
  const h=await harness();await h.api.switchTab('notes');
  h.dirty(true);h.fail(true);
  await h.api.switchTab('collection');
  assert.equal(h.api.state.tab,'notes');assert.equal(h.api.dirty(),true);
  assert.equal(h.events.filter(value=>value==='hide').length,0);
  await assert.rejects(h.window.atlasFlushBeforeQuit(),/Write failed/);
  h.fail(false);
  await h.api.switchTab('journal');
  assert.equal(h.api.state.tab,'journal');assert.equal(h.api.dirty(),false);
  assert.equal(h.events.filter(value=>value==='hide').length,1);
  assert.equal(h.events.filter(value=>value==='confirm').length,0,'autosave flush, rather than a discard prompt, settles the note');
});

test('A tab switch waits for pending note persistence before it changes the active view',async()=>{
  const h=await harness();await h.api.switchTab('notes');
  let finish;h.busy(true);
  h.flushWith(()=>new Promise(resolve=>{finish=()=>{h.busy(false);resolve();};}));
  const leaving=h.api.switchTab('collection');await settle();
  assert.equal(h.api.state.tab,'notes');
  assert.equal(h.events.filter(value=>value==='hide').length,0);
  finish();await leaving;
  assert.equal(h.api.state.tab,'collection');
  assert.equal(h.node('notes-panel').hidden,true);
});

test('Shared taxonomy refresh sends only the tag vocabulary to the note board',async()=>{
  const h=await harness();await h.api.switchTab('notes');
  h.taxonomy.tags.push('想法');
  await h.options.onChange();
  const last=h.events.filter(Array.isArray).at(-1);
  assert.deepEqual(last,['tags',['文学','想法']]);
  assert.equal(h.api.state.tab,'notes');
  const before=h.requests.length;
  await h.options.api('/api/notes',{method:'POST',body:JSON.stringify({revision:'r',item:{title:'点子',content:'正文',tags:[]}})});
  const request=h.requests.slice(before).find(v=>v.path==='/api/notes');
  assert.equal(request.opts.headers['X-Atlas-Token'],'isolated-session');
  assert.ok(request.opts.signal instanceof AbortSignal,'note HTTP requests have the shell abort deadline');
});

test('Mobile notes use their own board controls without the generic journal create or filter toolbar',async()=>{
  const h=await harness({mobile:true});await h.api.switchTab('notes');
  assert.equal(h.node('mobile-page-title').textContent,'便签');
  assert.equal(h.node('mobile-browse-actions').hidden,true);
  assert.equal(h.node('mobile-back').hidden,true);
  assert.equal(h.node('mobile-count').textContent,'');
  assert.equal(h.node('sidebar').hidden,true);
  assert.equal(h.node('notes-panel').hidden,false);
});
