function report(){modal('导出分析报告','<p>导出当前样品、通道与批次。Excel 包含参数、统计和全部测点明细，HTML 包含统计摘要、测试结论、当前图形和批次对比，可离线查看、打印或保存为 PDF。</p><div class=row><button onclick="saveReport(true)">导出 Excel 工作簿</button><button onclick="saveReport(false)">导出 HTML 报告</button></div>')}
function saveReport(excel){let info=[['测厚测试报告',new Date().toLocaleString('zh-CN')],['数据来源',demo?'示例数据':'导入文件'],['样品',$('sample').value],['通道',$('channel').value],['批次',$('batch').value],['测量方式',[...new Set(groups.map(g=>g.method))].join('、')],['异常识别',config.rule+' × '+config.k],['异常点处理',$('remove').checked?'剔除':'保留（无效值除外）'],['厚度限值（μm）',(config.low||'不限')+' 至 '+(config.high||'不限')],['统计口径',$('foot').textContent],...metrics.map(([n,v],i)=>[n+(i===5?'':'（μm）'),v]),['测试结论',$('result').textContent]],blob
if(excel){let sheets=[['分析报告',info],['批次统计',[headers.concat('来源文件','测量方式'),...rows.map((r,i)=>[r[0],...r.slice(1).map(x=>x==='—'?x:+x),groups[i].file||'示例',groups[i].method])]]],a
for(let g of groups)for(let p of g.a){if(!a||a.length>=100001){a=[pointHead];sheets.push(['测点明细'+(sheets.length-1),a])}a.push(point(g,p))}
blob=xlsx(sheets)
}else{blob=new Blob([htmlReport(info)],{type:'text/html;charset=utf-8'})}
let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='测厚分析报告'+(excel?'.xlsx':'.html');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);$('modal').close()}
function xlsx(sheets){
const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships',main=ns+'spreadsheetml/2006/main',type='application/vnd.openxmlformats-officedocument.spreadsheetml.',rels=s=>'<Relationships xmlns="'+ns+'package/2006/relationships">'+s+'</Relationships>',link=(i,k,t)=>'<Relationship Id="rId'+i+'" Type="'+rel+'/'+k+'" Target="'+t+'"/>',files={}
files['_rels/.rels']=rels(link(1,'officeDocument','xl/workbook.xml'))
files['xl/workbook.xml']='<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+sheets.map(([n],i)=>'<sheet name="'+n+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>'
files['xl/_rels/workbook.xml.rels']=rels(sheets.map((_,i)=>link(i+1,'worksheet','worksheets/s'+i+'.xml')).join(''))
files['[Content_Types].xml']='<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+type+'sheet.main+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/s'+i+'.xml" ContentType="'+type+'worksheet+xml"/>').join('')+'</Types>'
sheets.forEach(([n,a],i)=>files['xl/worksheets/s'+i+'.xml']='<worksheet xmlns="'+main+'"><cols><col min="1" max="1" width="28" customWidth="1"/><col min="2" max="12" width="'+(i?20:95)+'" customWidth="1"/></cols><sheetData>'+a.map(r=>'<row>'+r.map(v=>Number.isFinite(v)?'<c><v>'+v+'</v></c>':'<c t="inlineStr"><is><t>'+esc(v).replace(/[\x00-\x08\x0b-\x1f]/g,'')+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>')
return zip(files)}
function zip(files){let parts=[],central=[],off=0,len=0,enc=new TextEncoder(),short=n=>[n&255,(n>>>8)&255],long=n=>[...short(n),...short(n>>>16)],tab=Array.from({length:256},(_,c)=>{for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c})
for(let [name,s] of Object.entries(files)){let data=enc.encode(s),n=enc.encode(name),crc=-1;for(let b of data)crc=tab[(crc^b)&255]^(crc>>>8);let common=[20,0,0,0,0,0,0,0,33,0,...long(~crc),...long(data.length),...long(data.length),...short(n.length),0,0],head=new Uint8Array([80,75,3,4,...common,...n]),entry=new Uint8Array([80,75,1,2,20,0,...common,...Array(10).fill(0),...long(off),...n]);parts.push(head,data);central.push(entry);off+=head.length+data.length;len+=entry.length}
return new Blob([...parts,...central,new Uint8Array([80,75,5,6,0,0,0,0,...short(central.length),...short(central.length),...long(len),...long(off),0,0])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}

function htmlReport(info){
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
  const settings=[['重复性',config.rep],['动态重复性',config.dyn],['厚度限值（μm）',info[8][1]],['异常识别',info[6][1]],['异常点处理',info[7][1]],['无效点',total(invalid)+' 个（始终剔除）']]
  const hint=$('hint').textContent.replace(' · 拖动旋转','')
  // Use a consistent image size even when exporting from a narrow screen.
  let image
  const oldStyle=cv.style.cssText
  try{
    cv.style.cssText='position:fixed;left:-5000px;top:0;width:1024px!important;height:340px!important;max-width:none!important'
    draw()
    image=cv.toDataURL('image/png')
  }finally{cv.style.cssText=oldStyle;draw()}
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
@page{size:A4 portrait;margin:12mm}
@media print{
*{print-color-adjust:exact;-webkit-print-color-adjust:exact}
body{background:white;font-size:10pt}main,article{padding:0;margin:0;max-width:none;box-shadow:none;border:0}
nav{border-bottom:2px solid #2465ef;padding-bottom:6px;margin-bottom:8px}button{display:none}
h1{font-size:18pt}h2{font-size:12pt}dt,time,.muted,figcaption,.legend,.counts,footer,.params dd{font-size:9pt}
.info{grid-template-columns:repeat(4,1fr);margin:9px 0;padding-bottom:8px}.metrics{grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}
.metrics>div{padding:6px}.metrics dd{font-size:12pt}.metrics svg{display:none}small{font-size:8pt}
.summary{padding:8px 12px}.counts{padding:7px 0}.summary p{line-height:1.5}
figure,section{margin-top:12px}.plot,.scroll{overflow:visible;padding:0;border:none}.legend,.scroll{margin:6px 0}
img{min-width:0;width:100%}table{font-size:8.5pt}td,th{padding:5px 4px}th:first-child{min-width:68px;max-width:130px}
.params{grid-template-columns:repeat(3,1fr);gap:5px 12px;margin:6px 0}.note{padding-top:5px}
figure,.summary,.metrics,tr,.params,section:last-child{break-inside:avoid}header,.split,h2{break-after:avoid}thead{display:table-header-group}
}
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
</svg>测厚分析台</div><button onclick="window.print()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v8H6z"/></svg>打印 / 保存为 PDF</button></nav>
<article>
<header><div class="key"><h1>测厚测试报告</h1><span class="tag">${esc(info[1][1])}</span></div><time>生成时间　${esc(info[0][1])}</time></header>
<dl class="info">${fields(badges)}</dl>
<dl class="metrics">${cards}</dl>
<div class="counts"><span>总测点<b>${total(all.length)}</b></span><span>纳入统计<b>${total(used)}</b></span><span>已剔除<b>${total(all.length-used)}</b></span><span>最小值<b>${f(range.min)} μm</b></span><span>最大值<b>${f(range.max)} μm</b></span></div>
<div class="summary"><strong>测试结论</strong><p>${esc($('result').textContent)}</p></div>
<figure><div class="split"><h2>${title}</h2><span class="muted">厚度单位　μm</span></div>
<div class="legend">${legend}</div>
${!mode&&!valid.length?'<p>没有有效测点。</p>':''}<div class="plot"><img alt="${title}，${sample}" src="${image}"></div><figcaption>${esc(hint)}</figcaption></figure>
<section><div class="split"><h2>重复测量对比</h2><span class="muted">厚度与偏差单位　μm</span></div>
<div class="scroll"><table><thead><tr>${headers.map(n=>'<th scope="col">'+esc(n)+'</th>').join('')}</tr></thead><tbody>${body}${combined}</tbody></table></div></section>
<section><h2>分析参数与计算说明</h2><dl class="params">${fields(settings)}</dl>
<p class="muted note">标准差采用样本标准差。重复性按纳入统计的测点计算，动态重复性按各批次平均值计算，每批等权。异常点按批次独立识别，包含无效点。表中“—”表示数据不足。</p></section>
</article><footer><span>测厚分析台 · ${sample}</span><span>离线报告 · 图表为导出时的快照</span></footer></main></body></html>`
}
