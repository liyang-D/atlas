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

const code=fs.readFileSync(new URL('../static/collection-layout.js',import.meta.url),'utf8');
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};

function fixture({preference=320,latePreference=false}={}) {
  let viewport=1100,resolvePreference,timerId=0,frameId=0;
  const requests=[],observers=[],timers=new Map(),frames=new Map(),listeners={};
  class Element {
    constructor(className='') {
      this.children=[];this.parent=null;this.hidden=false;this.attributes={};this.listeners={};this.captured=null;
      const classes=new Set(className.split(' ').filter(Boolean)),styles=new Map();
      Object.defineProperty(this,'className',{get:()=>[...classes].join(' '),set:value=>{classes.clear();value.split(' ').filter(Boolean).forEach(name=>classes.add(name));}});
      this.classList={contains:name=>classes.has(name),add:name=>classes.add(name),remove:name=>classes.delete(name)};
      this.style={getPropertyValue:name=>styles.get(name)||'',setProperty:(name,value)=>styles.set(name,value)};
    }
    append(child){child.parent=this;this.children.push(child);}
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);this.parent=null;}
    setAttribute(name,value){this.attributes[name]=value;}
    removeAttribute(name){delete this.attributes[name];}
    addEventListener(name,fn){this.listeners[name]=fn;}
    querySelectorAll(selector){const name=selector.split('.').at(-1);return this.children.filter(child=>child.classList.contains(name));}
    getBoundingClientRect(){
      const columnWidth=parseFloat(items.style.getPropertyValue('--collection-column-width'))||260;
      return this===items?{width:viewport,left:0}:{width:columnWidth,left:Math.max(0,items.children.indexOf(this))*(columnWidth+14)};
    }
    setPointerCapture(id){this.captured=id;}
    hasPointerCapture(id){return this.captured===id;}
    releasePointerCapture(){this.captured=null;}
    focus(){}
  }
  const items=new Element(),browser=new Element(),body=new Element(),sidebar=new Element();
  sidebar.style.setProperty('--sidebar-width','333px');
  // App data is deliberately present, but this module must only save its own preference.
  const records=[{id:'a',title:'原有记录',status:'in_progress'}];
  const state={selection:'a',filters:{tags:['文学']},draft:'未保存复盘\n第二行',timerStartedAt:123};
  const unchanged=JSON.stringify({records,state,sidebarWidth:sidebar.style.getPropertyValue('--sidebar-width')});
  const render=view=>{
    items.children.forEach(child=>{child.parent=null;});items.children=[];
    items.className=`collection-view-${view}`;
    for(let i=0;i<3;i++)items.append(new Element(view==='board'?'collection-column':view==='grid'?'collection-card-entry':'collection-list-entry'));
  };
  render('board');
  const preferenceResponse={ok:true,json:async()=>({collectionColumnWidth:preference,sidebarWidth:333})};
  const context=vm.createContext({console,Promise,JSON,Number,Math,AbortController,parseFloat,records,state,
    document:{getElementById:id=>({'collection-items':items,'collection-browser':browser,sidebar})[id],createElement:()=>new Element(),body},
    window:{AtlasI18n,addEventListener:(name,fn)=>listeners[name]=fn},
    getComputedStyle:()=>({columnGap:'14px'}),
    requestAnimationFrame(fn){const id=++frameId;frames.set(id,fn);return id;},
    setTimeout(fn){const id=++timerId;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id),
    MutationObserver:class{constructor(fn){observers.push(fn);}observe(){}},
    ResizeObserver:class{constructor(fn){observers.push(fn);}observe(){}},
    fetch:async(path,options={})=>{
      requests.push({path,options});
      if(path==='/api/session')return {ok:true,json:async()=>({token:'session'})};
      if(options.method==='PUT')return {ok:true};
      return latePreference?new Promise(resolve=>{resolvePreference=()=>resolve(preferenceResponse);}):preferenceResponse;
    }
  });
  vm.runInContext(code,context);
  const refresh=()=>{observers.forEach(fn=>fn());const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn());};
  const handles=()=>items.children.flatMap(node=>node.children).filter(node=>node.classList.contains('collection-column-resizer'));
  const send=(handle,name,props={})=>{
    const event={button:0,isPrimary:true,pointerId:1,clientX:0,preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;},...props};
    handle.listeners[name](event);return event;
  };
  return {items,browser,body,sidebar,requests,timers,listeners,handles,send,refresh,
    width:()=>items.style.getPropertyValue('--collection-column-width'),
    writes:()=>requests.filter(request=>request.options.method==='PUT'),
    resize(value){viewport=value;listeners.resize();refresh();},
    view(value){render(value);refresh();},
    flushTimers(){const pending=[...timers.values()];timers.clear();pending.forEach(fn=>fn());},
    resolvePreference:()=>resolvePreference(),
    assertUnchanged(){assert.equal(JSON.stringify({records,state,sidebarWidth:sidebar.style.getPropertyValue('--sidebar-width')}),unchanged,'resizing preserves sidebar, records, filters, draft and timer');}
  };
}

