import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const english = process.env.ATLAS_TEST_LANGUAGE === 'en';
const catalog = Object.create(null);
const AtlasI18n = english ? {
  language: 'en', locale: 'en-GB',
  register(values) { Object.assign(catalog, values); },
  t(key, params = {}) { return (catalog[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? '{' + name + '}')); }
} : undefined;

class Element {
  constructor() {
    this.hidden=false; this.attributes={}; this.listeners={}; this.title=''; this.captured=null;
    const classes=new Set();
    this.classList={contains:name=>classes.has(name),add:name=>classes.add(name),remove:name=>classes.delete(name)};
    const styles=new Map(); this.style={getPropertyValue:name=>styles.get(name)||'',setProperty:(name,value)=>styles.set(name,value)};
  }
  setAttribute(name,value){this.attributes[name]=value;}
  removeAttribute(name){delete this.attributes[name];}
  addEventListener(name,fn){this.listeners[name]=fn;}
  getBoundingClientRect(){return {width:viewport};}
  setPointerCapture(id){this.captured=id;}
  hasPointerCapture(id){return this.captured===id;}
  releasePointerCapture(){this.captured=null;}
  focus(){}
}
let viewport=1200;
const shell=new Element(),sidebar=new Element(),handle=new Element(),body=new Element();
const ids={'app-shell':shell,sidebar,'sidebar-resizer':handle};
const listeners={},requests=[],observers=[],timers=new Map();let timerId=0;
// Draft and application state are deliberately present but belong to the app controller.
const draft={value:'未保存复盘\n第二行'},state={selection:'record-a',filters:{tags:['文学']},timerStartedAt:123};
const original=JSON.stringify({draft,state});
const context=vm.createContext({console,Promise,JSON,Number,Math,AbortController,
  document:{getElementById:id=>ids[id],body},
  window:{AtlasI18n,addEventListener:(name,fn)=>listeners[name]=fn},
  setTimeout(fn){const id=++timerId;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);},
  ResizeObserver:class{constructor(fn){this.fn=fn;observers.push(this);}observe(){}},
  MutationObserver:class{constructor(fn){this.fn=fn;observers.push(this);}observe(){}},
  fetch:async(path,options={})=>{requests.push({path,options});return {ok:true,json:async()=>path==='/api/session'?{token:'session'}:{sidebarWidth:380}};},
  draft,state
});
vm.runInContext(fs.readFileSync(new URL('../static/pane-layout.js',import.meta.url),'utf8'),context);
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
const event=(props={})=>({button:0,isPrimary:true,pointerId:1,clientX:0,preventDefault(){this.prevented=true;},...props});
const send=(name,props)=>{const e=event(props);handle.listeners[name](e);return e;};
const width=()=>shell.style.getPropertyValue('--sidebar-width');
const writes=()=>requests.filter(r=>r.options.method==='PUT');
const observe=()=>observers.forEach(observer=>observer.fn());
const flush=()=>{const pending=[...timers.values()];timers.clear();pending.forEach(fn=>fn());};
await settle();
assert.equal(width(),'380px'); assert.equal(handle.attributes['aria-valuenow'],'380');
assert.equal(writes().length,0,'reading preferences never saves');
assert.equal(send('pointerdown',{button:2}).prevented,undefined);assert.equal(handle.captured,null);
assert.equal(send('pointerdown',{clientX:380}).prevented,true);assert.equal(handle.captured,1);assert(body.classList.contains('sidebar-resizing'));
send('pointermove',{clientX:430}); assert.equal(width(),'430px');
send('pointermove',{clientX:1000});assert.equal(width(),'440px');
assert.equal(writes().length,0,'pointer moves stay local');
send('pointerup');await settle(); assert.equal(writes().length,1);assert.deepEqual(JSON.parse(writes()[0].options.body),{sidebarWidth:440});
assert.equal(handle.title, english ? 'Drag to resize; double-click to reset' : '拖动调整宽度，双击恢复默认');
assert.equal(handle.captured,null);assert(!body.classList.contains('sidebar-resizing'));
viewport=800;listeners.resize();assert.equal(width(),'380px');assert.equal(handle.attributes['aria-valuemax'],'380');
viewport=1200;listeners.resize();assert.equal(width(),'440px','larger window restores preferred width');
assert.equal(writes().length,1,'window clamping never overwrites the preference');
viewport=720;listeners.resize();assert.equal(handle.hidden,true);assert.equal(handle.tabIndex,-1);
send('pointerdown');send('keydown',{key:'ArrowLeft'});assert.equal(handle.captured,null);assert.equal(writes().length,1);
viewport=1200;listeners.resize();assert.equal(handle.hidden,false);
send('keydown',{key:'ArrowLeft'});assert.equal(width(),'430px');
send('keydown',{key:'ArrowLeft',shiftKey:true});assert.equal(width(),'390px');assert.equal(writes().length,1);
flush();await settle();assert.equal(writes().length,2,'keyboard changes debounce to one save');
send('keydown',{key:'Home'});assert.equal(width(),'220px');send('keydown',{key:'End'});assert.equal(width(),'440px');flush();await settle();
send('pointerdown',{clientX:440});send('pointermove',{clientX:200});assert.equal(width(),'220px');send('pointercancel');await settle();assert.equal(handle.captured,null);assert(!body.classList.contains('sidebar-resizing'));
send('dblclick');await settle();assert.equal(width(),'305px');assert.deepEqual(JSON.parse(writes().at(-1).options.body),{sidebarWidth:305});
for(const mode of ['collection-sidebar-collapsed','review-mode']){
  shell.classList.add(mode);sidebar.hidden=true;observe();assert.equal(handle.hidden,true);assert.equal(handle.tabIndex,-1);
  const count=writes().length;send('keydown',{key:'End'});assert.equal(writes().length,count);
  shell.classList.remove(mode);sidebar.hidden=false;observe();assert.equal(handle.hidden,false);assert.equal(width(),'305px');
}
send('pointerdown',{clientX:305});send('pointermove',{clientX:335});listeners.blur();await settle();assert.equal(handle.captured,null);assert(!body.classList.contains('sidebar-resizing'));
send('keydown',{key:'ArrowRight'});const beforePending=writes().length;
send('pointerdown',{clientX:345});assert.equal(timers.size,0);send('pointerup');await settle();
assert.equal(writes().length,beforePending+1,'a click during keyboard debounce still saves the pending width');
assert.equal(JSON.parse(writes().at(-1).options.body).sidebarWidth,345);
assert.equal(JSON.stringify({draft,state}),original,'all resizing preserves draft, selection, filters and timer state');
assert(requests.every(r=>r.path==='/api/session'||r.path==='/api/preferences'),'resizing never calls collection, journal, review or source APIs');
assert(writes().every(r=>r.options.headers['X-Atlas-Token']==='session'));
const beforeClose=writes().length;
send('keydown',{key:'ArrowRight'});flush(); // Leave an older save waiting in the Promise queue.
send('keydown',{key:'ArrowRight'});send('pointerdown',{clientX:365});send('pointermove',{clientX:385});
listeners.pagehide();
assert.equal(handle.captured,null);assert(!body.classList.contains('sidebar-resizing'));
assert.equal(writes().length,beforeClose+1,'pagehide sends latest width immediately');
assert.equal(writes().at(-1).options.keepalive,true);assert.equal(JSON.parse(writes().at(-1).options.body).sidebarWidth,385);
await settle();assert.equal(writes().length,beforeClose+1,'old queued saves cannot overwrite the closing value');
console.log('Atlas pane layout passed: drag, keyboard, persistence, clamping/restoration, narrow/collapsed/review modes and unchanged drafts/records/timers.');
