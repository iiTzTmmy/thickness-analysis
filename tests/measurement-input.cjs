'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const I=require('../measurement-input.js');
const R=require('../modules/repeatability/repeatability-core.js');
const file=(...parts)=>Object.assign(new Blob(parts),{name:'scan.csv'});
const csv='测点编号,厚度(mm)\r\n001,0.500\r\n002,2147.483647\r\n003,0.502';
const data=file(csv);

async function streamTests(){
  const scan=await I.read(data);
  assert.deepEqual(scan.rows,R.parseCsv(csv));
  for(const u of Object.keys(I.CODES)){
    const values=['0','1',...I.CODES[u]].join('\n');
    const r=R.setupRecord('device','厚度('+u+')\n'+values);
    assert.equal(R.analyze(r,{device:true}).stats.n,2);
    assert.equal(R.analyze(r,{device:false}).stats.n,I.CODES[u].length+2);
  }
  assert.equal(R.selectedUnit(R.setupRecord('no-unit','厚度\n500')),'μm');
  for(const name of ['厚度(µm)','测量值 [um]','距离（μm）','厚度微米'])assert.equal(I.unitFromHeader(name),'μm');
  const start='id;厚度(μm)\r\n"';
  const filler='x'.repeat(I.CHUNK-Buffer.byteLength(start)-1);
  let bytes=[];
  const q=await I.read(file(start,filler,'""A\r\nB";501\r\n\r\n002;502'),{progress:n=>bytes.push(n)});
  assert.equal(bytes.length,2);assert.equal(bytes[0],I.CHUNK);
  assert.equal(q.delimiter,';');assert.equal(q.rows[1].cells[0],filler+'"A\r\nB');
  assert.equal(q.rows[2].line,5);
  const utf16=await I.read(file(Buffer.from('\ufeff点号\t厚度\n1\t500','utf16le')));
  assert.equal(utf16.rows[0].cells[1],'厚度');
  const gb=await I.read(file(Buffer.from([0xba,0xf1,0xb6,0xc8]),'\n500'));
  assert.equal(gb.rows[0].cells[0],'厚度');
  assert.throws(()=>I.preflight([{size:121*1024*1024}]),/120 MiB/);
  await assert.rejects(I.read({size:I.MAX_FILE+1}),/40 MiB/);
  await assert.rejects(I.read(data,{maxRows:3}),/记录过多/);
  await assert.rejects(I.read(data,{maxCells:7}),/单元格预算/);
  await assert.rejects(I.read(file('a,b\n"ab,c')),/引号/);
  const ctrl=new AbortController();
  await assert.rejects(I.read(file('A,B\n','1,2\n'.repeat(70000)),{signal:ctrl.signal,progress:()=>ctrl.abort()}),/取消/);
  const quality={name:'A',column:'厚度(mm)',unit:'mm',total:100,valid:95};
  assert.deepEqual(I.warnings(quality),[]);
  assert.match(I.summary(I.warnings({...quality,valid:94})),/低于 95%/);
  assert.match(I.summary(I.warnings({...quality,column:'厚度'})),/缺单位/);
  assert.match(I.summary(I.warnings({...quality,unit:'μm'})),/单位不符/);
}

