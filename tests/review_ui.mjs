process.env.TZ = 'Europe/London';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
class Element {
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.attributes={};this.dataset={};this.value='';this.hidden=false;this.listeners={};this.style={};const classes=new Set();this.classList={toggle(name,force){if(force)classes.add(name);else classes.delete(name);},contains:name=>classes.has(name)};}
  append(...items){for(const item of items){if(item.tagName==='#FRAGMENT')this.append(...item.children);else {item.parentElement=this;this.children.push(item);}}}
  replaceChildren(...items){this.children=[];this.append(...items);}
  addEventListener(name,callback){this.listeners[name]=callback;}
  setAttribute(name,value){this.attributes[name]=value;}
  removeAttribute(name){delete this.attributes[name];}
  querySelectorAll(selector){return this.children.flatMap(child=>[child,...child.querySelectorAll(selector)]).filter(child=>selector==='input'?child.tagName==='INPUT':false);}
  contains(item){return item===this||this.children.some(child=>child.contains(item));}
  closest(selector){for(let node=this;node;node=node.parentElement)if(selector.split(/\s*,\s*/).some(part=>part.startsWith('.')&&String(node.className||'').split(/\s+/).includes(part.slice(1))||part===node.tagName.toLowerCase()||part===`[role="${node.attributes.role}"]`||part.startsWith('[contenteditable]')&&Object.hasOwn(node.attributes,'contenteditable')&&node.attributes.contenteditable!=='false'))return node;return null;}
  focus(){}
  reportValidity(){return true;}
}
const ids=new Map(),requests=[],windowListeners={};
const get=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id);};
let confirm=true,conflict=false,hold=false;
const held=[];
function response(value,status=200){return {ok:status<400,status,json:async()=>value};}
function summary(anchor,period='week'){
  const stamp=new Date(`${anchor}T12:00:00Z`),iso=date=>date.toISOString().slice(0,10);let start=anchor,end=anchor;
  if(period==='week'){stamp.setUTCDate(stamp.getUTCDate()-(stamp.getUTCDay()+6)%7);start=iso(stamp);stamp.setUTCDate(stamp.getUTCDate()+6);end=iso(stamp);}
  if(period==='month'){stamp.setUTCDate(1);start=iso(stamp);stamp.setUTCMonth(stamp.getUTCMonth()+1);stamp.setUTCDate(0);end=iso(stamp);}
  const event=new Date(`${start}T12:00:00Z`);event.setUTCDate(event.getUTCDate()+(period==='day'?0:2));const date=iso(event),hasRecord=period!=='day'||event.getUTCDay()===3;
  return {period,anchor,start,end,title:anchor,stats:{activityCount:hasRecord?1:0,recordedMinutes:hasRecord?12:0,knownDurationCount:hasRecord?1:0,unknownDurationCount:0,activeDays:hasRecord?1:0,domainCount:hasRecord?1:0},domains:hasRecord?[{domain:'learning',count:1,minutes:12,knownDurationCount:1}]:[],days:hasRecord?[{date,count:1,minutes:12,knownDurationCount:1}]:[],activities:hasRecord?[{id:'a',date,title:'记录',domain:'learning',durationMinutes:12}]:[],completed:[],ongoing:[],relatedSources:[],warnings:[]};
}
const context=vm.createContext({console,URLSearchParams,Node:Element,HTMLInputElement:Element,setTimeout,clearTimeout,setInterval(){},
  document:{hidden:false,getElementById:get,createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('#fragment'),addEventListener(){}},window:{confirm:()=>confirm,addEventListener(name,callback){windowListeners[name]=callback;}},
  fetch:async(path,options={})=>{requests.push({path,options});
    if(path==='/api/session')return response({token:'test'});
    if(path==='/api/taxonomy')return response({domains:['learning','reading','技术'],tags:['listen','My Artist']});
    if(path.startsWith('/api/review/summary')){const query=new URLSearchParams(path.split('?')[1]),anchor=query.get('anchor'),period=query.get('period');if(hold)return new Promise(resolve=>held.push({path,resolve,value:summary(anchor,period)}));return response(summary(anchor,period));}
    if(path.startsWith('/api/review/reflection')){if(options.method==='PUT'){if(conflict)return response({error:'conflict'},409);return response({item:{text:JSON.parse(options.body).text},revision:'next'});}if(hold)return new Promise(resolve=>held.push({path,resolve,value:{item:{text:'remote'},revision:'remote'}}));return response({item:{text:''},revision:'base'});}
    return response({items:[],records:[],revision:'base'});
  }});
