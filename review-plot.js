'use strict'
// A reversible inspection view. Panning, the cursor and export never change the analysis interval.
globalThis.ReviewPlot=function({a,b,d,left,right,scope,demo,note},out,download){
 b=d.partners||b
 const R=ReviewCore,fmt=v=>Number.isFinite(v)?String(+v.toPrecision(8)):'—'
 const formula=R.pairFormula(d),label=d.base===undefined?'差值':'对射厚度'
 let derived=d.base!==undefined,first=0,size=a.length,drag=null,queued=false,disposed=false
 let cursor=Number.isFinite(d.values[0])?0:d.minAt
 const metric=(name,v)=>'<div><dt>'+name+'</dt><dd>'+fmt(v)+'</dd></div>'
 out.innerHTML=`
 <dl class="rv-metrics">${metric('均值 μm',d.mean)}${metric('样本 SD μm',d.sd)}${metric('极差 μm',d.max-d.min)}${metric('两路相关系数',d.r)}</dl>
 <div class="rv-toolbar">
  <div class="rv-switch" role="group" aria-label="曲线显示">
   <button id="rvRaw">两路原值</button><button id="rvDerived">${label}曲线</button>
  </div>
  <button id="rvIn">放大</button><button id="rvOut">缩小</button><button id="rvReset">复位</button>
  <button id="rvPairCsv">导出配对 CSV</button><small id="rvProgress" role="status"></small>
 </div>
 <div id="rvLegend"></div>
 <div class="rv-plot"><canvas id="rvPlot" tabindex="0" aria-label="测量复核曲线，左右方向键逐点移动" aria-describedby="rvCursor"></canvas><div id="rvMarker"></div></div>
 <div id="rvCursor"></div>
 <div class="rv-toolbar">
  <button id="rvMinAt">最小值 ${fmt(d.min)} μm</button>
  <button id="rvMaxAt">最大值 ${fmt(d.max)} μm</button>
  <label>主序号<input id="rvIndex" type="number" min="${a[0].i}" max="${a.at(-1).i}" step="1"></label>
  <button id="rvLocate">定位</button>
 </div>
 <small>点击或轻触读数，左右键逐点移动，拖动平移，滚轮缩放。统计与导出覆盖整个分析区间。</small>`
 const cv=$('rvPlot'),ctx=cv.getContext('2d'),input=$('rvIndex'),marker=$('rvMarker')
 let width=0,leftPad=0,plotWidth=1
 const frac=e=>Math.max(0,Math.min(1,(e.clientX-cv.getBoundingClientRect().left-leftPad)/plotWidth))
 const source=(p,g)=>!p?'无匹配':'#'+p.i+(p.row?' · '+R.lineType(g)+' '+p.row:'')+(p.id?' · 编号 '+p.id:'')+(Number.isFinite(p.x)&&Number.isFinite(p.y)?' · ('+p.x+', '+p.y+')':'')+'　'+fmt(p.v)+' μm'
 function read(i){
  cursor=i
  const p=a[i],q=b[i+d.lag]
  input.value=p.i
  marker.style.left=(leftPad+plotWidth*(i-first)/(size-1))+'px'
  $('rvCursor').textContent='主 '+source(p,left)+'　｜　对照 '+source(q,right)+'　｜　'+label+' '+fmt(d.values[i])+' μm · '+R.pairState(p,q,d.method)
 }
 function render(){
  if(disposed)return
  width=cv.clientWidth||800
  const height=cv.clientHeight||290,scale=Math.min(2,window.devicePixelRatio||1)
  cv.width=Math.round(width*scale);cv.height=Math.round(height*scale)
  ctx.scale(scale,scale);ctx.font='12px sans-serif'
  leftPad=width<500?65:88
  plotWidth=Math.max(2,width-leftPad-14)
  const bins=(data,offset)=>R.envelope(data,first+offset,size,Math.floor(plotWidth))
  const series=derived?[[bins(d.values,0),'#00796b']]:[[bins(a,0),'#155ec2'],[bins(b,d.lag),'#be560d']]
  let lo=Math.min(...series.map(([s])=>s.low)),hi=Math.max(...series.map(([s])=>s.high))
  const range='主 #'+a[first].i+' – #'+a[first+size-1].i+'　·　μm'
  $('rvLegend').textContent=(derived?'绿色 '+formula:'蓝色 主路　橙色 对照')+'　｜　'+range
  $('rvRaw').setAttribute('aria-pressed',String(!derived))
  $('rvDerived').setAttribute('aria-pressed',String(derived))
  $('rvIn').disabled=size<=2
  $('rvOut').disabled=size===a.length
  read(Math.min(first+size-1,Math.max(first,cursor)))
  if(!Number.isFinite(lo)){
   ctx.fillStyle='#516784';ctx.fillText('当前窗口没有有效读数',leftPad,50);return
  }
  if(lo===hi){lo-=.5;hi+=.5}
  const y=v=>15+(height-44)*(hi-v)/(hi-lo)
  ctx.textAlign='right'
  for(let k=0;k<=4;k++){
   const v=lo+(hi-lo)*k/4
   ctx.fillStyle='#536782';ctx.fillText(fmt(v),leftPad-7,y(v)+4,leftPad-9)
   ctx.fillStyle='#dfe8f4';ctx.fillRect(leftPad,y(v),plotWidth,1)
  }
  for(const [{bins},color] of series){
   ctx.strokeStyle=color;ctx.lineWidth=1.7;ctx.beginPath()
   let connected=false
   for(let j=0;j<bins.length;j++){
    const {min,max,gap}=bins[j]
    if(!Number.isFinite(min)){connected=false;continue}
    const x=leftPad+plotWidth*j/(bins.length-1)
    if(!connected||gap)ctx.moveTo(x-1,y(max))
    ctx.lineTo(x,y(max));ctx.lineTo(x,y(min));connected=!gap
   }
   ctx.stroke()
  }
  ctx.fillStyle='#536782';ctx.fillText(a[first+size-1].i,leftPad+plotWidth,height-7)
  ctx.textAlign='left';ctx.fillText(a[first].i,leftPad,height-7)
 }
 function move(s){
  first=Math.max(0,Math.min(a.length-size,Math.round(s)))
  if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;render()})}
 }
 function zoom(f,k=.5){
  const old=size
  size=Math.max(2,Math.min(a.length,Math.round(size*f)))
  move(first+(old-size)*k)
 }
 function locate(i){
  if(i<0||i>=a.length||!Number.isInteger(i)){input.value=a[cursor].i;input.reportValidity();return}
  if(i<first||i>=first+size)move(i-size/2)
  read(i)
 }
 $('rvRaw').onclick=()=>{derived=false;render()}
 $('rvDerived').onclick=()=>{derived=true;render()}
 $('rvMinAt').onclick=()=>locate(d.minAt)
 $('rvMaxAt').onclick=()=>locate(d.maxAt)
 $('rvLocate').onclick=()=>{if(input.reportValidity())locate(+input.value-a[0].i)}
 input.required=true
 input.onkeydown=e=>{if(e.key==='Enter')$('rvLocate').click()}
 $('rvIn').onclick=()=>zoom(.5,(cursor-first)/(size-1))
 $('rvOut').onclick=()=>zoom(2,(cursor-first)/(size-1))
 $('rvReset').onclick=cv.ondblclick=()=>{size=a.length;move(0)}
 cv.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?1.5:.65,frac(e))}
 cv.onkeydown=e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();locate(Math.min(a.length-1,Math.max(0,cursor+(e.key==='ArrowLeft'?-1:1))))
  }
 }
 const pick=e=>read(first+Math.round(frac(e)*(size-1)))
 cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);drag=[frac(e),first];pick(e)}
 cv.onpointerup=cv.onpointercancel=cv.onlostpointercapture=()=>{drag=null}
 cv.onpointermove=e=>{
  if(drag)move(drag[1]+(drag[0]-frac(e))*(size-1))
  pick(e)
 }
 const button=$('rvPairCsv'),progress=$('rvProgress')
 let exporting=false
 button.onclick=async()=>{
  if(exporting){exporting=false;button.disabled=true;return}
  exporting=true;button.textContent='取消导出'
  try{
   const parts=[]
   for(const chunk of R.pairCsv({a,b,d,left,right,scope,demo,note})){
    if(disposed||!exporting)break
    parts.push(new Blob([chunk.text]))
    progress.textContent='准备中 '+Math.floor(100*chunk.done/a.length)+'%'
    if(chunk.done<a.length)await new Promise(resolve=>setTimeout(resolve,0))
   }
   if(disposed)return
   if(!exporting){progress.textContent='已取消';return}
   download(new Blob(parts,{type:'text/csv;charset=utf-8'}),'测量复核-'+label+'.csv')
   progress.textContent='已生成 '+a.length+' 行，含来源文件名及行号'
  }catch(e){progress.textContent=e.message}
  finally{exporting=false;button.disabled=false;button.textContent='导出配对 CSV'}
 }
 render()
 const observer=new ResizeObserver(()=>{if(cv.clientWidth&&cv.clientWidth!==width)render()})
 observer.observe(cv)
 return ()=>{disposed=true;observer.disconnect()}
}
