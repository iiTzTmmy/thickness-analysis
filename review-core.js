(function(root){
'use strict'
const api={}
const input=typeof module==='object'?require('./measurement-input'):root.MeasurementInput
const valueAt=(a,i)=>a instanceof Float64Array?a[i]:a[i]?.v
// Monotone queues give the longest continuous window satisfying a peak-to-peak bound.
function aboveSpan(max,min,span){
 if(max===min)return false
 const diff=max-min
 if(!Number.isFinite(diff))return true
 if(Math.abs(diff-span)>4*Number.EPSILON*Math.max(Math.abs(max),Math.abs(min),span))
   return diff>span
 return input.thickness(max,min,2,0,'μm','μm')>span
}
api.stable=function(a,span,min){
 if(!Number.isFinite(span)||span<0||!Number.isInteger(min)||min<2)throw Error('请填写非负极差和至少 2 点的整数长度')
 const low=new Int32Array(a.length),high=new Int32Array(a.length)
 let l=0,h=0,u=0,v=0,start=0,best=null,len=min-1
 for(let i=0;i<a.length;i++){
  if(!Number.isFinite(valueAt(a,i))){l=h=u=v=0;start=i+1;continue}
  while(u>l&&valueAt(a,low[u-1])>=valueAt(a,i))u--
  while(v>h&&valueAt(a,high[v-1])<=valueAt(a,i))v--
  low[u++]=i;high[v++]=i
  while(aboveSpan(valueAt(a,high[h]),valueAt(a,low[l]),span)){
   if(low[l]===start)l++
   if(high[h]===start)h++
   start++
  }
  if(i-start+1>len){len=i-start+1;best=[a[start].i??start+1,a[i].i??i+1]}
 }
 return best
}
// Positions stay on the acquisition axis, including slots with invalid readings.
// Both arrays are sliced at the same origin by the caller. Never compact before pairing.
function checkAxis(a,b,limit=Infinity){
 for(const data of [a,b]){
  if(data instanceof Float64Array||!data.length)continue
  const start=data[0].i
  if(start===undefined)continue
  for(let i=0;i<Math.min(limit,data.length);i++){
   if(data[i].i!==start+i)throw Error('采样序号不连续，请检查原始记录并保留缺失位置')
  }
 }
 if(a.length&&b.length&&a[0].i!==b[0].i)throw Error('起始序号不一致，请先核对分析区间')
}
function correlation(xx,yy,xy){
 if(!(xx>0&&yy>0))return NaN
 return Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy)))
}
// Stratify large scans rather than always sampling the same phase of a repeating signal.
// Recheck shortlisted offsets at full resolution before recommending a preview.
api.align=function(a,b,max){
 const size=Math.min(a.length,b.length)
 if(!Number.isInteger(max)||max<1||max>500||size<12)throw Error('需至少 12 点，搜索半径为 1–500 个整数点')
 checkAxis(a,b)
 max=Math.min(max,Math.floor(size/3))
 const budget=4096,step=Math.ceil(size/budget)
 const offsets=step===1?null:Int32Array.from({length:budget},(_,k)=>
   Math.floor((k+(k*.61803398875)%1)*size/budget))
 function score(lag,sample){
  let x=0,y=0,xx=0,yy=0,xy=0,n=0
  const count=sample?sample.length:Math.min(a.length,b.length-lag)
  for(let k=0;k<count;k++){
   const i=sample?sample[k]:k
   const p=valueAt(a,i),q=valueAt(b,i+lag)
   if(!Number.isFinite(p)||!Number.isFinite(q))continue
   const dx=p-x,dy=q-y
   x+=dx/++n;y+=dy/n;xx+=dx*(p-x);yy+=dy*(q-y);xy+=dx*(q-y)
  }
  const r=correlation(xx,yy,xy)
  return n>=Math.max(8,(sample?sample.length:size)*.6)&&Number.isFinite(r)?{lag,r,n}:null
 }
 const rank=(a,b)=>b.r-a.r||Math.abs(a.lag)-Math.abs(b.lag)
 let scores=[]
 for(let lag=-max;lag<=max;lag++){
  const item=score(lag,offsets)
  if(item)scores.push(item)
 }
 scores.sort(rank)
 if(offsets&&scores.length){
  const candidates=new Set([0,...scores.slice(0,5).map(s=>s.lag)])
  const other=scores.find(s=>Math.abs(s.lag-scores[0].lag)>1)
  if(other)candidates.add(other.lag)
  scores=Array.from(candidates,lag=>score(lag,null)).filter(Boolean).sort(rank)
 }
 const top=scores[0]
 if(!top)throw Error('有效配对不足或曲线为常量，无法估计偏移')
 const alternate=scores.find(s=>Math.abs(s.lag-top.lag)>1)
 const warnings=[]
 if(top.r<.7)warnings.push('相关性偏弱')
 if(Math.abs(top.lag)===max)warnings.push('最优值触及搜索边界')
 if(alternate&&alternate.r>=top.r-.01)warnings.push('存在相近解（偏移 '+alternate.lag+' 点）')
 return {...top,step,max,uncertain:!!warnings.length,warnings,zero:scores.find(s=>s.lag===0)?.r}
}
// Preserve the complete main axis. Missing keys never slide the reference curve.
const xy=p=>Number.isFinite(p.x)&&Number.isFinite(p.y)?p.x+','+p.y:null
const pointId=p=>String(p.id??'').trim()||null
function resolveMode(a,b,mode){
 if(mode==='auto'){
  const idA=a.some(p=>p.id!=null),idB=b.some(p=>p.id!=null)
  const hasXY=p=>p.x!==undefined||p.y!==undefined
  const xyA=a.some(hasXY),xyB=b.some(hasXY)
  if(idA&&idB)mode='id'
  else if(xyA&&xyB)mode='xy'
  else if(idA||idB||xyA||xyB)throw Error('两路测点标识不一致，请补齐编号或坐标，或核对后手动选择采样序号')
  else mode='sequence'
 }
 return mode
}
// Only sequence pairing uses equal acquisition offsets. Keyed comparisons search the entire reference.
api.referenceAxis=function(a,full,mode='auto',start=a[0]?.i??1,end=a.at(-1)?.i??0){
 const resolved=resolveMode(a,full,mode)
 return {mode:resolved,points:resolved==='sequence'?full.slice(start-1,end):full}
}
api.match=function(a,b,mode='auto',lag=0,opposed=false){
 mode=resolveMode(a,b,mode)
 if(mode==='sequence'){
  if(opposed)for(let i=0;i<Math.min(a.length,b.length);i++){
   const p=a[i],q=b[i]
   if((pointId(p)&&pointId(q)&&pointId(p)!==pointId(q))||(xy(p)&&xy(q)&&xy(p)!==xy(q)))
    throw Error('两路测点标识冲突，不能按同步对射计算')
  }
  return {mode,label:'采样序号',partners:b}
 }
 if(mode!=='id'&&mode!=='xy')throw Error('请选择配对方式')
 if(lag!==0)throw Error('编号或坐标配对不支持偏移，请设为 0 或切换到采样序号')
 const key=mode==='id'?pointId:xy,label=mode==='id'?'测点编号':'XY 坐标'
 const reference=new Map(),seen=new Set()
 const duplicate=side=>{throw Error(side+label+'重复，无法唯一配对，请检查原始记录或更换配对方式')}
 for(const p of b){
  const k=key(p)
  if(k===null)continue
  if(reference.has(k))duplicate('对照')
  reference.set(k,p)
 }
 let matched=0
 const partners=a.map(p=>{
  const k=key(p)
  if(k===null)return
  if(seen.has(k))duplicate('主路')
  seen.add(k)
  const q=reference.get(k)
  if(!q)return
  if(mode==='id'&&xy(p)&&xy(q)&&xy(p)!==xy(q))throw Error('同一编号的 XY 坐标不一致，请核对主路第 '+p.i+' 点')
  if(opposed&&p.i!==q.i)throw Error('两路同测点的采样序号不同，不能按同步对射计算')
  matched++
  return q
 })
 if(!matched)throw Error('没有共同的有效'+label+'，请检查列映射')
 return {mode,label,partners,matched}
}
function compare(a,b,lag,base,values,mode){
 if(!Number.isInteger(lag)||Math.abs(lag)>500)throw Error('偏移必须是 ±500 以内的整数')
 if(base!==undefined&&(!Number.isFinite(base)||lag!==0))throw Error('对射测厚需要有效基准和零偏移')
 const match=api.match(a,b,mode,lag,base!==undefined)
 const keyed=match.mode!=='sequence'
 if(!keyed)checkAxis(a,b,Math.min(a.length,b.length)+Math.abs(lag))
 let n=0,x=0,y=0,xx=0,yy=0,xy=0,m=0,q=0
 let min=Infinity,max=-Infinity,minAt=-1,maxAt=-1,overlap=0
 for(let i=Math.max(0,-lag);i<Math.min(a.length,match.partners.length-lag);i++){
  const j=i+lag
  const partner=match.partners[j]
  if(!partner)continue
  overlap++
  const p=a[i].v,r=partner.v
  if(!Number.isFinite(p)||!Number.isFinite(r))continue
  const dx=p-x,dy=r-y,t=base===undefined?p-r:input.thickness(p,r,1,base,'μm','μm'),d=t-m
  if(!Number.isFinite(t))throw Error('配对结果超出数值范围，请检查基准和单位')
  x+=dx/++n;y+=dy/n;xx+=dx*(p-x);yy+=dy*(r-y);xy+=dx*(r-y)
  m+=d/n;q+=d*(t-m)
  if(t<min){min=t;minAt=i}
  if(t>max){max=t;maxAt=i}
  if(values)values[i]=t
 }
 if(n<2)throw Error('有效配对不足 2 个')
 const stats={n,mean:m,sd:Math.sqrt(q/(n-1)),r:correlation(xx,yy,xy)}
 if(!values)return mode?{...stats,method:match.label}:stats
 return {...stats,values,lag,base,method:match.label,partners:keyed?match.partners:undefined,min,max,minAt,maxAt,invalid:overlap-n,missing:a.length-overlap,extra:b.length-overlap}
}
api.paired=(a,b,lag,base,mode)=>compare(a,b,lag,base,null,mode)
api.comparison=(a,b,lag,base,mode)=>compare(a,b,lag,base,new Float64Array(a.length).fill(NaN),mode)

