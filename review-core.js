(function(root){
'use strict'
const api={}
const valueAt=(a,i)=>a instanceof Float64Array?a[i]:a[i]?.v
// Monotone queues give the longest continuous window satisfying a peak-to-peak bound.
api.stable=function(a,span,min){
 if(!Number.isFinite(span)||span<0||!Number.isInteger(min)||min<2)throw Error('请填写非负极差和至少 2 点的整数长度')
 const low=new Int32Array(a.length),high=new Int32Array(a.length)
 let l=0,h=0,u=0,v=0,start=0,best=null,len=min-1
 for(let i=0;i<a.length;i++){
  if(!Number.isFinite(valueAt(a,i))){l=h=u=v=0;start=i+1;continue}
  while(u>l&&valueAt(a,low[u-1])>=valueAt(a,i))u--
  while(v>h&&valueAt(a,high[v-1])<=valueAt(a,i))v--
  low[u++]=i;high[v++]=i
  while(valueAt(a,high[h])-valueAt(a,low[l])>span){
   if(low[l]===start)l++
   if(high[h]===start)h++
   start++
  }
  if(i-start+1>len){len=i-start+1;best=[a[start].i??start+1,a[i].i??i+1]}
 }
 return best
}
// Compare A[i] to B[i+lag]. Missing pairs never collapse the sample axis.
api.align=function(a,b,max){
 const size=Math.min(a.length,b.length)
 if(!Number.isInteger(max)||max<1||max>500||size<12)throw Error('需至少 12 点，搜索半径为 1–500 个整数点')
 max=Math.min(max,Math.floor(size/3))
 const step=Math.ceil(size/4096),scores=[]
 for(let lag=-max;lag<=max;lag++){
  let x=0,y=0,xx=0,yy=0,xy=0,n=0
  for(let i=0;i<size;i+=step){
   const p=valueAt(a,i),q=valueAt(b,i+lag)
   if(!Number.isFinite(p)||!Number.isFinite(q))continue
   const dx=p-x,dy=q-y
   x+=dx/++n;y+=dy/n;xx+=dx*(p-x);yy+=dy*(q-y);xy+=dx*(q-y)
  }
  if(n>=Math.max(8,size/step*.6)&&xx>0&&yy>0)scores.push({lag,r:Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))),n})
 }
 scores.sort((a,b)=>b.r-a.r)
 const top=scores[0]
 if(!top)throw Error('有效配对不足或曲线为常量，无法估计偏移')
 return {...top,step,max,uncertain:top.r<.7||Math.abs(top.lag)===max||scores.some(s=>Math.abs(s.lag-top.lag)>1&&s.r>=top.r-.01)}
}
api.paired=function(a,b,lag,base){
 if(!Number.isInteger(lag)||Math.abs(lag)>500)throw Error('偏移必须是 ±500 以内的整数')
 if(base!==undefined&&(!Number.isFinite(base)||lag!==0))throw Error('对射测厚需要有效基准和零偏移')
 let n=0,x=0,y=0,xx=0,yy=0,xy=0,m=0,q=0
 for(let i=0;i<a.length;i++){
  const p=a[i].v,r=b[i+lag]?.v
  if(!Number.isFinite(p)||!Number.isFinite(r))continue
  const dx=p-x,dy=r-y,t=base===undefined?p-r:base-p-r,d=t-m
  x+=dx/++n;y+=dy/n;xx+=dx*(p-x);yy+=dy*(r-y);xy+=dx*(r-y)
  m+=d/n;q+=d*(t-m)
 }
 if(n<2)throw Error('有效配对不足 2 个')
 return {n,mean:m,sd:Math.sqrt(q/(n-1)),r:xx>0&&yy>0?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):NaN}
}

api.summary=function(a){
 let n=0,mean=0,q=0,min=Infinity,max=-Infinity,first,last
 for(const p of a){
  if(!Number.isFinite(p.v))continue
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
 return {s,zones:zones.map(api.summary),bounds:[left,right,top,bottom]}
}
api.reference=function(a,nom,tol){
 if(!Number.isFinite(nom)||nom<=0||!Number.isFinite(tol)||tol<0)throw Error('请填写正标准厚度和非负允许偏差')
 const s=api.summary(a)
 if(!s.n)throw Error('无有效读数')
 const error=s.mean-nom
 return {...s,error,relative:100*error/nom,inside:s.mean>=nom-tol&&s.mean<=nom+tol}
}

api.batch=function(raw,{internal,demo,meta,date}){
 const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const fmt=v=>Number.isFinite(v)?String(+v.toPrecision(8)):'—'
 const samples=new Map(),files={}
 for(const g of raw){
  if(!samples.has(g.s))samples.set(g.s,[])
  samples.get(g.s).push(g)
 }
 if(samples.size>1000)throw Error('超过 1000 个样品，请分批导出')
 let index=0
 for(const [name,sets] of samples){
  let missing=0,short=0
  const rows=sets.map(g=>{
   const d=api.summary(g.a)
   missing+=g.a.length-d.n
   if(d.n<2)short++
   const fields=[g.c,g.b,d.n+' / '+g.a.length,...[d.mean,d.sd,d.min,d.max,d.ttv].map(fmt)]
   if(internal)fields.push(g.file||'—',d.first??'—',d.last??'—')
   return '<tr>'+fields.map(v=>'<td>'+escape(v)+'</td>').join('')+'</tr>'
  })
  const labels=['通道','批次','有效 / 总数','均值','样本 SD','最小','最大','极差']
  if(internal)labels.push('来源文件','最小点序号','最大点序号')
  const title=(demo?'【模拟示例】':'')+name+' · '+(internal?'工程复核':'测量摘要')
  files['sample-'+String(++index).padStart(4,'0')+'.html']=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)}</title>
  <style>body{font:16px/1.7 sans-serif;margin:5%;color:#183957}h1{border-bottom:3px solid #226ae2}table{border-collapse:collapse;width:100%}td,th{padding:8px;border:1px solid #d8e3ed}th{background:#edf6ff}div{overflow:auto}p{overflow-wrap:anywhere}</style>
  <h1>${escape(title)}</h1><p>${[date,meta.customer,meta.device,meta.sensor,internal?meta.operatorName:''].filter(Boolean).map(escape).join(' · ')}</p>
  <p>全区间原始有限值，含统计离群点，未应用工作区选段及剔除规则。单位 μm，按通道和批次独立统计。</p>
  <div><table><tr>${labels.map(v=>'<th>'+v+'</th>').join('')}</tr>${rows.join('')}</table></div>
  <h2>复核提示</h2><p>共 ${sets.length} 组，排除无效读数 ${missing} 个，少于两个有效点的组数为 ${short}。${missing||short?'请检查信号、量程和原文件后复测。':'各组均有足够读数计算样本标准差。'}本摘要不作合格判定。</p></html>`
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
   const v=data[j]?.v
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
