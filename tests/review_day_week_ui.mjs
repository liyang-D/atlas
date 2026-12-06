import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {test} from 'node:test';

class Element {
  constructor(tag='div') { this.tagName=tag.toUpperCase();this.children=[];this.attributes={};this.dataset={};this.value='';this.hidden=false;this.listeners={};this.style={};this.className='';this.classList={contains:name=>this.className.split(/\s+/).includes(name),toggle:(name,force)=>{const values=new Set(this.className.split(/\s+/).filter(Boolean));if(force??!values.has(name))values.add(name);else values.delete(name);this.className=[...values].join(' ');}}; }
  append(...items){for(const item of items){if(item.tagName==='#FRAGMENT')this.append(...item.children);else {item.parentElement=this;this.children.push(item);}}}
  replaceChildren(...items){this.children=[];this.append(...items);}
  addEventListener(name,callback){this.listeners[name]=callback;}
  setAttribute(name,value){this.attributes[name]=String(value);}
  removeAttribute(name){delete this.attributes[name];}
  querySelectorAll(selector){return this.children.flatMap(child=>[child,...child.querySelectorAll(selector)]).filter(child=>child.matches(selector));}
  matches(selector){return selector.split(/\s*,\s*/).some(part=>part===this.tagName.toLowerCase()||part===`#${this.id}`||part.startsWith('.')&&this.className.split(/\s+/).includes(part.slice(1))||part===`[role="${this.attributes.role}"]`||part.startsWith('[contenteditable]')&&Object.hasOwn(this.attributes,'contenteditable')&&this.attributes.contenteditable!=='false');}
  closest(selector){for(let node=this;node;node=node.parentElement)if(node.matches(selector))return node;return null;}
  contains(node){return node===this||this.children.some(child=>child.contains(node));}
  focus(){} reportValidity(){return true;}
}
const source=fs.readFileSync(new URL('../static/app.js',import.meta.url),'utf8');
const iso=date=>date.toISOString().slice(0,10),date=value=>new Date(`${value}T12:00:00Z`);
function bounds(period,anchor){const d=date(anchor);if(period==='day')return {start:anchor,end:anchor};if(period==='month'){d.setUTCDate(1);const start=iso(d);d.setUTCMonth(d.getUTCMonth()+1);d.setUTCDate(0);return {start,end:iso(d)};}d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);const start=iso(d);d.setUTCDate(d.getUTCDate()+6);return {start,end:iso(d)};}
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture(){
  const ids=new Map(),requests=[],held=[],windowListeners={};let holding=false,confirmation=true,confirmations=0;
  const get=id=>{if(!ids.has(id)){const node=new Element();node.id=id;ids.set(id,node);}return ids.get(id);};
  const items=[{id:'mon',date:'2026-11-30',title:'周一阅读',domain:'reading',durationMinutes:40},{id:'tue',date:'2026-12-01',title:'周二词汇',domain:'memory',durationMinutes:20,collectionId:'ongoing'},{id:'unknown',date:'2026-12-01',title:'未填用时',domain:'音乐',durationMinutes:null},{id:'wed',date:'2026-12-02',title:'周三听音乐',domain:'音乐',durationMinutes:60},{id:'sun',date:'2026-12-06',title:'周日阅读',domain:'reading',durationMinutes:90},{id:'next',date:'2026-12-07',title:'下周开发',domain:'技术',durationMinutes:15}];
  function summary(period,anchor){const {start,end}=bounds(period,anchor),activities=items.filter(item=>item.date>=start&&item.date<=end),known=activities.filter(item=>typeof item.durationMinutes==='number'),domains=new Map(),days=[];for(let day=start;day<=end;){const rows=activities.filter(item=>item.date===day),timed=rows.filter(item=>typeof item.durationMinutes==='number');days.push({date:day,count:rows.length,minutes:timed.reduce((sum,item)=>sum+item.durationMinutes,0),knownDurationCount:timed.length});const d=date(day);d.setUTCDate(d.getUTCDate()+1);day=iso(d);}for(const item of activities){const row=domains.get(item.domain)||{domain:item.domain,count:0,minutes:0,knownDurationCount:0};row.count++;if(typeof item.durationMinutes==='number'){row.minutes+=item.durationMinutes;row.knownDurationCount++;}domains.set(item.domain,row);}return {period,anchor,start,end,title:period==='day'?anchor:`${start} 至 ${end}`,activities:clone(activities),stats:{activityCount:activities.length,recordedMinutes:known.reduce((sum,item)=>sum+item.durationMinutes,0),knownDurationCount:known.length,unknownDurationCount:activities.length-known.length,activeDays:days.filter(item=>item.count).length,domainCount:domains.size},days,domains:[...domains.values()],completed:[{id:'done-tue',title:'周二完成',status:'completed',completed_at:'2026-12-01'},{id:'done-sun',title:'周日完成',status:'completed',completed_at:'2026-12-06'}].filter(item=>item.completed_at>=start&&item.completed_at<=end),ongoing:activities.some(item=>item.collectionId==='ongoing')?[{id:'ongoing',title:'进行中课程',status:'in_progress'}]:[],relatedSources:[{title:'周三整理',dates:{recorded_on:'2026-12-02'},sourceRef:'test:source'}].filter(item=>item.dates.recorded_on>=start&&item.dates.recorded_on<=end),warnings:[]};}
  const response=value=>({ok:true,status:200,json:async()=>clone(value)});
  const context=vm.createContext({console,URLSearchParams,Node:Element,HTMLInputElement:Element,setTimeout,clearTimeout,setInterval(){},document:{hidden:false,getElementById:get,createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#fragment'),addEventListener(){}},window:{confirm:()=>{confirmations++;return confirmation;},addEventListener(name,callback){windowListeners[name]=callback;}},fetch:async(path,options={})=>{requests.push({path,options});if(path==='/api/session')return response({token:'test'});if(path==='/api/taxonomy')return response({domains:['reading','memory','音乐','技术'],tags:[]});if(path.startsWith('/api/review/')){const query=new URLSearchParams(path.split('?')[1]),period=query.get('period'),anchor=query.get('anchor');let value;if(options.method==='PUT'){const body=JSON.parse(options.body);value={item:{text:body.text},revision:'saved'};}else if(path.startsWith('/api/review/summary'))value=summary(period,anchor);else value={item:{text:`${period}:${bounds(period,anchor).start}`},revision:`revision-${period}-${anchor}`};if(holding&&options.method!=='PUT')return new Promise((resolve,reject)=>held.push({path,resolve:()=>resolve(response(value)),reject}));return response(value);}return response({items:[],records:[],revision:'base'});}});
  vm.runInContext(source.replace(/\}\)\(\);\s*$/,'globalThis.unit={state,review,loadReview,changeReviewPeriod,switchTab,poll,saveReflection,renderReview};})();'),context);
  const settle=async()=>{for(let i=0;i<10;i++)await new Promise(resolve=>setImmediate(resolve));};
  const invoke=async(node,kind='click',extra={})=>{const event={target:node,detail:1,stopped:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...extra};await node.listeners[kind]?.(event);await settle();return event;};
  const chartDate=value=>get('review-trend').children.find(node=>node.attributes['aria-label']?.startsWith(value));
  const outputDate=value=>get('review-output-calendar').children.find(node=>node.attributes['aria-label']?.startsWith(value));
  const clickDay=async value=>{const node=chartDate(value);assert.ok(node,`visible weekly date ${value}`);return invoke(node,'click',{target:node.children[1]});};
  const stats=()=>Object.fromEntries(get('review-stats').children.filter(node=>node.children.length===2).map(node=>node.children.map(child=>child.textContent)));
  const labelTree=node=>[node.textContent||'',...node.children.map(labelTree)].join(' ');
  return {get,requests,held,items,unit:context.unit,window:context.window,windowListeners,settle,invoke,chartDate,outputDate,clickDay,stats,labelTree,hold(value){holding=value;},confirm(value){confirmation=value;},get confirmations(){return confirmations;},async start(period='week',anchor='2026-12-01'){await settle();await context.unit.switchTab('review');await context.unit.changeReviewPeriod(period,anchor);},async press(key){const event={key,target:new Element(),preventDefault(){this.defaultPrevented=true;}};windowListeners.keydown(event);await settle();return event;},summaries:()=>requests.filter(item=>item.path.startsWith('/api/review/summary')),writes:()=>requests.filter(item=>item.options.method==='PUT')};
}

test('week date activation enters real daily data while retaining all seven contextual bars',async()=>{
  const h=fixture();await h.start();const bars=h.get('review-trend').children.map(node=>node.children[0].children[0].style.height);assert.equal(h.stats()['记录'],'5 条');await h.clickDay('2026-12-01');
  assert.equal(h.unit.review.period,'day');assert.equal(h.unit.review.anchor,'2026-12-01');assert.equal(h.get('review-day').attributes['aria-pressed'],'true');assert.equal(h.get('review-trend').children.length,7);assert.deepEqual(h.get('review-trend').children.map(node=>node.children[0].children[0].style.height),bars);assert.equal(h.chartDate('2026-12-01').attributes['aria-pressed'],'true');
  assert.equal(h.stats()['记录'],'2 条');assert.equal(h.stats()['已记录用时'],'20 分钟');assert.equal(h.stats()['领域'],'2 个');assert.equal(h.stats()['本期完成'],'1 个');assert.equal(h.stats()['本期整理资料'],undefined);assert.equal(h.get('review-domains').children.length,2);assert.doesNotMatch(h.labelTree(h.get('review-domains')),/阅读/);assert.match(h.labelTree(h.get('review-activities')),/周二词汇/);assert.doesNotMatch(h.labelTree(h.get('review-activities')),/周一阅读|周日阅读/);assert.match(h.labelTree(h.get('review-completed')),/周二完成/);assert.doesNotMatch(h.labelTree(h.get('review-completed')),/周日完成/);assert.match(h.labelTree(h.get('review-ongoing')),/进行中课程/);assert.doesNotMatch(h.labelTree(h.get('review-related')),/周三整理/);assert.equal(h.get('review-text').value,'day:2026-12-01');assert.equal(h.writes().length,0,'navigating only reads summaries and reflections');
});

test('whole bar columns select days; only the surrounding canvas returns to that week',async()=>{
  const h=fixture();await h.start();const wed=h.chartDate('2026-12-02');await h.invoke(wed,'click',{target:wed.children[0].children[0].children[0]});assert.equal(h.unit.review.period,'day');assert.equal(h.unit.review.anchor,'2026-12-02');const same=h.chartDate('2026-12-02');await h.invoke(same,'click',{target:same.children[0].children[0]});assert.equal(h.unit.review.period,'day','clicking the selected day does not deselect it');
  const column=h.chartDate('2026-12-01');const clicked=await h.invoke(column,'click',{target:column.children[0]});assert.equal(clicked.stopped,true);assert.equal(h.unit.review.period,'day');assert.equal(h.unit.review.anchor,'2026-12-01');const whole=h.chartDate('2026-12-03');await h.invoke(whole);assert.equal(h.unit.review.period,'day');assert.equal(h.unit.review.anchor,'2026-12-03');await h.invoke(h.get('review-trend'));assert.equal(h.unit.review.period,'week');assert.equal(h.stats()['记录'],'5 条');assert.equal(h.get('review-trend').children.length,7);assert.equal(h.writes().length,0);
});

test('daily arrows and keyboard move by one day, crossing weeks refreshes seven-day context',async()=>{
  const h=fixture();await h.start('day','2026-12-06');assert.equal(h.get('review-trend').children.length,7);assert.equal(h.chartDate('2026-11-30').children[1].textContent,'30');await h.invoke(h.get('review-next'));assert.equal(h.unit.review.period,'day');assert.equal(h.unit.review.anchor,'2026-12-07');assert.equal(h.get('review-trend').children.length,7);assert.equal(h.chartDate('2026-12-07').attributes['aria-pressed'],'true');assert.ok(h.chartDate('2026-12-13'));assert.equal(h.chartDate('2026-12-06'),undefined);assert.equal(h.stats()['记录'],'1 条');
  await h.press('ArrowLeft');assert.equal(h.unit.review.anchor,'2026-12-06');assert.ok(h.chartDate('2026-11-30'));await h.press('ArrowRight');assert.equal(h.unit.review.anchor,'2026-12-07');await h.invoke(h.get('review-previous'));assert.equal(h.unit.review.anchor,'2026-12-06');assert.equal(h.writes().length,0);
});

test('empty days remain selectable and repeated same-week day moves reuse context until refresh/poll',async()=>{
  const h=fixture();await h.start('week');const weekly=()=>h.summaries().filter(item=>new URLSearchParams(item.path.split('?')[1]).get('period')==='week').length,initial=weekly();await h.clickDay('2026-12-03');assert.equal(h.unit.review.period,'day');assert.equal(h.stats()['记录'],'0 条');assert.equal(h.get('review-trend').children.length,7);assert.equal(h.get('review-domains').children.length,1);assert.match(h.labelTree(h.get('review-domains')),/没有记录/);await h.clickDay('2026-12-01');assert.equal(weekly(),initial,'day drilldown reuses the loaded same-week context');
  h.items.find(item=>item.id==='wed').durationMinutes=180;const previous=h.chartDate('2026-12-02').children[0].children[0].style.height;await h.invoke(h.get('review-refresh'));assert.ok(weekly()>initial,'explicit refresh reloads weekly chart data');assert.notEqual(h.chartDate('2026-12-02').children[0].children[0].style.height,previous);assert.equal(h.chartDate('2026-12-02').children[0].children[0].style.height,'100%');assert.equal(h.stats()['已记录用时'],'20 分钟','chart refresh does not turn daily totals into weekly totals');
  const beforePoll=weekly();h.items.find(item=>item.id==='sun').durationMinutes=360;await h.unit.poll();assert.ok(weekly()>beforePoll,'normal review refresh also refreshes context');assert.equal(h.chartDate('2026-12-06').children[0].children[0].style.height,'100%');
});

test('dirty daily reflections guard chart drilldown, chart reset and arrows; saves keep daily identity',async()=>{
  const h=fixture();await h.start('day','2026-12-01');h.get('review-text').value='当天复盘草稿';await h.invoke(h.get('review-text'),'input');h.confirm(false);const count=h.requests.length;await h.clickDay('2026-12-02');await h.invoke(h.outputDate('2026-12-02'));await h.invoke(h.get('review-trend'));await h.invoke(h.get('review-calendar'));await h.invoke(h.get('review-output-calendar'));await h.invoke(h.get('review-next'));assert.equal(h.unit.review.period,'day');assert.equal(h.unit.review.anchor,'2026-12-01');assert.equal(h.get('review-text').value,'当天复盘草稿');assert.equal(h.requests.length,count);
  await h.unit.saveReflection();const saved=JSON.parse(h.writes()[0].options.body);assert.equal(saved.period,'day');assert.equal(saved.anchor,'2026-12-01');assert.equal(saved.text,'当天复盘草稿');assert.equal(h.window.atlasHasUnsavedChanges(),false);h.confirm(true);await h.invoke(h.get('review-all-days'));assert.equal(h.unit.review.period,'week');assert.equal(h.get('review-text').value,'week:2026-11-30');
});

test('reactivating the selected day preserves its unsaved draft without a redundant prompt or request',async()=>{
  const h=fixture();await h.start('day','2026-12-01');h.get('review-text').value='继续写当天';await h.invoke(h.get('review-text'),'input');const before=h.requests.length,confirmations=h.confirmations;
  await h.clickDay('2026-12-01');const calendar=h.get('review-calendar').children.find(node=>node.attributes['aria-label']?.startsWith('2026-12-01'));await h.invoke(calendar);const selected=h.chartDate('2026-12-01');await h.invoke(selected,'click',{target:selected,detail:0});await h.invoke(h.outputDate('2026-12-01'));await h.invoke(h.outputDate('2026-12-01'),'click',{detail:0});
  assert.equal(h.requests.length,before);assert.equal(h.confirmations,confirmations);assert.equal(h.get('review-text').value,'继续写当天');assert.equal(h.window.atlasHasUnsavedChanges(),true);assert.equal(h.unit.review.period,'day');
});

test('late day and week-context responses cannot overwrite a newer selected date or reflection',async()=>{
  const h=fixture();await h.start();h.hold(true);const first=h.unit.changeReviewPeriod('day','2026-12-07');await h.settle();const older=h.held.splice(0);const second=h.unit.changeReviewPeriod('day','2026-12-08');await h.settle();const newer=h.held.splice(0);assert.ok(older.length>=2&&newer.length>=2);h.hold(false);newer.forEach(item=>item.resolve());await second;assert.equal(h.unit.review.anchor,'2026-12-08');assert.equal(h.get('review-text').value,'day:2026-12-08');const title=h.get('review-title').textContent,chart=h.get('review-trend').children;older.forEach(item=>item.resolve());await first;assert.equal(h.unit.review.anchor,'2026-12-08');assert.equal(h.get('review-title').textContent,title);assert.equal(h.get('review-text').value,'day:2026-12-08');assert.equal(h.get('review-trend').children,chart);assert.equal(h.get('review-trend').children.length,7);assert.ok(h.chartDate('2026-12-07'));
});

test('month retains its full calendar and existing local per-day activity filter',async()=>{
  const h=fixture();await h.start('month','2026-12-01');assert.equal(h.get('review-trend').children.length,31);const count=h.requests.length,total=h.stats()['记录'],reflection=h.get('review-text').value,cell=h.get('review-calendar').children.find(node=>node.attributes['aria-label']?.startsWith('2026-12-01'));await h.invoke(cell);assert.equal(h.unit.review.period,'month');assert.equal(h.unit.review.selectedDay,'2026-12-01');assert.equal(h.requests.length,count);assert.equal(h.stats()['记录'],total);assert.equal(h.get('review-text').value,reflection);assert.match(h.labelTree(h.get('review-activities')),/周二词汇/);assert.doesNotMatch(h.labelTree(h.get('review-activities')),/周三听音乐/);await h.invoke(h.get('review-trend'));assert.equal(h.unit.review.period,'month');await h.invoke(h.get('review-all-days'));assert.equal(h.unit.review.selectedDay,null);assert.match(h.labelTree(h.get('review-activities')),/周三听音乐/);
});


test('completion day tiles select real days while retaining the full weekly output context',async()=>{
  const h=fixture();await h.start();
  const weekLabels=h.get('review-output-calendar').children.filter(node=>node.className.includes('review-output-day')).map(node=>node.attributes['aria-label']);
  assert.equal(weekLabels.length,7);assert.match(h.outputDate('2026-12-01').attributes['aria-label'],/完成1个项目/);assert.match(h.outputDate('2026-12-02').attributes['aria-label'],/完成0个项目/);
  const cell=h.outputDate('2026-12-02');assert.equal(cell.tagName,'BUTTON');assert.equal(cell.type,'button');const event=await h.invoke(cell);assert.equal(event.stopped,true);
  assert.equal(h.unit.review.period,'day');assert.equal(h.unit.review.anchor,'2026-12-02');assert.equal(h.stats()['记录'],'1 条');assert.equal(h.stats()['已记录用时'],'1小时');assert.equal(h.stats()['本期完成'],'0 个');assert.equal(h.stats()['本期整理资料'],undefined);
  assert.equal(h.outputDate('2026-12-02').attributes['aria-pressed'],'true');assert.equal(h.outputDate('2026-12-01').attributes['aria-pressed'],'false');
  assert.deepEqual(h.get('review-output-calendar').children.filter(node=>node.className.includes('review-output-day')).map(node=>node.attributes['aria-label']),weekLabels);assert.equal(h.get('review-output-total').textContent,'本期完成 0 个项目');
  assert.equal(h.get('review-related').children.length,0);assert.doesNotMatch(h.labelTree(h.get('review-completed')),/周二完成|周日完成/);
  await h.invoke(h.outputDate('2026-12-06'));assert.equal(h.unit.review.anchor,'2026-12-06');assert.equal(h.stats()['本期完成'],'1 个');assert.match(h.labelTree(h.get('review-completed')),/周日完成/);
  await h.invoke(h.outputDate('2026-12-03'));assert.equal(h.unit.review.period,'day');assert.equal(h.unit.review.anchor,'2026-12-03');assert.equal(h.stats()['记录'],'0 条');assert.equal(h.outputDate('2026-12-03').attributes['aria-pressed'],'true');assert.equal(h.writes().length,0);
});

test('calendar gaps return to the week, but clicks inside any daily target do not',async()=>{
  const h=fixture();await h.start();
  for(const [id,dayClass,getDay] of [['review-trend','review-trend-day',()=>h.chartDate('2026-12-01')],['review-calendar','review-calendar-day',()=>h.get('review-calendar').children.find(node=>node.attributes['aria-label']?.startsWith('2026-12-01'))],['review-output-calendar','review-output-day',()=>h.outputDate('2026-12-01')]]){
    await h.clickDay('2026-12-01');const target=getDay();assert.ok(target.className.includes(dayClass));await h.invoke(h.get(id),'click',{target});assert.equal(h.unit.review.period,'day',id+' must not reset after a day target bubbles');
    const gap=new Element('span');gap.className='review-calendar-gap';h.get(id).append(gap);await h.invoke(h.get(id),'click',{target:gap});assert.equal(h.unit.review.period,'week',id+' gap resets the weekly period');assert.equal(h.unit.review.anchor,'2026-11-30');
  }
  assert.equal(h.writes().length,0);
});

test('all weekly canvases offer keyboard reset and keep native day-button activation intact',async()=>{
  const h=fixture();await h.start();
  for(const id of ['review-trend','review-calendar','review-output-calendar']){
    for(const key of ['Escape','Enter',' ']){await h.clickDay('2026-12-01');const event=await h.invoke(h.get(id),'keydown',{key});assert.equal(event.defaultPrevented,true);assert.equal(h.unit.review.period,'week');}
  }
  await h.clickDay('2026-12-01');const tile=h.outputDate('2026-12-02');const native=await h.invoke(h.get('review-output-calendar'),'keydown',{target:tile,key:'Enter'});assert.equal(native.defaultPrevented,undefined);await h.invoke(tile,'click',{detail:0});assert.equal(h.unit.review.anchor,'2026-12-02');assert.equal(h.writes().length,0);
});

test('same-week loading retains output tiles and month output remains a noninteractive independent calendar',async()=>{
  const h=fixture();await h.start();const cells=h.get('review-output-calendar').children;h.hold(true);await h.invoke(h.outputDate('2026-12-02'));assert.equal(h.unit.review.loading,true);assert.equal(h.get('review-output-calendar').children,cells);assert.equal(h.outputDate('2026-12-06').tagName,'BUTTON');h.hold(false);h.held.splice(0).forEach(item=>item.resolve());await h.settle();assert.equal(h.unit.review.period,'day');assert.equal(h.unit.review.anchor,'2026-12-02');
  await h.unit.changeReviewPeriod('month','2026-12-01');const output=h.get('review-output-calendar').children.filter(node=>node.className.includes('review-output-day'));assert.equal(output.length,31);for(const cell of output){assert.equal(cell.tagName,'SPAN');assert.equal(cell.listeners.click,undefined);assert.equal(cell.attributes['aria-pressed'],undefined);}
  const before=h.requests.length;await h.invoke(h.get('review-output-calendar'));await h.invoke(h.get('review-output-calendar'),'keydown',{key:'Enter'});assert.equal(h.unit.review.period,'month');assert.equal(h.requests.length,before);assert.equal(h.writes().length,0);
});


test('pending day requests retain the complete committed view, then reuse the same weekly chart nodes',async()=>{
  const h=fixture();await h.start('week','2026-12-01');
  const ids=['review-stats','review-domains','review-trend','review-calendar','review-output-calendar','review-activities','review-completed','review-ongoing'];
  const before=new Map(ids.map(id=>[id,h.get(id).children]));
  const title=h.get('review-title').textContent,reflection=h.get('review-text').value,summary=h.unit.review.summary,total=h.get('review-output-total').textContent;
  h.hold(true);await h.invoke(h.outputDate('2026-12-02'));
  assert.equal(h.unit.review.loading,true);assert.equal(h.get('review-panel').attributes['aria-busy'],'true');
  assert.equal(h.get('review-title').textContent,title);assert.equal(h.get('review-text').value,reflection);assert.equal(h.get('review-text').readOnly,true);assert.equal(h.unit.review.summary,summary);assert.equal(h.get('review-output-total').textContent,total);
  for(const id of ids)assert.equal(h.get(id).children,before.get(id),id+' must not collapse during I/O');
  assert.equal(h.outputDate('2026-12-02').attributes['aria-pressed'],'true');
  h.hold(false);h.held.splice(0).forEach(item=>item.resolve());await h.settle();
  assert.equal(h.unit.review.loading,false);assert.equal(h.get('review-panel').attributes['aria-busy'],'false');assert.equal(h.get('review-title').textContent,'2026-12-02');assert.equal(h.get('review-text').value,'day:2026-12-02');
  for(const id of ['review-trend','review-calendar','review-output-calendar'])assert.equal(h.get(id).children,before.get(id),id+' retains focusable daily nodes after success');
  assert.equal(h.stats()['记录'],'1 条');assert.equal(h.writes().length,0);
});

test('cross-week and month requests keep the old view until a complete replacement is available',async()=>{
  const h=fixture();await h.start('day','2026-12-06');
  for(const [period,anchor,count] of [['day','2026-12-07',7],['month','2026-12-01',31]]){
    const title=h.get('review-title').textContent,chart=h.get('review-trend').children,stats=h.get('review-stats').children,reflection=h.get('review-text').value;
    h.hold(true);const pending=h.unit.changeReviewPeriod(period,anchor);await h.settle();
    assert.equal(h.get('review-title').textContent,title);assert.equal(h.get('review-trend').children,chart);assert.equal(h.get('review-stats').children,stats);assert.equal(h.get('review-text').value,reflection);
    h.hold(false);h.held.splice(0).forEach(item=>item.resolve());await pending;
    assert.equal(h.unit.review.period,period);assert.equal(h.unit.review.anchor,anchor);assert.equal(h.get('review-trend').children.length,count);assert.notEqual(h.get('review-trend').children,chart);
  }
  assert.equal(h.writes().length,0);
});

test('failed navigation restores the identity, reflection and selected day of the retained view',async()=>{
  const h=fixture();await h.start('day','2026-12-01');
  const summary=h.unit.review.summary,chart=h.get('review-trend').children,title=h.get('review-title').textContent,text=h.get('review-text').value,revision=h.unit.review.revision;
  h.hold(true);const pending=h.unit.changeReviewPeriod('day','2026-12-07');await h.settle();
  const requests=h.held.splice(0);h.hold(false);requests[0].reject(new Error('temporary failure'));requests.slice(1).forEach(item=>item.resolve());await pending;
  assert.equal(h.unit.review.loading,false);assert.equal(h.unit.review.period,'day');assert.equal(h.unit.review.anchor,'2026-12-01');assert.equal(h.unit.review.summary,summary);assert.equal(h.unit.review.revision,revision);
  assert.equal(h.get('review-title').textContent,title);assert.equal(h.get('review-text').value,text);assert.equal(h.get('review-anchor').value,'2026-12-01');assert.equal(h.get('review-trend').children,chart);assert.equal(h.chartDate('2026-12-01').attributes['aria-pressed'],'true');assert.match(h.get('review-message').textContent,/temporary failure/);assert.equal(h.writes().length,0);
});

test('daily domains keep the containing week height and remeasure when the layout width changes',async()=>{
  const h=fixture();let width=300;const domains=h.get('review-domains');
  domains.getBoundingClientRect=()=>({width,height:Math.max(domains.children.length*48,parseFloat(domains.style.minHeight)||0)});
  await h.start('week','2026-12-01');const weeklyHeight=domains.style.minHeight;
  await h.clickDay('2026-12-02');assert.equal(domains.children.length,1);assert.equal(domains.style.minHeight,weeklyHeight,'calendar frame does not rise when the daily domain list is shorter');
  width=200;h.unit.renderReview();assert.equal(domains.style.minHeight,'48px','a different responsive width is measured instead of retaining desktop pixels');
});

test('statistics retain their week frame when the unknown-duration note disappears, then reset for a new width or week',async()=>{
  const h=fixture();let width=700;const stats=h.get('review-stats');
  stats.getBoundingClientRect=()=>({width,height:Math.max(71+(stats.children.some(row=>row.className==='review-stat-note')?28:0),parseFloat(stats.style.minHeight)||0)});
  await h.start('week','2026-12-01');assert.equal(stats.style.minHeight,'99px');
  h.hold(true);await h.invoke(h.outputDate('2026-12-02'));assert.equal(stats.style.minHeight,'99px');assert.equal(stats.children.some(row=>row.className==='review-stat-note'),true,'committed statistics remain until response');
  h.hold(false);h.held.splice(0).forEach(item=>item.resolve());await h.settle();
  assert.equal(h.unit.review.anchor,'2026-12-02');assert.equal(stats.children.some(row=>row.className==='review-stat-note'),false);assert.equal(stats.style.minHeight,'99px','removing the note must not shift the calendar by 28px');
  width=400;h.unit.renderReview();assert.equal(stats.style.minHeight,'71px','responsive width starts a newly measured frame');
  await h.clickDay('2026-12-01');assert.equal(stats.style.minHeight,'99px');await h.unit.changeReviewPeriod('day','2026-12-07');assert.equal(stats.style.minHeight,'71px','a different week does not inherit padding from old statistics');assert.equal(h.writes().length,0);
});
