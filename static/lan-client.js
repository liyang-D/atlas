/* Real input, not polling, keeps this explicitly started Atlas process active. */
(() => {
  'use strict';
  const metadata = name => document.querySelector('meta[name="' + name + '"]')?.content;
  const localFetch = window.fetch.bind(window);
  let lastInput = Date.now(), lastReport = 0, playing = false, token;
  let timeout = 600;
  const isLAN = metadata('atlas-mode') === 'lan' && !['127.0.0.1','localhost','[::1]','::1'].includes(location.hostname);
  const timezone = metadata('atlas-timezone') || 'UTC';
  function inactive() { return !playing && Date.now() - lastInput >= timeout * 1000; }
  function touch() { lastInput = Date.now(); report(); }
  function report() {
    if (document.hidden || Date.now() - lastReport < 10000) return;
    lastReport = Date.now();
    const session = token ? Promise.resolve(token) : localFetch('/api/session', {cache:'no-store'}).then(async response => {if(!response.ok)throw new Error('Session unavailable'); return token=(await response.json()).token;});
    session.then(value => localFetch('/api/runtime/activity', {method:'POST',headers:{'Content-Type':'application/json','X-Atlas-Token':value},body:JSON.stringify({age:Math.max(0,(Date.now()-lastInput)/1000)}),keepalive:true})).catch(()=>{});
  }
  const runtime = {isLAN,timezone,inactive,touch,setPlaying(value){playing=!!value;if(playing)touch();}};
  runtime.ready = localFetch('/api/runtime', {cache:'no-store'}).then(response=>response.ok?response.json():null).then(value=>{if(value&&typeof value.idleTimeout==='number')timeout=value.idleTimeout||Infinity;return value;}).catch(()=>null);
  window.AtlasRuntime = runtime;
  for(const kind of ['pointerdown','keydown','input','scroll'])document.addEventListener(kind,touch,{passive:true,capture:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)touch();});
  window.fetch = (input, init={}) => {
    const source = typeof input==='string' || input instanceof URL ? new URL(input, location.href) : input;
    const request = new Request(source, init);
    if(new URL(request.url).origin!==location.origin)return localFetch(input,init);
    const headers=new Headers(request.headers);headers.set('X-Atlas-Activity-Age',String(playing?0:Math.max(0,(Date.now()-lastInput)/1000)));
    return localFetch(new Request(request,{headers}));
  };
})();
