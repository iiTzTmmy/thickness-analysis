/* Additional diagnostics never replace the raw readings in the main report. */
globalThis.StudioTools=(()=>{
 const S=SignalAnalysis
 let active=null,reference=[],cursor=0
 const number=x=>Number.isFinite(x)?x.toFixed(4):'—'
 const rawSeries=g=>Float64Array.from(g.a,p=>p.use?p.v:NaN)
 let job=0,stop=null
 function cancelFilter(){job++;stop?.();stop=null}
 function filtered(a,type,...params){
  const fallback=()=>S.filter(a,type,...params)
  if(!type||a.length<50000||typeof Worker==='undefined')return fallback()
  let worker
  try{worker=new Worker('../../signal-worker.js?v=24')}catch{return fallback()}
  $('signalSummary').textContent='正在后台滤波…'
  return new Promise((resolve,reject)=>{
   const done=(fn,v)=>{worker.terminate();stop=null;fn(v)}
   stop=()=>done(resolve,null)
   worker.onmessage=({data})=>data.error?done(reject,Error(data.error)):done(resolve,data.values)
   worker.onerror=()=>done(resolve,Promise.resolve().then(fallback))
   try{worker.postMessage([a,type,...params])}catch{worker.onerror()}
  })
 }
 function refresh(){
  cancelFilter()
  active=null
  $('stable').checked=$('proSync').checked=false
  const prev=$('proMain').value
  $('proMain').innerHTML=options(groups.map(g=>g.b))
  if(groups.some(g=>g.b===prev))$('proMain').value=prev
  reference=raw.filter(g=>g.s===$('sample').value&&g.c!==$('channel').value)
  $('proRef').innerHTML=options(['不对比',...reference.map(g=>g.c+' · '+g.b)])
  $('proSync').disabled=true
  if($('pro').open&&$('advanced').open)compute(true)
  schedule()
 }
 async function compute(reset=false){
  cancelFilter()
  const stamp=job
  active=null
  const g=groups[$('proMain').selectedIndex],type=$('proType').selectedIndex
  $('winLab').hidden=type===0||type>=3
  $('hzLab').hidden=$('cutLab').hidden=type<3
  $('proData').hidden=true;$('proSave').disabled=true
  try{
   if(!g?.a.length)throw Error('当前区间没有该批次的数据')
   const a=rawSeries(g),stats=S.summary(a)
   if(!stats.n)throw Error('当前批次没有纳入统计的测点')
   const pending=filtered(a,type,+$('proWin').value,+$('proHz').value,+$('proCut').value)
   const b=pending instanceof Promise?await pending:pending
   if(stamp!==job||!b)return
   const start=g.a[0].i,end=g.a.at(-1).i
   const series=[['主批次原值',a,col(0)]]
   if(type)series.push([$('proType').value,b,col(1)])
   const other=reference[$('proRef').selectedIndex-1]
   let pair=null,hint=''
   if(other){
    if(!$('proSync').checked)hint='请先核对两路测点对应关系。'
    else{
     const axis=ReviewCore.referenceAxis(g.a,other.a,'auto',start,end)
     const match=ReviewCore.match(g.a,axis.points,axis.mode)
     const points=Array.from(a,(_,i)=>({v:match.partners[i]?.v??NaN}))
     const ref=rawSeries(analyze({a:points}))
     pair=S.pairs(a,ref)
     series.push([other.c+' · '+other.b,ref,col(2)])
     hint='按'+match.label+'配对，共同有效 '+total(pair.n)+' / '+total(a.length)+' 点，差值均值 '+number(pair.mean)+' μm，差值标准差 '+number(pair.sd)+' μm，相关系数 '+number(pair.r)
     if(match.matched!=null)hint+='。主路未匹配 '+total(a.length-match.matched)+' 点，按完整对照批次查找'
     else if(axis.points.length!==a.length)hint+='。仅比较重叠序号'
    }
   }
   active={g,a,b,start,end,series,pair,type,other}
   $('signalSummary').innerHTML=series.map(([name,v,color])=>{
     const t=S.summary(v)
     return '<span style="color:'+color+'">'+esc(name)+'　均值 '+number(t.mean)+'　标准差 '+number(t.sd)+' μm</span>'
   }).join('')+'<div>'+esc(hint)+'</div>'
   for(const id of ['curA','curB']){
    const input=$(id);input.min=start;input.max=end
    if(reset||+input.value<start||+input.value>end)input.value=id==='curA'?start:end
   }
   if(reset)cursor=0
   $('proData').hidden=false;$('proSave').disabled=false
   plot();hist();capability()
  }catch(e){if(stamp===job)$('signalSummary').textContent=e.message}
 }
 function surface(id){
  const el=$(id),w=Math.max(265,el.clientWidth),h=el.clientHeight||240,d=Math.min(devicePixelRatio||1,2)
  el.width=w*d;el.height=h*d
  const c=el.getContext('2d');c.scale(d,d);c.font='13px "Microsoft YaHei",sans-serif'
  return {w,h,c}
 }
 function plot(){
  if(!active)return
  const {series,start,end,a}=active,{w,h,c}=surface('trend')
  const pos=['curA','curB'].map(id=>{
   const i=Math.round(Math.min(end,Math.max(start,+$(id).value)))
   $(id).value=i;return i-start
  })
  const limits=active.limits??=series.map(s=>S.summary(s[1]))
  let low=Math.min(...limits.map(s=>s.min)),high=Math.max(...limits.map(s=>s.max))
  const pad=(high-low)*.06||.001
  high+=pad;low-=pad
  const x=i=>86+(w-104)*i/Math.max(1,a.length-1),y=v=>22+(h-54)*(high-v)/(high-low)
  c.textAlign='right';c.fillStyle='#47617e'
  for(let i=0;i<=4;i++){
   const v=low+(high-low)*i/4
   c.fillText(number(v),80,y(v)+4,78);c.strokeStyle='#e2e9f4';c.beginPath();c.moveTo(86,y(v));c.lineTo(w-18,y(v));c.stroke()
  }
  const ticks=Math.min(a.length-1,Math.max(1,Math.floor((w-100)/88)))
  for(let i=0;i<=ticks;i++){const j=Math.round(i*(a.length-1)/(ticks||1));c.fillText(start+j,x(j)+10,h-9)}
  for(const [,values,color] of series){
   c.strokeStyle=c.fillStyle=color;c.lineWidth=1.5;c.beginPath()
   let last=false
   for(let i=0;i<values.length;){
    if(!Number.isFinite(values[i])){last=false;i++;continue}
    const k=i,px=Math.floor(x(i));let min=i,max=i
    while(++i<values.length&&Math.floor(x(i))===px&&Number.isFinite(values[i])){
     if(values[i]<values[min])min=i
     if(values[i]>values[max])max=i
    }
    if(!last){c.moveTo(x(k),y(values[k]));c.fillRect(x(k)-1,y(values[k])-1,2,2)}
    if(min===max)c.lineTo(x(k),y(values[k]))
    else for(const j of [k,Math.min(min,max),Math.max(min,max),i-1])c.lineTo(x(j),y(values[j]))
    last=true
   }
   c.stroke()
  }
  c.setLineDash([4,3])
  pos.forEach((i,k)=>{
    c.strokeStyle=c.fillStyle=k?'#c45113':'#19489e';c.beginPath();c.moveTo(x(i),19);c.lineTo(x(i),h-28);c.stroke()
    c.fillText(k?'乙':'甲',x(i)+(k?13:0),15)
  })
  const [m,n]=pos
  $('cursorReadings').innerHTML=table([['序列（μm）','甲 · '+(m+start),'乙 · '+(n+start),'乙 − 甲','间隔（点）'],...series.map(([name,v])=>[esc(name),number(v[m]),number(v[n]),number(v[n]-v[m]),Math.abs(n-m)])])
 }
 function hist(){
   if(!active)return
   const {w,h,c}=surface('distribution'),s=S.histogram(active.a,+$('bins').value),max=Math.max(...s.bins)
   const width=(w-60)/s.bins.length
   c.fillStyle='#3271e6'
   s.bins.forEach((n,i)=>{const height=n/max*(h-46);c.fillRect(46+i*width,h-32-height,Math.max(1,width-1),height)})
   c.fillStyle='#415d7a';c.fillText(max,1,17,42);c.fillText('0',19,h-31)
   c.fillText(number(s.min),44,h-9);c.textAlign='right';c.fillText(number(s.max)+' μm',w-8,h-9)
   $('barInfo').textContent='共 '+s.n+' 点 · '+s.bins.length+' 组 · 纵轴为频数'
   $('distribution').onpointermove=e=>{
     const i=Math.floor((e.offsetX-46)/width)
     if(i<0||i>=s.bins.length)return
     const step=(s.max-s.min)/s.bins.length
     $('barInfo').textContent='第 '+(i+1)+' 组  ['+number(s.min+i*step)+', '+number(s.min+(i+1)*step)+(i===s.bins.length-1?']':')')+' μm · '+s.bins[i]+' 点'
   }
 }
 function capability(){
   if(!active)return
   const result=S.capability(Float64Array.from(active.g.a,p=>p.v),config.low,config.high,$('stable').checked)
   $('cap').textContent=result.warning||'Cp '+number(result.cp)+'　Cpk '+number(result.cpk)+'　σ '+number(result.sigma)+' μm · '+result.n+' 对'+(result.n<49?'，样本较少，请谨慎解读':'')
 }
 function csv(){
  if(!active)return
  const {g,series,pair,type}=active
  const cell=x=>typeof x==='number'?(Number.isFinite(x)?String(x):''):'"'+String(x??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"'
  const row=a=>a.map(cell).join(',')+'\r\n'
  const parts=['\ufeff',row(['样品',g.s,'通道',g.c,'批次',g.b,'源文件',g.file]),row(['滤波',$('proType').value,...(type>2?['采样频率 Hz',$('proHz').value,'截止频率 Hz',$('proCut').value]:type?['窗口',$('proWin').value]:[])]),row(['过程能力',$('cap').textContent,'下限',config.low,'上限',config.high]),row(['游标甲',$('curA').value,'游标乙',$('curB').value]),row(['序号','源行','状态',...series.map(s=>s[0]+' (μm)'),...(pair?['主减对比 (μm)']:[])])]
  let buf=''
  g.a.forEach((p,i)=>{
    buf+=row([p.i,p.row,point(g,p)[5],...series.map(s=>s[1][i]),...(pair?[pair.delta[i]]:[])])
    if(buf.length>262144){parts.push(buf);buf=''}
  })
  parts.push(buf)
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(parts,{type:'text/csv;charset=utf-8'}));a.download='测厚专业分析.csv'
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 $('advanced').ontoggle=$('pro').ontoggle=()=>{
  if($('advanced').open&&$('pro').open)compute()
  else cancelFilter()
 }
 $('proMain').onchange=()=>{$('stable').checked=$('proSync').checked=false;compute(true)}
 $('proRef').onchange=()=>{$('proSync').checked=false;$('proSync').disabled=!$('proRef').selectedIndex;compute()}
 for(const k of ['proType','proWin','proCut','proHz','proSync'])$(k).onchange=()=>compute()
 $('stable').onchange=capability;$('bins').onchange=hist;$('proSave').onclick=csv
 $('curA').onchange=$('curB').onchange=plot
 $('trend').onclick=e=>{
   if(!active)return
   const el=$(cursor?'curB':'curA')
   el.value=active.start+Math.round((active.end-active.start)*(e.offsetX-86)/Math.max(1,$('trend').clientWidth-104))
   cursor=1-cursor;plot()
 }
 new ResizeObserver(()=>{if($('pro').open&&active){plot();hist()}}).observe($('proData'))
 const metaKeys=['layout','customer','device','sensor','operatorName']
 function meta(){return Object.fromEntries(metaKeys.map(k=>[k,$(k).value]))}
 function restoreMeta(m){
  for(const k of metaKeys)$(k).value=m?.[k]||''
  if(!$('layout').value)$('layout').selectedIndex=0
 }
 function reportFields(){return [['报告模板',$('layout').value],['客户',$('customer').value],['设备',$('device').value],['探头',$('sensor').value],['测试人',$('operatorName').value]].filter(r=>r[1])}
 function database(action,payload){
  return new Promise((resolve,reject)=>{
   const req=indexedDB.open('thickness-analysis-drafts',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('snapshots')
   req.onerror=()=>reject(req.error)
   req.onsuccess=()=>{
    const db=req.result
    const tx=db.transaction('snapshots',action==='get'?'readonly':'readwrite')
    const store=tx.objectStore('snapshots')
    const op=action==='put'?store.put(payload,'latest'):store[action]('latest')
    tx.oncomplete=()=>{db.close();resolve(op.result)}
    tx.onabort=()=>{db.close();reject(tx.error)}
   }
  })
 }
 let saving,queue=Promise.resolve()
 const notice=s=>$('draftState').textContent=s
 const exclusive=job=>queue=queue.then(job).catch(e=>notice('草稿操作失败，原工作区未清空。'+e.message))
 function schedule(){
  clearTimeout(saving)
  if(!$('autoDraft').checked||demo)return
  notice('待保存至本机…')
  saving=setTimeout(()=>exclusive(async()=>{
    if(!$('autoDraft').checked||demo)return
    if(raw.reduce((n,g)=>n+g.a.length,0)>200000){notice('超过 20 万点，暂停自动草稿，请手动保存工程。');return}
    const data=TP.envelope('thickness',thicknessProjectSnapshot())
    const value=JSON.stringify(data)
    if(new Blob([value]).size>TP.MAX_BYTES)throw Error('草稿过大，请拆分数据。')
    await database('put',value)
    notice('已保存本机草稿 · '+new Date(data.created).toLocaleString('zh-CN'))
  }),1500)
 }
 $('autoDraft').onchange=async()=>{
  if($('autoDraft').checked&&!confirm('是否在此浏览器保存一份测厚草稿？包含测量数据、客户和设备信息，会覆盖上次草稿。共享电脑请勿开启。'))$('autoDraft').checked=false
  schedule()
  if(!$('autoDraft').checked)notice('自动草稿已关闭，已保存的草稿需单独清除。')
  else if(demo)notice('导入实测数据后开始保存。')
 }
 $('recover').onclick=()=>exclusive(async()=>{
  const data=await database('get')
  if(!data)return notice('本机没有可恢复的草稿。')
  const state=TP.decode(data,'thickness',validateThicknessProject)
  if(!confirm('恢复 '+state.view.sample+' 的草稿并替换当前工作区？'))return
  $('autoDraft').checked=false;clearTimeout(saving)
  restoreThicknessProject(state);notice('已恢复。请核对固定测点声明与单位。')
 })
 $('forget').onclick=()=>{
   if(!confirm('清除本机测厚草稿？当前工作区数据保留。'))return
   clearTimeout(saving);$('autoDraft').checked=false
   exclusive(async()=>{await database('delete');notice('本机草稿已清除。')})
 }
 for(const id of [...metaKeys,'conclusionContext','conclusionLimit','showExcluded','show'])$(id).addEventListener('change',schedule)
 exclusive(async()=>{const data=await database('get');if(data&&!$('autoDraft').checked)notice('本机草稿 · '+new Date(JSON.parse(data).created).toLocaleString('zh-CN'))})
 refresh()
 return {refresh,meta,restoreMeta,reportFields,schedule}
})()
