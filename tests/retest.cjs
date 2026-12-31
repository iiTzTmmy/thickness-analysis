'use strict'
const assert=require('node:assert/strict')
const R=require('../retest-core'),I=require('../measurement-input')
const limits={low:'49.9',high:'50.1'}
function point(i,v,extra={}){
  const valid=Number.isFinite(v),use=valid&&extra.use!==false
  return {v,i,row:i+2,id:String(i).padStart(3,'0'),use,bad:!use,over:use&&(v>50.1||v<49.9),...extra}
}
const g={s:'=Glass',c:'A,"B"',b:'\t+batch',file:'@path/样品.csv',mapping:{physical:true},a:[
  point(5,50.1),point(6,50.1001),point(7,50.3,{bad:true,x:0,y:-2,row:10}),
  point(8,49.8),point(9,49.6),point(10,49.7,{use:false}),point(11,52,{use:false}),
  point(12,NaN,{reason:'甲设备码'}),point(13,NaN,{reason:'甲设备码'}),
  point(14,NaN,{reason:'乙设备码'}),point(15,NaN,{reason:'乙缺失'}),
  point(16,49.9),point(17,50,{bad:true}),point(18,50,{use:false}),point(19,51),point(21,51)
]}
const other={...g,b:'B',mapping:{},a:[point(22,52)]}
const before=structuredClone([g,other])
const data=R.index([g,other],limits),runs=R.page(data,0,0)
assert.deepEqual([g,other],before)
assert.deepEqual(data.bins.map(b=>[b.n,b.points]),[[12,15],[5,7],[2,2],[3,4],[2,2]])
assert.deepEqual(runs.map(r=>r.focus.i),[7,9,10,11,12,14,15,17,18,19,21,22])
assert.deepEqual(R.page(data,3,0).map(r=>R.describe(data,r).reason),['甲设备码','乙设备码','乙缺失'])
assert.equal(R.describe(data,runs[0]).excess,.2)
assert.equal(R.describe(data,runs[1]).excess,.3)
assert.equal(R.describe(data,runs[2]).excess,.2)
assert.equal(R.describe(data,runs[4]).excess,'')
assert.deepEqual(R.page(data,0,1),[])
assert.equal(R.index([],limits).bins[0].n,0)
const clipped=R.index([{a:g.a.slice(1,2)}],{low:'',high:'50.1'})
assert.equal(R.describe(clipped,R.page(clipped,0,0)[0]).excess,.0001)
const unbounded=R.index([{a:[point(1,52,{over:false}),point(2,51,{use:false})]}],{high:'',low:''})
assert.deepEqual(unbounded.bins.map(b=>b.points),[1,0,0,0,1])
console.log('PASS disjoint retest categories, unrounded limits, reason changes, gaps, batches and original indices')

async function run(){
  const meta={scope:'采样点 5–22',demo:false}
  const blob=await R.csv(data,1,meta,()=>true)
  assert.deepEqual([...new Uint8Array(await blob.slice(0,3).arrayBuffer())],[239,187,191])
  const rows=I.parseCsv(await blob.text()).map(row=>row.cells)
  assert.equal(rows.length,6)
  assert.ok(rows.every(r=>r.length===24))
  assert.deepEqual(rows[1],['导入数据',"'=Glass",'A,"B"',"'\t+batch",meta.scope,'纳入 · 高于上限','6','7','2','7','50.3','0.2','49.9','50.1','007','0','-2',"'@path/样品.csv",'物理行','8','10','10','006','007'])
  assert.equal(rows.at(-1)[18],'旧工程非空行')
  const invalid=I.parseCsv(await (await R.csv(data,3,meta,()=>true)).text())
  assert.equal(invalid[1].cells[10],'')
  assert.equal(invalid[1].cells[11],'')
  assert.doesNotMatch(await blob.text(),/NaN|undefined|Infinity/)
  const long=process.env.LARGE_CSV==='1'?1000000:5000
  const group={b:'B',a:Array.from({length:long},(_,i)=>({i:i+1,v:i%2?52:48,use:true,over:true}))}
  const many=R.index([group],limits)
  assert.equal(many.bins[0].n,long)
  assert.equal(many.bins[1].pages.length,long/20)
  assert.equal(R.page(many,1,long/20-1).at(-1).focus.i,long)
  let visited=0
  assert.equal(await R.csv(many,0,meta,n=>{visited=n;return false}),null)
  assert.ok(visited>0&&visited<long)
  group.a.length=5000
  const full=await R.csv(R.index([group],limits),0,{...meta,demo:true},()=>true)
  assert.equal(I.parseCsv(await full.text()).length,5001)
  assert.match(await full.text(),/模拟示例/)
  console.log('PASS '+long+' retest segments, last page, CSV all pages, BOM, quoted text, source IDs and cancellation')
}
run().catch(err=>{console.error(err);process.exitCode=1})
