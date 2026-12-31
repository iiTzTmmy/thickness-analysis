globalThis.Review=(()=>{
 'use strict'
 const R=ReviewCore,F=FieldCore,out=$('rvResult'),status=$('rvStatus'),tools=$('rvTools')
 const fmt=v=>Number.isFinite(v)?String(+v.toPrecision(7)):'—'
 const number=id=>$(id).value.trim()===''?NaN:Number($(id).value)
 const main=()=>groups[+$('rvA').value]
 const ref=()=>raw[+$('rvB').value]
 const slice=g=>interval?g.a.slice(interval[0]-1,interval[1]):g.a
 let epoch=0,cancel=null,disposePlot=null,candidate=null
 function clear(){
  epoch++
  cancel?.();disposePlot?.();disposePlot=null
  out.replaceChildren();status.textContent=''
 }
 function candidateText(d){
  const flag=d.uncertain?d.warnings.join('、')+'，请人工核对。':'仍需核对采样间距与方向。'
  return '候选偏移 '+(d.lag>0?'+':'')+d.lag+' 点（对照序号 = 主序号 + 偏移） · 零偏移相关系数 '+fmt(d.zero)+
   ' → 候选 '+fmt(d.r)+' · '+d.n+' 对 · 半径 '+d.max+' 点。'+(d.step>1?'分层抽样初筛，候选按全分辨率复算。':'')+flag
 }
 // Only explicit numeric inputs and batch choices survive a restore. Sync declarations,
 // selected lags and computed data must be reconfirmed for each new measurement.
 let previousRaw=null,previousChannel='',previousSample='',previousNames=[],section=0
 function defaults(){
  for(const [id,value] of Object.entries(R.defaults))$(id).value=value
  $('rvMatch').value='auto'
  $('rvFormat').selectedIndex=0
  $('rvRange').selectedIndex=0
 }
 function capture(){
  const primary=+$('rvA').value
  const reference=ref()&&ref().a!==main()?.full?+$('rvB').value:null
  const params={}
  for(const id of Object.keys(R.defaults))params[id]=$(id).value
  return {primary,reference,section,params}
 }
 function restore(settings){
  defaults()
  if(settings){
   $('rvA').value=String(settings.primary)
   for(const [id,value] of Object.entries(settings.params))$(id).value=value
  }
  chooseReference(settings?.reference)
  selectPanel(settings?.section??0)
  reportPlan()
 }
 function chooseReference(index){
  const valid=g=>g&&g.s===$('sample').value&&g.a!==main()?.full
  const other=index!=null&&valid(raw[index])?index:raw.findIndex(valid)
  if(other>=0)$('rvB').value=String(other)
  $('rvB').disabled=other<0
 }
 function refresh(){
  candidate=null
  $('rvMatch').value='auto';$('rvSync').checked=false;$('rvLag').value='0'
  clear()
  const sample=$('sample').value,channel=$('channel').value
  const same=previousRaw===raw&&previousSample===sample&&previousChannel===channel
  const name=same?previousNames[+$('rvA').value]:null
  const refIndex=same?+$('rvB').value:null
  if(!same)defaults()
  $('rvScope').textContent=(demo?'示例 · ':'')+scopeLabel()
  $('rvA').innerHTML=groups.map((g,i)=>'<option value="'+i+'">'+esc(g.b)+'</option>').join('')
  $('rvB').innerHTML=raw.map((g,i)=>g.s===sample?'<option value="'+i+'">'+esc(g.c+' · '+g.b)+'</option>':'').join('')
  $('rvA').value=String(Math.max(0,groups.findIndex(g=>g.b===name)))
  $('rvA').disabled=!groups.length
  chooseReference(refIndex)
  previousRaw=raw;previousSample=sample;previousChannel=channel;previousNames=groups.map(g=>g.b)
  reportPlan()
 }
 function pair(){
  if(!main()||!ref()||ref().a===main().full)throw Error('请选择不同批次或通道')
  return [main().a,slice(ref())]
 }
 function add(name,html,actions){
  const box=document.createElement('fieldset')
  box.innerHTML='<legend>'+name+'</legend><div class="rv-controls">'+html+'</div>'
  tools.append(box)
  for(const [id,run] of Object.entries(actions))$(id).onclick=async()=>{
   clear()
   const stamp=epoch
   try{await run(stamp)}catch(e){if(stamp===epoch){out.replaceChildren();status.textContent=e.message}}
  }
 }
 function grid(rows){out.innerHTML='<div class="scroll">'+table(rows.map(r=>r.map(esc)))+'</div>'}
 $('review').addEventListener('change',e=>{
  if(Object.hasOwn(R.defaults,e.target.id)||['rvA','rvB'].includes(e.target.id))globalThis.StudioTools?.schedule()
 })
 $('review').addEventListener('input',e=>{
  if(out.contains(e.target))return
  if(['rvLag','rvMax','rvMatch'].includes(e.target.id))candidate=null
  if(['rvBase','rvLag','rvMatch'].includes(e.target.id))$('rvSync').checked=false
  clear()
 })
 add('信号与区间',`
 <label>采样率 Hz<input id="rvHz" type="number" placeholder="实际频率"></label>
 <label>跳变阈值 μm<input id="rvJump" type="number" placeholder="需填写"></label><button id="rvDiag">诊断</button>
 <label>允许极差 μm<input type="number" id="rvSpan"></label>
 <label>最少点数<input type="number" id="rvMin" value="30"></label><button id="rvStable">寻找稳定区间</button>
 <label>偏移半径（点）<input type="number" id="rvMax" value="30"></label><button id="rvAlign">估计偏移</button>`,{
  rvDiag(){
   const hz=number('rvHz'),d=F.diagnose(main().a,hz,number('rvJump'))
   const peak=d.best.length>=16?F.spectrum(d.best,hz).peaks[0]:null
   const peakToPeak=R.summary(main().a).ttv
   status.textContent='漂移 '+fmt(d.drift)+' μm/min · 峰峰值 '+fmt(peakToPeak)+' μm · 最长连续段频谱主峰 '+(peak?fmt(peak[0])+' Hz':'未检出')+' · '+d.events.length+' 处事件，最多显示前 100 处。主峰仅供排查。'
   grid([['类型','起点','终点','变化量 μm / 原因'],...d.events.slice(0,100)])
  },
  async rvStable(stamp){
   const best=await compute('stable',[main().a],[number('rvSpan'),number('rvMin')])
   if(stamp!==epoch)return
   if(!best)throw Error('没有满足极差与长度条件的连续有效区间')
   const hz=number('rvHz'),duration=Number.isFinite(hz)&&hz>0?'，首尾间隔 '+fmt((best[1]-best[0])/hz)+' s':''
   status.textContent='主批次最长候选 '+best.join('–')+'，共 '+(best[1]-best[0]+1)+' 点'+duration+'。按稳定性选段可能低估波动。'
   out.innerHTML='<button id="rvApply">将此区间应用到当前所选批次并重算</button>'
   $('rvApply').onclick=()=>applyInterval(...best)
  },
  async rvAlign(stamp){
   const d=await compute('align',pair(),[number('rvMax')])
   if(stamp!==epoch)return
   status.textContent=candidateText(d)
   out.innerHTML='<button id="rvPreview">按候选偏移预览曲线</button>'
   $('rvPreview').onclick=()=>{
    selectPanel(1)
    candidate=d
    $('rvSync').checked=false
    $('rvMatch').value='sequence'
    $('rvLag').value=String(d.lag)
    $('rvCompare').click()
   }
  }
 })
 function download(blob,name){
  if(parent!==window&&parent.saveWorkspaceFile)return parent.saveWorkspaceFile(blob,name)
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download=name
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 function paired(opposed){
  const a=main()?.a,lag=number('rvLag')
  if(!a||!ref()||ref().a===main().full)throw Error('请选择不同批次或通道')
  if(opposed&&!$('rvSync').checked)throw Error('请先确认两路为同步距离且方向符合公式')
  const {points:b,mode}=R.referenceAxis(a,ref().a,$('rvMatch').value||'auto')
  const d=R.comparison(a,b,lag,opposed?number('rvBase'):undefined,mode)
  const title=opposed?'对射厚度 · 基准 '+d.base+' μm − 主 − 对照':'差值 · 主 − 对照 · 仅预览'
  const note=opposed?'已人工确认同步与计算方向，仅作复核。':
    d.partners?'按主路选区在完整对照批次中匹配唯一标识，不插值，未用于主表统计。':
    (candidate&&candidate.lag===lag?candidateText(candidate)+' ':'')+'序号对应不保证同一位置，未用于主表统计。'
  const summary=title+' · '+d.method+'　｜　有效配对 '+total(d.n)+' / '+total(a.length)+'（'+(100*d.n/a.length).toFixed(1)+'%）'+'　｜　重叠无效 '+total(d.invalid)+
    '　｜　主路未匹配 '+total(d.missing)+'　｜　对照未匹配 '+total(d.extra)
  status.textContent=summary+'。'+note
  disposePlot=ReviewPlot({a,b,d,left:main(),right:ref(),scope:scopeLabel(),demo,note},out,download)
 }
 add('曲线对照与对射测厚',`
 <small class="rv-tip">自动优先按编号、再按 XY 精确匹配。无标识时按序号，需核对是否缺行。仅序号模式支持偏移。同步对射要求偏移为 0。</small>
 <label>配对方式<select id="rvMatch"><option value="auto">自动匹配</option><option value="id">测点编号</option><option value="xy">XY 坐标</option><option value="sequence">采样序号</option></select></label>
 <label>对照序号偏移<input type="number" value="0" id="rvLag"></label><button id="rvCompare">叠加曲线</button>
 <label>基准距离 μm<input type="number" id="rvBase"></label>
 <label><input type="checkbox" id="rvSync">已确认两路同步，厚度 = 基准 − 主 − 对照</label>
 <button id="rvOpposed">零偏移对射计算</button><button id="rvMany">多批次差异</button>`,{
  rvCompare:()=>paired(false),rvOpposed:()=>paired(true),
  rvMany(){
   const g=main(),rows=[['批次','配对方式','有效配对 / 主路','平均差 μm','差值 SD μm','相关系数']]
   for(const other of groups)if(other!==g){
    try{const axis=R.referenceAxis(g.a,other.full||other.a,$('rvMatch').value||'auto');const d=R.paired(g.a,axis.points,0,undefined,axis.mode);rows.push([other.b,d.method,d.n+' / '+g.a.length,fmt(d.mean),fmt(d.sd),fmt(d.r)])}
    catch(e){rows.push([other.b,e.message,'—','—','—','—'])}
   }
   if(rows.length===1)throw Error('请先选择全部批次并导入至少两批数据')
   status.textContent='计算主批次减其他批次。按序号比较时请核对测点，批量比较使用零偏移。'
   grid(rows)
  }
 })
 $('rvA').onchange=$('rvB').onchange=e=>{
  if(e?.target===$('rvA'))chooseReference(+$('rvB').value)
  candidate=null;$('rvMatch').value='auto';$('rvSync').checked=false;$('rvLag').value='0';clear()
 }

 add('传感器与玻璃专项',`
 <label>标准厚度 μm<input id="rvNom" type="number"></label>
 <label>均值允许偏差 ±μm<input id="rvTol" type="number"></label>
 <button id="rvGauge">标准试片验证</button><button id="rvNoise">静态噪声</button>
 <button id="rvGlass">玻璃 TTV 与九区</button>
 <label>速度 mm/s<input id="rvSpeed" type="number"></label>
 <label>采样率 Hz<input id="rvRate" type="number"></label><button id="rvPitch">计算采样间距</button>`,{
  rvGauge(){
   const rows=[['批次','有效 / 总数','均值 μm','示值误差 μm','相对误差 %','均值偏差判定']]
   const nom=number('rvNom'),tol=number('rvTol')
   for(const g of groups){
    if(!g.a.some(p=>Number.isFinite(p.v))){rows.push([g.b,'0 / '+g.a.length,'—','—','—','无数据']);continue}
    const d=R.reference(g.a,nom,tol)
    rows.push([g.b,d.n+' / '+g.a.length,fmt(d.mean),fmt(d.error),fmt(d.relative),d.inside?'范围内':'超出'])
   }
   status.textContent='参考 '+fmt(nom)+' ± '+fmt(tol)+' μm，仅核对各批均值，不代表单点合格或全量程精度。'
   grid(rows)
  },
  rvNoise(){
   const s=R.summary(main().a)
   if(s.n<2)throw Error('有效点不足 2 个')
   status.textContent='仅适用于固定测点静止采集。有效 '+s.n+' / '+main().a.length+'，未去趋势，含漂移。'
   grid([['均值 μm','样本 SD μm','3σ μm','峰峰值 μm'],[s.mean,s.sd,3*s.sd,s.ttv].map(fmt)])
  },
  rvGlass(){
   const {s,zones,bounds}=R.glass(main().a)
   status.textContent='采样 TTV '+fmt(s.ttv)+' μm · 最薄 '+fmt(s.min)+' μm (#'+s.first+') · 最厚 '+fmt(s.max)+' μm (#'+s.last+') · 有效 '+s.n+' / '+main().a.length+'。仅代表已测区间。'
   if(!zones){status.textContent+=' 需要完整且有跨度的 X、Y 坐标才能分区。';return}
   status.textContent+=' 按有效点范围等分，X '+bounds.slice(0,2).map(fmt).join(' 至 ')+'，Y '+bounds.slice(2).map(fmt).join(' 至 ')+'，从小到大编号。'
   grid([['X 区','Y 区','点数','平均 μm','与整体均值差 μm','区内 TTV μm'],...zones.map((z,i)=>[i%3+1,1+Math.floor(i/3),z.n,fmt(z.mean),fmt(z.mean-s.mean),fmt(z.ttv)])])
  },
  rvPitch(){
   const speed=number('rvSpeed'),rate=number('rvRate')
   if(!(speed>0&&rate>0))throw Error('请填写正速度和采样率')
   status.textContent='匀速等时间采样间距 '+fmt(1000*speed/rate)+' μm · 每毫米约 '+fmt(rate/speed)+' 点'
  }
 })

 function versions(action,key,value){
  return new Promise((resolve,reject)=>{
   const req=indexedDB.open('thickness-review-versions',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('snapshots')
   req.onerror=()=>reject(req.error)
   req.onsuccess=()=>{
    const db=req.result,tx=db.transaction('snapshots','readwrite'),store=tx.objectStore('snapshots')
    let result
    tx.oncomplete=()=>{db.close();resolve(result)}
    tx.onabort=()=>{db.close();reject(tx.error||Error('快照已满，请先删除旧版本'))}
    if(action==='put'){
     const count=store.count()
     count.onsuccess=()=>{if(count.result>=5)tx.abort();else store.add(value,key)}
    }else{
     const job=action==='list'?store.getAllKeys():action==='get'?store.get(key):store.delete(key)
     job.onsuccess=()=>{result=job.result}
    }
   }
  })
 }
 async function listVersions(stamp){
  const keys=await versions('list')
  if(epoch!==stamp)return
  status.textContent='此浏览器已存 '+keys.length+' / 5 个测厚工程快照。清除网站数据会丢失，请另存项目文件。'
  for(const key of keys.reverse()){
   const line=document.createElement('p')
   line.textContent=key+' '
   for(const action of ['恢复','删除']){
    const button=document.createElement('button')
    button.textContent=action
    button.onclick=async()=>{
     if(!confirm(action+'快照 '+key+'？'+(action==='恢复'?'将替换当前测厚工程，请先保存。':'')))return
     try{
      if(action==='删除'){await versions('delete',key);if(stamp===epoch){clear();await listVersions(epoch)};return}
      const data=await versions('get',key)
      if(stamp!==epoch||$('modal').open)return
      const restored=TP.decode(data,'thickness',validateThicknessProject)
      restoreThicknessProject(restored)
      status.textContent='已恢复 '+key+' 并重新计算'
     }catch(e){status.textContent=e.message}
    }
    line.append(button)
   }
   out.append(line)
  }
 }
 add('批量摘要与工程版本',`
 <label>统计范围<select id="rvRange"><option>全部样品 · 原始全区间</option><option>跟随主表 · 当前区间与筛选</option></select></label>
 <label>报告类型<select id="rvFormat"><option>客户摘要</option><option>工程复核（含来源文件名）</option></select></label>
 <button id="rvExport">打包 HTML 报告</button>
 <button id="rvSave">保存本机快照</button><button id="rvList">管理快照</button><small class="rv-tip" id="rvPlan"></small>`,{
  rvExport(){
   if(!raw.length)throw Error('请先导入测量数据')
   const analysis=$('rvRange').selectedIndex===1?{
    scope:scopeLabel(),policy:config.rule+' × '+config.k+' · '+($('remove').checked?'剔除统计离群点':'保留统计离群点'),
    limited:limited(),evidence:testConclusion.evidence,
    criteria:'厚度限值 '+(limited()?(config.low||'不限')+' 至 '+(config.high||'不限')+' μm':'未设置')+
     ' · 批内 3σ 上限 '+testConclusion.limit.text+' · '+(testConclusion.fixed?'已确认同一固定位置连续测量':'未确认固定位置，仅描述批内波动')
   }:null
   const reports=R.batch(analysis?groups:raw,{analysis,internal:$('rvFormat').selectedIndex===1,demo,meta:StudioTools.meta(),date:new Date().toLocaleString('zh-CN')})
   const blob=new Blob([zip(reports)],{type:'application/zip'})
   download(blob,analysis?'主表复核摘要.zip':'测量摘要.zip')
   status.textContent='已生成 '+Object.keys(reports).length+' 份摘要。'+$('rvPlan').textContent
  },
  async rvSave(stamp){
   if(raw.reduce((n,g)=>n+g.a.length,0)>200000)throw Error('超过 20 万点，请使用保存项目文件')
   if(!confirm('在本机浏览器保存当前测厚工程？包含测量数据和客户信息，不含临时复核结果。'))return
   const snapshot=TP.envelope('thickness',thicknessProjectSnapshot())
   const data=JSON.stringify(snapshot)
   if(new Blob([data]).size>TP.MAX_BYTES)throw Error('快照过大，请拆分工程')
   TP.decode(data,'thickness',validateThicknessProject)
   await versions('put',snapshot.created+' · '+$('sample').value,data)
   if(stamp===epoch)await listVersions(stamp)
  },
  rvList:listVersions
 })

 function reportPlan(){
  const selected=$('rvRange').selectedIndex===1
  const plan=selected?$('sample').value+' · '+$('channel').value+' · '+scopeLabel()+' · '+groups.length+' 批，使用主表统计和批内 3σ 证据。':
   new Set(raw.map(g=>g.s)).size+' 个样品 · '+raw.length+' 批，使用所有原始有限读数，忽略选段和离群剔除。'
  $('rvPlan').textContent=plan+($('rvFormat').selectedIndex===1?'工程版含文件名和测试人。':'客户版隐藏来源文件、路径式批次名和测试人。')
 }
 $('rvRange').onchange=$('rvFormat').onchange=reportPlan
 function compute(task,series,args){
  const fallback=()=>R[task](...series,...args)
  if(typeof Worker==='undefined'||series[0].length<5000)return fallback()
  let worker
  try{worker=new Worker('../../review-worker.js?v=24')}catch{return fallback()}
  status.textContent='后台分析中…'
  out.innerHTML='<button id="rvCancel">取消分析</button>'
  return new Promise((resolve,reject)=>{
   const finish=()=>{
    worker.onmessage=worker.onerror=null
    worker.terminate();cancel=null;out.replaceChildren()
   }
   cancel=()=>{finish();reject(Error('已取消'))}
   $('rvCancel').onclick=()=>{clear();status.textContent='已取消'}
   worker.onmessage=e=>{if(!worker.onmessage)return;finish();if(e.data.error)reject(Error(e.data.error));else resolve(e.data.value)}
   worker.onerror=e=>{e.preventDefault();if(!worker.onerror)return;finish();reject(Error('后台分析加载失败，请刷新页面或检查离线资源'))}
   try{
    const arrays=series.map(records=>{
     const values=new Float64Array(records.length)
     for(let i=0;i<values.length;i++)values[i]=records[i].v
     return values
    })
    worker.postMessage({task,arrays,args,origin:series[0][0].i},arrays.map(a=>a.buffer))
   }catch(e){finish();reject(e)}
  })
 }
 const menu=document.createElement('div')
 menu.className='rv-menu'
 menu.setAttribute('role','group')
 menu.setAttribute('aria-label','选择复核工具')
 const panels=Array.from(tools.children)
 function selectPanel(index){
  section=index
  clear()
  panels.forEach((panel,i)=>{
   panel.hidden=i!==index
   menu.children[i].setAttribute('aria-pressed',String(i===index))
  })
 }
 for(const [i,label] of ['信号诊断','曲线与对射','专项测试','报告与版本'].entries()){
  const button=document.createElement('button')
  button.textContent=label;button.onclick=()=>selectPanel(i)
  menu.append(button)
 }
 tools.before(menu)
 selectPanel(0)

 refresh()
 return {refresh,capture,restore}
})()
