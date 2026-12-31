'use strict'
const assert=require('node:assert/strict')
const R=require('../review-core'), S=require('../signal-analysis'), F=require('../field-core')
const C=require('../modules/repeatability/repeatability-core')
const P=require('../modules/repeatability/same-point-core')
const run=v=>C.analyze(C.setupRecord('a.csv','测点编号,厚度(μm)\n001,'+v+'\n002,501'),{device:true,mad:false,extra:[]})
for(const v of [500.0999,500.1,500.1001]){
 const range=P.compare([run(500),run(v)],'id').matched[0].range
 assert.equal(range>0.1,v>500.1)
 const a=Array.from({length:30},(_,i)=>({i:i+1,v:i%2?v:500}))
 assert.deepEqual(R.stable(a,.1,30),v>500.1?null:[1,30])
 assert.equal(F.diagnose(a,10,.1).events.length,v>500.1?29:0)
}
const points=ids=>ids.map((id,i)=>({id,i:i+1,v:500,x:id,y:2}))
const main=points([1,2,3,4,5]).slice(1,4),ref=points([2,3,4,5])
ref[0].v=499
for(const mode of ['id','auto','xy']){
 const axis=R.referenceAxis(main,ref,mode)
 const d=R.comparison(main,axis.points,0,undefined,axis.mode)
 assert.equal(d.n,3);assert.ok(Math.abs(d.mean-1/3)<1e-12)
 assert.throws(()=>R.comparison(main,axis.points,0,1000,axis.mode),/同步/)
 assert.throws(()=>R.match(main,[...ref,ref[0]],mode),/重复/)
}
assert.deepEqual(R.referenceAxis(main,ref,'sequence').points,ref.slice(1,4))
for(const win of [1,3,7,101]){
 const a=Float64Array.from({length:400},(_,i)=>i===122||i===124?NaN:(i*17%23)-7)
 const b=S.filter(a,2,win)
 for(let i=0;i<a.length;i++){
  if(!Number.isFinite(a[i])){assert.ok(Number.isNaN(b[i]));continue}
  let l=i,h=i
  while(i-l<win>>1&&Number.isFinite(a[l-1]))l--
  while(h-i<win>>1&&Number.isFinite(a[h+1]))h++
  const t=a.slice(l,h+1).sort(),k=t.length>>1
  assert.equal(b[i],t.length%2?t[k]:(t[k-1]+t[k])/2)
 }
}
console.log('PASS decimal thresholds, full reference ID/XY matching, synchronous checks and sliding median')
