const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('app.js','utf8'), exportJs=fs.readFileSync('export.js','utf8');
const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',selectedIndex:0,checked:true,innerHTML:'',textContent:'',style:{},getContext:()=>({})});return nodes.get(id)};
const c=vm.createContext({devicePixelRatio:1,document:{getElementById:node,querySelectorAll:()=>[],},console,TextEncoder,Blob,URL,Number,Math,Set,Map});
vm.runInContext(fs.readFileSync('measurement-input.js','utf8'),c);
vm.runInContext(app.replace(/examples\(\);new ResizeObserver\(draw\).observe\(cv\)\s*$/,''),c);
vm.runInContext(exportJs,c);
let result=vm.runInContext(`
const rawValues=['0.499','0.500','0.501','0.502','0.503','0.501','-2147.48365'];
const codeList=parseCodes(deviceCodes.mm);
const badValues=rawValues.map(v=>measurementNumber(v,codeList)*1000);
const sampleGroup=analyze({a:badValues.map((v,i)=>({v,i:i+1,original:rawValues[i]}))});
const unitChecks=[measurementNumber('-2147483.65',parseCodes(deviceCodes['μm'])),measurementNumber('-2147483647',parseCodes(deviceCodes.nm)),measurementNumber('-2147.48365',[]),measurementNumber('  ',[]),measurementNumber('0',[])];
const detail=point(sampleGroup,sampleGroup.a[6]);let thrown=false;try{parseCodes('12,abc')}catch(e){thrown=true}
({n:sampleGroup.t.n,mean:sampleGroup.t.m,sd:sampleGroup.t.sd,range:sampleGroup.t.r,invalid:sampleGroup.invalid,filtered:sampleGroup.filtered,unitChecks,detail,thrown})
`,c);
assert.equal(result.n,6);assert.ok(Math.abs(result.mean-501)<1e-8);assert.ok(Math.abs(result.sd-1.41421356237)<1e-8);assert.equal(result.range,4);assert.equal(result.invalid,1);assert.equal(result.filtered,0);assert.ok(Number.isNaN(result.unitChecks[0]));assert.ok(Number.isNaN(result.unitChecks[1]));assert.equal(result.unitChecks[2],-2147.48365);assert.ok(Number.isNaN(result.unitChecks[3]));assert.equal(result.unitChecks[4],0);assert.equal(result.detail[2],'无效');assert.equal(result.detail[7],'-2147.48365');assert.ok(result.thrown);
vm.runInContext(`files=[{name:'A.csv',h:0,a:[['厚度(mm)','X','Y']]},{name:'B.csv',h:0,a:[['Y','厚度(mm)','X']]},{name:'C.csv',h:0,a:[['厚度(mm)','厚度(mm)','X','Y']]}];`,c)
for(let i=0;i<3;i++){for(let key of ['v','v2','s','c','run','x','y','unit','formula','base','code','ch']){node(key+i).selectedIndex=0;node(key+i).value=''}};
node('v0').selectedIndex=0;node('x0').selectedIndex=2;node('y0').selectedIndex=3;node('unit0').value='mm';node('code0').value='-2147.48365';node('ch0').value='CH1';vm.runInContext('syncMapping(0)',c);
assert.equal(node('v1').selectedIndex,1);assert.equal(node('x1').selectedIndex,3);assert.equal(node('y1').selectedIndex,1);assert.equal(node('unit1').value,'mm');assert.equal(node('code1').value,'-2147.48365');assert.equal(node('ch1').value,'CH1');assert.ok(node('syncStatus').textContent.includes('C.csv'));
console.log('PASS raw device error codes (mm, μm, nm), valid zero, 6 point sample mean/SD/range, original values, duplicate-header safe mapping');
node('sample').value='玻璃';node('channel').value='通道 1'
node('plot').clientWidth=0
const run=code=>vm.runInContext(code,c)
run(`
  raw=[[10,20,30,40,50],[10,20,NaN]].map((values,n)=>({
    s:'玻璃',c:'通道 1',b:String(n),a:values.map((v,k)=>({i:k+1,v}))
  }))
  config.low='20';config.high='30';filters();applyInterval(2,4)
`)
assert.equal(run('all.length'),5)
assert.equal(run('groups[0].t.m'),30)
assert.equal(run('groups[1].invalid'),1)
assert.equal(run('groups[0].full.length'),5)
assert.equal(run('groups[0].a[0].i'),2)
assert.equal(run('all.filter(p=>p.over).length'),1)
assert.equal(run('point(groups[0],groups[0].a[2])[5]'),'超限')
assert.equal(run('metrics[3][1]'),'10.000')
node('show').selectedIndex=2;run('details()')
assert.ok(node('detail').innerHTML.includes('超限'))
run('applyInterval(5,5)')
assert.equal(run('groups[1].t.n'),0)
assert.equal(run('metrics[3][1]'),'—')
run('filters()')
assert.equal(run('interval'),null)
assert.equal(run('all.length'),8)
console.log('PASS inclusive intervals, unequal batches, threshold boundaries, invalid points, filters and reset')