const code=fs.readFileSync(new URL('../static/app.js',import.meta.url),'utf8');
vm.runInContext(code.replace(/\}\)\(\);\s*$/,'globalThis.unit={state,filters,review,loadReview,changeReviewPeriod,saveReflection,switchTab,poll,shiftReviewAnchor,canonicalDomain,renderReview,domainTone};})();'),context);
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
await settle();
assert.equal(context.unit.state.tab,'journal');
await context.unit.switchTab('review');assert.equal(get('sidebar').hidden,true);assert.equal(get('review-panel').hidden,false);
assert.equal(get('review-calendar').children.filter(child=>child.tagName==='BUTTON').length,7);assert.equal(get('review-trend').children.length,7);assert.equal(get('review-domains').children[0].children[0].children[0].textContent,'learning');
get('review-text').value='草稿';get('review-text').listeners.input();assert.equal(context.window.atlasHasUnsavedChanges(),true);
confirm=false;await context.unit.changeReviewPeriod('day','2026-11-28');assert.equal(context.unit.review.period,'week');await context.unit.switchTab('journal');assert.equal(context.unit.state.tab,'review');
const before=requests.length;await context.unit.poll();assert.equal(requests.length,before,'poll skips unsaved reflection');
conflict=true;await context.unit.saveReflection();assert.equal(get('review-text').value,'草稿');assert.equal(context.unit.review.revision,'base');assert.match(get('review-message').textContent,/已保留/);
conflict=false;await context.unit.saveReflection();assert.equal(context.window.atlasHasUnsavedChanges(),false);
hold=true;const pending=context.unit.loadReview();await settle();get('review-text').value='typing';for(const item of held.splice(0))item.resolve(response(item.value));await pending;
assert.equal(get('review-text').value,'typing','late response cannot overwrite typing');
confirm=true;hold=false;await context.unit.changeReviewPeriod('month','2026-12-01');
assert.equal(context.unit.review.period,'month');assert.equal(context.unit.shiftReviewAnchor('month','2027-01-31',1),'2027-02-28');
await context.unit.switchTab('journal');get('journal-date-from').value='2026-11-01';get('journal-date-to').value='2026-11-30';get('journal-date-from').listeners.change();await settle();
assert.match(requests.at(-1).path,/date_from=2026-11-01/);assert.match(requests.at(-1).path,/date_to=2026-11-30/);
context.unit.state.baseItem={domain:'reading'};assert.equal(context.unit.canonicalDomain('阅读'),'reading');assert.equal(context.unit.canonicalDomain('NewDomain'),'NewDomain');
await context.unit.switchTab('journal');get('journal-date-from').value='2026-01-01';get('journal-date-to').value='2026-12-31';get('journal-date-from').listeners.change();await settle();
const query=new URLSearchParams(requests.at(-1).path.split('?')[1]);assert.equal(query.get('date_from'),'2026-01-01');assert.equal(query.get('date_to'),'2026-12-31');
context.unit.state.baseItem={domain:'memory'};assert.equal(context.unit.canonicalDomain('词汇学习'),'language');assert.equal(context.unit.canonicalDomain('My Team'),'My Team');
await context.unit.switchTab('review');
context.unit.review.summary.stats={activityCount:2,knownDurationCount:0,unknownDurationCount:2,domainCount:1,activeDays:1};context.unit.renderReview();
assert.equal(get('review-stats').children[1].children[1].textContent,'未记录','unknown duration is never invented as zero');
await get('review-calendar').children.find(child=>child.tagName==='BUTTON').listeners.click();await settle();assert.match(get('review-activities').children[0].textContent,/没有记录/);
// Daily bar height and domain segments both represent actual minutes,
// regardless of the number of records or the source duration unit.
const mixed=summary('2026-11-25');
mixed.stats={activityCount:4,knownDurationCount:3,recordedMinutes:765,unknownDurationCount:1,domainCount:3,activeDays:3};
mixed.domains=[{domain:'技术',count:1,minutes:420,knownDurationCount:1},{domain:'音乐',count:1,minutes:90,knownDurationCount:1}];
mixed.days=[{date:'2026-11-25',count:2,minutes:510,knownDurationCount:2},{date:'2026-11-26',count:1,minutes:255,knownDurationCount:1},{date:'2026-11-27',count:1,minutes:0,knownDurationCount:0}];
mixed.activities=[{id:'dev',date:'2026-11-25',domain:'技术',durationMinutes:420},{id:'music',date:'2026-11-25',domain:'音乐',durationMinutes:90},{id:'external',date:'2026-11-26',domain:'learning',readonly:true,duration_ms:15300000},{id:'unknown',date:'2026-11-27',domain:'技术',durationMinutes:null}];
context.unit.review.period=mixed.period;context.unit.review.anchor=mixed.anchor;context.unit.review.summary=mixed;context.unit.renderReview();
const bars=get('review-domains').children.map(row=>row.children[1].children[0]);
assert.equal(bars[0].style.width,'100%');assert.ok(Math.abs(parseFloat(bars[1].style.width)-90/420*100)<0.001);
const day=get('review-trend').children.find(row=>row.attributes['aria-label'].startsWith('2026-11-25'));
const segments=day.children[0].children[0].children;
assert.equal(segments.length,2);assert.ok(Math.abs(parseFloat(segments[0].style.height)-420/510*100)<0.001);assert.ok(Math.abs(parseFloat(segments[1].style.height)-90/510*100)<0.001);
assert.equal(day.children[0].children[0].style.height,'100%');
const shorter=get('review-trend').children.find(row=>row.attributes['aria-label'].startsWith('2026-11-26'));
assert.equal(shorter.children[0].children[0].style.height,'50%');assert.equal(shorter.children[0].children[0].children[0].style.height,'100%');
const unknown=get('review-trend').children.find(row=>row.attributes['aria-label'].startsWith('2026-11-27'));
assert.equal(unknown.children[0].children[0].style.height,'0%');assert.equal(unknown.children[0].children[0].children.length,0);assert.match(unknown.attributes['aria-label'],/用时未记录/);
assert.notEqual(segments[0].className,segments[1].className);
const cell=get('review-calendar').children.find(row=>row.attributes['aria-label']?.startsWith('2026-11-25'));
assert.equal(cell.children[1].children.length,2);assert.match(cell.attributes['aria-label'],/技术 1 条/);assert.match(cell.attributes['aria-label'],/音乐 1 条/);
assert.equal(context.unit.canonicalDomain('学习'),'学习','custom domain labels are not translated into legacy IDs');assert.equal(context.unit.canonicalDomain('learning'),'learning');
const custom=context.unit.domainTone('摄影');mixed.domains.reverse();context.unit.renderReview();assert.equal(context.unit.domainTone('摄影'),custom);
// One hour assigned to two domains counts once in the day total. Each domain
// retains the full hour, and coloured segments normalise inside the same bar.
const overlap=summary('2026-11-25');overlap.domainTimeAllocation='overlap';
overlap.stats={activityCount:1,knownDurationCount:1,recordedMinutes:60,domainCount:2,activeDays:1};
overlap.activities=[{id:'cross',date:'2026-11-25',domains:['阅读','艺术'],durationMinutes:60}];
overlap.domains=['阅读','艺术'].map(domain=>({domain,count:1,minutes:60,knownDurationCount:1}));
overlap.days=[{date:'2026-11-25',count:1,minutes:60,knownDurationCount:1,domains:overlap.domains}];
context.unit.review.summary=overlap;context.unit.renderReview();
const overlapDay=get('review-trend').children.find(row=>row.dataset.reviewDate==='2026-11-25');
assert.equal(overlapDay.children[0].children[0].style.height,'100%');
assert.deepEqual(overlapDay.children[0].children[0].children.map(segment=>segment.style.height),['50%','50%']);
assert.match(overlapDay.attributes['aria-label'],/阅读 1 条（1小时）/);assert.match(overlapDay.attributes['aria-label'],/艺术 1 条（1小时）/);
assert.match(get('review-domain-heading').title,/交叉/);
// Older read-only summaries retain the same behaviour via activity fallback.
delete overlap.days[0].domains;context.unit.renderReview();
assert.deepEqual(get('review-trend').children.find(row=>row.dataset.reviewDate==='2026-11-25').children[0].children[0].children.map(segment=>segment.style.height),['50%','50%']);

