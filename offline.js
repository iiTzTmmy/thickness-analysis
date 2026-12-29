(()=>{
 const btn=document.getElementById('offlineBtn'),note=document.getElementById('offlineNote')
 if(!('serviceWorker' in navigator)||!window.isSecureContext){
  btn.disabled=true;note.textContent='当前环境不支持离线缓存，请使用 HTTPS 浏览器。';return
 }
 const scope=new URL('./',location.href).href
 const registration=async()=>{
  const r=await navigator.serviceWorker.getRegistration(scope)
  return r?.scope===scope&&r.active?.scriptURL===scope+'offline-worker.js'?r:null
 }
 async function show(){
  const ready=await registration()
  btn.textContent=ready?'移除离线缓存':'启用离线使用'
  note.textContent=ready?'已缓存工作台。断网后使用相同地址打开，工程请单独保存。':'仅缓存程序和空白模板，不缓存客户数据。'
 }
 btn.onclick=async()=>{
  btn.disabled=true
  try{
   const r=await registration()
   if(r){
    await r.unregister()
    for(const k of await caches.keys())if(k.startsWith('workbench:'+scope+':'))await caches.delete(k)
   }else{
    note.textContent='正在缓存工作台，请保持联网…'
    const reg=await navigator.serviceWorker.register('./offline-worker.js',{scope})
    const worker=reg.installing||reg.waiting||reg.active
    await new Promise((resolve,reject)=>{
     function state(){
      if(worker.state==='activated')resolve()
      if(worker.state==='redundant')reject(Error('部分资源下载失败，请联网重试。'))
     }
     worker.addEventListener('statechange',state);state()
    })
   }
   await show()
  }catch(e){note.textContent='离线缓存未完成。'+e.message}
  finally{btn.disabled=false}
 }
 show().catch(()=>note.textContent='无法读取离线状态，请检查浏览器权限。')
})()
