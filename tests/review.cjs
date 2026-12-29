const R=require('../review-core'),assert=require('node:assert/strict')
const points=a=>a.map((v,i)=>({i:i+1,v}))
assert.deepEqual(R.stable(points([9,1,1,NaN,2,3,2,9]),1,3),[5,7])
assert.equal(R.stable(points([1,NaN,1]),0,2),null)
const a=points(Array.from({length:160},(_,i)=>Math.sin(i*i)))
const b=points([0,0,0,...a.map(p=>2*p.v+4)])
assert.equal(R.align(a,b,10).lag,3)
assert.equal(R.align(b,a,10).lag,-3)
assert.throws(()=>R.align(a,points(a.map(()=>1)),10))
assert.ok(R.align(points(a.map(p=>p.i%2)),points(a.map(p=>p.i%2)),10).uncertain)
const x=points([1,2,NaN,4]),y=points([9,8,5,6])
assert.deepEqual(R.paired(x,y,0,50),{n:3,mean:40,sd:0,r:-1})
assert.throws(()=>R.paired(x,y,1,50))
assert.equal(R.paired(a,b,3).n,160)
const glass=R.glass(points([11,12,10,9]).map((p,i)=>({...p,x:i%2,y:i>>1})))
assert.equal(glass.s.ttv,3)
assert.equal(glass.zones[8].mean,9)
assert.equal(glass.zones[4].n,0)
assert.equal(R.glass(x).zones,null)
assert.ok(R.reference(points([49,51,NaN]),50,0).inside)
assert.ok(!R.reference(points([49,50]),50,.4).inside)
assert.throws(()=>R.reference(points([NaN]),50,0))
const raw=[{s:'<A>',c:'X',b:'1',file:'private.csv',a:x},{s:'B',c:'Y',b:'2',a:y}]
const reports=R.batch(raw,{internal:false,meta:{operatorName:'HIDDEN'},demo:true})
assert.equal(Object.keys(reports).length,2)
const report=reports['sample-0001.html']
assert.ok(report.includes('&lt;A&gt;')&&report.includes('模拟示例')&&report.includes('3 / 4'))
assert.ok(!report.includes('private.csv')&&!report.includes('HIDDEN'))
assert.ok(R.batch(raw,{internal:true,meta:{}})['sample-0001.html'].includes('private.csv'))
const vm=require('node:vm'),fs=require('node:fs')
let output
const ctx=vm.createContext({Float64Array,importScripts(){},self:{postMessage(v){output=v}}})
for(const file of ['review-core.js','review-worker.js'])vm.runInContext(fs.readFileSync(file,'utf8'),ctx)
ctx.self.onmessage({data:{task:'stable',origin:51,arrays:[Float64Array.of(NaN,9,9,9)],args:[0,2]}})
assert.equal(String(output.value),'52,54')
ctx.self.onmessage({data:{task:'align',arrays:[a,b].map(s=>Float64Array.from(s,p=>p.v)),args:[9]}})
assert.equal(output.value.lag,3)
const million=Array(1000000).fill({v:10})
million[550001]={v:100}
million[30000]={v:NaN}
const env=R.envelope(million,0,million.length,878)
assert.equal(env.bins.length,878)
assert.equal(env.high,100)
assert.ok(env.bins.some(b=>b.gap))
assert.deepEqual(R.stable(Float64Array.from(million,p=>p.v),0,5),[30002,550001])
console.log('PASS review calculations, worker indexing, reports and million-point envelope')

// Exercise the panel lifecycle with the same script loaded by the thickness module.
async function lifecycle(){
 const elements=new Map()
 function node(){
  return {value:'',children:[],append(el){this.children.push(el)},before(){},setAttribute(){},
   replaceChildren(){this.innerHTML='';this.children=[]},addEventListener(){},click(){return this.onclick()}}
 }
 function $(id){if(!elements.has(id))elements.set(id,node());return elements.get(id)}
 const sample={s:'S',b:'1',c:'A',a:points([12,3,3,3,12])}
 const scope=vm.createContext({$,document:{createElement:node},esc:String,table:JSON.stringify,
  ReviewCore:R,FieldCore:require('../field-core'),scopeLabel:()=>'',demo:false,interval:null,
  raw:[sample,{...sample,b:'2',a:points([10,4,4,4,10])}],groups:[{...sample,full:sample.a}]})
 $('sample').value='S'
 vm.runInContext(fs.readFileSync('review.js','utf8'),scope)
 assert.equal($('rvTools').children.length,4)
 $('rvSpan').value='0';$('rvMin').value='3';$('rvHz').value='1000'
 await $('rvStable').click()
 assert.match($('rvStatus').textContent,/2–4/)
 assert.match($('rvStatus').textContent,/0\.002 s/)
 $('rvSync').checked=true
 $('rvB').onchange()
 assert.equal($('rvStatus').textContent,'')
 assert.equal($('rvSync').checked,false)
 await $('rvOpposed').click()
 assert.match($('rvStatus').textContent,/同步/)
 // The preview must keep ambiguity and calibration warnings visible.
 const seq=points(Array.from({length:72},(_,i)=>i%3))
 scope.raw[0].a=scope.groups[0].a=scope.groups[0].full=seq
 scope.raw[1].a=seq.slice()
 scope.total=String
 scope.ReviewPlot=()=>()=>{}
 $('rvMax').value='10'
 await $('rvAlign').click()
 assert.match($('rvStatus').textContent,/相近解/)
 $('rvPreview').click()
 assert.match($('rvStatus').textContent,/相近解/)
 $('rvBase').value='50'
 $('rvSync').checked=true
 await $('rvOpposed').click()
 assert.match($('rvStatus').textContent,/人工确认/)
 let terminated=false,late
 scope.Worker=class{postMessage(){late=this.onmessage}terminate(){terminated=true}}
 sample.a=million
 scope.groups[0].a=million
 const pending=$('rvStable').click()
 $('rvCancel').click()
 await pending
 assert.ok(terminated)
 assert.equal($('rvStatus').textContent,'已取消')
 scope.Review.refresh()
 assert.equal($('rvStatus').textContent,'')
 $('rvResult').innerHTML='新复核结果'
 late({data:{value:[1,50]}})
 assert.equal($('rvResult').innerHTML,'新复核结果')
 console.log('PASS panel selection, synchronization guard and worker cancellation')
}
lifecycle().catch(error=>{console.error(error);process.exitCode=1})
