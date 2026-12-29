(function(root){
'use strict'
const api={}
// Monotone queues give the longest continuous window satisfying a peak-to-peak bound.
api.stable=function(a,span,min){
 if(!Number.isFinite(span)||span<0||!Number.isInteger(min)||min<2)throw Error('请填写非负极差和至少 2 点的整数长度')
 const low=new Int32Array(a.length),high=new Int32Array(a.length)
 let l=0,h=0,u=0,v=0,start=0,best=null,len=min-1
 for(let i=0;i<a.length;i++){
  if(!Number.isFinite(a[i].v)){l=h=u=v=0;start=i+1;continue}
  while(u>l&&a[low[u-1]].v>=a[i].v)u--
  while(v>h&&a[high[v-1]].v<=a[i].v)v--
  low[u++]=i;high[v++]=i
  while(a[high[h]].v-a[low[l]].v>span){
   if(low[l]===start)l++
   if(high[h]===start)h++
   start++
  }
  if(i-start+1>len){len=i-start+1;best=[a[start].i,a[i].i]}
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
   const p=a[i].v,q=b[i+lag]?.v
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

if(typeof module==='object')module.exports=api;else root.ReviewCore=api
})(globalThis)