// Rows follow the main axis. A missing partner stays visible, never joined to the next reading.
api.pairState=function(p,q,method){
 if(!q)return method&&method!=='采样序号'?'无匹配'+method:'对照无对应序号'
 const errors=[]
 if(!Number.isFinite(p.v))errors.push('主路'+(p.reason||'无效'))
 if(!Number.isFinite(q.v))errors.push('对照'+(q.reason||'无效'))
 return errors.join('、')||'有效'
}
api.pairFormula=d=>d.base===undefined?'主 − 对照':'基准 − 主 − 对照'
api.lineType=g=>g.mapping?.physical?'物理行':g.mapping?'旧工程非空行':'无源行'
api.pairCsv=function*({a,b,d,left,right,scope,demo,note}){
 const cell=v=>{
  if(v==null)return ''
  if(typeof v==='number')return Number.isFinite(v)?String(v):''
  let text=String(v??'')
  if(/^\s*[=+@-]/u.test(text))text="'"+text
  return '"'+text.replaceAll('"','""')+'"'
 }
 const row=fields=>fields.map(cell).join(',')+'\r\n'
 let buffer='\ufeff'+row([demo?'模拟示例，非实测':'测量复核',scope,api.pairFormula(d),'基准 μm',d.base,'对照序号偏移',d.lag,'配对方式',d.method])
 for(const [side,g] of [['主',left],['对照',right]])buffer+=row([side,g.s,g.c,g.b,g.file,api.lineType(g),g.mapping?.formula,g.mapping?.column,g.mapping?.second])
 buffer+=row(['说明','当前区间原始有限值，含统计离群点。以主路为序号轴，空值不补齐。',note])
 buffer+=row(['有效配对',d.n,'重叠无效',d.invalid,'主路未匹配',d.missing,'对照未匹配',d.extra])
 buffer+=row(['均值 μm',d.mean,'样本 SD μm',d.sd,'最小 μm',d.min,'最大 μm',d.max,'相关系数',d.r])
 buffer+=row(['主序号','主源行','主 μm','对照序号','对照源行','对照 μm',api.pairFormula(d)+' μm','配对状态','主测点编号','对照测点编号','主 X','主 Y','对照 X','对照 Y'])
 for(let i=0;i<a.length;i++){
  const p=a[i],q=(d.partners||b)[i+d.lag]
  buffer+=row([p.i,p.row,p.v,q?.i,q?.row,q?.v,d.values[i],api.pairState(p,q,d.method),p.id,q?.id,p.x,p.y,q?.x,q?.y])
  if((i+1)%4096===0||i===a.length-1){yield {text:buffer,done:i+1};buffer=''}
 }
}

