// Explicit opt-in. Only precache static assets under this project scope.
const prefix='workbench:'+self.registration.scope+':'
const version=prefix+'26'
const assets=[
 './','index.html','probe.svg','workspace.css?v=25','modules.js?v=field15','workspace.js?v=25',
 'offline.js?v=15','workbench.webmanifest','module-theme.css?v=ui17',
 'project-file.js?v=1','project-file.js?v=20','project-profile.js?v=1','module-import.js?v=1','thickness-conclusion.js?v=1',
 'measurement-input.js?v=20','measurement-worker.js?v=20','app.js?v=26','retest-core.js?v=26','retest.js?v=26','review-core.js?v=24','review-worker.js?v=24','review-plot.js?v=20','review.js?v=24','review.css?v=19','export.js?v=20',
 'signal-worker.js?v=24','signal-analysis.js?v=24','studio-tools.js?v=24','field.css?v=ui19','section-nav.js?v=ui19','field-core.js?v=25',
 'field-lab.js?v=25','field-report.js?v=20','field-template.pptx?v=15',
 ...['thickness','flatness','data-dashboard','step','roughness','repeatability'].map(m=>'modules/'+m+'/index.html'),
 'modules/repeatability/repeatability-core.js?v=20','modules/repeatability/repeatability.js?v=20',
 'modules/repeatability/same-point-core.js?v=24','modules/step/step-core.js','modules/step/step.js?v=project1',
 'modules/roughness/roughness-core.js','modules/roughness/roughness.js?v=project1'
].map(path=>new URL(path,self.registration.scope).href)
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(version)
 await cache.addAll(assets.map(url=>new Request(url,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==version)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const r=e.request
 if(r.method!=='GET'||!assets.includes(r.url))return
 e.respondWith(fetch(r).then(res=>{if(!res.ok)throw Error();return res}).catch(async()=>{
  const res=await caches.match(r,{cacheName:version})
  return res||Response.error()
 }))
})