// Run actual module callbacks with local File/Blob input and minimal control doubles.
function page(module){
  const nodes=new Map();
  function el(id){
    if(!nodes.has(id))nodes.set(id,{
      value:'',checked:false,innerHTML:'',textContent:'',selectedIndex:0,options:[],
      validity:{},style:{},clientWidth:0,clientHeight:0,getContext:()=>({}),close(){},
      addEventListener(){},replaceChildren(){},querySelectorAll:()=>[],querySelector(k){return el(id+' '+k)}
    });
    return nodes.get(id);
  }
  const c=vm.createContext({document:{getElementById:el,querySelectorAll:()=>[]},
    devicePixelRatio:1,ResizeObserver:class{observe(){}},confirm:()=>true,addEventListener(){},console,
    setTimeout,clearTimeout,AbortController,TextDecoder,Blob,MeasurementImport:{bind:x=>c.load=x.onFiles}});
  c.window=c;
  const run=src=>vm.runInContext(src,c);
  const load=f=>run(fs.readFileSync(f,'utf8'));
  load('measurement-input.js');load('project-file.js');
  run('MeasurementProject.bind=x=>globalThis.project=x');
  if(module==='repeatability'){
    el('device').checked=true;
    for(const [k,v] of Object.entries({madK:'8',importMode:'append',pointMode:'id',pointSort:'range'}))el(k).value=v;
    for(const f of ['repeatability-core','same-point-core','repeatability'])load('modules/repeatability/'+f+'.js');
  }else{
    load('thickness-conclusion.js');
    run(fs.readFileSync('app.js','utf8').split('examples();new ResizeObserver')[0]);
  }
  return {el,c,run};
}
async function fieldChecks(){
  for(const [name,unit] of [['Thickness-SUM(mm)','mm'],['Maximum [nm]','nm'],['Vacuum',''],['CH1 SUM',''],['CH1-Sum（微米）','μm'],['高度(μm) [mm]','']]){
    assert.equal(I.unitFromHeader(name),unit,name)
  }
  const auto=R.setupRecord('file','Thickness-SUM(mm)\n0.050\n0.050')
  assert.equal(R.analyze(auto,{device:true}).stats.mean,50)
  const noHeader=R.setupRecord('file','49\n50\n51')
  assert.equal(noHeader.header,-1)
  assert.equal(R.analyze(noHeader,{device:true}).stats.mean,50)
  assert.equal(R.setupRecord('file','1,49\n2,50').col,-1)
  const t=page('thickness'),{el,run,c}=t
  for(const [k,v] of Object.entries({sample:'A',sn:'A',channel:'CH1',batch:'全部批次',method:'对射测厚',
    head0:'0',unit0:'μm',ch0:'CH1',b0:'B',formula0:'直接读取',code0:I.CODES['μm'].join(',')}))el(k).value=v
  await c.read([file('49\n50\n51')])
  assert.match(el('mapping').innerHTML,/id="head0" value="0"/)
  c.loadFiles()
  assert.equal(run('groups[0].t.m'),50)
  assert.equal(run('raw[0].a[0].row'),1)
  el('head0').value='1'
  el('v0').selectedIndex=1
  for(const [column,key] of [['样品','s0'],['通道','c0'],['批次','run0']]){
    el(key).selectedIndex=1
    await c.read([file(column+',厚度(μm)\nA,50\n,80\nB,52')])
    c.loadFiles()
    assert.ok(el('err').textContent.includes('第 3 行缺'+column),el('err').textContent)
    assert.equal(run('raw.length'),1)
    assert.equal(run('raw[0].a.length'),3)
    el(key).selectedIndex=0
  }
  el('pid0').selectedIndex=1
  el('err').textContent=''
  el('b0').value='C'
  el('unit0').value='mm'
  el('code0').value=I.CODES.mm.join(',')
  await c.read([file('点号,Thickness-SUM(mm)\n001,0.050\n003,0.052')])
  assert.match(el('map0').innerHTML,/id="unit0"><option>μm<\/option><option selected>mm/)
  c.loadFiles()
  assert.equal(el('err').textContent,'')
  assert.equal(run('groups[1].t.m'),51)
  assert.equal(run('validateThicknessProject(thicknessProjectSnapshot()).raw[1].a[0].id'),'001')
  run("config.low='50';config.high='51'")
  for(const [first,second,unit,other,base,expected,over] of [
    ['4.95','5','mm','mm',10,50,false],['4.949','5','mm','mm',10,51,false],
    ['4.9500001','5000','mm','μm',10,49.9999,true],['4.9489999','5','mm','mm',10,51.0001,true],
    ['4.95e0','5e6','mm','nm',10,50,false],['4950','5000','μm','μm',10000,50,false]
  ]){
    const v=c.readPair(first,second,1,base,unit,other,[],[]).v
    assert.equal(v,expected)
    assert.equal(run('outside('+v+')'),over)
  }
  assert.equal(c.readPair('1.025','0.975',2,0,'mm','mm',[],[]).v,50)
  assert.equal(c.readPair('0.013','22',3,0.015,'mm','μm',[],[]).v,50)
  console.log('PASS annotated units, numeric first row, missing group identifiers, IDs, inclusive decimal limits and real violations')
}
async function reliability(){
  const S=require('../signal-analysis.js')
  const P=require('../modules/repeatability/same-point-core.js')
  for(const [name,u] of [['厚度_mm_1','mm'],['高度_nm_01','nm'],['厚度_μm_2','μm']])assert.equal(I.unitFromHeader(name),u)
  const records=['点号,厚度(μm)\n1,500\n2,501\n3,502','点号,厚度(μm)\n1,500\n,\n3,502']
    .map((s,i)=>R.analyze(R.setupRecord('A'+i,s),{device:true}))
  for(const mode of ['id','sequence']){
    const r=P.compare(records,mode)
    assert.deepEqual(r.matched.map(t=>[t.key,t.range]),[['1',0],['3',0]])
  }
  const t=page('thickness')
  for(const [k,v] of Object.entries({sample:'S',sn:'S',channel:'CH1',batch:'全部批次',method:'对射测厚',
    head0:'1',unit0:'mm',unitB0:'μm',ch0:'CH1',b0:'B',formula0:'甲乙差值的绝对值',code0:I.CODES.mm.join(','),codeB0:I.CODES['μm'].join(',')}))t.el(k).value=v
  t.el('formula0').selectedIndex=2;t.el('v20').selectedIndex=2
  await t.c.read([file('距离甲_mm_1,距离乙(μm),说明\n1,500,"备注\n换行"\n\n1,501,a\n1,-2147483.648,b')])
  t.c.loadFiles()
  assert.equal(t.el("err").textContent,"")
  assert.equal(t.run('groups[0].a[0].v'),500)
  assert.equal(t.run('groups[0].a[2].v'),499)
  assert.equal(t.run('groups[0].a[2].row'),5)
  assert.equal(t.run('groups[0].invalid'),2)
  assert.equal(t.run('groups[0].a[3].reason'),'乙设备码')
  assert.equal(t.run("readPair('1000','0.5',1,2000,'μm','mm',[],[]).v"),500)
  assert.equal(t.run("readPair('1','500000',3,1,'mm','nm',[],[]).v"),2500)
  assert.equal(t.run('validateThicknessProject(thicknessProjectSnapshot()).raw[0].a[2].v'),499)
  assert.throws(()=>t.run("(()=>{const p=thicknessProjectSnapshot();delete p.groups[0].mapping.unitB;return validateThicknessProject(p)})()"),/旧工程/)
  const a=Float64Array.from([1,100,3,NaN,5,7])
  assert.equal(S.filter(a,2,3)[1],3)
  assert.equal(S.filter(a,1,3)[4],6)
  assert.equal(S.filter(a,3,0,100,10)[4],5)
  assert.equal(S.filter(a,4,0,100,10)[4],0)
  assert.throws(()=>S.filter(a,3,0,100,60))
  assert.deepEqual(S.histogram(a,2).bins,[4,1])
  assert.equal(S.pairs(a,[2,200,6,0]).n,3)
  assert.equal(S.pairs(a,[2,200,6,0]).r,1)
  const cap=S.capability([1,2,3],0,4,true)
  assert.ok(Math.abs(cap.cp-.752)<1e-9&&cap.cp===cap.cpk)
  assert.ok(S.capability([1,1,NaN,5,5],0,6,true).warning)
  assert.ok(S.capability([1,2,3],0,6,false).warning)
  console.log('PASS mixed probes, source rows, missing slots, project, filters, histogram, paired channels and capability')
}
async function physicalSlots(){
  const {c,el}=page('repeatability')
  const input='测点编号,厚度(mm)\n001,0.500\n\n002,-2147.48365\n003,0.502'
  await c.load([file(input),file(input)])
  const snapshot=c.project.snapshot()
  const rows=snapshot.files[0].rows
  assert.equal(rows.map(r=>r.line).join(','),'1,2,3,4,5')
  assert.equal(rows.map(r=>r.cells[0]).join(','),'测点编号,001,,002,003')
  assert.equal(rows[3].cells[1],'-2147.48365')
  c.project.restore(c.project.validate(snapshot))
  assert.deepEqual(c.project.snapshot().files,snapshot.files)
  const compare=()=>{
    el('pointMode').value='sequence'
    el('pointMode').onchange()
    el('pointConfirm').checked=true
    el('pointConfirm').onchange()
    el('pointCalc').onclick()
  }
  compare()
  assert.match(el('pointStatus').textContent,/2 个完整共同测点/)
  el('importMode').value='replace'
  await c.load([file(input),file(input.replace('003,','004,'))])
  compare()
  assert.ok(el('pointOutput').hidden&&el('pointExport').disabled)
  assert.match(el('pointStatus').textContent,/请按测点编号匹配/)
  const a='测点编号,厚度(μm)\n001,500\n002,600\n003,700\n004,800\n005,900'
  const b='测点编号,厚度(μm)\n001,501\n002,-2147\n003,701\n004,\n005,901'
  await c.load([file(a),file(b)])
  compare()
  assert.match(el('pointReference').textContent,/3 \/ 5/)
  assert.deepEqual(require('../modules/repeatability/same-point-core').compare(
    [a,b].map(s=>R.analyze(R.setupRecord('scan',s),{device:true})),'sequence').matched.map(p=>p.key),['1','3','5'])
  console.log('PASS physical blank rows, leading zeros, round-trip, blocked mismatched sequences and valid 1/3/5 intersection')
}
async function integration(){
  const r=page('repeatability'), t=page('thickness');
  await r.c.load([data]);
  assert.match(r.el('summary').querySelector('tbody').innerHTML,/501.000/);
  assert.match(r.el('measurementWarning').textContent,/无效 1/);
  const old=r.c.project.snapshot();
  const pending=r.c.load([file('厚度\n','500\n'.repeat(70000))]);
  r.el('readMeter button').onclick();await pending;
  assert.match(r.el('importStatus').textContent,/已取消/);
  assert.equal(r.c.project.snapshot().files.length,1);
  await r.c.load([{size:I.MAX_FILE+1,name:'large.csv'}]);
  assert.match(r.el('importStatus').textContent,/原数据/);
  await r.c.load([file('测点编号,厚度\n1,500\n2,502')]);
  const current=r.c.project.snapshot();
  assert.equal(current.defaultUnit,'μm');
  r.c.project.restore(r.c.project.validate(current));
  assert.match(r.el('measurementWarning').textContent,/缺单位/);
  assert.equal(r.c.project.snapshot().files[1].unit,'μm');
  assert.match(r.el('summary').querySelector('tbody').innerHTML,/501.000/);
  // Simulate an actual unmarked old v1 file: ambiguous auto fields meant mm.
  current.files[1].unit='auto';
  delete current.defaultUnit;
  r.c.project.restore(r.c.project.validate(current));
  assert.equal(r.c.project.snapshot().files[1].unit,'mm');
  assert.equal(r.c.project.snapshot().files[0].unit,old.files[0].unit);
  for(const [k,v] of Object.entries({sample:'S',sn:'S',channel:'CH1',batch:'全部批次',method:'对射测厚',
      head0:'1',unit0:'mm',ch0:'CH1',b0:'A',formula0:'直接读取',code0:I.CODES.mm.join(',')}))t.el(k).value=v;
  t.el('v0').selectedIndex=1;
  await t.c.read([data]);
  assert.match(t.el('map0').innerHTML,/2147.483647/);
  t.c.loadFiles();
  assert.equal(t.el("err").textContent,"")
  assert.equal(t.run('groups[0].t.n'),2);
  assert.equal(t.run('groups[0].t.m'),501);
  assert.match(t.el('result').textContent,/数据质量提醒/);
  const pendingT=t.c.read([file('a,b\n','1,2\n'.repeat(70000))]);
  t.el('readMeter button').onclick();await pendingT;
  assert.match(t.el('mapping').textContent,/已取消/);
  assert.equal(t.run('groups[0].t.m'),501);
}
async function audit(){
  const t=page('thickness')
  const {el,run,c}=t
  for(const [k,v] of Object.entries({sample:'玻璃',sn:'玻璃',channel:'CH1',batch:'全部批次',method:'单探头测厚',
   head0:'1',unit0:'μm',ch0:'CH1',b0:'T',formula0:'直接读取',code0:I.CODES['μm'].join(',')}))el(k).value=v
  el('remove').checked=true
  el('v0').selectedIndex=1
  el('show').focus=el('show').scrollIntoView=()=>{}
  run("config.high='51';config.low='49'")
  await c.read([file('ID,厚度(μm)\n',Array.from({length:40},(_,i)=>i+',50').join('\n'),'\n40,51\n41,49\n42,500\n43,-2147483.648\n44,')])
  c.loadFiles()
  assert.equal(t.el("err").textContent,"")
  assert.equal(run('counts.excludedOver'),1)
  assert.equal(run('counts.over'),0)
  assert.equal(run('counts.invalid'),2)
  assert.equal(run('counts.included'),42)
  assert.equal(el('excludedNotice').hidden,false)
  assert.match(el('result').textContent,/另有 1 个剔除点原值越限/)
  el('inspectExcluded').onclick()
  assert.equal(run('readingPages.n'),1)
  assert.equal(run('visibleReadings[0].g.a[visibleReadings[0].k].row'),44)
  const project=c.project.snapshot()
  c.project.restore(c.project.validate(project))
  assert.equal(el('show').selectedIndex,5)
  assert.match(el('detail').innerHTML,/越限待复核/)
  // Inspect the blobs produced by the actual XLSX and HTML exporters.
  c.TextEncoder=TextEncoder
  let output
  c.parent={saveWorkspaceFile(blob){output=blob}}
  el('plot').toDataURL=()=> 'data:image/png;base64,'
  run(fs.readFileSync('export.js','utf8'))
  c.saveReport(true)
  const book=await output.text()
  assert.match(book,/厚度限值复核/)
  assert.match(book,/原值越限待复核/)
  c.saveReport(false)
  assert.match(await output.text(),/另有 1 个剔除点原值越限/)
  // Keep rendering separate from verification of PDF inputs and PPTX placeholder text.
  c.Image=class{}
  run("globalThis.downloadPdf=data=>{globalThis.pdfFields=data}")
  c.saveReport('pdf')
  assert.match(c.pdfFields.summary,/另有 1 个剔除点原值越限/)
  assert.ok(c.pdfFields.settings.some(([k,v])=>k.includes('剔除点原值越限')&&v==='1 个'))
  c.DecompressionStream=DecompressionStream
  el('pptTemplate').files=[new Blob([fs.readFileSync('field-template.pptx')])]
  el('sitePhoto').files=[]
  el('plot').width=100;el('plot').height=50
  c.document.createElement=()=>({
    getContext:()=>({fillRect(){},drawImage(){}}),
    toBlob:cb=>cb(new Blob(['test placeholder']))
  })
  run(fs.readFileSync('field-report.js','utf8'))
  const slides=await c.FieldReport.generate()
  assert.match(await slides.text(),/另有 1 个剔除点原值越限/)
  const privatePath='PrivateFactory/folder/A.csv'
  run("raw[0].file=raw[0].b='PrivateFactory/folder/A.csv';filters()")
  el('operatorName').value='PrivateOperator'
  el('layout').value='客户交付'
  c.StudioTools={reportFields:()=>[['报告模板',el('layout').value],['测试人',el('operatorName').value]]}
  for(const kind of [true,false,'pdf','pptx']){
    if(kind!=='pptx')c.saveReport(kind)
    const text=kind==='pdf'?JSON.stringify(c.pdfFields):kind==='pptx'?await (await c.FieldReport.generate()).text():await output.text()
    assert.doesNotMatch(text,/PrivateFactory|PrivateOperator|A\.csv|甲原值|导入映射/,String(kind))
    assert.match(text,/批次 1/)
    assert.match(text,/剔除点原值越限/)
  }
  assert.equal(run('raw[0].file'),privatePath)
  el('layout').value='内部复核'
  c.saveReport(true)
  const fullReview=await output.text()
  for(const key of [privatePath,'PrivateOperator','甲原值','导入映射'])assert.ok(fullReview.includes(key),key)
  delete c.StudioTools
  el('layout').value='标准报告'
  el('remove').checked=false
  c.calc()
  assert.equal(run('counts.over'),1)
  assert.equal(run('counts.excludedOver'),0)
  assert.equal(el('excludedNotice').hidden,true)
  el('remove').checked=true
  run("config.high='';calc()")
  assert.equal(run('counts.excludedOver'),0)
  run("config.high='51';applyInterval(1,40)")
  assert.equal(run('counts.excludedOver'),0)
  assert.doesNotMatch(el('result').textContent,/剔除点原值越限/)
  // Load the review panel and exercise real project encode / decode and both ZIP modes.
  c.document.createElement=()=>({children:[],append(x){this.children.push(x)},setAttribute(){}})
  c.FieldCore={}
  run("globalThis.StudioTools={meta:()=>({operatorName:'PrivateOperator'}),restoreMeta(){},refresh(){}}")
  el('rvTools').children=[]
  el('rvTools').append=function(x){this.children.push(x)}
  el('rvTools').before=()=>{}
  run(fs.readFileSync('review-core.js','utf8'))
  run(fs.readFileSync('review.js','utf8'))
  run(`
    raw[0].file=raw[0].b='private/folder/A.csv'
    raw.push({...raw[0],b:'B',file:'B.csv',a:raw[0].a.map(p=>({...p}))})
    filters()
  `)
  el('rvA').value='1';el('rvB').value='0'
  el('rvNom').value='50';el('rvTol').value='0.5'
  el('rvBase').value='1000';el('rvHz').value='20000'
  el('rvLag').value='-3';el('rvSync').checked=true
  el('conclusionFixed').checked=true
  el('conclusionLimit').value='1'
  run('renderTestConclusion()')
  const saved=run("JSON.stringify(TP.envelope('thickness',thicknessProjectSnapshot()))")
  assert.doesNotMatch(saved,/rvLag|rvSync/)
  el('rvBase').value='9'
  c.savedPayload=saved
  run("restoreThicknessProject(TP.decode(savedPayload,'thickness',validateThicknessProject))")
  assert.equal(el('rvBase').value,'1000')
  assert.equal(el('rvSync').checked,false)
  assert.equal(el('rvLag').value,'0')
  assert.equal(el('rvNom').value,'50')
  assert.equal(el('rvA').value,'1')
  assert.equal(el('rvB').value,'0')
  assert.equal(el('conclusionFixed').checked,false)
  assert.throws(()=>run("(()=>{const p=thicknessProjectSnapshot();p.review.reference=100;validateThicknessProject(p)})()"),/复核/)
  assert.throws(()=>run("(()=>{const p=thicknessProjectSnapshot();p.review.params.rvBase='Infinity';validateThicknessProject(p)})()"),/复核/)
  run("applyInterval(2,44)")
  assert.equal(el('rvA').value,'1')
  el('rvRange').selectedIndex=1
  el('rvRange').onchange()
  async function pack(){
    output=null
    await el('rvExport').onclick()
    assert.ok(output,el('rvStatus').textContent)
    return output.text()
  }
  const selected=await pack()
  assert.match(selected,/采样点 2–44/)
  assert.match(selected,/41 \/ 43/)
  assert.match(selected,/剔除且越限/)
  assert.match(selected,/3σ 上限结果/)
  assert.doesNotMatch(selected,/private\/folder|PrivateOperator/)
  el('rvFormat').selectedIndex=1
  const internal=await pack()
  assert.match(internal,/private\/folder/)
  assert.match(internal,/PrivateOperator/)
  el('rvRange').selectedIndex=0
  const full=await pack()
  assert.match(full,/43 \/ 45/)
  assert.doesNotMatch(full,/主表复核/)
  assert.equal(run('groups[0].t.n'),41)
  run("(()=>{const p=thicknessProjectSnapshot();delete p.review;restoreThicknessProject(validateThicknessProject(p))})()")
  assert.equal(el('rvBase').value,'')
  assert.equal(el('rvMin').value,'30')
  console.log('PASS review settings, legacy reset, malformed references, selected and full HTML ZIP reports')
  console.log('PASS CSV → excluded out-of-limit audit → trace → restore → XLSX, HTML, PDF inputs, PPTX text and limit boundaries')
}

(async()=>{await physicalSlots();await fieldChecks();await audit();await streamTests();await integration();await reliability();console.log('PASS shared CSV, codes, units, progress, cancellation, limits, quality and legacy projects')})().catch(e=>{console.error(e);process.exitCode=1});