// Reading lookup is local to the detail view. Two files share point and source numbers.
node('show').selectedIndex=0
run(`
 raw=[50003,49998].map((length,j)=>({
   s:'玻璃',c:'通道 1',b:'批次'+j,file:'<file>'+j,mapping:{physical:true},
   a:Array.from({length},(_,k)=>({i:k+1,row:k+5,original:'<raw>',v:k%500===0?NaN:25}))
 }))
 filters()
`)
const baseline=run('JSON.stringify(metrics)')
assert.equal(run('readingPages.starts.length'),1001)
function jump(page){
 node('pageNumber').value=page
 node('pageForm').onsubmit({preventDefault(){}})
}
jump(501)
assert.equal(run('visibleReadings[3].g.b'),'批次1')
assert.equal(run('visibleReadings[3].k'),0)
jump(1001)
assert.equal(run('visibleReadings.length'),1)
assert.equal(run('visibleReadings[0].k'),49997)
assert.equal(node('next').disabled,true)
node('show').selectedIndex=3
node('show').onchange()
run('const cachedPages=readingPages')
assert.equal(run('readingPages.n'),201)
jump(3)
assert.ok(run('readingPages===cachedPages'))
assert.equal(run('visibleReadings[0].k'),49500)
function lookup(key,no){
 node('readingKey').selectedIndex=key
 node('readingNumber').value=no
 node('readingSearch').onsubmit({preventDefault(){}})
}
lookup(1,5)
assert.equal(run('visibleReadings.length'),2)
node('detail').querySelector=()=>null
node('closeTrace').focus=()=>{}
node('readingTrace').scrollIntoView=()=>{}
run('traceReading(1)')
assert.ok(node('readingTrace').innerHTML.includes('&lt;file&gt;1'))
assert.ok(!node('readingTrace').innerHTML.includes('<raw>'))
assert.equal((node('readingTrace').innerHTML.match(/<tr>/g)||[]).length,4)
lookup(0,2)
assert.equal(run('visibleReadings.length'),0)
assert.ok(node('readingTrace').hidden)
node('show').selectedIndex=0
node('show').onchange()
assert.equal(run('visibleReadings.length'),2)
assert.equal(run('JSON.stringify(metrics)'),baseline)
lookup(0,-1)
assert.ok(node('readingError').textContent)
node('clearReading').onclick()
assert.equal(run('readingPages.n'),100001)
lookup(1,6)
run('applyInterval(3,5)')
assert.equal(run('readingQuery'),null)
assert.equal(run('readingPages.n'),6)
console.log('PASS 100001 readings, page cursors, source rows, duplicate point IDs, trace escaping, unchanged metrics')

// The second batch has the same sample numbers as the first. The worst
// reading is on the second detail page inside a non-zero analysis slice.
vm.runInContext(fs.readFileSync('retest-core.js','utf8'),c)
vm.runInContext(fs.readFileSync('retest.js','utf8'),c)
node('retestDialog').showModal=function(){this.open=true}
node('retestDialog').close=function(){this.open=false;this.onclose()}
node('remove').checked=false
run(`
 raw=[0,1].map(j=>({
   s:'玻璃',c:'通道 1',b:'<批次>'+j,file:'scan-'+j+'.csv',mapping:{physical:true},
   a:Array.from({length:300},(_,k)=>({i:k+1,row:k+2,id:'<b>001</b>',v:k===260?41:33}))
 }))
 filters();applyInterval(85,291)
`)
const stats=run('JSON.stringify([metrics,counts,interval])')
node('openRetest').onclick()
assert.equal(node('retestCount').textContent,'2 段 · 414 点')
assert.ok(!node('retestRows').innerHTML.includes('<批次>'))
assert.ok(!node('retestRows').innerHTML.includes('<b>001</b>'))
node('retestRows').onclick({target:{closest:()=>({dataset:{run:'1'}})}})
assert.equal(run('readingPages.n'),207)
assert.equal(run('pg'),1)
assert.match(node('readingTrace').innerHTML,/scan-1.csv/)
assert.match(node('readingTrace').innerHTML,/<mark>261<\/mark>/)
assert.ok(run('visibleReadings.every(r=>r.g===groups[1])'))
jump(3)
assert.equal(run('visibleReadings.length'),7)
assert.equal(run('visibleReadings.at(-1).k'),206)
assert.equal(run('groups[1].a[visibleReadings.at(-1).k].i'),291)
node('show').selectedIndex=2
node('show').onchange()
assert.equal(run('readingQuery'),null)
assert.equal(run('readingPages.n'),414)
assert.equal(run('JSON.stringify([metrics,counts,interval])'),stats)
run("config.high='50';config.low='';calc()")
node('openRetest').onclick()
assert.equal(node('retestCount').textContent,'2 段 · 2 点')
assert.match(node('retestRows').innerHTML,/离群 · 保留/)
node('retestFilter').selectedIndex=1
node('retestFilter').onchange()
assert.equal(node('retestSave').disabled,true)
run('applyInterval(2,30)')
assert.equal(node('retestDialog').open,false)
node('openRetest').onclick()
assert.equal(node('retestCount').textContent,'0 段 · 0 点')
console.log('PASS retest UI, batch isolation, deep link beyond 100 points, last partial page, escaped IDs and refreshed scope')
