'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const R=require('../review-core')
const points=(values,origin=1)=>values.map((v,k)=>({i:origin+k,row:origin+k+7,v}))
// A missing physical record is not the same as a retained empty slot.
const scan=xs=>xs.map((x,k)=>({i:k+1,x,y:1,v:49+x,row:k+2}))
const main=scan([1,2,3]),shorter=scan([1,3])
const xy=R.comparison(main,shorter,0)
assert.equal(xy.method,'XY 坐标')
assert.equal(xy.n,2)
assert.equal(xy.mean,0)
assert.deepEqual(Array.from(xy.values),[0,NaN,0])
assert.equal(xy.missing,1)
assert.equal(xy.partners[2].row,3)
assert.throws(()=>R.comparison(main,shorter,0,500),/同步/)
assert.throws(()=>R.comparison(main,scan([1,1,3]),0),/重复/)
assert.throws(()=>R.comparison(main,shorter,1),/偏移/)
const ids=keys=>keys.map((id,k)=>({id,i:k+1,v:Number(id),row:k+7}))
const lhs=ids(['001','002','003']),rhs=ids(['003','001','2'])
const matched=R.comparison(lhs,rhs,0)
assert.equal(matched.method,'测点编号')
assert.equal(matched.missing,1)
assert.equal(matched.extra,1)
assert.equal(matched.mean,0)
assert.deepEqual(matched.partners.map(q=>q?.i),[2,undefined,1])
assert.throws(()=>R.comparison(lhs,ids(['001','001','002']),0),/重复/)
assert.throws(()=>R.comparison(lhs,shorter,0),/标识不一致/)
assert.throws(()=>R.comparison(main.map(p=>({...p,id:p.i})),shorter.map(p=>({...p,id:p.i})),0),/坐标不一致/)
const csvById=Array.from(R.pairCsv({a:lhs,b:rhs,d:matched,left:{},right:{}}))[0].text
assert.match(csvById,/1,7,1,2,8,1,0,"有效","001","001"/)
assert.match(csvById,/无匹配测点编号/)
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y)

// In the old fixed stride of 2, every sampled value of this signal was zero.
const a=points(Array.from({length:8000},(_,i)=>i%2?Math.sin(i*i/17):0))
const b=points([20,30,40,...a.map(p=>p.v*3+8)])
b[120].v=NaN
const aligned=R.align(a,b,20)
assert.equal(aligned.lag,3)
assert.equal(aligned.n,7999)
assert.ok(aligned.step>1)
const check=R.comparison(a,b,aligned.lag)
near(check.r,aligned.r)
near(check.r,1)
assert.equal(check.invalid,1)
assert.equal(check.extra,3)
assert.ok(Number.isNaN(check.values[117]))
assert.equal(R.align(b,a,20).lag,-3)
const seq=points(Array.from({length:90},(_,i)=>i%3))
assert.match(R.align(seq,seq,12).warnings.join(','),/相近解/)
assert.ok(R.align(a,b,3).uncertain)
assert.throws(()=>R.comparison(points([1,2],5),points([1,2]),0),/起始序号/)
assert.throws(()=>R.comparison([a[0],a[2]],a,0),/不连续/)

const left={s:'A',c:'CH1',b:'L',file:'=SUM(A1)',mapping:{physical:true}}
const right={s:'A',c:'CH2',b:'R',file:'R.csv',mapping:{physical:false}}
const input=points([4,NaN,8,9,11],12),ref=points([1,2,3,4],12)
input[1].reason='设备码'
const data=R.comparison(input,ref,0,100)
assert.deepEqual(Array.from(data.values),[95,NaN,89,87,NaN])
assert.equal(data.missing,1)
assert.equal(data.invalid,1)
assert.equal(data.minAt,3)
assert.equal(data.maxAt,0)
assert.equal(R.envelope(data.values,0,5,2).low,87)
const context={a:input,b:ref,d:data,left,right,scope:'12–16',demo:true,note:'确认同步'}
const csv=Array.from(R.pairCsv(context),part=>part.text).join('')
assert.ok(csv.includes('模拟示例')&&csv.includes('物理行')&&csv.includes('旧工程非空行'))
assert.ok(csv.includes("'=SUM(A1)"))
assert.match(csv,/12,19,4,12,19,1,95,"有效"/)
assert.match(csv,/13,20,,13,20,2,,"主路设备码"/)
assert.match(csv,/16,23,11,,,,,"对照无对应序号"/)
const reverse=R.comparison(input,ref,-1)
assert.deepEqual(Array.from(reverse.values),[NaN,NaN,6,6,7])
const rows=Array.from(R.pairCsv({...context,a,b,d:check}))
assert.equal(rows.length,2)
assert.equal(rows.at(-1).done,a.length)

// Exercise actual control handlers, including worst point navigation and cancellation.
async function ui(){
 const nodes=new Map()
 let destroyed=0,downloaded=null
 const ctx=new Proxy({},{get:()=>()=>{}})
 function $(id){
  if(!nodes.has(id))nodes.set(id,{
   value:'',style:{},setAttribute(k,v){this[k]=v},reportValidity(){return true},
   clientWidth:335,clientHeight:225,getContext:()=>ctx,getBoundingClientRect:()=>({left:0}),
   setPointerCapture(){},click(){return this.onclick()}
  })
  return nodes.get(id)
 }
 const win=vm.createContext({$,window:{},ReviewCore:R,Blob,setTimeout,
  requestAnimationFrame:fn=>fn(),ResizeObserver:class{observe(){}disconnect(){destroyed++}}})
 vm.runInContext(fs.readFileSync('review-plot.js','utf8'),win)
 const plot=o=>win.ReviewPlot(o,{},blob=>{downloaded=blob})
 const dispose=plot(context)
 assert.equal($('rvDerived')['aria-pressed'],'true')
 $('rvMinAt').click()
 assert.match($('rvCursor').textContent,/主 #15.*对射厚度 87 μm/)
 $('rvRaw').click()
 $('rvIn').click()
 $('rvReset').click()
 $('rvPlot').onkeydown({key:'ArrowRight',preventDefault(){}})
 assert.match($('rvCursor').textContent,/主 #16.*无对应序号/)
 $('rvIndex').value='12';$('rvLocate').click()
 assert.match($('rvCursor').textContent,/对射厚度 95 μm/)
 await $('rvPairCsv').click()
 assert.equal(await downloaded.text(),csv.slice(1))
 dispose()
 downloaded=null
 const stop=plot({...context,a,b,d:check})
 const exporting=$('rvPairCsv').click()
 stop()
 await exporting
 assert.equal(destroyed,2)
 assert.equal(downloaded,null)
 console.log('PASS stratified alignment, full-resolution checks, gap-aware paired signals, CSV and cursor')
}
ui().catch(e=>{console.error(e);process.exitCode=1})
