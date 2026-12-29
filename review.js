globalThis.Review=(()=>{
 'use strict'
 const R=ReviewCore,F=FieldCore,out=$('rvResult'),status=$('rvStatus'),tools=$('rvTools')
 const fmt=v=>Number.isFinite(v)?String(+v.toPrecision(7)):'—'
 const number=id=>$(id).value.trim()===''?NaN:Number($(id).value)
 const main=()=>groups[+$('rvA').value]
 const ref=()=>raw[+$('rvB').value]
 const slice=g=>interval?g.a.slice(interval[0]-1,interval[1]):g.a
 let epoch=0
 function clear(){epoch++;out.replaceChildren();status.textContent=''}
 function refresh(){
  clear()
  $('rvScope').textContent=(demo?'示例 · ':'')+scopeLabel()
  $('rvA').innerHTML=groups.map((g,i)=>'<option value="'+i+'">'+esc(g.b)+'</option>').join('')
  $('rvB').innerHTML=raw.map((g,i)=>g.s===$('sample').value?'<option value="'+i+'">'+esc(g.c+' · '+g.b)+'</option>':'').join('')
  const other=raw.findIndex(g=>g.s===$('sample').value&&g.a!==main()?.full)
  if(other>=0)$('rvB').value=other
 }
 function pair(){
  if(!ref()||ref().a===main().full)throw Error('请选择不同批次或通道')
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
 $('review').addEventListener('input',e=>{if(!out.contains(e.target))clear()})
 add('信号与区间',`
 <label>采样率 Hz<input id="rvHz" type="number" placeholder="实际频率"></label>
 <label>跳变阈值 μm<input id="rvJump" type="number" placeholder="需填写"></label><button id="rvDiag">诊断</button>
 <label>允许极差 μm<input type="number" id="rvSpan"></label>
 <label>最少点数<input type="number" id="rvMin" value="30"></label><button id="rvStable">寻找稳定区间</button>
 <label>偏移半径（点）<input type="number" id="rvMax" value="30"></label><button id="rvAlign">估计偏移</button>`,{
  rvDiag(){
   const hz=number('rvHz'),d=F.diagnose(main().a,hz,number('rvJump'))
   const peak=d.best.length>=16?F.spectrum(d.best,hz).peaks[0]:null
   status.textContent='漂移 '+fmt(d.drift)+' μm/min · 最长连续段频谱主峰 '+(peak?fmt(peak[0])+' Hz':'未检出')+' · '+d.events.length+' 处事件，最多显示前 100 处。主峰仅供排查。'
   grid([['类型','起点','终点','变化量 μm / 原因'],...d.events.slice(0,100)])
  },
  rvStable(){
   const best=R.stable(main().a,number('rvSpan'),number('rvMin'))
   if(!best)throw Error('没有满足极差与长度条件的连续有效区间')
   status.textContent='主批次最长候选 '+best.join('–')+'，共 '+(best[1]-best[0]+1)+' 点。按稳定性选段可能低估波动。'
   out.innerHTML='<button id="rvApply">将此区间应用到当前所选批次并重算</button>'
   $('rvApply').onclick=()=>applyInterval(...best)
  },
  rvAlign(){
   const d=R.align(...pair(),number('rvMax'))
   status.textContent='对照序号 = 主序号 + ('+d.lag+') · 相关系数 '+fmt(d.r)+' · '+d.n+' 对 · 抽样步长 '+d.step+' · 实际半径 '+d.max+'。'+(d.uncertain?'相关性弱、触及边界或多解，请人工核对。':'仅作候选，请核对采样间距与方向。')
  }
 })
 refresh()
 return {refresh}
})()