// Public output heat reflects only completed projects,
// independently of journal counts, minutes or the journal day filter.
const output=summary('2026-11-01');Object.assign(output,{period:'month',start:'2026-11-01',end:'2026-11-30'});
output.completed=[{id:'c1',completed_at:'2026-11-01'},{id:'c2',completed_at:'2026-11-03'},{id:'c3',completed_at:'2026-11-04'},{id:'c4',completed_at:'2026-11-04'},
  {id:'invalid',completed_at:'2026-11-31'},{id:'missing',created_at:'2026-11-05',updated_at:'2026-11-05',mtime:'2026-11-05'},{id:'outside',completed_at:'2026-10-31'},
  {id:'timestamp',completed_at:'2026-11-05T12:00:00Z'},{id:'short',completed_at:'2026-11-5'}];
output.relatedSources=['2026-11-01','2026-11-02','2026-11-03','2026-11-03','2026-11-04','2026-11-04','2026-11-04'].map((date,index)=>({id:`s${index}`,dates:{recorded_on:date}}));
output.relatedSources.push({id:'missing-source',dates:{created_on:'2026-11-05',modified_on:'2026-11-05'},created_at:'2026-11-05',updated_at:'2026-11-05',mtime:'2026-11-05'},
  {id:'invalid-source',dates:{recorded_on:'2026-11-31'}},{id:'outside-source',dates:{recorded_on:'2026-12-01'}},{id:'timestamp-source',dates:{recorded_on:'2026-11-05T00:00:00Z'}});