const app=fixture();
await settle();
const assertWidth=(value,{enabled=true,max=520}={})=>{
  assert.equal(app.width(),`${value}px`);
  for(const handle of app.handles()){
    assert.equal(handle.attributes['aria-valuenow'],String(value),'all column handles expose the shared width');
    assert.equal(handle.attributes['aria-valuemin'],'220');assert.equal(handle.attributes['aria-valuemax'],String(max));
    assert.equal(handle.hidden,!enabled);assert.equal(handle.tabIndex,enabled?0:-1);
    assert.equal(handle.attributes['aria-disabled'],String(!enabled));
  }
};
const assertReleased=handle=>{
  assert.equal(handle.captured,null);assert(!handle.classList.contains('is-dragging'));
  assert(!app.body.classList.contains('collection-columns-resizing'));
};
assert.equal(app.handles().length,3);assertWidth(320);assert.equal(app.writes().length,0,'loading preferences never saves');
const [first,second,third]=app.handles();
assert.equal(first.title, english ? 'Drag to resize all columns; double-click to reset' : '拖动调整所有列宽，双击恢复默认');
assert.equal(first.attributes['aria-label'], english ? 'Resize all columns' : '调整所有列宽');
assert.equal(app.send(first,'pointerdown',{button:2}).prevented,undefined);
assert.equal(app.send(first,'pointerdown',{isPrimary:false}).prevented,undefined);assert.equal(first.captured,null);

const down=app.send(second,'pointerdown',{clientX:640});
assert(down.prevented&&down.stopped);assert.equal(second.captured,1);
app.send(second,'pointermove',{clientX:720});assertWidth(360); // The second boundary divides movement across its two columns.
app.send(second,'pointermove',{clientX:760});assertWidth(380);
assert.equal(app.writes().length,0,'pointer movement stays local');
app.send(second,'pointerup');await settle();assertReleased(second);
assert.equal(app.writes().length,1);assert.deepEqual(JSON.parse(app.writes()[0].options.body),{collectionColumnWidth:380});

app.send(third,'pointerdown',{clientX:0});app.send(third,'pointermove',{clientX:60});assertWidth(400);
app.send(third,'pointercancel');await settle();assertReleased(third);
assert.equal(JSON.parse(app.writes().at(-1).options.body).collectionColumnWidth,400,'cancelling a drag saves the visible width');
app.send(first,'pointerdown',{clientX:0});app.send(first,'pointermove',{clientX:-1000});assertWidth(220);
app.send(first,'pointermove',{clientX:1000});assertWidth(520);app.listeners.blur();await settle();assertReleased(first);
const beforeResize=app.writes().length;
app.resize(300);assertWidth(300,{max:300});
app.resize(200);assertWidth(200,{enabled:false,max:220});
app.send(first,'pointerdown');app.send(first,'keydown',{key:'End'});assert.equal(first.captured,null);
app.resize(1100);assertWidth(520);
assert.equal(app.writes().length,beforeResize,'temporary window clamping preserves the preferred width without saving');