api.summary=function(a,includedOnly=false){
 let n=0,mean=0,q=0,min=Infinity,max=-Infinity,first,last
 for(const p of a){
  if((includedOnly&&!p.use)||!Number.isFinite(p.v))continue
  const d=p.v-mean;mean+=d/++n;q+=d*(p.v-mean)
  if(p.v<min){min=p.v;first=p.i}
  if(p.v>max){max=p.v;last=p.i}
 }
 return {n,mean:n?mean:NaN,sd:n>1?Math.sqrt(q/(n-1)):NaN,min:n?min:NaN,max:n?max:NaN,ttv:n>=2?max-min:NaN,first,last}
}
api.glass=function(a){
 const s=api.summary(a)
 if(s.n<2)throw Error('至少需要两个有效厚度点')
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
 for(const p of a)if(Number.isFinite(p.v)){
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return {s,zones:null}
  left=Math.min(left,p.x);right=Math.max(right,p.x)
  top=Math.min(top,p.y);bottom=Math.max(bottom,p.y)
 }
 if(left===right||top===bottom)return {s,zones:null}
 const index=(v,l,h)=>Math.min(2,Math.floor(3*(v-l)/(h-l)))
 const zones=Array.from({length:9},()=>[])
 for(const p of a)if(Number.isFinite(p.v))zones[3*index(p.y,top,bottom)+index(p.x,left,right)].push(p)
 return {s,zones:zones.map(z=>api.summary(z)),bounds:[left,right,top,bottom]}
}
api.reference=function(a,nom,tol){
 if(!Number.isFinite(nom)||nom<=0||!Number.isFinite(tol)||tol<0)throw Error('请填写正标准厚度和非负允许偏差')
 const s=api.summary(a)
 if(!s.n)throw Error('无有效读数')
 const error=s.mean-nom
 return {...s,error,relative:100*error/nom,inside:s.mean>=nom-tol&&s.mean<=nom+tol}
}

