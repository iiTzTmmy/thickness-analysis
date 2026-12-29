(()=>{'use strict';
const Input=window.MeasurementInput,C=window.RepeatabilityCore,$=id=>document.getElementById(id),palette=['#2465ef','#0f9a80','#9555ce','#d87e29','#167ea8','#d54d7b','#70849c'];
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>Number.isFinite(v)?v.toFixed(3):'—',reasonText={missing:'缺值/非数字',device:'设备无效码',range:'超出范围',mad:'MAD 离群'};
let files=[],results=[],failures=[],demo=false,offsets=new Map(),bounds=null,version=0,reading=false,selected=new Set();
function text(id,v){$(id).textContent=v}
function status(msg){text('importStatus',msg)}
function save(blob,name){if(window.parent!==window){try{if(typeof window.parent.saveWorkspaceFile==='function'){window.parent.saveWorkspaceFile(blob,name);return}}catch{}}let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
function options(headers,value,none='请选择测量列'){return '<option value="-1">'+E(none)+'</option>'+headers.map((h,i)=>'<option value="'+i+'" '+(value===i?'selected':'')+'>'+E((i+1)+' · '+(h||'空表头'))+'</option>').join('')}
function refreshBatchTools(){
  selected=new Set([...selected].filter(r=>files.includes(r)));
  $('batchTools').hidden=!files.length&&!failures.length;
  $('selectAllBatches').disabled=!files.length||reading;
  $('selectAllBatches').checked=!!files.length&&selected.size===files.length;
  $('selectAllBatches').indeterminate=selected.size>0&&selected.size<files.length;
  text('batchSelection','已选择 '+selected.size+' / '+files.length+' 个批次');
  $('removeBatches').disabled=!selected.size||reading;
  $('dismissFailures').hidden=!failures.length;
  $('dismissFailures').disabled=reading;
  for(const box of $('maps').querySelectorAll('[data-select-batch]')){
    box.checked=selected.has(files[+box.dataset.selectBatch]);box.disabled=reading;
    box.closest('.map').classList.toggle('selected',box.checked);
  }
}
function renderMaps(){const container=$('maps');container.innerHTML=files.map((r,i)=>{let h=C.columns(r),u=C.selectedUnit(r),det=C.unitFromHeader(h[r.col]);return '<section class="map"><label class="map-title"><input type="checkbox" data-select-batch="'+i+'" aria-label="选择批次 '+E(r.name)+'"><span class="batch-name">'+E(r.name)+'</span></label><div class="fields"><label>表头记录号（0=无表头）<input type="number" min="0" max="'+(r.rows.length-1)+'" data-i="'+i+'" data-k="header" value="'+(r.header+1)+'"></label><label>测量列<select data-i="'+i+'" data-k="col">'+options(h,r.col)+'</select></label><label>输入单位<select data-i="'+i+'" data-k="unit">'+['auto','mm','μm','nm'].map(k=>'<option value="'+k+'" '+(r.unit===k?'selected':'')+'>'+E(k==='auto'?'自动：'+u+(det?'（表头）':'（默认）'):k)+'</option>').join('')+'</select></label><label>测点编号（可选）<select data-i="'+i+'" data-k="point">'+options(h,r.point,'不指定（原始序号）')+'</select></label></div>'+(r.col<0?'<p class="map-error">没有唯一可识别的测量列，请手动选择。</p>':'')+'<button data-copy="'+i+'">同步此文件映射</button><details><summary>表头与数据预览</summary><div class="scroll table-preview"><table><thead><tr>'+h.map(x=>'<th>'+E(x)+'</th>').join('')+'</tr></thead><tbody>'+r.rows.slice(r.header+1,r.header+4).map(row=>'<tr>'+row.cells.map(x=>'<td>'+E(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div><small>表头源文件行：'+(r.header<0?'无':r.rows[r.header]?.line??'—')+'</small></details></section>'}).join('')+failures.map(f=>'<section class="map"><h3>'+E(f.name)+'</h3><p class="map-error">'+E(f.error)+'</p></section>').join('');
refreshBatchTools();
}
function syncMapping(i){let from=files[i],ok=0,skip=[];if(from.col<0){status('先选定测量列再同步。');return}for(let [j,to] of files.entries()){if(j===i)continue;let col=C.matchHeader(from,to,from.col),point=from.point<0?-1:C.matchHeader(from,to,from.point);let src=C.selectedUnit(from),explicit=C.unitFromHeader(C.columns(to)[col]);if(col<0||(from.point>=0&&point<0)||(explicit&&explicit!==src)){skip.push(to.name);continue}to.col=col;to.point=point;to.unit=explicit?'auto':from.unit;ok++}status('已同步 '+ok+' 个匹配文件'+(skip.length?'；请单独核对 '+skip.join('、'):''));}
$('maps').addEventListener('change',e=>{
if(e.target.hasAttribute('data-select-batch')){
  const r=files[+e.target.dataset.selectBatch];if(!r||reading)return;
  if(e.target.checked)selected.add(r);else selected.delete(r);
  refreshBatchTools();return;
}
let el=e.target,i=Number(el.dataset.i),k=el.dataset.k,r=files[i];if(!r||!k)return;if(reading){renderMaps();return}if(k==='header'){let n=Number(el.value)-1;if(!Number.isInteger(n)||n< -1||n>=r.rows.length-1){status('表头记录号无效');renderMaps();return}if(files.reduce((sum,f)=>sum+f.rows.length-(f===r?n:f.header)-1,0)>Input.MAX_ROWS){status('调整表头后超过 100 万条记录');renderMaps();return}r.header=n;r.col=n<0&&C.columns(r).length===1?0:C.autoColumn(C.columns(r));r.point=C.columns(r).findIndex(C.idHeader)}else r[k]=k==='unit'?el.value:Number(el.value);
if($('sync').checked&&k!=='header')syncMapping(i);renderMaps();calculate()});
$('maps').addEventListener('click',e=>{let b=e.target.closest('[data-copy]');if(b){syncMapping(+b.dataset.copy);renderMaps();calculate()}});
$('selectAllBatches').onchange=()=>{if(reading)return;selected=$('selectAllBatches').checked?new Set(files):new Set();refreshBatchTools()};
$('removeBatches').onclick=()=>{
  if(reading||!selected.size)return;
  const keep=files.filter(r=>!selected.has(r)),count=files.length-keep.length;
  if(!count)return;
  if(keep.length){try{parseOptions()}catch(e){status('暂不能移除：'+e.message);return}}
  if(!confirm('从当前工作区移除选中的 '+count+' 个批次？剩余批次将重新统计，原始文件不会被删除。'))return;
  files=keep;selected.clear();
  if(!files.length)demo=false;
  text('source',files.length?(demo?'模拟示例（非实测）':files.length+' 个导入文件'):'未导入数据');
  $('series').value='';
  status('已移除 '+count+' 个批次；剩余 '+files.length+' 个批次。');
  renderMaps();calculate();
};
$('dismissFailures').onclick=()=>{
  if(reading)return;
  if(files.length){try{parseOptions()}catch(e){status('暂不能清除记录：'+e.message);return}}
  failures=[];renderMaps();calculate();status('已清除读取失败记录；导入成功的批次未改变。');
};
function parseOptions(){let min=$('min').value.trim()===''?NaN:Number($('min').value),max=$('max').value.trim()===''?NaN:Number($('max').value),k=Number($('madK').value),extra=$('extra').value.split(/[,，]/).map(v=>v.trim()).filter(Boolean).map(C.number);if(['min','max','madK'].some(id=>$(id).validity.badInput)||(Number.isFinite(min)&&Number.isFinite(max)&&min>max)||!Number.isFinite(k)||k<=0||extra.some(v=>!Number.isFinite(v)))throw Error('请核对有效范围、MAD 倍数和额外无效码。');return {min,max,madK:k,extra,device:$('device').checked,mad:$('mad').checked}}
function qualityWarning(){
  const alerts=results.flatMap((r,i)=>{
    const file=files[i];
    return Input.warnings({name:r.name,column:C.columns(file)[file.col],unit:r.unit,
      valid:r.stats.n,total:r.rows,unmapped:r.unmapped,invalid:r.counts.device+r.counts.missing,
      excluded:r.counts.range+r.counts.mad,custom:!$('device').checked});
  });
  if(failures.length)alerts.unshift(failures.length+' 个文件未参与计算，请核对批次');
  return Input.summary(alerts);
}
function calculate(){Input.display($('measurementWarning'),'');resetPointwise('数据或筛选设置已更新，请重新确认同测点关系。');let o;if(files.length){try{o=parseOptions()}catch(e){text('quality',e.message+' 当前仍显示上一次有效计算，修正设置后可导出。');for(const id of ['csvSummary','csvDetail','png','align','unalign'])$(id).disabled=true;return}}results=files.length?files.map(r=>C.analyze(r,o)):[];offsets.clear();bounds=null;text('alignStatus','原始采样序号 · 剔除点保留空隙；自动对齐只改变图形横坐标。');$('begin').value='';$('end').value='';renderSummary();renderSeries();draw();pointDataValid=files.length>=2;refreshPointControls()}
function renderSummary(){let active=results.filter(r=>r.stats.n>0),n=active.reduce((a,r)=>a+r.stats.n,0),rows=results.reduce((a,r)=>a+r.rows,0),counts={missing:0,device:0,range:0,mad:0};for(let r of results)for(let k in counts)counts[k]+=r.counts[k];let total=C.stats((function*(){for(const r of active)for(const p of r.points)if(p.use)yield p.value})()),means=C.stats(active.map(r=>r.stats.mean)),unmapped=results.filter(r=>r.unmapped).reduce((a,r)=>a+r.rows,0);
let excluded=Object.values(counts).reduce((a,b)=>a+b,0);text('quality',files.length?'总记录 '+rows.toLocaleString()+' ｜ 有效 '+n.toLocaleString()+' ｜ 缺值/非数字 '+counts.missing+' ｜ 设备无效码 '+counts.device+' ｜ 范围排除 '+counts.range+' ｜ MAD 排除 '+counts.mad+' ｜ 未映射 '+unmapped+(failures.length?' ｜ 读取失败 '+failures.length+' 个文件':''):'暂无统计结果');
Input.display($('measurementWarning'),qualityWarning());
let metrics=[['有效数据点',n.toLocaleString(),'各批次合计'],['平均值',fmt(total.mean),'μm · 合并测点'],['最小 / 最大',fmt(total.min)+' / '+fmt(total.max),'μm · 合并测点'],['合并极差',fmt(total.range),'μm · 含样品形貌'],['批次均值 3σ',fmt(means.sd*3),'μm · '+means.n+' 个有效批次'],['批次均值极差',means.n>1?fmt(means.range):'—','μm · 批次等权']];$('stats').innerHTML=metrics.map(x=>'<div class="metric"><small>'+E(x[0])+'</small><strong>'+E(x[1])+'</strong><small>'+E(x[2])+'</small></div>').join('');
$('summary').querySelector('tbody').innerHTML=results.map((r,i)=>{let t=r.stats,rs=files[i];return '<tr><td>'+E(r.name)+'<br><small>'+E(C.columns(rs)[rs.col]||'未映射')+' · '+E(r.unit)+'</small></td><td>'+r.rows+' / '+t.n+'</td>'+[t.mean,t.sd,t.sd*3,t.range,t.min,t.max].map(v=>'<td>'+fmt(v)+'</td>').join('')+'<td>'+ (r.unmapped?'<span class="error">待映射</span>':Object.keys(counts).filter(k=>r.counts[k]).map(k=>E(reasonText[k])+': '+r.counts[k]).join('；')||'无')+(r.examples.length?'<details><summary>原始异常样本</summary>'+r.examples.map(p=>'<div>行 '+p.line+'：'+E(p.raw||'空值')+'（'+E(reasonText[p.reason])+'）</div>').join('')+'</details>':'')+'</td></tr>'}).join('')+failures.map(f=>'<tr><td>'+E(f.name)+'</td><td colspan="8" class="error">'+E(f.error)+'</td></tr>').join(''); 
for(let id of ['csvSummary','csvDetail','png'])$(id).disabled=!files.length;$('align').disabled=active.length<2;$('unalign').disabled=!offsets.size;
}
function renderSeries(){let v=$('series').value;$('series').innerHTML='<option value="">全部文件</option>'+results.map((r,i)=>'<option value="'+i+'">'+E(r.name)+'</option>').join('');if([...$('series').options].some(o=>o.value===v))$('series').value=v;renderLegend()}
function activeSeries(){let sel=$('series').value;return results.map((r,i)=>({r,i,shift:offsets.get(r)||0})).filter(x=>x.r.stats.n&&(sel===''||String(x.i)===sel))}
function renderLegend(){$('legend').innerHTML=activeSeries().map(({r,i,shift})=>'<span><i style="background:'+palette[i%palette.length]+'"></i>'+E(r.name)+(shift?'（水平 '+(shift>0?'+':'')+shift+'）':'')+'</span>').join('')}
const cv=$('plot'),ctx=cv.getContext('2d');let chart=null;
function draw(scale=0){let W=cv.clientWidth,H=cv.clientHeight;if(W<100||H<100)return;let d=typeof scale==='number'&&scale>0?scale:Math.max(1,devicePixelRatio||1);cv.width=Math.round(W*d);cv.height=Math.round(H*d);ctx.setTransform(d,0,0,d,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.font='12px Microsoft YaHei, sans-serif';ctx.fillStyle='#57718f';chart=null;$('tip').hidden=true;let active=activeSeries();if(!active.length){ctx.textAlign='center';ctx.fillText(files.length?'暂无可绘制有效数据':'请先导入 CSV 或载入示例',W/2,H/2);return}
let lo=Infinity,hi=-Infinity;for(let {r,shift} of active){lo=Math.min(lo,1+shift);hi=Math.max(hi,r.points.length+shift)}if(bounds){lo=bounds[0];hi=bounds[1]}if(hi<=lo)hi=lo+1;let ymin=Infinity,ymax=-Infinity;for(let {r,shift} of active)for(let j=Math.max(0,Math.ceil(lo-shift)-1);j<Math.min(r.points.length,Math.floor(hi-shift));j++){let p=r.points[j];if(p.use){ymin=Math.min(ymin,p.value);ymax=Math.max(ymax,p.value)}}if(!Number.isFinite(ymin)){ctx.textAlign='center';ctx.fillText('该区间内没有有效测点',W/2,H/2);return}let margin=Math.max((ymax-ymin)*.08,Math.abs(ymin)*1e-8,.0001);ymin-=margin;ymax+=margin;
let L=79,R=W-18,T=22,B=H-35,X=v=>L+(v-lo)/(hi-lo)*(R-L),Y=v=>B-(v-ymin)/(ymax-ymin)*(B-T);chart={lo,hi,L,R,T,B,X,Y,active};ctx.strokeStyle='#e4edf6';ctx.lineWidth=1;ctx.textAlign='right';for(let k=0;k<=5;k++){let v=ymin+(ymax-ymin)*k/5,y=Y(v);ctx.beginPath();ctx.moveTo(L,y);ctx.lineTo(R,y);ctx.stroke();ctx.fillText(v.toFixed(Math.min(6,Math.max(3,Math.ceil(-Math.log10((ymax-ymin)/5))+1))),L-8,y+4)}ctx.textAlign='center';for(let k=0;k<=6;k++){let x=lo+(hi-lo)*k/6;ctx.fillText(Math.round(x),X(x),B+20)}ctx.fillText('厚度 / 位移 (μm)',L+26,12);ctx.save();ctx.beginPath();ctx.rect(L,T,R-L,B-T);ctx.clip();
for(let {r,i,shift} of active){ctx.strokeStyle=palette[i%palette.length];ctx.fillStyle=ctx.strokeStyle;ctx.lineWidth=1.35;let bucket=[],bucketPx=-Infinity,last=false;ctx.beginPath();const point=p=>{let x=X(p.i+shift),y=Y(p.value);if(last)ctx.lineTo(x,y);else{ctx.moveTo(x,y);last=true}if(hi-lo<100)ctx.fillRect(x-1.5,y-1.5,3,3)};function flush(){if(!bucket.length)return;let min=bucket[0],max=bucket[0];for(let p of bucket){if(p.value<min.value)min=p;if(p.value>max.value)max=p}let list=[bucket[0],min,max,bucket.at(-1)].sort((a,b)=>a.i-b.i);for(let p of list.filter((p,j)=>j===0||p.i!==list[j-1].i))point(p);bucket=[]}
for(let j=Math.max(0,Math.ceil(lo-shift)-1);j<Math.min(r.points.length,Math.floor(hi-shift));j++){let p=r.points[j];if(!p.use){flush();last=false;bucketPx=-Infinity;continue}let px=Math.floor(X(p.i+shift));if(px!==bucketPx){flush();bucketPx=px}bucket.push(p)}flush();ctx.stroke()}ctx.restore();text('chartInfo','显示 '+Math.round(lo)+' 至 '+Math.round(hi)+' 采样序号 · 按像素保留极值 · 原始点数量不参与抽样修改。')
}
cv.addEventListener('pointermove',ev=>{if(!chart)return;let {L,R,lo,hi,active}=chart;if(ev.offsetX<L||ev.offsetX>R){$('tip').hidden=true;return}let x=Math.round(lo+(ev.offsetX-L)/(R-L)*(hi-lo));let lines=['显示序号 '+x];for(let {r,shift} of active){let p=r.points[x-shift-1];if(p)lines.push(r.name+' · 原序号 '+p.i+' / 行 '+p.line+(p.id?' / 测点 '+p.id:'')+'：'+(p.use?fmt(p.value)+' μm':reasonText[p.reason]+'（原值 '+(p.raw||'空')+'）'))}if(lines.length===1){$('tip').hidden=true;return}let tip=$('tip');tip.textContent=lines.join('\n');tip.hidden=false;tip.style.left=Math.max(0,Math.min(cv.clientWidth-tip.offsetWidth,ev.offsetX+12))+'px';tip.style.top=Math.max(0,Math.min(cv.clientHeight-tip.offsetHeight,ev.offsetY+12))+'px'});cv.addEventListener('pointerleave',()=>{$('tip').hidden=true});new ResizeObserver(()=>draw()).observe(cv);
$('align').onclick=()=>{let o=C.align(results);offsets=o.ok?o.offsets:new Map();bounds=null;$('begin').value='';$('end').value='';text('alignStatus',o.ok?'已按突出突变点自动对齐：'+o.message:o.message+'；请核对测量区域。');$('unalign').disabled=!offsets.size;renderLegend();draw()};
$('unalign').onclick=()=>{offsets.clear();bounds=null; text('alignStatus','恢复原始采样序号。');$('unalign').disabled=true;renderLegend();draw()};
$('series').onchange=()=>{bounds=null;renderLegend();draw()};
$('zoom').onclick=()=>{let a=Number($('begin').value),b=Number($('end').value);if(!$('begin').value||!$('end').value||!Number.isFinite(a)||!Number.isFinite(b)||a>=b){text('chartInfo','请输入有效起止序号，且终点大于起点。');return}bounds=[a,b];draw()};$('resetZoom').onclick=()=>{bounds=null;$('begin').value='';$('end').value='';draw()};
$('png').onclick=()=>{const active=activeSeries();if(!active.length)return;let old=cv.style.cssText;cv.style.cssText='position:fixed;left:-5000px;width:1200px;height:420px';draw(3);
const out=document.createElement('canvas'),w=cv.width,ratio=3;const labels=active.map(({r,i,shift})=>[r.name+(shift?'（平移 '+(shift>0?'+':'')+shift+'）':''),palette[i%palette.length]]);let probe=out.getContext('2d');probe.font='39px Microsoft YaHei,sans-serif';let lines=[],line=[],pos=0;for(let [name,color] of labels){let str=name.length>100?name.slice(0,97)+'…':name;let size=Math.min(w-70,probe.measureText(str).width+105);if(line.length&&pos+size>w-70){lines.push(line);line=[];pos=0}line.push({name:str,color,x:pos,width:size});pos+=size}if(line.length)lines.push(line);let top=110+lines.length*57;out.width=w;out.height=cv.height+top;let g=out.getContext('2d');g.fillStyle='white';g.fillRect(0,0,out.width,out.height);g.fillStyle='#172944';g.font='bold 48px Microsoft YaHei,sans-serif';g.fillText('重复性趋势图'+(demo?'（模拟示例）':''),40,57);g.font='35px Microsoft YaHei,sans-serif';g.fillStyle='#60748d';g.fillText(offsets.size?'已按突出突变点水平对齐 · 统计值未改变':'原始采样序号',40,96);g.font='39px Microsoft YaHei,sans-serif';lines.forEach((row,j)=>row.forEach(item=>{let x=item.x+40,y=133+j*57;g.fillStyle=item.color;g.fillRect(x,y-10,44,7);g.fillStyle='#3a526f';g.fillText(item.name,x+58,y,item.width-63)}));g.drawImage(cv,0,top);cv.style.cssText=old;draw();out.toBlob(b=>{if(b)save(b,(demo?'示例_':'')+'重复性趋势图.png')},'image/png')};
function csv(rows){const quote=v=>{let s=String(v??'');if(/^[\t\r ]*[=+\-@]/.test(s)&&!Number.isFinite(C.number(s)))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};return rows.map(r=>r.map(quote).join(',')).join('\r\n')}
function saveCsv(rows,name){save(new Blob(['\uFEFF'+csv(rows)],{type:'text/csv;charset=utf-8'}),(demo?'示例_':'')+name)}
// Pointwise repeatability is deliberately separate from the raw curve alignment.
let pointDataValid=false,pointReport=null,pointOrder=[],pointPage=0;
const POINT_PAGE=50;
function refreshPointControls(){
  $('pointCalc').disabled=!pointDataValid||!$('pointConfirm').checked||reading;
  $('pointExport').disabled=!pointReport?.matched.length||reading||!validPointLimit();
  $('pointOnlyOver').disabled=!pointReport?.matched.length||!Number.isFinite(pointLimit());
}
function validPointLimit(){
  const x=$('pointLimit');
  return !x.validity.badInput&&(x.value===''||Number.isFinite(Number(x.value))&&Number(x.value)>=0);
}
function pointLimit(){return validPointLimit()&&$('pointLimit').value!==''?Number($('pointLimit').value):NaN}
function resetPointwise(message){
  pointDataValid=false;pointReport=null;pointOrder=[];pointPage=0;
  $('pointConfirm').checked=false;$('pointOnlyOver').checked=false;
  $('pointOutput').hidden=true;$('pointMetrics').replaceChildren();
  $('pointAudit').querySelector('tbody').replaceChildren();$('pointTable').querySelector('tbody').replaceChildren();
  text('pointStatus',files.length>=2?message:'导入至少两个批次，确认测点对应关系后计算。');
  refreshPointControls();
}
function sortPointRows(){
  if(!pointReport){pointOrder=[];return}
  pointOrder=pointReport.matched.slice();
  const mode=$('pointSort').value;
  if(mode==='range'||mode==='sd')pointOrder.sort((a,b)=>b[mode]-a[mode]);
}
function renderPointPage(){
  if(!pointReport)return;
  const limit=pointLimit(),hasLimit=Number.isFinite(limit),query=$('pointSearch').value.trim().toLowerCase(),overOnly=$('pointOnlyOver').checked&&hasLimit;
  const matching=(!query&&!overOnly)?pointOrder:pointOrder.filter(r=>(!query||r.key.toLowerCase().includes(query))&&(!overOnly||r.range>limit));
  const pages=Math.max(1,Math.ceil(matching.length/POINT_PAGE));pointPage=Math.max(0,Math.min(pointPage,pages-1));
  const max=pointReport.maxRange?.range||0;
  $('pointTable').querySelector('tbody').innerHTML=matching.slice(pointPage*POINT_PAGE,(pointPage+1)*POINT_PAGE).map(r=>{
    const over=hasLimit&&r.range>limit,bar=max?Math.max(0,Math.min(70,70*r.range/max)):0;
    return '<tr><td>'+E(r.key)+'</td><td>'+r.n+'</td><td>'+fmt(r.mean)+'</td><td>'+fmt(r.sd)+'</td><td><span class="point-bar" aria-hidden="true" style="width:'+bar+'px"></span>'+fmt(r.range)+'</td><td>'+fmt(r.sd*3)+'</td><td class="'+(over?'point-over':'')+'">'+(hasLimit?(over?'超限':'未超限'):'未设')+'</td></tr>'
  }).join('');
  text('pointCount',matching.length.toLocaleString()+' / '+pointReport.matched.length.toLocaleString()+' 个测点');
  text('pointPage',(pointPage+1)+' / '+pages+' 页');
  $('pointPrev').disabled=pointPage===0;$('pointNext').disabled=pointPage>=pages-1;
}
function renderPointReport(){
  if(!pointReport)return;
  const r=pointReport,limit=pointLimit(),hasLimit=Number.isFinite(limit);
  let over=0;if(hasLimit)for(const row of r.matched)if(row.range>limit)over++;
  const metrics=[['匹配测点数',r.matched.length.toLocaleString(),r.batchCount+' 个批次完整交集'],['均方根 SD',fmt(r.rms),'μm · 每点样本方差等权'],['最大测点 3σ',fmt(r.maxSD?.sd*3),'μm · 测点 '+(r.maxSD?.key??'—')],['最大测点极差',fmt(r.maxRange?.range),'μm · 测点 '+(r.maxRange?.key??'—')]];
  $('pointMetrics').innerHTML=metrics.map(x=>'<div class="metric"><small>'+E(x[0])+'</small><strong>'+E(x[1])+'</strong><small>'+E(x[2])+'</small></div>').join('');
  $('pointAudit').querySelector('tbody').innerHTML=r.audit.map((a,i)=>'<tr><td>'+E((i+1)+' · '+a.name)+'</td>'+[a.total,a.blank,a.duplicateRows,a.invalid,a.eligible,a.eligible-r.matched.length].map(v=>'<td>'+v.toLocaleString()+'</td>').join('')+'</tr>').join('');
  const coverage=r.reference?(100*r.coverage).toFixed(1)+'%':'—';
  text('pointReference',(r.reference && r.coverage<0.95?'⚠ 覆盖率低于 95%，请检查缺失、重复编号或筛选条件。':'')+'以首批唯一有效测点为基准：'+r.matched.length.toLocaleString()+' / '+r.reference.toLocaleString()+'，覆盖率 '+coverage+'。'+(hasLimit?' 自定极差上限 '+fmt(limit)+' μm；'+over.toLocaleString()+' 个测点超限。':' 未设置极差上限。'));
  text('pointStatus',!validPointLimit()?'请填写非负的有限极差上限，或留空；当前禁止导出。':!r.matched.length?'没有所有批次都唯一且有效的共同测点，请检查编号、滤除项和测点对应关系。':(r.mode==='id'?'按测点编号精确匹配':'按原始采样序号匹配')+'；'+r.matched.length.toLocaleString()+' 个完整共同测点。'+(r.coverage<1?' 部分测点未纳入，请展开匹配质量。':'')+(failures.length?' 注意：'+failures.length+' 个读取失败文件未参与。':'')+(demo?' 模拟趋势示例含人工水平错位，仅演示算法，不代表同位置实测。':''));
  $('pointOutput').hidden=false;if(!hasLimit)$('pointOnlyOver').checked=false;
  refreshPointControls();renderPointPage();
}
$('pointMode').onchange=()=>{
  const valid=pointDataValid;resetPointwise('匹配方式已改变，请重新确认同测点关系。');pointDataValid=valid;refreshPointControls();
};
$('pointConfirm').onchange=()=>{
  if(!$('pointConfirm').checked){const valid=pointDataValid;resetPointwise('需要确认测点对应关系后才能比较。');pointDataValid=valid}
  refreshPointControls();
};
$('pointCalc').onclick=()=>{
  if(!pointDataValid||!$('pointConfirm').checked||reading)return;
  pointReport=null;pointOrder=[];$('pointOutput').hidden=true;refreshPointControls();
  if(!validPointLimit()){text('pointStatus','请输入非负极差上限，或留空。');return}
  const mode=$('pointMode').value;
  if(mode==='id'&&files.some(f=>f.point<0||f.point===f.col||f.point>=C.columns(f).length)){
    text('pointStatus','按编号匹配需要所有批次映射独立的测点编号列。请核对导入区域中的列映射；不要用测量值列作为编号。');return;
  }
  if(mode==='sequence'){
    const first=results[0].points
    const shifted=results.some(r=>r.points.length!==first.length||r.points.some((p,i)=>
      (p.id&&first[i]?.id&&p.id!==first[i].id)||(i>0&&p.line!==r.points[i-1].line+1)))
    if(shifted){text('pointStatus','批次长度、测点编号或源行连续性不一致，请按测点编号匹配。');return}
  }
  try{pointReport=window.SamePointCore.compare(results,mode);pointPage=0;sortPointRows();renderPointReport()}
  catch(e){pointReport=null;text('pointStatus',e.message||'同测点计算失败。');refreshPointControls()}
};
$('pointLimit').addEventListener('input',()=>{if(pointReport){pointPage=0;renderPointReport()}else refreshPointControls()});
$('pointSearch').addEventListener('input',()=>{pointPage=0;renderPointPage()});
$('pointSort').onchange=()=>{pointPage=0;sortPointRows();renderPointPage()};
$('pointOnlyOver').onchange=()=>{pointPage=0;renderPointPage()};
$('pointPrev').onclick=()=>{pointPage--;renderPointPage()};
$('pointNext').onclick=()=>{pointPage++;renderPointPage()};
$('pointExport').onclick=()=>{
  if(!pointReport?.matched.length||reading||!validPointLimit())return;
  const r=pointReport,limit=pointLimit(),hasLimit=Number.isFinite(limit);
  let filter;try{filter=parseOptions()}catch(e){resetPointwise('筛选设置已改变，请重新计算。');return}
  const metadata=[['数据来源',demo?'模拟示例':'导入文件'],['匹配',r.mode==='id'?'编号精确匹配':'原始采样序号（已确认同位）'],['完整共同测点',r.matched.length],['基准批次唯一有效',r.reference],['均方根 SD(μm)',r.rms],['自定极差上限(μm)',hasLimit?limit:'未设'],['判定','仅自定极差筛查，非绝对精度或标准验收'],['读取失败文件数',failures.length],['范围下限(μm)',Number.isFinite(filter.min)?filter.min:'不限'],['范围上限(μm)',Number.isFinite(filter.max)?filter.max:'不限'],['排除已知设备码',filter.device?'是':'否'],['额外原始无效码',filter.extra.join('；')],['MAD',filter.mad?filter.madK:'关闭']];
  metadata.push(['数据质量',qualityWarning()],['覆盖率提醒',r.reference&&r.coverage<0.95?'低于 95%，请核对测点':''],[],['批次序号','文件','测量列','输入单位','编号列','总记录','空编号','重复编号涉及行','非重复无效行','唯一有效','未匹配']);
  r.audit.forEach((a,i)=>metadata.push([i+1,a.name,C.columns(files[i])[files[i].col],C.selectedUnit(files[i]),r.mode==='id'?C.columns(files[i])[files[i].point]:'原始采样序号',a.total,a.blank,a.duplicateRows,a.invalid,a.eligible,a.eligible-r.matched.length]));
  const head=['测点','重复次数','均值(μm)','样本SD(μm)','极差(μm)','3σ(μm)','最小(μm)','最大(μm)','极差上限结果'];
  r.audit.forEach((a,i)=>{const label=(i+1)+' · '+a.name;head.push(label+' 原始行',label+' 原始采样序号',label+' 原始值',label+' 测量值(μm)')});
  const parts=['\uFEFF',csv([...metadata,[],head]),'\r\n'];let chunk=[];
  for(const row of r.matched){
    const data=[row.key,row.n,row.mean,row.sd,row.range,row.sd*3,row.min,row.max,hasLimit?(row.range>limit?'超限':'未超限'):'未设'];
    for(const p of row.points)data.push(p.line,p.i,p.raw,p.value);
    chunk.push(data);if(chunk.length>=1000){parts.push(csv(chunk),'\r\n');chunk=[]}
  }
  if(chunk.length)parts.push(csv(chunk),'\r\n');
  save(new Blob(parts,{type:'text/csv;charset=utf-8'}),(demo?'示例_':'')+'同测点重复性完整报告.csv');
};
$('csvSummary').onclick=()=>{let rows=[['数据来源',demo?'示例':'导入文件'],['文件','测量列','输入单位','总记录','有效','均值(μm)','样本SD(μm)','3σ(μm)','极差(μm)','最小(μm)','最大(μm)','缺值/非数字','设备无效码','范围排除','MAD排除','状态']];results.forEach((r,i)=>rows.push([r.name,C.columns(files[i])[files[i].col],r.unit,r.rows,r.stats.n,...[r.stats.mean,r.stats.sd,r.stats.sd*3,r.stats.range,r.stats.min,r.stats.max].map(fmt),...Object.values(r.counts),r.unmapped?'未映射':'']));for(let f of failures)rows.push([f.name,'','','','','','','','','','','','','','读取失败：'+f.error]);let means=C.stats(results.filter(r=>r.stats.n).map(r=>r.stats.mean));rows.push(['批次均值 3σ (μm)',fmt(means.sd*3)],['批次均值极差 (μm)',means.n>1?fmt(means.range):'—']);rows.push(['数据质量',qualityWarning()]);saveCsv(rows,'重复性统计.csv')};
$('csvDetail').onclick=()=>{let rows=[['文件','源文件行','原始采样序号','测点编号','原始值','原单位','换算值(μm)','状态']];for(let r of results)for(let p of r.points)rows.push([r.name,p.line,p.i,p.id,p.raw,r.unit,Number.isFinite(p.value)?p.value:'',p.use?'纳入':reasonText[p.reason]]);saveCsv(rows,'重复性测点明细.csv')};
async function loadFiles(list){
  if(!list.length||reading)return;
  const append=files.length>0&&!demo&&$('importMode').value==='append';
  if(files.length&&!demo&&!append&&!confirm('替换当前重复性数据？请先导出需要保留的结果。'))return;
  try{Input.preflight(list)}catch(e){status(e.message);return}
  const controller=new AbortController(), signal=controller.signal;
  const progress=Input.meter($('readMeter'),list,controller);
  let available=Input.MAX_CELLS, usedRows=0, offset=0, index=0;
  if(append)for(const file of files){
    usedRows+=file.rows.length;
    for(const row of file.rows)available-=row.cells.length;
  }
  reading=true;refreshBatchTools();refreshPointControls();const token=++version,previousCount=files.length;
  status('正在读取 '+list.length+' 个文件…');
  let next=[],errors=[],count=append?files.reduce((n,r)=>n+r.rows.length-r.header-1,0):0;
  const startingCount=count;
  try{
    for(const file of list){
      if(token!==version)return;
      try{
        if(next.length+(append?files.length:0)>=5000)throw Error('累计最多 5000 个文件');
        const parsed=await Input.read(file,{keepEmpty:true,signal,progress:progress(index,offset),
          maxRows:1005000-usedRows,maxCells:available});
        const r=C.fromRows(file.name,parsed.rows,parsed.delimiter);
        const n=r.rows.length-r.header-1;
        if(count+n>1000000)throw Error('累计超过 1,000,000 条，未导入此文件');
        count+=n;available-=parsed.cells;usedRows+=r.rows.length;next.push(r);
       }catch(e){
        if(signal.aborted){status('已取消导入，原工作区未替换。');return}
        errors.push({name:file.name,error:e.message||'读取失败'});
      }
      offset+=file.size;index++;
    }
    if(token!==version)return;
    if(!next.length){
      status('本次导入全部失败，原数据和统计结果保留。'+errors.map(f=>f.name+'：'+f.error).join('；'));return;
    }
    // Partial replacement must not silently discard the earlier batch.
    if(!append&&previousCount&&!demo&&errors.length&&!confirm('部分文件读取失败。仍用 '+next.length+' 个成功文件替换旧数据？')){status('已取消替换，原数据和统计结果保留。'+errors.map(f=>f.name+'：'+f.error).join('；'));return;}
    try{parseOptions()}catch(e){status('本次未导入：'+e.message+' 已保留原工作区。');return;}
    files=append?files.concat(next):next;
    failures=append?failures.concat(errors):errors;
    demo=false;
    text('source',files.length+' 个导入文件');
    status((append?'已追加 ':'已读取 ')+next.length+' / '+list.length+' 文件，新增 '+(count-startingCount).toLocaleString()+' 条，当前共 '+files.length+' 个文件'+(errors.length?'；失败 '+errors.length+' 个，请查看下方原因。':'，请核对列与单位。'));
    text('projectStatus',count>RP.LARGE?'超过 20 万条，保存时将优先分块压缩。请保留原始 CSV。':'');
    renderMaps();calculate();
  }finally{$('readMeter').hidden=true;reading=false;refreshBatchTools();refreshPointControls()}
}
$('pick').onclick=()=>$('fileInput').click();
MeasurementImport.bind({input:$('fileInput'),anchor:$('importStatus'),onFiles:loadFiles});
$('demo').onclick=()=>{if(reading)return;if(files.length&&!demo&&!confirm('载入模拟示例会替换当前实测数据，确定继续？'))return;try{parseOptions()}catch(e){status(e.message);return}let cases=[{name:'示例_A.csv',header:'测点编号,厚度(mm)',shift:0,mm:true,reverse:false},{name:'示例_B.csv',header:'厚度(mm),测点编号',shift:8,mm:true,reverse:true},{name:'示例_C.csv',header:'测点编号,厚度(μm)',shift:16,mm:false,reverse:false}];files=cases.map((c,j)=>{let s=[c.header];for(let i=1;i<=360;i++){let v=(i<100+c.shift?502:500)+(i-j*.1)*.0009+Math.sin(i*.15+j)*.03;let raw=i===25?(c.mm?'-2147.48365':'-2147483.65'):i===40?'':(c.mm?v/1000:v).toFixed(6);s.push(c.reverse?raw+','+i:i+','+raw)}return C.setupRecord(c.name,s.join('\n'))});failures=[];demo=true;text('source','模拟示例（非实测）');status('已载入 3 个模拟批次，含不同列顺序、不同单位与设备无效码。');renderMaps();calculate()};
$('clear').onclick=()=>{if(reading)return;if(files.length&&!demo&&!confirm('清空当前重复性实测数据？'))return;version++;files=[];failures=[];demo=false;text('source','未导入数据');status('请选择一个或多个测量文件。');renderMaps();calculate()};
$('calculate').onclick=calculate;for(let id of ['min','max','extra','madK','device','mad'])$(id).addEventListener('change',calculate);window.addEventListener('beforeunload',e=>{if(files.length&&!demo){e.preventDefault();e.returnValue=''}});renderMaps();calculate();
/* Save parsed source cells and their exact source-file row numbers. Results are rebuilt. */
const RP=window.MeasurementProject;
function repeatabilityProjectSnapshot(){
  parseOptions();
  if(!validPointLimit())throw Error('请先修正同测点极差上限');
  return {
    // Freeze the effective unit for mapped, unitless automatic columns. Older v1
    // readers ignore defaultUnit and would otherwise interpret these values as mm.
    defaultUnit:Input.DEFAULT_UNIT,demo,files:files.map(f=>({name:f.name,rows:f.rows,delimiter:f.delimiter,header:f.header,col:f.col,point:f.point,
      unit:f.unit==='auto'&&f.col>=0&&!C.unitFromHeader(C.columns(f)[f.col])?C.selectedUnit(f):f.unit})),
    failures:failures.map(f=>({name:f.name,error:f.error})),
    settings:{min:$('min').value,max:$('max').value,madK:$('madK').value,extra:$('extra').value,
      device:$('device').checked,mad:$('mad').checked,sync:$('sync').checked,importMode:$('importMode').value},
    view:{series:$('series').value,bounds,aligned:offsets.size>0,pointMode:$('pointMode').value,
      pointLimit:$('pointLimit').value,pointSort:$('pointSort').value,pointSearch:$('pointSearch').value}
  };
}
function validateRepeatabilityProject(p){
  const {assert,object,number,integer,string,boolean,enumeration}=RP;
  const isDemo=boolean(p.demo,'数据来源'),settings=object(p.settings,'分析设置'),view=object(p.view,'视图设置');
  assert(Array.isArray(p.files)&&p.files.length<=5000,'项目文件数超过 5000 或格式无效');
  assert(!isDemo||p.files.length>0,'模拟项目缺少数据');
  let count=0,recordCount=0;
  if(p.defaultUnit!==undefined)assert(p.defaultUnit===Input.DEFAULT_UNIT,'工程默认单位不兼容');
  let remainingCells=Input.MAX_CELLS;
  const nextFiles=p.files.map((f,i)=>{
    object(f,'文件 '+(i+1));
    assert(Array.isArray(f.rows)&&f.rows.length>=2,'文件缺少原始数据行');
    count+=f.rows.length;assert(count<=1005000,'原始记录超过 1,005,000 条');
    const header=integer(f.header,-1,f.rows.length-2,'表头位置');recordCount+=f.rows.length-header-1;assert(recordCount<=1000000,'测量数据超过 1,000,000 条');
    let prev=0;
    const rows=f.rows.map(r=>{
      object(r,'原始记录');
      assert(Array.isArray(r.cells)&&r.cells.length>0&&r.cells.length<=2000,'列数量超出允许范围（2000）');
      remainingCells-=r.cells.length;assert(remainingCells>=0,'项目超过 800 万单元格');
      const cells=r.cells.map(x=>string(x,1000000,'原始单元格'));
      // Empty rows are deliberate acquisition slots.
      const line=integer(r.line,prev+1,Number.MAX_SAFE_INTEGER,'原始文件行号');prev=line;return {cells,line};
    });
    const rec={name:string(f.name,10000,'文件名'),rows,delimiter:enumeration(f.delimiter,[',','\t',';'],'分隔符'),header};
    const n=C.columns(rec).length;rec.col=integer(f.col,-1,n-1,'测量列');rec.point=integer(f.point,-1,n-1,'测点编号列');rec.unit=enumeration(f.unit,['auto','mm','μm','nm'],'输入单位');
    // Unmarked v1 projects used mm when auto detection had no unit.
    if(p.defaultUnit===undefined && rec.unit==='auto' && rec.col>=0){
      const label=String(C.columns(rec)[rec.col]).normalize('NFKC');
      if(!/(?:μ|u|m|n)m\b|微米|毫米|纳米/i.test(label))rec.unit='mm';
    }
    return rec;
  });
  assert(Array.isArray(p.failures)&&p.failures.length<=5000,'失败记录格式无效');
  const nextFailures=p.failures.map(f=>{object(f,'失败记录');return {name:string(f.name,10000,'文件名称'),error:string(f.error,10000,'错误信息')}});
  const limit=(v,label)=>{v=string(v,100,label);assert(v===''||Number.isFinite(Number(v)),label+' 无效');return v};
  const s={min:limit(settings.min,'有效下限'),max:limit(settings.max,'有效上限'),
    madK:limit(settings.madK,'MAD 倍数'),extra:string(settings.extra,10000,'额外无效码'),
    device:boolean(settings.device,'排除已知设备码'),mad:boolean(settings.mad,'离群点筛选'),
    sync:boolean(settings.sync,'同步表头'),importMode:enumeration(settings.importMode,['append','replace'],'导入模式')};
  assert(s.min===''||s.max===''||+s.min<=+s.max,'有效范围顺序无效');assert(+s.madK>0,'MAD 倍数必须大于零');
  assert(s.extra.split(/[,，]/).map(x=>x.trim()).filter(Boolean).every(x=>Number.isFinite(C.number(x))),'额外无效码必须为数字');
  const series=string(view.series,20,'趋势批次');
  assert(series===''||/^(0|[1-9][0-9]*)$/.test(series)&&Number(series)<nextFiles.length,'趋势批次不存在');
  let nextBounds=null;
  if(view.bounds!==null){assert(Array.isArray(view.bounds)&&view.bounds.length===2,'视图范围格式无效');nextBounds=view.bounds.map(x=>number(x,'视图范围'));assert(nextBounds[0]<nextBounds[1],'视图范围顺序无效')}
  const pointLimit=limit(view.pointLimit,'同测点极差上限');
  assert(pointLimit===''||+pointLimit>=0,'同测点极差上限不能为负');
  return {demo:isDemo,files:nextFiles,failures:nextFailures,settings:s,view:{series,bounds:nextBounds,aligned:boolean(view.aligned,'曲线对齐'),
    pointMode:enumeration(view.pointMode,['id','sequence'],'同测点匹配方式'),pointLimit,pointSort:enumeration(view.pointSort,['range','sd','order'],'同测点排序'),pointSearch:string(view.pointSearch,10000,'测点搜索')}};
}
function restoreRepeatabilityProject(s){
  version++;files=s.files;failures=s.failures;demo=s.demo;selected.clear();
  for(const id of ['min','max','madK','extra','importMode'])$(id).value=s.settings[id];
  for(const id of ['device','mad','sync'])$(id).checked=s.settings[id];
  for(const id of ['pointMode','pointLimit','pointSort','pointSearch'])$(id).value=s.view[id];
  text('source',files.length?(demo?'模拟示例（非实测）':files.length+' 个导入文件'):'未导入数据');
  status('已恢复 '+files.length+' 个批次，原始行与列映射保留；同测点关系需重新确认。');
  renderMaps();calculate();
  // Chart alignment is derived afresh; do not trust serialized offsets.
  if(s.view.aligned&&!$('align').disabled)$('align').onclick();
  $('series').value=s.view.series;bounds=s.view.bounds;
  $('begin').value=bounds?bounds[0]:'';$('end').value=bounds?bounds[1]:'';
  renderLegend();draw();refreshPointControls();
}
RP.bind({module:'repeatability',saveButton:'projectSave',loadButton:'projectLoad',input:'projectInput',status:'projectStatus',
  snapshot:repeatabilityProjectSnapshot,validate:validateRepeatabilityProject,restore:restoreRepeatabilityProject,
  canOperate:()=>!reading,hasData:()=>files.length>0,download:save});
})();
