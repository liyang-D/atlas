import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../templates/index.html',import.meta.url),'utf8');
const source=fs.readFileSync(new URL('../static/app.js',import.meta.url),'utf8');
class Element {
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.attributes={};this.dataset={};this.listeners={};this.value='';this.textContent='';this.hidden=false;this.style={};this.className='';const classes=new Set();this.classList={toggle:(key,value)=>value?classes.add(key):classes.delete(key),contains:key=>classes.has(key)};}
 append(...nodes){for(const n of nodes){if(n.tagName==='#FRAGMENT')this.append(...n.children);else{n.parentElement=this;this.children.push(n);}}}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);} addEventListener(k,fn){this.listeners[k]=fn;}
 setAttribute(k,v){this.attributes[k]=String(v);} removeAttribute(k){delete this.attributes[k];}
 querySelectorAll(){return [];} contains(n){return n===this||this.children.some(c=>c.contains(n));} focus(){} reportValidity(){return true;}
}
const settle=async()=>{for(let i=0;i<12;i++)await new Promise(resolve=>setImmediate(resolve));};
test('standalone public shell exposes four pages and no private source-index or service fields',()=>{
 assert.deepEqual([...html.matchAll(/id="tab-([^"]+)"/g)].map(x=>x[1]),['journal','collection','review','notes']);
 assert.doesNotMatch(html,/collection-douban|source-refs-field|item-sources|source-add|review-related|localapps-home/);
 assert.match(html,/manifest\.webmanifest/);assert.match(html,/apple-mobile-web-app-capable/);assert.match(html,/\/static\/pwa\.js/);
 assert.doesNotMatch(source,/\/Users\/|\.\.\/.*shared_ui|CoreFoundation|\/usr\/bin\/open/);
});
test('each exposed page renders against only real template elements, with generic completions and no source requests',async()=>{
 const ids=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>{const n=new Element();n.id=x[1];return [x[1],n];})),requests=[];
 const get=id=>{assert.ok(ids.has(id),'real template element '+id);return ids.get(id);};
 const response=value=>({ok:true,status:200,json:async()=>structuredClone(value)});
 const ctx=vm.createContext({console,URLSearchParams,TextEncoder,AbortController,setTimeout,clearTimeout,setInterval(){},Node:Element,HTMLInputElement:Element,
 document:{hidden:false,getElementById:get,createElement:t=>new Element(t),createDocumentFragment:()=>new Element('#fragment'),addEventListener(){}},
 window:{addEventListener(){},confirm:()=>true,scrollTo(){}},
 fetch:async(path,opts={})=>{requests.push({path,opts});if(path==='/api/session')return response({token:'test'});if(path==='/api/taxonomy')return response({domains:[],kinds:[],tags:[]});if(path.startsWith('/api/review/summary'))return response({start:'2026-11-30',end:'2026-12-06',stats:{},domains:[],days:[],activities:[],completed:[{id:'c',title:'Finished',completed_at:'2026-12-02'}],ongoing:[],relatedSources:[{title:'Ignored resource',dates:{recorded_on:'2026-12-02'}}]});if(path.startsWith('/api/review/reflection'))return response({item:null,revision:'r'});return response({items:[],revision:'r'});}});
 vm.runInContext(source.replace(/\}\)\(\);\s*$/,'globalThis.unit={state,switchTab};})();'),ctx);await settle();
 for(const page of ['collection','review','notes','journal']){await ctx.unit.switchTab(page);await settle();assert.equal(ctx.unit.state.tab,page);}
 await ctx.unit.switchTab('review');await settle();
 const stats=ids.get('review-stats').children.map(n=>n.children[0]?.textContent);assert.deepEqual(stats,['记录','已记录用时','领域','活跃天数','本期完成']);
 const tile=ids.get('review-output-calendar').children.find(n=>n.dataset.reviewDate==='2026-12-02');assert.equal(tile.attributes['aria-label'],'2026-12-02：完成1个项目');assert.match(tile.className,/output-heat-1$/);
 const before=requests.length;await ctx.unit.switchTab('sources');assert.equal(ctx.unit.state.tab,'review');assert.equal(requests.length,before);assert.ok(!requests.some(r=>r.path.startsWith('/api/sources')));assert.ok(!requests.some(r=>r.opts.method));
});
