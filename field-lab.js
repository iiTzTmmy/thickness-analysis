globalThis.FieldLab=(()=>{
 'use strict'
 const F=FieldCore, pane=$('fieldLab'),canvas=$('labCanvas'),message=$('labMessage')
 const pages=[...pane.querySelectorAll('[data-pane]')]
 let current,epoch=0,selected=0,lastRaw=raw,lastSample=$('sample').value
 const group=()=>groups[+$('labBatch').value]
 const decimals=x=>Number.isFinite(x)?Number(x.toPrecision(8)):'—'
 const number=(k,fallback=NaN)=>{
  const input=$(k)
  if(input.validity.badInput)throw Error('请检查数字格式')
  return input.value.trim()===''?fallback:Number(input.value)
 }
 function reset(){
  epoch++;current=null;message.textContent='';message.className=''
  $('labOutput').hidden=canvas.hidden=true
  canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=null
 }
 function error(e){reset();message.className='error';message.textContent=e.message}
 function bind(id,action){
  $(id).onclick=async()=>{
   reset()
   try{await action()}catch(e){error(e)}
  }
 }
 function choose(index){
  selected=index;reset()
  pages.forEach((section,i)=>{
   section.hidden=i!==index
   $('labNav').children[i].setAttribute('aria-pressed',String(i===index))
  })
 }
 pages.forEach((section,i)=>{
  const btn=document.createElement('button')
  btn.textContent=section.dataset.pane;btn.onclick=()=>choose(i)
  $('labNav').append(btn)
 })
 choose(0)
 function refresh(){
  reset()
  // Do not carry report attachments from another project into a new analysis.
  if(lastSample!==$('sample').value||lastRaw!==raw&&(!lastRaw.length||!raw.includes(lastRaw[0]))){
   for(const id of ['sitePhoto','reportGoal','calTrain','calCheck','calRef','basePairs','tempRows'])$(id).value=''
  }
  lastRaw=raw;lastSample=$('sample').value
  const sel=$('labBatch'),old=sel.value
  sel.innerHTML=groups.map((g,i)=>'<option value="'+i+'">'+esc(g.b)+'</option>').join('')
  if(old!==''&&groups[+old])sel.value=old
  $('labScope').textContent=(demo?'模拟示例 · ':'')+scopeLabel()
  $('segEdit').value=''
 }
 pane.addEventListener('input',e=>{
  if(e.target.id==='labBatch')$('segEdit').value=''
  reset()
 })
 function download(blob,name){
  if(window.parent!==window&&window.parent.saveWorkspaceFile)return parent.saveWorkspaceFile(blob,name)
  const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 }
 function output(title,header,rows,note=''){
  current={title,header,rows,note}
  $('labTitle').textContent=title+' · '+rows.length+' 条'
  $('labOutput').hidden=false
  const display=[header,...rows.slice(0,100)].map(row=>row.map(x=>esc(typeof x==='number'?decimals(x):x)))
  $('labTable').innerHTML=table(display)
  message.textContent=note+(rows.length>100?'　预览前 100 条，导出包含全部记录。':'')
 }
 $('labExport').onclick=()=>{
  if(!current)return
  const {title,header,rows,note}=current
  const info=[['分析',title],['说明',note],['来源',selected===5||selected===2||title==='温度响应'?'独立输入，请核对来源':demo?'模拟示例':'导入文件']]
  if([0,3,4].includes(selected)&&title!=='温度响应'&&group())info.push(['样品',group().s],['批次',group().b],['通道',group().c],['区间',scopeLabel()])
  const sheets=[['说明',info]]
  for(let i=0;i<Math.max(1,rows.length);i+=50000){
   sheets.push(['结果'+sheets.length,[header,...rows.slice(i,i+50000).map(row=>row.map(v=>typeof v==='number'&&!Number.isFinite(v)?'—':v))]])
  }
  download(xlsx(sheets),title+'.xlsx')
 }
 function lines(id,count,optional=false){
  const text=$(id).value.trim()
  if(!text&&optional)return []
  if(!text)throw Error('请先填写数据')
  return text.split(/\r?\n/).map((row,i)=>{
   const parts=row.split(/[,，\t]/).map(s=>s.trim())
   if(parts.length!==count||parts.some(s=>!s))throw Error('第 '+(i+1)+' 行字段不完整')
   return parts.map((s,j)=>{
    if(id==='grrData'&&j<2)return s
    if(!Number.isFinite(+s))throw Error('第 '+(i+1)+' 行数值无效')
    return +s
   })
  })
 }
 function segments(ranges){
  if(!ranges.length)throw Error('没有识别出工件，请调整间隙和最短段长')
  const data=F.summarize(group().a,ranges,config.low===''?-Infinity:+config.low,config.high===''?Infinity:+config.high)
  output('工件分段',['起点','终点','纳入','未纳入','均值 μm','3σ μm','极差 μm','厚度判定'],data,'按原始序号闭区间统计。厚度限值 '+(config.low||'不限')+' 至 '+(config.high||'不限')+' μm')
 }
 bind('segRun',()=>{
  $('segEdit').value=''
  const result=F.ranges(group().a,{gap:number('segGap'),trim:number('segTrim'),min:number('segMin'),low:number('segLow',-Infinity),high:number('segHigh',Infinity)})
  $('segEdit').value=result.map(r=>r.join(',')).join('\n');segments(result)
 })
 bind('segUpdate',()=>segments(lines('segEdit',2)))
 bind('labFolder',()=>imports(true))
 function batches(){
  // Analyze copies only. The main chart may still be displaying an interval.
  return raw.map(g=>{
   const {a,...meta}=g
   const {t,invalid,filtered}=analyze({...meta,a:a.map(p=>({v:p.v}))})
   return {...meta,t,invalid,filtered}
  })
 }
 bind('labAll',()=>output('全部批次',['路径','样品','通道','批次','纳入','无效','剔除','均值 μm','3σ μm','极差 μm'],
  batches().map(g=>[g.file||'示例',g.s,g.c,g.b,g.t.n,g.invalid,g.filtered,g.t.m,g.t.sd*3,g.t.r]),'完整批次，不受选区限制。'))
 bind('labPairs',()=>{
  const paired=F.pairFolders(batches())
  output('目录对比',['根目录','编号','样品','通道','对射批数','单探头批数','对射减单探头 μm','状态'],paired,paired.length?'仅比较唯一对应的完整批次均值。':'未找到匹配目录，请选择两种测量方式的共同上级文件夹。')
 })
 bind('baseRun',()=>{
  const data=lines('basePairs',3)
  if(data.some(row=>row.slice(0,2).some(v=>Input.CODES['μm'].includes(v))))throw Error('距离中存在设备错误码')
  const t=F.baseline(data)
  output('对射基准',['甲 μm','乙 μm','标准厚度 μm','逐次基准 μm','厚度残差 μm'],t.rows,'建议基准 '+decimals(t.value)+' μm。导入时请换算至甲输入单位。')
 })
 bind('calAdd',()=>{
  if(!group()?.t.n||!Number.isFinite(number('calRef')))throw Error('请选择有效批次并填写标准值')
  $('calTrain').value=[$('calTrain').value.trim(),group().t.m+','+number('calRef')].filter(Boolean).join('\n')
 })
 bind('calRun',()=>{
  const train=lines('calTrain',2),check=lines('calCheck',2,true),p=F.calibrate(train,check)
  const linear=p.indication?'示值对标准值做最小二乘拟合，拟合组最大绝对残差 '+decimals(p.maxResidual)+' μm（标准值 '+decimals(p.indication.min)+'–'+decimals(p.indication.max)+' μm）。':'三个不同标准值方可评估示值线性残差。'
  output('标定与验证',['用途','测量 μm','标准 μm','原偏差','修正值','修正偏差','测量范围','示值拟合残差 μm'],p.rows,
   '修正值 = '+decimals(p.slope)+' × 测量值 + ('+decimals(p.offset)+') μm。'+linear+(check.length?'独立验证最大绝对偏差 '+decimals(check.reduce((m,[x,y])=>Math.max(m,Math.abs(p.slope*x+p.offset-y)),0))+' μm。':'未输入独立验证，不评价准确度。'))
 })
 bind('tempRun',()=>{
  const rows=lines('tempRows',2)
  if(rows.length<2)throw Error('需至少两个温度点')
  const t=F.fit(rows)
  output('温度响应',['温度 ℃','厚度 μm','拟合值 μm','残差 μm'],rows.map(([x,y])=>[x,y,t.slope*x+t.offset,y-t.slope*x-t.offset]),'线性斜率 '+decimals(t.slope)+' μm/℃，仅表示关联。')
 })
 bind('diagRun',()=>{
  const hz=number('diagRate'),d=F.diagnose(group().a,hz,number('diagJump'))
  output('异常诊断',['事件','起点','终点','原因或跳变量 μm','持续时间 ms'],d.events.map(r=>[...r,1000*(r[2]-r[1]+(r[0]==='无效'?1:0))/hz]),
   '有效 '+d.n+' / '+group().a.length+' 点，采样跨度 '+decimals(d.span)+' 秒，线性趋势 '+decimals(d.drift)+' μm/min。若为扫描，趋势含工件形貌。请复核失效区的光强、量程和跳变处的界面切换。')
 })
 bind('fftRun',()=>{
  const hz=number('diagRate'),a=F.diagnose(group().a,hz,1).best
  const {bins,peaks,n}=F.spectrum(a,hz)
  const ctx=canvas.getContext('2d'),max=peaks[0]?.[1]||0
  canvas.hidden=false;ctx.clearRect(0,0,960,300);ctx.fillStyle='#1c4d79';ctx.font='16px sans-serif'
  ctx.fillText('幅值 μm · 峰值 '+decimals(max),10,22)
  ctx.fillText('0 Hz',10,292);ctx.fillText(decimals(hz/2)+' Hz',830,292)
  ctx.fillStyle='#1974bc'
  bins.forEach(([x,y])=>ctx.fillRect(10+937*2*x/hz,265,Math.max(1,937/bins.length),-220*y/(max||1)))
  output('幅值谱',['频率 Hz','单边幅值 μm'],bins,'序号 '+a[0].i+'–'+a[n-1].i+'，分辨率 '+decimals(hz/n)+' Hz。'+(peaks.length?'主要峰值 '+peaks.slice(0,3).map(r=>decimals(r[0])+' Hz（'+decimals(r[1])+' μm）').join('、')+'，请与设备转速及振动频率对照。':'未检出明显谱峰。'))
 })
 bind('grrRun',()=>{
  const t=F.grr(lines('grrData',3))
  output('交叉 GR＆R',['来源','方差 μm²','标准差 μm','6σ μm','方差贡献率 %'],['重复性','人员','交互','工件','测量系统','总变差'].map((name,i)=>{
   const v=[t.ev,t.av,t.interaction,t.pv,t.gauge,t.total][i];return [name,v,Math.sqrt(v),6*Math.sqrt(v),t.total?100*v/t.total:'—']
  }),t.p+' 件 × '+t.o+' 人 × '+t.r+' 次。'+(t.total?'测量系统占总标准差 '+decimals(t.percent)+'%（研究变差口径）。':'总变差为零，无法计算占比。')+'测量系统为前三项合计，未作合格判定。')
 })
 bind('roiRun',()=>{
  const g=group(),r=F.region(g,config.width,config.snake),ctx=canvas.getContext('2d')
  const sx=960/r.w,sy=300/r.h
  canvas.hidden=false;ctx.clearRect(0,0,960,300)
  for(const p of g.a)if(p.use){
   const [x,y]=r.coords(p)
   ctx.fillStyle='hsl('+(g.t.r?235-235*(p.v-g.t.min)/g.t.r:120)+' 72% 56%)'
   ctx.fillRect(x*sx,y*sy,Math.ceil(sx),Math.ceil(sy))
  }
  const frame=ctx.getImageData(0,0,960,300)
  let start
  function pos(e){
   const b=canvas.getBoundingClientRect()
   return [Math.floor((e.clientX-b.left)*r.w/b.width),Math.floor((e.clientY-b.top)*r.h/b.height)].map((n,i)=>Math.max(0,Math.min(n,(i?r.h:r.w)-1)))
  }
  function show(e){
   const end=pos(e),lo=start.map((x,i)=>Math.min(x,end[i])),hi=start.map((x,i)=>Math.max(x,end[i]))
   ctx.putImageData(frame,0,0);ctx.strokeStyle='#10253d';ctx.lineWidth=3
   ctx.strokeRect(lo[0]*sx,lo[1]*sy,(hi[0]-lo[0]+1)*sx,(hi[1]-lo[1]+1)*sy)
   return [...lo,...hi]
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);start=pos(e);show(e)}
  canvas.onpointermove=e=>{if(start)show(e)}
  canvas.onpointercancel=()=>{start=null}
  canvas.onpointerup=e=>{
   if(!start)return
   const box=show(e);start=null
   try{
    const t=r.pick(...box)
    output('空间选区',['起列','起行','终列','终行','有效点','均值 μm','极差 μm','去倾斜 PV μm'],[[...box.map(v=>v+1),t.n,t.mean,t.range,t.pv??'—']],(r.xy?'按实际坐标':'按网格序号')+'拟合。共线或点数不足时不计算 PV。')
   }catch(e){message.textContent=e.message;$('labOutput').hidden=true;current=null}
  }
  message.textContent=r.w+' 列 × '+r.h+' 行，蓝低红高。重复坐标显示最后有效值。'
 })
 const keys=['segGap','segMin','segTrim','segLow','segHigh','diagRate','diagJump','conclusionLimit']
 bind('labRecipe',()=>{
  const doc={format:'thickness-recipe-1',config,remove:$('remove').checked,params:Object.fromEntries(keys.map(k=>[k,$(k).value]))}
  download(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}),'测厚分析配方.json')
  message.textContent='配方含分析参数、分段与诊断设置，不含测量数据、客户信息和标定值。'
 })
 bind('labApply',()=>{$('recipeFile').value='';$('recipeFile').click()})
 $('recipeFile').onchange=async e=>{
  try{
   const file=e.target.files[0];if(!file)return
   if(file.size>16384)throw Error('配方过大')
   const d=JSON.parse(await file.text()),c=d.config,b=d.params
   const num=x=>typeof x==='string'&&(x===''||x.trim()!==''&&Number.isFinite(+x))
   if(d.format!=='thickness-recipe-1'||typeof d.remove!=='boolean'||typeof c.snake!=='boolean'||
    !['标准差法','四分位距法'].includes(c.rule)||!['3σ','6σ','极差'].includes(c.rep)||!['均值极差','3σ（批次均值）','6σ（批次均值）'].includes(c.dyn)||
    !(Number.isFinite(+c.k)&&+c.k>0&&Number.isInteger(+c.width)&&+c.width>0&&+c.width<=5000000)||
    !num(c.low)||!num(c.high)||c.low&&c.high&&+c.low>+c.high||!keys.every(k=>num(b[k]))||
    !['segGap','segMin','segTrim'].every(k=>Number.isInteger(+b[k])&&+b[k]>=(k==='segTrim'?0:1))||
    b.segLow&&b.segHigh&&+b.segLow>+b.segHigh||b.diagRate&&+b.diagRate<=0||+b.diagJump<=0||+b.conclusionLimit<0)throw Error('配方格式或参数无效')
   if(!confirm('替换分析、分段和诊断设置并重新计算？'))return
   config={rule:c.rule,k:+c.k,rep:c.rep,dyn:c.dyn,width:+c.width,low:c.low,high:c.high,snake:c.snake}
   for(const k of keys)$(k).value=b[k]
   $('remove').checked=d.remove;$('conclusionFixed').checked=false;calc();msg('配方已应用，请核对测量条件')
  }catch(e){error(e)}
 }
 bind('getTemplate',async()=>download(await FieldReport.template(),'测厚模板.pptx'))
 bind('pptRun',async()=>{
  const token=epoch;message.textContent='正在生成报告…'
  const report=await FieldReport.generate()
  if(token!==epoch)return
  download(report,'测厚测试报告.pptx');message.textContent='已生成报告，请核对客户与测量条件。'
 })
 refresh()
 return {refresh,report(){pane.open=true;choose(pages.length-1);pane.scrollIntoView({block:'start'})}}
})()
