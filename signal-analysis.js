/* Professional diagnostics. Input order and missing positions are preserved. */
(function(root){
'use strict'
function summary(a){
 let n=0,m=0,q=0,min=Infinity,max=-Infinity
 for(const v of a)if(Number.isFinite(v)){const delta=v-m;m+=delta/++n;q+=delta*(v-m);min=Math.min(min,v);max=Math.max(max,v)}
 return {n,mean:n?m:NaN,sd:n>1?Math.sqrt(Math.max(0,q/(n-1))):NaN,min,max}
}
function filter(a,type,windowSize,rate,cut){
 if(type===0)return a
 if(type<=2&&(!Number.isInteger(windowSize)||windowSize<1||windowSize>101||windowSize%2!==1))throw Error('窗口请填写 1 至 101 的奇数')
 if(type>=3&&!(Number.isFinite(rate)&&rate>0&&cut>0&&cut<rate/2))throw Error('截止频率必须大于 0 且小于采样频率的一半')
 const out=new Float64Array(a.length).fill(NaN),alpha=1/(1+2*Math.PI*cut/rate)
 let start=0
 while(start<a.length){
  if(!Number.isFinite(a[start])){start++;continue}
  let end=start+1
  while(end<a.length&&Number.isFinite(a[end]))end++
  if(type>=3){
   out[start]=type===3?a[start]:0
   for(let j=start+1;j<end;j++)out[j]=type===3?alpha*out[j-1]+(1-alpha)*a[j]:alpha*(out[j-1]+a[j]-a[j-1])
  }else{
   const radius=(windowSize-1)/2
   let sum=0,left=start,right=start,size=0
   // Maintain one sorted window per run. No new arrays or sorting per output point.
   const sorted=type===2?new Float64Array(windowSize):null
   function lower(v){
    let l=0,h=size
    while(l<h){const mid=(l+h)>>>1;if(sorted[mid]<v)l=mid+1;else h=mid}
    return l
   }
   for(let j=start;j<end;j++){
    while(left<j-radius){
     const v=a[left++]
     if(sorted){const i=lower(v);sorted.copyWithin(i,i+1,size);size--}else sum-=v
    }
    while(right<=j+radius&&right<end){
     const v=a[right++]
     if(sorted){const i=lower(v);sorted.copyWithin(i+1,i,size);sorted[i]=v;size++}else sum+=v
    }
    if(type===1)out[j]=sum/(right-left)
    else{
     const k=size>>1
     out[j]=size%2?sorted[k]:(sorted[k-1]+sorted[k])/2
    }
   }
  }
  start=end
 }
 return out
}
function pairs(a,b){
 let n=0,x=0,y=0,xx=0,yy=0,xy=0
 const delta=new Float64Array(Math.min(a.length,b.length)).fill(NaN)
 for(let i=0;i<delta.length;i++){
  if(!Number.isFinite(a[i])||!Number.isFinite(b[i]))continue
  delta[i]=a[i]-b[i]
  let dx=a[i]-x,dy=b[i]-y
  x+=dx/++n;y+=dy/n;xx+=dx*(a[i]-x);yy+=dy*(b[i]-y);xy+=dx*(b[i]-y)
 }
 return {delta,r:n>1&&xx>0&&yy>0?Math.min(1,Math.max(-1,xy/Math.sqrt(xx*yy))):NaN,...summary(delta)}
}
function histogram(a,count){
 const s=summary(a)
 if(!s.n)return {...s,bins:[]}
 const bins=Array(s.min===s.max?1:count).fill(0)
 for(const v of a)if(Number.isFinite(v))bins[s.max===s.min?0:Math.min(count-1,Math.floor((v-s.min)/(s.max-s.min)*count))]++
 return {...s,bins}
}
function capability(a,low,high,confirmed){
 if(low===''||high===''||!Number.isFinite(+low)||!Number.isFinite(+high)||+low>=+high)return {warning:'请在分析参数中设置不同的厚度上下限'}
 if(!confirmed)return {warning:'确认过程条件后才估算 Cp 和 Cpk'}
 const s=summary(a)
 if(s.n<2)return {warning:'有效点不足'}
 let mr=0,n=0
 for(let i=1;i<a.length;i++)if(Number.isFinite(a[i])&&Number.isFinite(a[i-1])){mr+=Math.abs(a[i]-a[i-1]);n++}
 const sigma=mr/n/1.128
 if(!Number.isFinite(sigma)||sigma<=0)return {warning:'缺少相邻有效点或移动极差为零，无法估算'}
 return {sigma,cp:(high-low)/(6*sigma),cpk:Math.min(high-s.mean,s.mean-low)/(3*sigma),n}
}
const api={summary,filter,pairs,histogram,capability}
if(typeof module==='object'&&module.exports)module.exports=api
else root.SignalAnalysis=api
})(globalThis)