output.stats={activityCount:99,knownDurationCount:1,recordedMinutes:12345,unknownDurationCount:0,domainCount:1,activeDays:1};output.days=[{date:'2026-11-05',count:99,minutes:12345,knownDurationCount:1}];
const outputSnapshot=JSON.stringify(output),renderRequestCount=requests.length;
context.unit.review.period=output.period;context.unit.review.anchor=output.anchor;context.unit.review.summary=output;context.unit.renderReview();
const outputCells=()=>get('review-output-calendar').children.filter(row=>row.className?.startsWith('review-output-day '));
const outputCell=date=>outputCells().find(row=>row.attributes['aria-label'].startsWith(date));
assert.equal(outputCells().length,30);assert.equal(get('review-output-calendar').children.filter(row=>row.className==='review-calendar-gap').length,6,'November starts on Sunday in the Monday-first calendar');
assert.deepEqual(get('review-output-calendar').children.slice(0,7).map(row=>row.textContent),['一','二','三','四','五','六','日']);
for(const [date,level] of [['01',1],['02',0],['03',1],['04',2],['05',0]])assert.match(outputCell(`2026-11-${date}`).className,new RegExp(`output-heat-${level}$`));
assert.equal(outputCell('2026-11-01').attributes['aria-label'],'2026-11-01：完成1个项目');
assert.equal(outputCell('2026-11-04').title,'2026-11-04：完成2个项目');
assert.equal(outputCell('2026-11-05').title,'2026-11-05：完成0个项目','timestamps and other metadata never supply output dates');
for(const cell of outputCells()){assert.equal(cell.tagName,'SPAN');assert.equal(Object.keys(cell.listeners).length,0);assert.equal(cell.attributes['aria-pressed'],undefined);}
const outputStats=get('review-stats').children.filter(row=>row.children.length===2),stat=label=>outputStats.find(row=>row.children[0].textContent===label);
assert.equal(stat('本期完成').children[1].textContent,`${output.completed.length} 个`);assert.equal(stat('本期整理资料'),undefined);
assert.equal(stat('本期完成').className,'review-stat domain-tone-6');
assert.equal(get('review-output-total').textContent,`本期完成 ${output.completed.length} 个项目`);
assert.equal(JSON.stringify(output),outputSnapshot,'rendering never mutates summary/source records');assert.equal(requests.length,renderRequestCount,'output rendering performs no requests or writes');
const journalCell=get('review-calendar').children.find(row=>row.attributes['aria-label']?.startsWith('2026-11-05')),outputChildren=get('review-output-calendar').children;
journalCell.listeners.click();assert.equal(context.unit.review.selectedDay,'2026-11-05');assert.equal(get('review-output-calendar').children,outputChildren,'journal filtering leaves output calendar independent');
const empty=summary('2026-11-14');Object.assign(empty,{period:'day',start:'2026-11-14',end:'2026-11-14',stats:{},days:[],activities:[]});context.unit.review.period=empty.period;context.unit.review.anchor=empty.anchor;context.unit.review.summary=empty;context.unit.renderReview();
assert.equal(outputCells().length,1);assert.equal(outputCells()[0].textContent,'14');assert.match(outputCells()[0].className,/output-heat-0$/);assert.equal(get('review-output-total').textContent,'本期完成 0 个项目');
assert.equal(get('review-output-calendar').children.filter(row=>row.className==='review-calendar-gap').length,5);
const leap=summary('2028-02-29');Object.assign(leap,{period:'month',start:'2028-02-01',end:'2028-02-29',days:[],completed:[{completed_at:'2028-02-29'},{completed_at:'2026-02-29'}]});context.unit.review.period=leap.period;context.unit.review.anchor=leap.anchor;context.unit.review.summary=leap;context.unit.renderReview();
assert.equal(outputCells().length,29);assert.equal(outputCell('2028-02-29').title,'2028-02-29：完成1个项目');
const retainedOutput=get('review-output-calendar').children,retainedOutputTotal=get('review-output-total').textContent;
hold=true;const changingPeriod=context.unit.changeReviewPeriod('week','2026-12-07');await settle();
assert.equal(get('review-output-calendar').children,retainedOutput,'period change retains the committed output calendar while loading');assert.equal(get('review-output-total').textContent,retainedOutputTotal);
for(const item of held.splice(0))item.resolve(response(item.value));await changingPeriod;hold=false;
// Exercise the installed browser listener, including focus/native-widget guards.
const press=async(key='ArrowRight',extra={})=>{const event={key,target:new Element(),prevented:false,preventDefault(){this.prevented=true;this.defaultPrevented=true;},...extra};windowListeners.keydown(event);await settle();return event;};
const ignored=async(extra={},key='ArrowRight')=>{const anchor=context.unit.review.anchor,count=requests.length,event=await press(key,extra);assert.equal(context.unit.review.anchor,anchor);assert.equal(requests.length,count);assert.equal(event.prevented,false);};
for(const [period,anchor,previous,next] of [['week','2026-12-28','2026-12-21','2027-01-04'],['day','2026-12-31','2026-12-30','2027-01-01'],['month','2027-01-31','2026-12-31','2027-02-28']]){
  await context.unit.changeReviewPeriod(period,anchor);assert.equal((await press('ArrowLeft')).prevented,true);assert.equal(context.unit.review.anchor,previous);assert.equal(context.unit.review.period,period);
  await context.unit.changeReviewPeriod(period,anchor);assert.equal((await press()).prevented,true);assert.equal(context.unit.review.anchor,next);assert.equal(context.unit.review.period,period);
}
for(const tab of ['journal','collection','sources']){context.unit.state.tab=tab;await ignored();}context.unit.state.tab='review';
get('review-panel').hidden=true;await ignored();get('review-panel').hidden=false;
for(const tag of ['input','textarea','select','summary'])await ignored({target:new Element(tag)});
for(const role of ['separator','slider','textbox','combobox','spinbutton','listbox','menu','tablist']){
  const parent=new Element(),child=new Element('span');parent.setAttribute('role',role);parent.append(child);await ignored({target:child});
}
const editable=new Element(),editableChild=new Element('span');editable.setAttribute('contenteditable','true');editable.append(editableChild);await ignored({target:editableChild});await ignored({target:{isContentEditable:true}});
for(const flag of ['metaKey','ctrlKey','altKey','shiftKey','defaultPrevented','isComposing','repeat'])await ignored({[flag]:true});await ignored({},'ArrowUp');
for(const flag of ['saving','loading']){context.unit.review[flag]=true;await ignored();context.unit.review[flag]=false;}
context.unit.state.busy=true;await ignored();context.unit.state.busy=false;
context.unit.state.tab='journal';get('batch-import').listeners.click();context.unit.state.tab='review';await ignored();await get('import-cancel').listeners.click();
const guardedAnchor=context.unit.review.anchor,guardedRequests=requests.length;get('review-text').value='键盘草稿';get('review-text').listeners.input();confirm=false;
assert.equal((await press('ArrowLeft')).prevented,true);assert.equal(context.unit.review.anchor,guardedAnchor);assert.equal(get('review-text').value,'键盘草稿');assert.equal(requests.length,guardedRequests);confirm=true;
for(const modifier of ['ctrlKey','metaKey']){get('review-text').value=modifier;get('review-text').listeners.input();assert.equal((await press('s',{[modifier]:true,target:new Element('textarea')})).prevented,true);assert.equal(context.window.atlasHasUnsavedChanges(),false);assert.equal(requests.at(-1).options.method,'PUT');}
console.log('Atlas review UI passed: guards, filters, stable colours, duration charts, output calendar and review keyboard navigation.');
