/* Private records and API responses are never placed in a service-worker cache. */
(() => {
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/service-worker.js', {scope:'/'}).catch(()=>{}), {once:true});
  }
})();