app.browser.hidden=true;app.refresh();assertWidth(520,{enabled:false});
app.send(first,'pointerdown');assert.equal(first.captured,null);
app.view('grid');app.browser.hidden=false;app.refresh();assertWidth(520);assert.equal(app.handles().length,3);
app.view('list');assert.equal(app.handles().length,0,'list view has no column resize handles');assert.equal(app.width(),'520px');
assert(first.parent===null&&second.parent===null&&third.parent===null,'view transitions remove obsolete handles');
app.view('grid');assertWidth(520);
assert.equal(app.writes().length,beforeResize,'route and list/grid transitions do not save or reset width');

const grid=app.handles()[0];
app.send(grid,'keydown',{key:'ArrowLeft',ctrlKey:true});assertWidth(520);
const key=app.send(grid,'keydown',{key:'ArrowLeft'});assert(key.prevented&&key.stopped);assertWidth(510);
app.send(grid,'keydown',{key:'ArrowLeft',shiftKey:true});assertWidth(470);
assert.equal(app.writes().length,beforeResize);assert.equal(app.timers.size,1);
app.flushTimers();await settle();assert.equal(app.writes().length,beforeResize+1,'keyboard changes debounce to one save');
app.send(grid,'keydown',{key:'Home'});assertWidth(220);
app.send(grid,'keydown',{key:'End'});assertWidth(520);app.flushTimers();await settle();
app.send(grid,'dblclick');await settle();assertWidth(260);
assert.deepEqual(JSON.parse(app.writes().at(-1).options.body),{collectionColumnWidth:260});
app.send(grid,'keydown',{key:'ArrowRight'});assertWidth(270);
const beforeClick=app.writes().length;
app.send(grid,'pointerdown',{clientX:270});assert.equal(app.timers.size,0);app.send(grid,'pointerup');await settle();
assert.equal(app.writes().length,beforeClick+1,'a click during debounce still saves the pending keyboard width');

app.assertUnchanged();
assert(app.requests.every(request=>request.path==='/api/session'||request.path==='/api/preferences'),'resizing never calls record APIs');
assert(app.writes().every(request=>Object.keys(JSON.parse(request.options.body)).join(',')==='collectionColumnWidth'),'saves contain only the column width preference');
assert(app.writes().every(request=>request.options.headers['X-Atlas-Token']==='session'));

const beforeClose=app.writes().length;
app.send(grid,'keydown',{key:'ArrowRight'});app.flushTimers(); // Queue an older save without letting its Promise run.
app.send(grid,'keydown',{key:'ArrowRight'});app.send(grid,'pointerdown',{clientX:290});
app.send(grid,'pointermove',{clientX:320});app.listeners.pagehide();assertReleased(grid);
assert.equal(app.timers.size,0);assert.equal(app.writes().length,beforeClose+1,'pagehide immediately saves the latest width');
assert.equal(app.writes().at(-1).options.keepalive,true);
assert.deepEqual(JSON.parse(app.writes().at(-1).options.body),{collectionColumnWidth:320});
await settle();assert.equal(app.writes().length,beforeClose+1,'an older queued save cannot overwrite the closing value');

const late=fixture({preference:500,latePreference:true});
const lateHandle=late.handles()[0];
late.send(lateHandle,'pointerdown',{clientX:260});late.send(lateHandle,'pointermove',{clientX:320});
late.resolvePreference();await settle();assert.equal(late.width(),'320px','a late preference response cannot override an active drag');
assert.equal(late.writes().length,0);late.send(lateHandle,'pointerup');await settle();
assert.deepEqual(JSON.parse(late.writes()[0].options.body),{collectionColumnWidth:320});late.assertUnchanged();

console.log('Atlas collection layout passed: shared board/grid width, drag boundaries, keyboard, persistence, clamping/restoration, route changes and unchanged records/sidebar.');
