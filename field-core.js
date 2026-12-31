// Numerical routines operate on original indices. No mutation of imported records.
(function(root){
'use strict'
function requireThat(ok,message){if(!ok)throw Error(message)}
function moments(values){
 let n=0,m=0,q=0,min=Infinity,max=-Infinity
 for(const v of values)if(Number.isFinite(v)){
  const d=v-m;m+=d/++n;q+=d*(v-m);min=Math.min(v,min);max=Math.max(v,max)
 }
 return {n,mean:n?m:NaN,sd:n>1?Math.sqrt(Math.max(0,q)/(n-1)):NaN,range:n?max-min:NaN,min,max}
}
function ranges(points,{gap,min,trim,low=-Infinity,high=Infinity}){
 requireThat([gap,min,trim].every(Number.isSafeInteger)&&gap>0&&min>0&&trim>=0&&low<=high,'请核对分段长度与识别上下限')
 const out=[];let start=null,last
 function finish(){
  if(start!==null&&last-start+1-2*trim>=min)out.push([start+trim,last-trim])
  start=null
 }
 for(const p of points){
  if(!Number.isFinite(p.v)||p.v<low||p.v>high)continue
  if(start!==null&&p.i-last>gap)finish()
  if(start===null)start=p.i
  last=p.i
 }
 finish();return out
}
function summarize(a,intervals,lo=-Infinity,hi=Infinity){
 let previous=0
 return intervals.map(([s,e])=>{
  requireThat(Number.isSafeInteger(s)&&Number.isSafeInteger(e)&&s>previous&&s<=e&&s>=a[0]?.i&&e<=a.at(-1)?.i,'区间必须递增、不重叠，并落在当前选区')
  previous=e
  const p=a.slice(s-a[0].i,e-a[0].i+1).filter(x=>x.use).map(x=>x.v)
  const t=moments(p)
  return [s,e,t.n,e-s+1-t.n,t.mean,3*t.sd,t.range,!t.n||lo===-Infinity&&hi===Infinity?'未判定':t.min<lo||t.max>hi?'存在超限':'纳入点限内']
 })
}
function fit(pairs){
 requireThat(pairs.length&&pairs.every(p=>p.length===2&&p.every(Number.isFinite)),'需要有限的测量值和标准值')
 const x=moments(pairs.map(p=>p[0])),y=moments(pairs.map(p=>p[1]))
 let xx=0,xy=0
 for(const [a,b] of pairs){xx+=(a-x.mean)**2;xy+=(a-x.mean)*(b-y.mean)}
 const slope=x.n===1?1:xy/xx,offset=y.mean-slope*x.mean
 requireThat(Number.isFinite(offset)&&Number.isFinite(slope),'测量值没有跨度，无法拟合')
 return {slope,offset,min:x.min,max:x.max}
}
function baseline(rows){
 requireThat(rows.length&&rows.every(r=>r.length===3&&r.every(Number.isFinite)&&r[2]>0),'请核对双路距离及正标准厚度')
 const bases=rows.map(([a,b,t])=>a+b+t),value=moments(bases).mean
 requireThat(Number.isFinite(value),'基准超出可计算范围')
 return {value,rows:rows.map((r,i)=>[...r,bases[i],value-bases[i]])}
}
function calibrate(train,check){
 const p=fit(train)
 requireThat(train.length===1||p.slope>0,'标定斜率须为正，请检查测量方向和标准值')
 // The indication curve uses reference -> observed, opposite to the correction model.
 // A two-level fit cannot expose nonlinearity.
 const indication=new Set(train.map(r=>r[1])).size>=3?fit(train.map(([v,t])=>[t,v])):null
 const rows=(data,label)=>data.map(([v,t])=>{
  const corrected=p.slope*v+p.offset
  const residual=indication?v-(indication.slope*t+indication.offset):null
  return [label,v,t,v-t,corrected,corrected-t,v<p.min||v>p.max?'范围外':'范围内',residual??'—']
 })
 const training=rows(train,'拟合')
 const maxResidual=indication?training.reduce((m,r)=>Math.max(m,Math.abs(r[7])),0):null
 return {...p,indication,maxResidual,rows:[...training,...rows(check,'验证')]}
}
function diagnose(points,hz,threshold){
 requireThat(Number.isFinite(hz)&&hz>0&&Number.isFinite(threshold)&&threshold>0,'请填写真实采样率和正跳变阈值')
 const events=[];let last=null,bestStart=0,bestLength=0,start=0,invalid=null,n=0,mx=0,my=0,xx=0,xy=0
 for(let j=0;j<=points.length;j++){
  const p=points[j]
  if(!Number.isFinite(p?.v)){
   if(j-start>bestLength){bestStart=start;bestLength=j-start}
   start=j+1;last=null
   if(p&&!invalid)invalid=p
   if(!p&&invalid)events.push(['无效',invalid.i,points[j-1].i,invalid.reason||'检查量程、信号'])
   continue
  }
  if(invalid){events.push(['无效',invalid.i,p.i-1,invalid.reason||'检查量程、信号']);invalid=null}
  if(last){
   const diff=Math.abs(p.v-last.v)
   const near=Math.abs(diff-threshold)<=4*Number.EPSILON*Math.max(Math.abs(p.v),Math.abs(last.v),threshold)
   const jump=near?(typeof module==='object'?require('./measurement-input'):root.MeasurementInput).thickness(p.v,last.v,2,0,'μm','μm'):diff
   if(jump>threshold)events.push(['跳变',last.i,p.i,p.v-last.v])
  }
  last=p
  const dx=p.i-mx;mx+=dx/++n;my+=(p.v-my)/n;xx+=dx*(p.i-mx);xy+=dx*(p.v-my)
 }
 requireThat(n>=2,'有效点不足 2 个')
 // Use the selected acquisition axis, including invalid slots, for elapsed time.
 const span=(points.at(-1).i-points[0].i)/hz
 return {events,best:points.slice(bestStart,bestStart+bestLength),drift:xy/xx*hz*60,n,span}
}
// Mean-removed Hann window, one-sided peak amplitudes, no gap interpolation.
function spectrum(a,hz){
 requireThat(a.length>=16&&Number.isFinite(hz)&&hz>0,'至少需要 16 个连续有效点和正采样率')
 const n=2**Math.floor(Math.log2(Math.min(a.length,65536)))
 const x=new Float64Array(n),y=new Float64Array(n)
 const avg=moments(a.slice(0,n).map(p=>p.v)).mean
 let sum=0
 for(let i=0,j=0;i<n;i++){
  const w=.5-.5*Math.cos(2*Math.PI*i/(n-1));sum+=w;x[j]=(a[i].v-avg)*w
  let mask=n>>1;while(mask&&j&mask){j^=mask;mask>>=1}j^=mask
 }
 for(let len=2;len<=n;len*=2)for(let i=0;i<n;i+=len)for(let k=0;k<len/2;k++){
  const u=i+k,v=u+len/2,t=-2*Math.PI*k/len,c=Math.cos(t),s=Math.sin(t)
  const re=x[v]*c-y[v]*s,im=x[v]*s+y[v]*c
  x[v]=x[u]-re;y[v]=y[u]-im;x[u]+=re;y[u]+=im
 }
 const bins=[]
 for(let k=1;k<=n/2;k++)bins.push([k*hz/n,Math.hypot(x[k],y[k])*(k===n/2?1:2)/sum])
 const peaks=bins.filter((b,i)=>b[1]>1e-12&&b[1]>(bins[i-1]?.[1]||0)&&b[1]>=(bins[i+1]?.[1]||0)).sort((a,b)=>b[1]-a[1])
 return {bins,peaks,n}
}
// Balanced crossed random effects ANOVA, interaction retained, negative estimates clamped.
function grr(rows){
 const cells=new Map(),parts=new Set(),ops=new Set()
 for(const [part,op,v] of rows){
  requireThat(part&&op&&Number.isFinite(v),'工件、人员或数值缺失')
  parts.add(part);ops.add(op)
  const key=JSON.stringify([part,op])
  if(!cells.has(key))cells.set(key,[])
  cells.get(key).push(v)
 }
 const p=parts.size,o=ops.size,r=rows.length/(p*o)
 requireThat(p>=2&&o>=2&&r>=2&&p*o===cells.size&&[...cells.values()].every(a=>a.length===r),'每人需测全部工件，至少两人两件，每组合等次数且至少两次')
 const mu=moments(rows.map(a=>a[2])).mean,pm=new Map(),om=new Map()
 const means=[]
 for(const [key,a] of cells){
  const [i,j]=JSON.parse(key),m=moments(a).mean
  pm.set(i,(pm.get(i)||0)+m/o);om.set(j,(om.get(j)||0)+m/p);means.push([i,j,m,a])
 }
 const ss=(a,f)=>[...a].reduce((s,v)=>s+f(v)**2,0)
 const msP=ss(pm.values(),m=>m-mu)*o*r/(p-1),msO=ss(om.values(),m=>m-mu)*p*r/(o-1)
 const msI=ss(means,([i,j,m])=>m-pm.get(i)-om.get(j)+mu)*r/((p-1)*(o-1))
 const ev=means.reduce((s,[,,m,a])=>s+ss(a,v=>v-m),0)/(p*o*(r-1))
 const av=Math.max(0,(msO-msI)/(p*r)),interaction=Math.max(0,(msI-ev)/r),pv=Math.max(0,(msP-msI)/(o*r))
 const gauge=ev+av+interaction,total=gauge+pv
 return {p,o,r,ev,av,interaction,pv,gauge,total,percent:total?100*Math.sqrt(gauge/total):NaN}
}
function pairFolders(groups){
 const pairs=new Map()
 for(const g of groups){
  const m=g.file?.match(/^(.*?)(对射测量|单探头测量)\/(\d+)\//)
  if(!m)continue
  const key=JSON.stringify([m[1],m[3],g.s,g.c])
  if(!pairs.has(key))pairs.set(key,[[],[]])
  pairs.get(key)[m[2]==='对射测量'?0:1].push(g.t.m)
 }
 return [...pairs].map(([key,[a,b]])=>{
  const ok=a.length===1&&b.length===1&&Number.isFinite(a[0])&&Number.isFinite(b[0])
  return [...JSON.parse(key),a.length,b.length,ok?a[0]-b[0]:NaN,ok?'对应唯一':'缺失、无效或多批，请复核']
 })
}
// Region uses original grid positions, including snake reversal, and actual XY where available.
function region(g,width,snake){
 const xy=g.full.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))
 const axis=k=>new Map([...new Set(g.full.map(p=>p[k]))].sort((a,b)=>a-b).map((v,i)=>[v,i]))
 const X=xy&&axis('x'),Y=xy&&axis('y'),w=xy?X.size:Math.min(width,g.full.length),h=xy?Y.size:Math.ceil(g.full.length/w)
 const coords=p=>{
  if(xy)return [X.get(p.x),Y.get(p.y)]
  const i=p.i-1,y=Math.floor(i/w)
  return [snake&&y%2?w-1-i%w:i%w,y]
 }
 function pick(x1,y1,x2,y2){
  const pts=[]
  for(const p of g.a)if(p.use){
   const [i,j]=coords(p)
   if(i>=x1&&i<=x2&&j>=y1&&j<=y2)pts.push([xy?p.x:i,xy?p.y:j,p.v])
  }
  const t=moments(pts.map(p=>p[2]))
  requireThat(t.n,'区域中没有纳入点')
  const mx=moments(pts.map(p=>p[0])).mean,my=moments(pts.map(p=>p[1])).mean
  let xx=0,yy=0,xz=0,yz=0,c=0
  for(const [i,j,v] of pts){
   const x=i-mx,y=j-my
   xx+=x*x;yy+=y*y;c+=x*y;xz+=x*(v-t.mean);yz+=y*(v-t.mean)
  }
  const det=xx*yy-c*c
  if(det>1e-12*xx*yy){
   const a=(xz*yy-yz*c)/det,b=(yz*xx-xz*c)/det
   t.pv=moments(pts.map(([x,y,v])=>v-a*(x-mx)-b*(y-my))).range
  }
  return t
 }
 return {xy,w,h,coords,pick}
}
const api={baseline,region,moments,ranges,summarize,fit,calibrate,diagnose,spectrum,grr,pairFolders}
if(typeof module==='object')module.exports=api;else root.FieldCore=api
})(globalThis)
