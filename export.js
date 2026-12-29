function report(){
  const limit=50000
  const {meta,warning}=reportView()
  const checks=[demo?'示例数据，请勿用于实测交付':'',!counts.included?'当前无有效测点':'',
    !limited()?'未设厚度限值，报告不判定厚度合格性':'',counts.over?counts.over+' 个纳入点超限':'',
    counts.excludedOver?counts.excludedOver+' 个剔除点原值越限':'',warning].filter(Boolean)
  const notice='<p><strong>'+esc(meta.title)+'</strong> · '+total(counts.included)+' 个纳入点</p>'+
    (checks.length?'<ul>'+checks.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>':'')+
    (meta.customer?'<p>客户版使用批次代号，隐藏测试人、源文件、导入映射和原始列。请核对自填文字、照片及模板。</p>':'<p>Excel 包含测点明细、原始值和导入映射。对外发送前请核对报告模板。</p>')
  const parts=all.length>limit?'<label>Excel 明细分卷（汇总覆盖整个选区）<select id="part">'+options(Array.from({length:Math.ceil(all.length/limit)},(_,i)=>'第 '+(i+1)+' 卷 · '+(i*limit+1)+'–'+Math.min(all.length,(i+1)*limit)+' 点'))+'</select></label>':''
  modal('导出分析报告','<p>'+esc($('sample').value)+' · '+esc($('channel').value)+' · '+scopeLabel()+'</p><p>PDF 与 HTML 包含当前图形、统计和结论。</p>'+notice+parts+'<div class=row style="flex-wrap:wrap"><button id="exportPdf" class=primary onclick="saveReport(\'pdf\')">导出 PDF</button><button onclick="saveReport(true)">导出 Excel</button><button onclick="saveReport(false)">导出 HTML</button><button onclick="this.closest(\'dialog\').close();FieldLab.report()">PPT 报告</button></div>')
}
function reportMeta(){
 const allFields=globalThis.StudioTools?.reportFields?.()||[]
 const layout=$('layout').value||allFields[0]?.[1],customer=layout==='客户交付'
 const fields=allFields.filter(([label])=>!customer||label!=='测试人')
 const title=layout==='客户交付'?'客户测厚测试报告':layout==='内部复核'?'测厚内部复核报告':'测厚测试报告'
 if(layout==='内部复核')for(const g of groups)fields.push(['来源 · '+g.b,g.file||'示例'])
 return {title,fields,customer}
}
// Produce customer evidence from aliases, including the worst-batch name and quality notes.
// Keep the live groups and source metadata intact for subsequent engineering exports.
function reportView(){
 const meta=reportMeta(),batch=$('batch').value
 if(!meta.customer)return {meta,batch,groups,rows,testConclusion,summary:$('result').textContent,warning:$('measurementWarning').textContent}
 const aliases=groups.map((g,i)=>({...g,b:'批次 '+(i+1),file:''}))
 const {result,warning}=buildTestConclusion(aliases)
 return {meta,groups:aliases,rows:rows.map((r,i)=>[aliases[i].b,...r.slice(1)]),
  batch:$('batch').selectedIndex?aliases[0]?.b||'—':'全部批次',testConclusion:result,summary:result.summary,warning}
}
function saveReport(excel){
 const view=reportView(),{meta,batch,groups,rows,testConclusion,summary}=view,part=all.length>50000?($('part')?.selectedIndex||0):0,first=part*50000,last=Math.min(first+50000,all.length)
 let info=[[meta.title,new Date().toLocaleString('zh-CN')],['数据来源',demo?'示例数据':'导入文件'],['样品',$('sample').value],['通道',$('channel').value],['批次',batch],['测量方式',[...new Set(groups.map(g=>g.method))].join('、')],['异常识别',config.rule+' × '+config.k],['异常点处理',$('remove').checked?'剔除':'保留（无效值除外）'],['厚度限值（μm）',(config.low||'不限')+' 至 '+(config.high||'不限')],['统计口径',$('foot').textContent],['数据质量',$('quality').textContent],...metrics.map(([n,v],i)=>[n+(i===5?'':'（μm）'),v]),['测试结论',summary]],blob
info.push(...meta.fields)
if(excel===true&&all.length>50000)info.push(['明细分卷','第 '+(part+1)+' 卷 · 选区第 '+(first+1)+' 至 '+last+' 点，统计覆盖整个选区'])
if(excel==='pdf')return htmlReport(info,true,view)
if(testConclusion)info.push(['独立批内 3σ 上限（μm）',testConclusion.limit.text],['固定位置重复测量',testConclusion.fixed?'已确认':'未确认']);
if(excel){
 const batchHeaders=meta.customer?headers.concat('测量方式'):headers.concat('来源文件','测量方式')
 const stats=rows.map((r,i)=>[r[0],...r.slice(1).map(x=>x==='—'?x:+x),...(meta.customer?[]:[groups[i].file||'示例']),groups[i].method])
 const sheets=[['分析报告',info],['批次统计',[batchHeaders,...stats]]]
if(limited())sheets.push(['厚度限值复核',[
 ['批次','总点数','无效','统计剔除','纳入','纳入且超限','剔除且原值越限（仅复核）'],
 ...groups.map(g=>[g.b,g.a.length,g.invalid,g.filtered,g.t.n,g.over,g.excludedOver])
]])
if(testConclusion)sheets.push(['批内3σ证据',[testConclusion.headers,...testConclusion.rawEvidence]]);
if(!meta.customer)sheets.push(['导入映射',[['批次','文件','列甲','列乙','甲单位','乙单位','换算方式','基准（甲单位）','甲设备错误码','乙设备错误码','无效点','统计剔除'],...groups.map(g=>[g.b,g.file||'示例',g.mapping?.column||'—',g.mapping?.second||'',g.mapping?.unit||'μm',g.mapping?.second?g.mapping.unitB||g.mapping.unit:'',g.mapping?.formula||'直接读取',g.mapping?.base??0,g.mapping?.codes||'',g.mapping?.second?g.mapping.codesB??g.mapping.codes:'',g.invalid,g.filtered])]])
const a=[meta.customer?pointHead.slice(0,6):pointHead]
sheets.push(['测点明细',a])
let offset=0
for(const g of groups){
 for(let k=Math.max(0,first-offset);k<Math.min(last-offset,g.a.length);k++){
  const row=point(g,g.a[k])
  a.push(meta.customer?row.slice(0,6):row)
 }
 offset+=g.a.length;if(offset>=last)break
}
blob=xlsx(sheets)
}else{blob=new Blob([htmlReport(info,false,view)],{type:'text/html;charset=utf-8'})}
let filename=$('sample').value.replace(/[\\/:*?"<>|]/g,'_').slice(0,70)+' · '+meta.title+(excel&&all.length>50000?' · 第'+(part+1)+'卷':'')+(excel?'.xlsx':'.html');
if(window.parent!==window&&typeof window.parent.saveWorkspaceFile==='function'){window.parent.saveWorkspaceFile(blob,filename)}else{let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}$('modal').close()}
function xlsx(sheets){
const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships',main=ns+'spreadsheetml/2006/main',type='application/vnd.openxmlformats-officedocument.spreadsheetml.',rels=s=>'<Relationships xmlns="'+ns+'package/2006/relationships">'+s+'</Relationships>',link=(i,k,t)=>'<Relationship Id="rId'+i+'" Type="'+rel+'/'+k+'" Target="'+t+'"/>',files={}
files['_rels/.rels']=rels(link(1,'officeDocument','xl/workbook.xml'))
files['xl/workbook.xml']='<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+sheets.map(([n],i)=>'<sheet name="'+n+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>'
files['xl/_rels/workbook.xml.rels']=rels(sheets.map((_,i)=>link(i+1,'worksheet','worksheets/s'+i+'.xml')).join(''))
files['[Content_Types].xml']='<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+type+'sheet.main+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/s'+i+'.xml" ContentType="'+type+'worksheet+xml"/>').join('')+'</Types>'
sheets.forEach(([n,a],i)=>files['xl/worksheets/s'+i+'.xml']='<worksheet xmlns="'+main+'"><cols><col min="1" max="1" width="28" customWidth="1"/><col min="2" max="12" width="'+(i?20:95)+'" customWidth="1"/></cols><sheetData>'+a.map(r=>'<row>'+r.map(v=>Number.isFinite(v)?'<c><v>'+v+'</v></c>':'<c t="inlineStr"><is><t>'+esc(v).replace(/[\x00-\x08\x0b-\x1f]/g,'')+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>')
return zip(files)}
function zip(files){let parts=[],central=[],off=0,len=0,enc=new TextEncoder(),short=n=>[n&255,(n>>>8)&255],long=n=>[...short(n),...short(n>>>16)],tab=Array.from({length:256},(_,c)=>{for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c})
for(let [name,s] of Object.entries(files)){let data=s instanceof Uint8Array?s:enc.encode(s),n=enc.encode(name),crc=-1;for(let b of data)crc=tab[(crc^b)&255]^(crc>>>8);let common=[20,0,0,0,0,0,0,0,33,0,...long(~crc),...long(data.length),...long(data.length),...short(n.length),0,0],head=new Uint8Array([80,75,3,4,...common,...n]),entry=new Uint8Array([80,75,1,2,20,0,...common,...Array(10).fill(0),...long(off),...n]);parts.push(head,data);central.push(entry);off+=head.length+data.length;len+=entry.length}
return new Blob([...parts,...central,new Uint8Array([80,75,5,6,0,0,0,0,...short(central.length),...short(central.length),...long(len),...long(off),0,0])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}

function htmlReport(info,direct=false,view=reportView()){
  const {meta,groups,rows,testConclusion,summary}=view
  const sample=esc(info[2][1]), title=['测量曲线','二维伪彩色图','三维表面图'][mode]
  const used=groups.reduce((sum,g)=>sum+g.t.n,0), invalid=all.reduce((n,p)=>n+Number(p.invalid),0)
  const valid=groups.filter(g=>g.t.n), range=stat(valid.flatMap(g=>[g.t.min,g.t.max]))
  const badges=[['样品',info[2][1]],['测量方式',info[5][1]],['通道',info[3][1]],['测量批次',info[4][1]+'（'+groups.length+' 组）']]
  const fields=items=>items.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')
  const cards=metrics.map(([label,value,key,color],i)=>`<div style="--accent:${color}"><dt>${icon(key)}${esc(label)}</dt><dd>${esc(value)}<small>${i===5?'个':'μm'}</small></dd></div>`).join('')
  const lineLabel=groups.map((g,i)=>`<span><i style="background:${col(i)}"></i>${esc(g.b)}</span>`).join('')+'<span><b style="color:#ef7625">●</b> 异常点</span>'
  const legend=mode?`<span>显示批次　${esc(groups[gridIndex].b)}</span><span>${$('scale').innerHTML}</span>`:lineLabel
  const cells=r=>r.map(x=>'<td>'+esc(x)+'</td>').join('')
  const body=rows.map(([batch,...values],i)=>`<tr><th scope="row"><i style="background:${col(i)}"></i>${esc(batch)}</th>${cells(values)}</tr>`).join('')
  const combined=groups.length>1?`<tr class="sum"><th scope="row">合并统计</th>${cells([used,metrics[0][1],metrics[1][1],f(range.min),f(range.max),metrics[2][1],metrics[5][1]])}</tr>`:''
  const settings=[['分析区间',scopeLabel()],['重复性',config.rep],['动态重复性',config.dyn],['厚度限值（μm）',info[8][1]],['异常识别',info[6][1]],['异常点处理',info[7][1]],['无效点',total(invalid)+' 个（始终剔除）'],['统计离群剔除',total(all.filter(p=>p.bad&&!p.invalid&&!p.use).length)+' 个'],['显示已剔除离群点',$('showExcluded').checked?'是':'否']];
  if(limited())settings.push(['纳入点超限',counts.over+' 个'],['剔除点原值越限（仅复核）',counts.excludedOver+' 个'])
  if(testConclusion)settings.push(['独立批内 3σ 上限（μm）',testConclusion.limit.text],['固定位置连续重复',testConclusion.fixed?'已确认':'未确认'])
  settings.push(...meta.fields)
  const hint=$('hint').textContent.replace(' · 拖动旋转','')
  // Use a consistent image size even when exporting from a narrow screen.
  let image
  const oldStyle=cv.style.cssText
  try{
    cv.style.cssText='position:fixed;left:-5000px;top:0;width:1280px!important;height:425px!important;max-width:none!important'
    draw(2)
    image=cv.toDataURL('image/png')
  }finally{cv.style.cssText=oldStyle;draw()}
  const pdfData={
    reportTitle:meta.title,date:'生成时间  '+info[0][1],source:info[1][1],fields:badges,metrics:metrics.map(m=>m.slice(0,2)),
    counts:'总测点 '+total(all.length)+'     纳入统计 '+total(used)+'     已剔除 '+total(all.length-used)+'     最小值 '+f(range.min)+' μm     最大值 '+f(range.max)+' μm',
    summary,conclusionEvidence:testConclusion?{headers:testConclusion.headers,rows:testConclusion.evidence}:null,title,hint,headers,settings,note:'标准差采用样本标准差。合并测点波动包含样品形貌，不等同于系统重复性；动态重复性按各批次平均值计算，每批等权。异常点按批次独立识别，包含无效点。表中“—”表示数据不足。',
    legend:[...groups.map((g,i)=>[g.b,col(i)]),['异常点','#ef7625']],
    map:mode?[groups[gridIndex].b,f(groups[gridIndex].t.min),f(groups[gridIndex].t.max)]:null,
    rows:groups.length>1?[...rows,['合并统计',used,metrics[0][1],metrics[1][1],f(range.min),f(range.max),metrics[2][1],metrics[5][1]]]:rows,
    combined:groups.length>1
  }
  if(direct){
    const chart=new Image()
    chart.src=image
    return downloadPdf(pdfData,chart)
  }
  const serialized=JSON.stringify(pdfData).replaceAll('<','\\u003c')
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${sample} · 测厚测试报告</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#eef3fa;color:#162d49;font:16px/1.6 "Segoe UI","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1140px;margin:auto;padding:24px 24px 42px}
nav,header,.split,.key,button,.brand,.legend,footer{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
nav,header,.split,footer{justify-content:space-between}
nav{margin-bottom:18px}.brand{font-weight:700;gap:9px}.brand svg{width:31px;height:31px}
button{background:#215edf;color:white;padding:10px 18px;font:inherit;font-size:14px;font-weight:600;cursor:pointer;border:0;border-radius:8px;gap:8px}
button:hover{background:#1746b4}button:focus-visible{outline:3px solid #97bbff}
article{background:white;border:1px solid #dbe4f1;border-top:5px solid #2465ef;border-radius:14px;box-shadow:0 8px 26px #27427609;padding:32px 36px}
h1,h2,p,dl,dd,figure{margin:0}h1{font-size:29px;letter-spacing:1px}h2{font-size:18px;display:flex;align-items:center;gap:10px}
h2:before{content:"";background:#2165ec;width:4px;height:17px;border-radius:4px}
time,dt,.muted,footer,figcaption{font-size:14px;color:#556b85}
.tag{font-size:13px;letter-spacing:0;font-weight:500;background:#e8f1ff;color:#1855bd;padding:4px 10px;border-radius:5px}
.key{gap:14px}.info,.metrics,.params{display:grid;gap:16px}.info{grid-template-columns:1.2fr 1fr .8fr 1fr;margin:21px 0;padding-bottom:19px;border-bottom:1px solid #dee7f1}
dd,th,.legend span,p{overflow-wrap:anywhere}dd{font-weight:600;margin-top:3px}
.metrics{grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}
.metrics>div{border-radius:9px;padding:13px 12px;background:#f4f7fc;border:1px solid #e8eef6}
.metrics dt{display:flex;align-items:center;gap:6px}.metrics svg{color:var(--accent);flex:none}
.metrics dd{font-size:clamp(18px,2.1vw,24px);letter-spacing:-.4px;line-height:1.4;margin-top:8px}
small{font-size:13px;margin-left:4px;font-weight:400;color:#566d87}
.counts{display:flex;gap:8px 22px;flex-wrap:wrap;padding:12px 0 18px;font-size:14px;color:#536883}
.counts b{color:#203959;margin-left:5px}
.summary{padding:16px 20px;background:#eef6ff;border-left:4px solid #2465ef;border-radius:0 8px 8px 0}
.summary strong{color:#154fae}.summary p{margin-top:4px;line-height:1.85;white-space:pre-line}
figure,section{margin-top:26px}.legend{margin:12px 0 8px;gap:6px 20px;color:#465d77;font-size:14px}
i{display:inline-block;width:16px;height:4px;vertical-align:middle;margin-right:7px;border-radius:4px}
.plot{overflow:auto;border:1px solid #e0e9f5;border-radius:8px;padding:10px}
img{display:block;width:100%;min-width:680px;height:auto}figcaption{margin-top:6px}
.scroll{overflow:auto;margin-top:12px;border:1px solid #dfe7f2;border-radius:9px}
table{border-spacing:0;width:100%;font-size:14px;text-align:right;white-space:nowrap}
th,td{padding:11px 12px}thead th{color:#4d647d;background:#f2f6fb;font-weight:600}
th:first-child{text-align:left;white-space:normal;min-width:120px;max-width:240px}
tbody th,tbody td{border-top:1px solid #e6edf5}tbody th{font-weight:500}
tbody tr:nth-child(even){background:#fafcff}tbody tr:hover{background:#f0f6ff}
tbody .sum>*{font-weight:700;background:#edf4ff;color:#154d9f}
.params{grid-template-columns:repeat(3,1fr);margin:14px 0;gap:14px 24px}
.params dd{font-size:15px}.note{border-top:1px solid #dfe7f2;padding-top:12px}
footer{margin-top:17px;font-size:13px}
@media(max-width:980px){.metrics{grid-template-columns:repeat(3,1fr)}article{padding:24px}.info{grid-template-columns:repeat(2,1fr)}}
@media(max-width:620px){main{padding:14px 10px}article{padding:18px 14px}h1{font-size:23px}.metrics,.params{grid-template-columns:repeat(2,minmax(0,1fr))}.metrics>div{padding:10px}.summary{padding:12px}.summary p{font-size:15px}button{padding:9px 12px}.counts{gap:6px 12px}.brand{font-size:15px}}
</style></head><body><main>
<nav><div class="brand"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <title>测厚分析台 · 对射测厚</title>
  <defs>
    <linearGradient id="blue" x2=".7" y2="1">
      <stop stop-color="#3988ff"/>
      <stop offset="1" stop-color="#1049d3"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="15" fill="url(#blue)"/>
  <path fill="white" d="M20 8h24v8l-8 7h-8l-8-7zM20 56h24v-8l-8-7h-8l-8 7z"/>
  <path stroke="#a7faff" stroke-width="4" d="M32 23v18"/>
  <rect x="8" y="28" width="48" height="8" rx="4" fill="#62f0ff"/>
  <circle cx="32" cy="32" r="4" fill="white"/>
</svg>测厚分析台</div><button id="exportPdf" type="button">导出 PDF</button></nav>
<article>
<header><div class="key"><h1>${esc(meta.title)}</h1><span class="tag">${esc(info[1][1])}</span></div><time>生成时间　${esc(info[0][1])}</time></header>
<dl class="info">${fields(badges)}</dl>
<dl class="metrics">${cards}</dl>
<div class="counts"><span>总测点<b>${total(all.length)}</b></span><span>纳入统计<b>${total(used)}</b></span><span>已剔除<b>${total(all.length-used)}</b></span><span>最小值<b>${f(range.min)} μm</b></span><span>最大值<b>${f(range.max)} μm</b></span></div>
<div class="summary"><strong>测试结论</strong><p>${esc(summary)}</p></div>
<figure><div class="split"><h2>${title}</h2><span class="muted">厚度单位　μm</span></div>
<div class="legend">${legend}</div>
${!mode&&!valid.length?'<p>没有有效测点。</p>':''}<div class="plot"><img alt="${title}，${sample}" src="${image}"></div><figcaption>${esc(hint)}</figcaption></figure>
<section><div class="split"><h2>重复测量对比</h2><span class="muted">厚度与偏差单位　μm</span></div>
<div class="scroll"><table><thead><tr>${headers.map(n=>'<th scope="col">'+esc(n)+'</th>').join('')}</tr></thead><tbody>${body}${combined}</tbody></table></div></section>
${testConclusion?`<section><h2>分批 3σ 判定与证据</h2><div class="scroll"><table><thead><tr>${testConclusion.headers.map(n=>'<th scope="col">'+esc(n)+'</th>').join('')}</tr></thead><tbody>${testConclusion.evidence.map(r=>'<tr><th scope="row">'+esc(r[0])+'</th>'+cells(r.slice(1))+'</tr>').join('')}</tbody></table></div><p class="muted">判定采用未四舍五入 3σ，独立于厚度上下限；相邻差仅在确认固定位置连续采样时计算。</p></section>`:''}
<section><h2>分析参数与计算说明</h2><dl class="params">${fields(settings)}</dl>
<p class="muted note">标准差采用样本标准差。合并测点波动包含样品形貌，不等同于系统重复性；动态重复性按各批次平均值计算，每批等权。异常点按批次独立识别，包含无效点。表中“—”表示数据不足。</p></section>
</article><footer><span>测厚分析台 · ${sample}</span><span>离线报告 · 图表为导出时的快照</span></footer></main>
<script>
${buildPdf.toString()}
${downloadPdf.toString()}
document.getElementById('exportPdf').onclick=()=>downloadPdf(${serialized})
</script></body></html>`
}

// Self-contained PDF renderer embedded in each offline report.
function buildPdf(data,chart,canvas){
  const W=1000,H=1414,scale=2,navy='#162d49',blue='#205ed5',muted='#4e637c'
  canvas.width=W*scale;canvas.height=H*scale
  const c=canvas.getContext('2d'),pages=[]
  c.scale(scale,scale)
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  function font(size,bold){c.font=(bold?'600 ':'400 ')+size+'px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif'}
  function text(t,x,y,size=18,color=navy,bold=false,width=900,align='left'){
    font(size,bold);c.textAlign=align;c.fillStyle=color;c.fillText(String(t),x,y,width)
  }
  function lines(s,width,size){
    font(size,false)
    let result=[],line=''
    for(const ch of String(s).match(/-?\d{1,12}(?:\.\d{1,12})?|[\s\S]/gu)||[]){
      if(ch==='\n'||(line&&c.measureText(line+ch).width>width)){
        result.push(line);line=''
      }
      if(ch!=='\n')line+=ch
    }
    result.push(line);return result
  }
  let y=0
  function start(){
    rect(0,0,W,H,'white');rect(46,44,908,5,blue)
    text('测厚分析台',46,82,21,blue,true)
    text(data.date,954,82,17,muted,false,550,'right')
    y=102
    if(pages.length){text('测厚测试报告（续）',46,124,24,navy,true);text(data.fields[0][1],954,124,18,muted,false,580,'right');y=150}
  }
  function finish(){
    rect(46,1353,908,1,'#cfdbe9')
    text(data.source+'  ·  '+data.fields[0][1],46,1380,16,muted,false,740)
    text('第 '+(pages.length+1)+' 页',954,1380,16,muted,false,150,'right')
    const bytes=atob(canvas.toDataURL('image/jpeg',.95).split(',')[1])
    pages.push(Uint8Array.from(bytes,b=>b.charCodeAt(0)))
  }
  function ensure(space){if(y+space<=1338)return false;finish();start();return true}
  function heading(title,extra=''){
    rect(46,y+3,5,23,blue);text(title,63,y+23,22,navy,true)
    if(extra)text(extra,954,y+22,16,muted,false,525,'right')
    y+=33
  }
  function fields(a,n){
    const w=908/n
    for(let i=0;i<a.length;i+=n){
      const row=a.slice(i,i+n).map(([k,v])=>[k,lines(v,w-16,18)])
      const height=Math.max(...row.map(([,v])=>v.length))
      let off=0
      while(off<height){
        ensure(64)
        let count=Math.min(height-off,Math.floor((1338-y-36)/25))
        row.forEach(([k,v],j)=>{
          text(k,46+j*w,y+16,16,muted)
          v.slice(off,off+count).forEach((s,h)=>text(s,46+j*w,y+42+h*25,18,navy,false,w-8))
        })
        y+=29+count*25;off+=count
      }
    }
  }
  start()
  text(data.reportTitle,46,y+23,34,navy,true);text(data.source,954,y+21,18,blue,true,290,'right');y+=42
  fields(data.fields,4)
  data.metrics.forEach(([k,v],i)=>{
    let x=46+i*153
    rect(x,y,143,79,'#f1f6fe')
    text(k,x+10,y+27,16,muted)
    text(v+(i===5?' 个':' μm'),x+10,y+60,21,navy,true,123)
  })
  y+=101;text(data.counts,46,y,17,muted,false,906);y+=14
  const notes=lines(data.summary,866,17)
  let noff=0
  while(noff<notes.length){
    ensure(100)
    const count=Math.max(1,Math.min(notes.length-noff,Math.floor((1338-y-67)/26)))
    rect(46,y,908,54+count*26,'#edf5ff');rect(46,y,5,54+count*26,blue)
    text(noff?'测试结论（续）':'测试结论',65,y+29,19,blue,true);y+=53
    notes.slice(noff,noff+count).forEach(s=>{text(s,65,y,17);y+=26});y+=13
    noff+=count
  }
  ensure(440)
  heading(data.title,'厚度单位  μm')
  if(data.map){
    let t=data.map
    let label=lines('显示批次  '+t[0],530,16)
    for(const s of label){ensure(26);text(s,46,y+16,16,muted);y+=24}
    const grad=c.createLinearGradient(715,0,859,0)
    ;['blue','cyan','lime','yellow','red'].forEach((v,i)=>grad.addColorStop(i/4,v))
    rect(715,y-21,144,12,grad);text(t[1],706,y-9,16,navy,false,86,'right');text(t[2],870,y-9,16,navy,false,84)
  }else{
    let x=46
    for(const [name,color] of data.legend){
      for(const s of lines(name,858,16)){
        font(16,false);let w=c.measureText(s).width+55
        if(x+w>965&&x>46){x=46;y+=26}
        ensure(26);rect(x,y+8,18,5,color);text(s,x+25,y+16,16,muted);x+=w
      }
    }
    y+=26
  }
  if(ensure(355))heading(data.title,'厚度单位  μm')
  c.drawImage(chart,46,y,908,302);y+=321;text(data.hint,46,y,16,muted);y+=15
  function tableHead(){
    heading('重复测量对比','厚度与偏差单位  μm')
    rect(46,y,908,36,'#eef3fa')
    data.headers.forEach((s,i)=>text(s,i?238+i*100:56,y+24,16,muted,true,95,i?'right':'left'))
    y+=36
  }
  ensure(116);tableHead()
  data.rows.forEach((r,i)=>{
    const names=lines(r[0],161,16),sum=i===data.rows.length-1&&data.combined
    let off=0
    while(off<names.length){
      if(ensure(Math.min(14+names.length*22,1020)))tableHead()
      let count=Math.min(names.length-off,Math.floor((1338-y-14)/22)),h=14+count*22
      if(sum||i%2)rect(46,y,908,h,sum?'#e6f0ff':'#f7f9fd')
      if(!sum)rect(56,y+15,14,4,data.legend[i][1])
      names.slice(off,off+count).forEach((s,j)=>text(s,78,y+24+j*22,16,sum?blue:navy,sum,160))
      if(!off)r.slice(1).forEach((s,j)=>text(s,338+j*100,y+24,17,sum?blue:navy,sum,93,'right'))
      y+=h;off+=count;rect(46,y-1,908,1,'#dce5f0')
    }
  })
  if(data.conclusionEvidence){
    const widths=[180,63,91,82,97,79,105,65,146]
    const starts=widths.map((_,i)=>46+widths.slice(0,i).reduce((a,b)=>a+b,0))
    function evidenceHead(){
      heading('分批 3σ 判定与证据')
      rect(46,y,908,45,'#edf3fc')
      const labels=['测量批次','有效 N','均值','样本 SD','批内 3σ','极差','相邻最大差','相邻对数','3σ 上限结果']
      labels.forEach((s,i)=>text(s,starts[i]+5,y+19,15,muted,true,widths[i]-10))
      labels.forEach((s,i)=>{if(i>=2&&i<=6)text('μm',starts[i]+5,y+36,13,muted,false,widths[i]-10)})
      y+=45
    }
    ensure(117);evidenceHead()
    data.conclusionEvidence.rows.forEach((r,i)=>{
      const cells=r.map((v,j)=>lines(v,widths[j]-10,14))
      const n=Math.max(...cells.map(v=>v.length));let off=0
      while(off<n){
        if(ensure(42))evidenceHead()
        const count=Math.min(n-off,Math.floor((1338-y-12)/20))
        if(count<1){finish();start();evidenceHead();continue}
        const h=12+20*count
        if(i%2===0)rect(46,y,908,h,'#f7f9fd')
        cells.forEach((v,j)=>v.slice(off,off+count).forEach((line,k)=>text(line,starts[j]+5,y+20+k*20,14,navy,false,widths[j]-10)))
        y+=h;off+=count
      }
    })
  }
  y+=9;const desc=lines(data.note,902,16)
  ensure(205+desc.length*23);heading('分析参数与计算说明');fields(data.settings,3)
  desc.forEach(s=>{ensure(25);text(s,46,y+17,16,muted);y+=23})
  finish()
  const chunks=[],offsets=[0],enc=new TextEncoder()
  let length=0
  function write(value){const a=typeof value==='string'?enc.encode(value):value;chunks.push(a);length+=a.length}
  function obj(n,s){offsets[n]=length;write(n+' 0 obj\n'+s+'\n')}
  write('%PDF-1.4\n%âãÏÓ\n')
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>\nendobj')
  obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>\nendobj')
  pages.forEach((bytes,i)=>{
    const n=3+i*3,cmd='q 595.28 0 0 841.89 0 0 cm /Picture Do Q\n'
    obj(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Picture '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R >>\nendobj')
    obj(n+1,'<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.length+' >>\nstream')
    write(bytes);write('\nendstream\nendobj\n')
    obj(n+2,'<< /Length '+cmd.length+' >>\nstream\n'+cmd+'endstream\nendobj')
  })
  const xref=length
  write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
  offsets.slice(1).forEach(n=>write(String(n).padStart(10,'0')+' 00000 n \n'))
  write('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n')
  return new Blob(chunks,{type:'application/pdf'})
}
async function downloadPdf(data,preview){
  const btn=document.querySelector('#exportPdf')
  btn.disabled=true;btn.textContent='正在生成…'
  try{
    const chart=preview||document.querySelector('.plot img')
    await chart.decode()
    const pdf=buildPdf(data,chart,document.createElement('canvas'))
    const a=document.createElement('a')
    a.href=URL.createObjectURL(pdf)
    a.download=data.fields[0][1].replace(/[\\/:*?"<>|]/g,'_').slice(0,80)+' · '+data.reportTitle+'.pdf'
    if(preview&&window.parent!==window&&typeof window.parent.saveWorkspaceFile==='function'){
      window.parent.saveWorkspaceFile(pdf,a.download)
    }else{document.body.appendChild(a);a.click();a.remove()}
    if(preview)btn.closest('dialog')?.close()
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  }catch(e){alert('PDF 生成失败，请用最新版 Edge 或 Chrome 打开完整报告后重试。')}
  finally{btn.disabled=false;btn.textContent='导出 PDF'}
}