// An optional v1 project extension. Never accept persisted sync approvals, offsets or computed results.
api.defaults=Object.freeze({rvHz:'',rvJump:'',rvSpan:'',rvMin:'30',rvMax:'30',rvBase:'',rvNom:'',rvTol:'',rvSpeed:'',rvRate:''})
api.settings=function(input,groups,raw){
 const valid=(ok)=>{if(!ok)throw Error('测量复核参数或批次无效')}
 valid(input&&typeof input==='object'&&!Array.isArray(input))
 const {primary,reference,section,params}=input
 valid(Number.isInteger(primary)&&groups[primary]&&Number.isInteger(section)&&section>=0&&section<=3)
 valid(reference===null||(Number.isInteger(reference)&&raw[reference]?.s===groups[primary].s))
 valid(params&&typeof params==='object'&&!Array.isArray(params))
 const clean={...api.defaults}
 for(const key of Object.keys(clean)){
  const value=params[key]??clean[key]
  valid(typeof value==='string'&&value.length<=80&&(value===''||/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)&&Number.isFinite(+value)))
  clean[key]=value
 }
 return {primary,reference,section,params:clean}
}

// All-sample exports intentionally ignore stale per-point flags. A workbench export
// instead uses exactly the batches, inclusion decisions and evidence in the main view.
api.batch=function(raw,{internal,demo,meta,date,analysis=null}){
 const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const fmt=v=>Number.isFinite(v)?String(+v.toPrecision(9)):'—'
 const samples=new Map(),files={}
 for(const g of raw){
  if(!samples.has(g.s))samples.set(g.s,[])
  samples.get(g.s).push(g)
 }
 if(samples.size>1000)throw Error('超过 1000 个样品，请分批导出')
 const cells=(tag,list)=>'<tr>'+list.map(v=>'<'+tag+'>'+escape(v)+'</'+tag+'>').join('')+'</tr>'
 const table=(labels,rows)=>'<div><table><thead>'+cells('th',labels)+'</thead><tbody>'+rows.map(r=>cells('td',r)).join('')+'</tbody></table></div>'
 const policy=analysis?analysis.scope+' · '+analysis.policy+'。沿用主表纳入规则。':'全区间原始有限值，含统计离群点，未应用工作区选段及剔除规则。'
 let index=0
 for(const [name,sets] of samples){
  let missing=0,short=0,excluded=0
  const labels=['通道','批次',analysis?'纳入 / 总数':'有效 / 总数','均值','样本 SD','最小','最大','极差']
  if(internal)labels.push('来源文件','最小点序号','最大点序号')
  const evidence=[]
  const rows=sets.map((g,i)=>{
   const d=api.summary(g.a,!!analysis)
   const batch=!internal&&(g.file&&g.file===g.b||/[\\/]|\.(csv|txt|tsv)(?:$|\s)/i.test(g.b))?'批次 '+(i+1):g.b
   if(analysis){
    const row=analysis.evidence[i]
    if(d.n!==g.t.n||!row||row[0]!==g.b||row[1]!==d.n)throw Error('主表和证据不一致，请重新计算')
    missing+=g.invalid;excluded+=g.filtered
    evidence.push([batch,g.invalid,g.filtered,analysis.limited?g.over:'—',analysis.limited?g.excludedOver:'—',row[4],row[8]])
   }else missing+=g.a.length-d.n
   if(d.n<2)short++
   const fields=[g.c,batch,d.n+' / '+g.a.length,...[d.mean,d.sd,d.min,d.max,analysis&&d.n===1?0:d.ttv].map(fmt)]
   if(internal)fields.push(g.file||'—',d.first??'—',d.last??'—')
   return fields
  })
  const title=(demo?'【模拟示例】':'')+name+' · '+(internal?'工程复核':'测量摘要')
  const note=analysis?'<h2>主表复核</h2><p>'+escape(analysis.criteria)+'</p>'+
    table(['批次','无效','剔除','纳入超限','剔除且越限','批内 3σ','3σ 上限结果'],evidence)+
    '<p>剔除且越限的读数仅作复查，不计入纳入点超限数。厚度限值和批内 3σ 上限独立，按未舍入值比较。</p>':''
  const summary='共 '+sets.length+' 组，无效 '+missing+' 点，'+(analysis?'统计剔除 '+excluded+' 点，':'')+'不足两个有效点的组数为 '+short+'。'
  files['sample-'+String(++index).padStart(4,'0')+'.html']=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)}</title>
  <style>body{font:16px/1.7 sans-serif;margin:5%;color:#183957}h1{border-bottom:3px solid #226ae2}table{border-collapse:collapse;width:100%}td,th{padding:8px;border:1px solid #d8e3ed}th{background:#edf6ff}div{overflow:auto}p{overflow-wrap:anywhere}</style>
  <h1>${escape(title)}</h1><p>${[date,meta.customer,meta.device,meta.sensor,internal?meta.operatorName:''].filter(Boolean).map(escape).join(' · ')}</p>
  <p>${escape(policy)}单位 μm，按通道和批次独立统计。</p>${table(labels,rows)}${note}
  <h2>复核提示</h2><p>${summary}${missing||short||excluded?'请核对信号、原文件和筛选规则。':'各组均有足够读数计算样本标准差。'}本摘要不作整体合格判定。</p></html>`
 }
 return files
}

// Retain extrema per pixel column and break the path across missing samples.
api.envelope=function(data,start,size,width){
 const bins=[],count=Math.min(width,size)
 let low=Infinity,high=-Infinity
 for(let k=0;k<count;k++){
  const first=start+Math.floor(k*size/count),end=start+Math.floor((k+1)*size/count)
  let min=Infinity,max=-Infinity,gap=false
  for(let j=first;j<end;j++){
   const v=valueAt(data,j)
   if(!Number.isFinite(v)){gap=true;continue}
   if(v<min)min=v
   if(v>max)max=v
  }
  low=Math.min(min,low);high=Math.max(max,high)
  bins.push({min,max,gap})
 }
 return {low,high,bins}
}

if(typeof module==='object')module.exports=api;else root.ReviewCore=api
})(globalThis)
