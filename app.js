const $=id=>document.getElementById(id),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'), colors=['#2265f5','#0bb497','#9556ef','#de9432','#1aaacb','#ce4684'],col=i=>colors[i%6]
const icons={up:'M12 16V3m-6 6 6-6 6 6M3 15v5h18v-5',down:'M12 3v13m-6-6 6 6 6-6M3 16v5h18v-5',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.01',set:'M3 7h5m4 0h9M3 17h11m4 0h3M8 5h4v4H8zM14 15h4v4h-4z',redo:'M20 9a8.5 8.5 0 1 0 0 6M20 3v6h-6',files:'M2 6h8l2 2h10v12H2zM5 3h6l2 2h6',line:'M3 3v18h18M6 15l5-6 4 3 6-8',grid:'M3 3h18v18H3zM9 3v18m6-18v18M3 9h18M3 15h18',cube:'M12 2l10 6v9l-10 6-10-6V8zM2 8l10 6 10-6m-10 6v9',expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',doc:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 5h5',avg:'M3 8h18M3 16h18',std:'M2 19C9 19 8 4 12 4s3 15 10 15M12 10v2m0 4v2',rep:'M4 10V6h16l-4-4m4 12v4H4l4 4',wave:'M2 12h5l3-9 4 18 3-9h5',range:'M7 20V4L3 8m4-4 4 4m6-4v16l4-4m-4 4-4-4',warn:'M12 3 2 21h20zM12 10v4m0 3h.01'}
function icon(k){return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>'}
document.querySelectorAll('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.i)))
let raw=[],groups=[],all=[],mode=0,gridIndex=0,angle=.6,pg=0,demo=true,config={rule:'标准差法',k:3,rep:'3σ',dyn:'均值极差',width:40,low:'',high:'',snake:false},timer,metrics
function msg(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3000)}
function options(a){return a.map(v=>'<option>'+esc(v)+'</option>').join('')}
function fill(id,a){let e=$(id),v=e.value;e.innerHTML=options([...new Set(a)]);if(a.includes(v))e.value=v}
function examples(){globalThis.StudioTools?.restoreMeta({});demo=true;raw=[];config.width=40;let seed=52,rand=()=>((seed=seed*16807%2147483647)/2147483647-.5)
for(let j=0;j<3;j++){let a=[];for(let i=0;i<600;i++){let v=500+.21*Math.sin(i/34)+.105*Math.cos(i/13)+.055*Math.sin(i/4)+.08*Math.sin(i/10+j*2)+(.26-j*.26)+rand()*.16+rand()*.08;if(i===[137,342,497][j])v=500+[1.48,-1.39,1.31][j];a.push({v,i:i+1})}raw.push({s:'玻璃样品 01',c:'通道 1',b:'第 '+(j+1)+' 次测量',method:'对射测厚',a})}refresh()}
function refresh(){fill('sample',raw.map(g=>g.s));filters()}
function filters(){$('conclusionFixed').checked=false;let a=raw.filter(g=>g.s===$('sample').value);fill('channel',a.map(g=>g.c));fill('batch',['全部批次',...a.filter(g=>g.c===$('channel').value).map(g=>g.b)]);interval=null;gridIndex=0;calc()}
for(let id of ['sample','channel','batch'])$(id).onchange=filters
$('remove').onchange=calc;$('showExcluded').onchange=()=>draw()
// Stream both passes in acquisition order. Only the quartile rule needs sorted values.
function stat(a,select=x=>x){
 let n=0,m=0,q=0,min=Infinity,max=-Infinity
 for(const item of a){
  const x=select(item)
  if(!Number.isFinite(x))continue
  const d=x-m
  m+=d/++n;q+=d*(x-m)
  min=Math.min(min,x);max=Math.max(max,x)
 }
 return {n,m:n?m:NaN,sd:n>1?Math.sqrt(q/(n-1)):NaN,min,max,r:n?max-min:NaN}
}
function rep(t,type=config.rep){return type.includes('极差')?t.r:parseInt(type)*t.sd}
const usedValue=p=>p.use?p.v:NaN
const excludedBeyondLimit=p=>!p.use&&Number.isFinite(p.v)&&outside(p.v)
function analyze(g){
 let l,h
 if(config.rule==='四分位距法'){
  const a=[]
  for(const p of g.a)if(Number.isFinite(p.v))a.push(p.v)
  a.sort((a,b)=>a-b)
  const q=a[Math.floor(a.length/4)],u=a[Math.floor(.75*a.length)]
  l=q-config.k*(u-q);h=u+config.k*(u-q)
 }else{
  const t=stat(g.a,p=>p.v)
  l=t.m-config.k*t.sd;h=t.m+config.k*t.sd
 }
 const remove=$('remove').checked
 g.invalid=g.bad=g.filtered=g.over=g.excludedOver=0
 for(const p of g.a){
  p.invalid=!Number.isFinite(p.v)
  p.bad=p.invalid||p.v<l||p.v>h
  p.use=!p.invalid&&(!p.bad||!remove)
  p.over=p.use&&outside(p.v)
  if(p.bad)g.bad++
  if(p.invalid)g.invalid++
  else if(!p.use){
   g.filtered++
   if(outside(p.v))g.excludedOver++
  }else if(p.over)g.over++
 }
 g.t=stat(g.a,usedValue)
 return g
}
function qualityCounts(batches){
 const counts={invalid:0,filtered:0,over:0,excludedOver:0,bad:0,included:0}
 for(const g of batches){
  counts.invalid+=g.invalid;counts.filtered+=g.filtered
  counts.over+=g.over;counts.excludedOver+=g.excludedOver
  counts.bad+=g.bad;counts.included+=g.t.n
 }
 return counts
}
let counts=qualityCounts([])
const f=v=>Number.isFinite(v)?v.toFixed(3):'—',total=a=>a.toLocaleString('zh-CN')
function table(rows){return '<table>'+rows.map((r,i)=>'<tr>'+r.map(c=>i?'<td>'+c+'</td>':'<th>'+c+'</th>').join('')+'</tr>').join('')+'</table>'}
let headers=['测量批次','有效点数','平均值','标准差','最小值','最大值','重复性','异常点'],rows,pointHead=['测量批次','采样点','厚度（μm）','横坐标','纵坐标','状态','源文件起始行','甲原值','乙原值','来源文件','行号类型','无效原因','测点编号']
function point(g,p){return [g.b,p.i,p.invalid?'无效':p.v,Number.isFinite(p.x)?p.x:'',Number.isFinite(p.y)?p.y:'',(p.invalid?'无效':p.bad?p.use?'异常保留':'异常剔除':p.over?'':'正常')+(p.over?(p.bad?' · ':'')+'超限':excludedBeyondLimit(p)?' · 原值越限待复核':''),p.row??'',p.original??'',p.original2??'',g.file||'示例',g.mapping?.physical?'物理行':g.mapping?'旧工程非空行':'—',p.reason||'',p.id??'']}
let interval=null,maxPoints=0,brush=null
const limited=()=>config.low!==''||config.high!==''
const outside=v=>(config.low!==''&&v<+config.low)||(config.high!==''&&v>+config.high)
function scopeLabel(){return interval?'采样点 '+interval[0]+'–'+interval[1]:'全部测点'}
function applyInterval(first,last){
  if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last>maxPoints||first>last){
    msg('请输入 1 至 '+maxPoints+' 内的整数，起点不能超过终点');return
  }
  interval=first===1&&last===maxPoints?null:[first,last]
  calc()
}
$('applyPt').onclick=()=>applyInterval(+$('fromPt').value,+$('toPt').value)
$('resetPt').onclick=()=>{interval=null;calc()}
function inspectReadings(index){
  if(!limited()){settings();return}
  $('show').selectedIndex=index
  resetReadingSearch();details()
  $('show').scrollIntoView({block:'center'});$('show').focus({preventScroll:true})
}
$('inspect').onclick=()=>inspectReadings(2)
$('inspectExcluded').onclick=()=>inspectReadings(5)
function calc(){
  const chosen=raw.filter(g=>g.s===$('sample').value&&g.c===$('channel').value&&(!$('batch').selectedIndex||g.b===$('batch').value))
  maxPoints=chosen.reduce((n,g)=>Math.max(n,g.a.length),0)
  const [start,end]=interval||[1,maxPoints]
  $('fromPt').value=start;$('toPt').value=end
  $('fromPt').max=$('toPt').max=maxPoints
  $('resetPt').disabled=!interval
  $('scope').textContent=interval?scopeLabel():'全部测点'
  groups=chosen.map(g=>analyze({...g,full:g.a,a:interval?g.a.slice(start-1,end):g.a}))
all=groups.flatMap(g=>g.a)
counts=qualityCounts(groups)
const t=stat(all,usedValue),{bad,invalid,filtered,over:o,excludedOver}=counts
const means=groups.filter(g=>g.t.n).map(g=>g.t.m),dyn=means.length>1?rep(stat(means),config.dyn):NaN
$('source').textContent=demo?'示例数据':raw.length+' 组数据'
metrics=[['平均厚度',f(t.m),'avg','#2668f4'],['标准差',f(t.sd),'std','#09a68b'],['合并测点 '+config.rep,f(rep(t)),'rep','#8455e9'],['动态重复性',f(dyn),'wave','#178bce'],['极差',f(t.r),'range','#5669df'],['异常点',total(bad),'warn','#ef7b26']]
$('stats').innerHTML=metrics.map(([n,v,k,c],i)=>'<article><div class="row muted"><span class=badge style="--c:'+c+';--bg:'+c+'15">'+icon(k)+'</span>'+n+'</div><div class=number>'+v+'<small>'+(i===5?'个':'μm')+'</small></div></article>').join('')
rows=groups.map(g=>[g.b,g.t.n,...[g.t.m,g.t.sd,g.t.min,g.t.max,rep(g.t)].map(f),g.bad]);$('compare').innerHTML=table([headers,...rows.map((r,i)=>['<i style="background:'+col(i)+'"></i>'+esc(r[0]),...r.slice(1)]),...(groups.length>1?[['合并统计',t.n,...[t.m,t.sd,t.min,t.max,rep(t)].map(f),bad]]:[])])
$('inspect').textContent=limited()?'纳入点超限（'+total(o)+'）':'设置厚度限值'
$('inspect').className=o?'warn':''
$('excludedNotice').hidden=!excludedOver
$('excludedSummary').textContent=excludedOver?'另有 '+total(excludedOver)+' 个被剔除的读数超出厚度限值，未计入合格性统计。请核对原始记录。':''
$('result').textContent=t.n?(interval?scopeLabel()+'，':'')+'分析 '+means.length+' 批'+(means.length<groups.length?'（另有 '+(groups.length-means.length)+' 批无有效点）':'')+'，纳入 '+total(t.n)+' 点，平均厚度 '+f(t.m)+' μm，范围 '+f(t.min)+' 至 '+f(t.max)+' μm。\n'+(means.length>1?'动态重复性（'+config.dyn+'）为 '+f(dyn)+' μm。':'至少需要两次有效测量才能计算动态重复性。')+(config.low===''&&config.high===''?'未设置厚度限值，暂不判定合格性。':'纳入统计的测点中有 '+o+' 个超出厚度限值，限内比例 '+(100*(t.n-o)/t.n).toFixed(2)+'%；未纳入 '+(invalid+filtered)+' 点不作合格判定。'):'没有有效测点，请核对数据列或分析参数。'
$('quality').textContent=scopeLabel()+'　｜　总测点 '+total(all.length)+'　｜　纳入 '+total(t.n)+' ('+(all.length?(100*t.n/all.length).toFixed(1):'0')+'%)　｜　无效值 '+total(invalid)+'　｜　统计离群剔除 '+total(filtered)+'　｜　异常保留 '+total(bad-invalid-filtered)+(limited()?'　｜　纳入点超限 '+total(o)+'　｜　剔除点越限 '+total(excludedOver):'');$('foot').textContent=scopeLabel()+' · 合并测点波动 '+config.rep+'（包含样品形貌） · 批次均值动态重复性 '+config.dyn
renderTestConclusion();globalThis.Retest?.reset();resetReadingSearch();details();tab(mode);globalThis.StudioTools?.refresh();globalThis.FieldLab?.refresh();globalThis.Review?.refresh()}

// The report's dedicated 3σ criterion is independent from thickness limits
// and the user-selected pooled/batch-mean repetition metrics.
let testConclusion=null
function buildTestConclusion(groups){
  const limit=$('conclusionLimit'), context=$('conclusionContext')
  const {included,over,excludedOver}=counts
  let thick=limited()?'厚度限值（'+(config.low||'不限')+' 至 '+(config.high||'不限')+' μm）：'+(included?over+' 个纳入点超限，限内比例 '+(100*(included-over)/included).toFixed(2)+'%；未纳入点不判定。':'无纳入点，不作限值判定。'):'未设置厚度限值，不判定厚度合格性。'
  if(excludedOver)thick+=' 另有 '+excludedOver+' 个剔除点原值越限，需核对来源并评估是否复测。'
  const result=ThicknessConclusion.build(groups,{sample:$('sample').value,channel:$('channel').value,scope:scopeLabel(),demo,fixed:$('conclusionFixed').checked,limit:limit.value,badInput:!!limit.validity?.badInput,context:context.value,thicknessText:thick})
  const notices=groups.flatMap(g=>{
    const m=g.mapping;
    if(!m)return [];
    const codes=parseCodes(m.codes),otherCodes=parseCodes(m.codesB??m.codes);
    return Input.warnings({name:g.b,column:m.column,second:m.second,unit:m.unit,unit2:m.unitB||m.unit,
      total:g.a.length,valid:g.t.n,invalid:g.invalid,excluded:g.filtered,
      custom:Input.CODES[m.unit].some(code=>!codes.includes(code))||!!m.second&&Input.CODES[m.unitB||m.unit].some(code=>!otherCodes.includes(code))});
  });
  if(groups.some(g=>g.mapping&&!g.mapping.physical))notices.unshift('旧工程仅保留记录顺序，不能还原已忽略的空行，请核对原文件')
  const retained=counts.bad-counts.invalid-counts.filtered;
  if(retained)notices.unshift('已保留 '+retained+' 个统计异常点，请复核原始值');
  const warning=Input.summary(notices);
  if(warning)result.summary+='\n'+warning;
  return {result,warning}
}
function renderTestConclusion(){
  if(typeof ThicknessConclusion==='undefined')return
  const {result,warning}=buildTestConclusion(groups)
  testConclusion=result
  Input.display($('measurementWarning'),warning)
  $('result').textContent=testConclusion.summary
  $('conclusionEvidence').innerHTML=table([testConclusion.headers,...testConclusion.evidence.map(row=>row.map(esc))])
  $('conclusionStatus').textContent=testConclusion.limit.status==='invalid'?'请输入非负有限数值，或留空。无效限值不会产生判定。':'3σ 上限与厚度上下限独立；等于上限视为限内（按未四舍五入数值）。'
  $('copyConclusion').disabled=!groups.length
  $('copyEvidence').disabled=!groups.length
}
async function copyReportText(text){
  try{await navigator.clipboard.writeText(text);msg('已复制，可直接粘贴到 PPT 或报告')}
  catch(_){const box=document.createElement('textarea');box.value=text;box.setAttribute('readonly','');box.style.cssText='position:fixed;left:-9999px;top:0';document.body.append(box);box.select();let ok=false;try{ok=document.execCommand('copy')}catch(_){}box.remove();if(ok)msg('已复制');else{modal('复制测试内容','<p>当前浏览器阻止剪贴板访问。请选中下方文本后手动复制。</p><textarea id=copyFallback readonly style="width:100%;min-height:230px;padding:10px"></textarea>');$('copyFallback').value=text;$('copyFallback').select()}}
}
$('conclusionLimit').oninput=renderTestConclusion
$('conclusionContext').oninput=renderTestConclusion
$('conclusionFixed').onchange=renderTestConclusion
$('copyConclusion').onclick=()=>testConclusion&&copyReportText(reportView().summary)
$('copyEvidence').onclick=()=>testConclusion&&copyReportText([testConclusion.headers,...reportView().testConclusion.evidence].map(row=>row.map(v=>String(v).replace(/[\r\n\t]/g,' ')).join('\t')).join('\n'))

// One cursor per page, including when filters leave sparse matches.
let readingPages=null, readingQuery=null, visibleReadings=[]
function resetReadingSearch(){
  readingQuery=null
  $('readingNumber').value=''
  $('readingError').textContent=''
  pg=0
}
function indexReadings(only){
  const match=[()=>true,p=>p.bad,p=>p.over,p=>p.invalid,p=>p.use,excludedBeyondLimit][only]
  const query=readingQuery
  const starts=[]
  // A retest run is a contiguous slice in one analysed batch, even when
  // several files have identical point numbers and physical source rows.
  if(query?.group){
    const j=groups.indexOf(query.group),n=j<0?0:query.n
    for(let k=0;k<n;k+=100)starts.push([j,query.start+k])
    return {groups,only,query,matches:()=>true,starts,n}
  }
  const matches=p=>(!query||p[query.key]===query.number)&&match(p)
  let n=0
  groups.forEach((g,j)=>{
    // Unfiltered pages can be indexed without walking every reading.
    if(!only&&!query){
      for(let k=(100-n%100)%100;k<g.a.length;k+=100)starts.push([j,k])
      n+=g.a.length
    }else{
      for(let k=0;k<g.a.length;k++)if(matches(g.a[k])){
        if(n%100===0)starts.push([j,k])
        n++
      }
    }
  })
  return {groups,only,query,matches,starts,n}
}
function details(){
  const only=$('show').selectedIndex
  if(readingPages?.groups!==groups||readingPages.only!==only||readingPages.query!==readingQuery)
    readingPages=indexReadings(only)
  const {matches,starts,n}=readingPages,limit=Math.max(1,starts.length)
  pg=Math.max(0,Math.min(limit-1,pg))
  const rows=[pointHead],size=Math.min(100,n-pg*100)
  visibleReadings=[]
  $('readingTrace').hidden=true
  $('readingTrace').innerHTML=''
  if(n){
    const [first,offset]=starts[pg]
    outer:for(let j=first;j<groups.length;j++){
      const g=groups[j]
      for(let k=j===first?offset:0;k<g.a.length;k++){
        const p=g.a[k]
        if(!matches(p))continue
        const row=point(g,p).map(esc)
        row[1]='<button class="trace-point" data-index="'+visibleReadings.length+'" title="查看相邻读数" aria-label="查看采样点 '+row[1]+' 的相邻读数">'+row[1]+'</button>'
        row[5]='<span class="reading-state '+(p.invalid?'invalid':p.over||excludedBeyondLimit(p)?'over':p.bad?'bad':'')+'">'+row[5]+'</span>'
        rows.push(row)
        visibleReadings.push({g,k})
        if(visibleReadings.length===size)break outer
      }
    }
  }else rows.push([(only===2||only===5)&&!limited()?'请先设置厚度限值':'当前区间和筛选条件下没有匹配测点'])
  $('detail').innerHTML=table(rows)
  $('detail').scrollTop=0
  $('openRetest').textContent=readingQuery?.group?'返回复测清单':'复测清单'
  $('page').textContent=(readingQuery?readingQuery.label+' '+readingQuery.number+' · ':'')+total(n)+' 点 · '+(pg+1)+' / '+limit
  $('prev').disabled=!pg
  $('next').disabled=pg>=limit-1
  $('pageNumber').max=limit
  $('pageNumber').value=pg+1
  $('pageGo').disabled=limit===1
}
function locateRetestRun(group,run){
  resetReadingSearch()
  $('show').selectedIndex=0
  const {first,last,start,n,focus}=run
  readingQuery={group,start,n,label:group.b+' · 采样点',number:n===1?first.i:first.i+'–'+last.i}
  const offset=focus.i-first.i
  pg=Math.floor(offset/100)
  details()
  traceReading(offset%100)
}
function traceReading(index){
  const item=visibleReadings[index]
  if(!item)return
  const {g,k}=item
  const rows=[['采样点','测点编号','厚度（μm）','状态','起始行','甲原值','乙原值','无效原因']]
  for(let i=Math.max(0,k-2);i<=Math.min(g.a.length-1,k+2);i++){
    const cells=point(g,g.a[i]).map(esc)
    rows.push([1,12,2,5,6,7,8,11].map(j=>i===k?'<mark>'+cells[j]+'</mark>':cells[j]))
  }
  const box=$('readingTrace')
  box.innerHTML='<div class="row"><strong>采样点 '+esc(g.a[k].i)+' · 前后各至多 2 点</strong><button id="closeTrace">收起</button></div><small>'+
    esc([g.b,g.file||'示例',point(g,g.a[k])[10]].join(' · '))+' · 当前分析区间内，含未通过明细筛选的读数</small><div class="scroll">'+table(rows)+'</div>'
  box.hidden=false
  const trigger=$('detail').querySelector('[data-index="'+index+'"]')
  $('closeTrace').onclick=()=>{box.hidden=true;trigger?.focus()}
  $('closeTrace').focus({preventScroll:true})
  box.scrollIntoView({block:'nearest'})
}
$('detail').onclick=e=>{
  const button=e.target.closest('.trace-point')
  if(button)traceReading(Number(button.dataset.index))
}
$('readingSearch').onsubmit=e=>{
  e.preventDefault()
  const number=Number($('readingNumber').value)
  if(!Number.isSafeInteger(number)||number<1){
    $('readingError').textContent='请输入正整数'
    return
  }
  const byRow=$('readingKey').selectedIndex===1
  readingQuery={key:byRow?'row':'i',label:byRow?'起始行':'采样点',number}
  $('readingError').textContent=''
  pg=0
  details()
}
$('clearReading').onclick=()=>{resetReadingSearch();details()}
$('pageForm').onsubmit=e=>{
  e.preventDefault()
  const page=Number($('pageNumber').value)
  if(Number.isInteger(page)&&page>=1&&page<=Number($('pageNumber').max)){pg=page-1;details()}
}
$('prev').onclick=()=>{pg--;details()};$('next').onclick=()=>{pg++;details()};$('show').onchange=()=>{
  if(readingQuery?.group)resetReadingSearch()
  pg=0;details()
}
const cv=$('plot'),ctx=cv.getContext('2d');let hover,drag
function tab(m){mode=m;brush=null;drag=null;$('selection').hidden=true;$('guide').hidden=!!m;cv.style.cursor=m===2?'grab':'crosshair';document.querySelectorAll('.tabs button').forEach((b,i)=>b.classList.toggle('active',m===i));gridIndex=Math.max(0,Math.min(gridIndex,groups.length-1))
$('legend').innerHTML=m?'<select id=which aria-label="图形批次">'+options(groups.map(g=>g.b))+'</select><span id=scale></span>':groups.map((g,i)=>'<span><i style="background:'+col(i)+'"></i>'+esc(g.b)+'</span>').join('')+'<span><b style="color:#ef7625">●</b> 异常点</span>'
if(m){$('which').selectedIndex=gridIndex;$('which').onchange=()=>{gridIndex=$('which').selectedIndex;draw()}}
draw()}
function draw(exportScale=0){let W=cv.clientWidth,H=cv.clientHeight,d=typeof exportScale==='number'&&exportScale>0?exportScale:devicePixelRatio||1;if(W<100||H<100)return;cv.width=W*d;cv.height=H*d;ctx.scale(d,d);ctx.font='13px Microsoft YaHei, sans-serif';ctx.fillStyle='#60738e';hover=null;$('tip').hidden=true
let g=groups[gridIndex],L=78,R=W-18,T=30,B=H-32
function line(x,y,X,Y,c='#e3eaf3'){ctx.strokeStyle=c;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke()}
if(!mode){let showExcluded=$('showExcluded').checked;$('hint').textContent='横轴为原始采样点序号 · '+(showExcluded?'显示已剔除离群点':'仅按纳入统计的值缩放');let t=stat(all,showExcluded?p=>p.v:usedValue),n=groups.reduce((m,g)=>Math.max(m,g.a.length),2);if(!t.n){ctx.fillText('没有可绘制的有效测点',10,60);return}
let step=Math.max(.00001,t.r/6),base=10**Math.floor(Math.log10(step));step=base*[1,2,2.5,5,10].find(k=>k>=step/base)
let lo=Math.floor(t.min/step)*step,hi=Math.ceil(t.max/step)*step;if(hi-lo<step){hi+=step;lo-=step}
let X=i=>L+i*(R-L)/(n-1),Y=v=>B-(v-lo)*(B-T)/(hi-lo)
ctx.fillText('厚度 (μm)',5,14);ctx.textAlign='right';ctx.setLineDash([4,4]);for(let i=0;i<=Math.round((hi-lo)/step);i++){let v=lo+i*step;line(L,Y(v),R,Y(v));ctx.fillText(v.toFixed(Math.max(1,Math.ceil(-Math.log10(step))+1)),L-10,Y(v)+4)}
ctx.setLineDash([])
const origin=interval?interval[0]:1
let count=Math.min(n-1,Math.max(1,Math.floor((R-L)/86)));ctx.textAlign='center'
for(let i=0;i<=count;i++){
  let k=Math.round((n-1)*i/count)
  if(k===0||groups.some(g=>g.a.length>k))ctx.fillText(k+origin,X(k),B+23)
}
ctx.setLineDash([7,4])
for(const [name,v] of [['下限',config.low],['上限',config.high]]){
  if(v===''||+v<lo||+v>hi)continue
  line(L,Y(+v),R,Y(+v),'#cb4655')
  ctx.fillStyle='#ab2334';ctx.textAlign='right'
  ctx.fillText(name+' '+v,R,Math.max(15,Y(+v)-5))
}
ctx.setLineDash([])
groups.forEach((g,j)=>{ctx.lineWidth=1.8;ctx.strokeStyle=col(j);ctx.beginPath();let last=false
for(let i=0;i<g.a.length;){
 if(!g.a[i].use){last=false;i++;continue}
 const start=i,px=Math.floor(X(i));let min=i,max=i
 while(++i<g.a.length&&g.a[i].use&&Math.floor(X(i))===px){
  if(g.a[i].v<g.a[min].v)min=i
  if(g.a[i].v>g.a[max].v)max=i
 }
 const value=Y(g.a[start].v)
 if(last)ctx.lineTo(X(start),value);else ctx.moveTo(X(start),value)
 if(g.a.length<60||(!last&&!g.a[i]?.use&&i===start+1)){ctx.fillStyle=col(j);ctx.fillRect(X(start)-2,value-2,4,4)}
 if(i>start+1)for(const k of [Math.min(min,max),Math.max(min,max),i-1])ctx.lineTo(X(k),Y(g.a[k].v))
 last=true
}
ctx.stroke()
g.a.forEach((p,i)=>{if(!p.bad||p.invalid||(!showExcluded&&!p.use))return;ctx.fillStyle='#ff812b';ctx.beginPath();ctx.arc(X(i),Y(p.v),5,0,7);ctx.fill();ctx.strokeStyle='white';ctx.stroke()})})
hover=(x,y)=>{let i=Math.round((x-L)/(R-L)*(n-1));if(i<0||i>=n)return '';return '采样点 '+(i+origin)+groups.map(g=>{let p=g.a[i];return p?'\n'+g.b+'　'+(p.invalid?'无效（原值 '+(p.original??'—')+'）':f(p.v)+(p.bad?(p.use?' μm（异常保留）':' μm（已剔除）') :' μm')+(p.over?'（超限）':excludedBeyondLimit(p)?'（原值越限待复核）':'')):''}).join('')};return}
if(!g){ctx.fillText('没有当前批次',10,60);return}let xy=g.full.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)),axis=k=>[...new Set(g.full.map(p=>p[k]))].sort((a,b)=>a-b),xs=xy?axis('x'):[],ys=xy?axis('y'):[],nx=xy?xs.length:Math.min(config.width,g.full.length),ny=xy?ys.length:Math.ceil(g.full.length/nx)
$('hint').textContent=(xy?'按坐标排序，等距显示':'按采样顺序重排，仅示意')+' · '+nx+' 列 × '+ny+' 行'+(mode===2?' · 拖动旋转':'')
let t=g.t;$('scale').innerHTML='';if(!t.n||nx*ny>5000000){ctx.fillText(!t.n?'没有有效数据':'坐标过于稀疏，请取消坐标映射',10,60);return}
let xm=new Map(xs.map((v,i)=>[v,i])),ym=new Map(ys.map((v,i)=>[v,i])),data=new Map()
let duplicates=0
for(const p of g.a){
 const i=p.i-1,j=Math.floor(i/nx)
 const key=xy?ym.get(p.y)*nx+xm.get(p.x):config.snake&&j%2?j*nx+nx-1-i%nx:i
 const prev=data.get(key)
 if(prev)duplicates++
 if(!prev||!prev.use)data.set(key,p)
 else if(p.use){const count=(prev.count||1)+1;data.set(key,{...prev,count,v:prev.v+(p.v-prev.v)/count})}
}
if(duplicates)$('hint').textContent+=' · 重复坐标 '+duplicates+' 点，图示取有效均值'
let z=p=>t.r?(p.v-t.min)/t.r:.5,color=p=>'hsl('+(240-240*z(p))+' 80% 51%)'
$('scale').innerHTML=f(t.min)+' <i style="width:130px;height:10px;background:linear-gradient(90deg,blue,cyan,lime,yellow,red)"></i>'+f(t.max)+' μm'
if(mode===1){let w=(W-65)/nx,h=(H-34)/ny;ctx.fillText(xy?'纵坐标':'行',0,14);ctx.textAlign='right';for(let j=0;j<ny;j+=Math.ceil(ny/8))ctx.fillText(xy?ys[j]:j+1,53,18+h*(j+.5),50);ctx.textAlign='center';for(let i=0;i<nx;i+=Math.ceil(nx/(W/80)))ctx.fillText(xy?xs[i]:i+1,60+w*(i+.5),H-3,55)
for(let [i,p] of data)if(p.use){ctx.fillStyle=color(p);ctx.fillRect(60+i%nx*w,14+Math.floor(i/nx)*h,w+.35,h+.35)}
hover=(x,y)=>{let i=Math.floor((x-60)/w),j=Math.floor((y-14)/h),p=data.get(j*nx+i);return i>=0&&i<nx&&p?(p.count?p.count+' 点均值':'采样点 '+p.i)+'　'+(p.use?f(p.v)+' μm':'已剔除')+'\n'+(xy?'横坐标 '+p.x+'　纵坐标 '+p.y:'列 '+(i+1)+'　行 '+(j+1)):''}
}else{if(nx<2||ny<2){ctx.fillText('三维表面至少需要两行两列，请调整每行点数或坐标。',5,50);return}
let ca=Math.cos(angle),sa=Math.sin(angle),s=Math.min(W*.32,H*.99),project=(i,j,p)=>{let a=i/(nx-1)-.5,b=j/(ny-1)-.5,r=a*sa+b*ca;return [W/2+s*(a*ca-b*sa),H*.69+r*H*.4-z(p)*H*.37,r]},faces=[],dx=Math.ceil(nx/180),dy=Math.ceil(ny/180)
for(let j=0;j<ny-1;j+=dy)for(let i=0;i<nx-1;i+=dx){let u=Math.min(nx-1,i+dx),v=Math.min(ny-1,j+dy),pts=[[i,j],[u,j],[u,v],[i,v]],ps=pts.map(([x,y])=>data.get(y*nx+x));if(ps.every(p=>p?.use))faces.push([pts.map(([x,y],k)=>project(x,y,ps[k])),color({v:ps.reduce((a,p)=>a+p.v,0)/4})])}
faces.sort((a,b)=>a[0][0][2]-b[0][0][2]);ctx.lineWidth=.65;for(let [pts,c] of faces){ctx.beginPath();for(let [x,y] of pts)ctx.lineTo(x,y);ctx.closePath();ctx.fillStyle=c;ctx.fill();ctx.strokeStyle='#18345d55';ctx.stroke()}if(!faces.length)ctx.fillText('缺少连续有效网格，无法生成表面',10,40);if(dx+dy>2)$('hint').textContent+=' · 抽样显示'}}
const clampX=x=>Math.min(cv.clientWidth-18,Math.max(78,x))
function atPoint(x){
 const length=interval?interval[1]-interval[0]+1:maxPoints
 return (interval?interval[0]:1)+Math.round((clampX(x)-78)/(cv.clientWidth-96)*(length-1))
}
cv.onpointerdown=e=>{
 if(e.button!==0||!e.isPrimary||mode===1)return
 if(mode===2)drag=e.clientX
 else{
   if(e.offsetX<78||e.offsetX>cv.clientWidth-18||e.offsetY<30||e.offsetY>cv.clientHeight-32)return
   brush=e.offsetX
 }
 cv.setPointerCapture(e.pointerId)
}
cv.onpointercancel=cv.onlostpointercapture=()=>{brush=null;drag=null;$('selection').hidden=true}
cv.onpointerup=e=>{
 const x=brush;cv.onpointercancel()
 if(mode||x===null||Math.abs(x-e.offsetX)<6)return
 applyInterval(atPoint(Math.min(x,e.offsetX)),atPoint(Math.max(x,e.offsetX)))
}
cv.onpointermove=e=>{if(brush!==null){
 const x=clampX(e.offsetX),s=$('selection')
 s.hidden=false;s.style.left=Math.min(x,brush)+'px';s.style.width=Math.abs(x-brush)+'px'
 $('tip').hidden=true;return
}if(mode===2&&drag!=null){angle+=(e.clientX-drag)*.012;drag=e.clientX;draw();return}let t=$('tip');t.textContent=hover?.(e.offsetX,e.offsetY)||'';t.hidden=!t.textContent;t.style.left=Math.max(0,Math.min(cv.clientWidth-t.offsetWidth,e.offsetX+14))+'px';t.style.top=Math.max(0,Math.min(cv.clientHeight-t.offsetHeight,e.offsetY))+'px'}
cv.onpointerleave=()=>$('tip').hidden=true
function fullscreen(){if(document.fullscreenElement)document.exitFullscreen();else $('chart').requestFullscreen().catch(()=>msg('当前浏览器不支持全屏'))}
function modal(title,body,btn,action){let m=$('modal');m.innerHTML='<h2>'+title+'</h2>'+body+'<div class=end style="display:flex;gap:10px"><button onclick="this.closest(\'dialog\').close()">关闭</button>'+(btn?'<button class=primary id=ok>'+btn+'</button>':'')+'</div>';if(btn)$('ok').onclick=action;if(!m.open)m.showModal()}
function field(id,n,a,v){return '<label>'+n+(a?'<select id="'+id+'">'+options(a).replace('<option>'+esc(v)+'</option>','<option selected>'+esc(v)+'</option>')+'</select>':'<input id="'+id+'" value="'+esc(v)+'">')+'</label>'}
function settings(){let c=config;modal('分析参数','<div class=fields>'+field('rule','异常识别方法',['标准差法','四分位距法'],c.rule)+field('k','阈值倍数',null,c.k)+field('rep','重复性',['3σ','6σ','极差'],c.rep)+field('dyn','动态重复性',['均值极差','3σ（批次均值）','6σ（批次均值）'],c.dyn)+field('low','厚度下限（μm，可留空）',null,c.low)+field('high','厚度上限（μm，可留空）',null,c.high)+field('width','无坐标时每行点数',null,c.width)+'</div><label class=inline><input type=checkbox id=snake '+(c.snake?'checked':'')+'>蛇形扫描（偶数行反向）</label><p>异常点按批次独立识别。超限点只统计已纳入的测点，等于限值视为限内。限值不参与离群剔除。请先确认离群点并非真实厚度变化。</p>','应用并计算',()=>{let b={};for(let k in c)b[k]=k==='snake'?$('snake').checked:$(k).value.trim();b.k=+b.k;b.width=+b.width;if(!Number.isInteger(b.width)||b.width<1||!Number.isFinite(b.k)||b.k<=0||!Number.isFinite(+b.low)||!Number.isFinite(+b.high)||b.low&&b.high&&+b.low>+b.high)return msg('请检查阈值、点数和厚度上下限');config=b;$('modal').close();calc()})}
function help(){modal('使用说明','<p>导入一个或多个 CSV，核对表头、厚度列和单位。相同样品与通道的文件可按批次对比。已换算的厚度可直接选取，原始距离需按设备标定关系换算。</p><p>在曲线上横向拖选，或填写起止序号后点击“分析区间”。各批次按原始序号截取（含两端），区间内重新识别异常并计算指标，三种报告同步更新。切换样品、通道或批次后恢复全部。空间图保留原网格，选区外留空。</p><p>标准差使用样本公式（分母为点数减一）。顶部合并测点波动包含样品形貌变化，不等同于测量系统重复性，单次结果见对比表。动态重复性基于各批次均值，每批等权，需要相同测量区域与条件。破折号表示数据不足。</p><p>按原始批次均值 ± 阈值倍数 × 标准差，或上下四分位数向外扩展阈值倍数 × 四分位距识别异常。空值、非数值和设备错误码始终排除。橙点保留原位置供复查；勾选“显示已剔除离群点”可在趋势图查看。无效原值见明细。</p><p>二维和三维图显示单批次，空白代表缺失或剔除。同一坐标以纳入统计的有效读数均值绘图。无坐标时请设置扫描行宽。启用本机草稿会在浏览器留存测厚数据，请及时导出、妥善保管。</p>')}
function manage(){modal('数据管理',raw.map((g,i)=>'<div class=row style="margin:12px 0"><div class=grow style="overflow-wrap:anywhere">'+esc(g.b)+'<br><small>'+esc([g.s,g.c,g.method,g.file,g.a.length+' 点'].filter(Boolean).join(' · '))+'</small></div><button onclick="del('+i+')" '+(raw.length===1?'disabled':'')+'>移除</button></div>').join(''),'恢复示例数据',()=>{if(demo||confirm('清空当前数据并恢复示例？')){examples();$('modal').close()}})}
function del(i){raw.splice(i,1);refresh();manage()}

const Input=MeasurementInput;
const deviceCodes=Object.fromEntries(Object.entries(Input.CODES).map(([unit,codes])=>[unit,codes.join(',')]));
function parseCodes(value){let parts=value.split(/[,，]/).map(v=>v.trim()).filter(Boolean);if(parts.some(x=>!Number.isFinite(Number(x))))throw Error('设备错误码必须是数字，以逗号分隔');return parts.map(Number)}
function measurementNumber(value,codes){let t=String(value??'').trim();if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(t)||!Number.isFinite(Number(t)))return NaN;let n=Number(t);return codes.includes(n)?NaN:n}
function getMappingHeaders(f){return f.h<0?f.a[0].map((v,j)=>'列 '+(j+1)):f.a[f.h]}
function normalizeHeader(v){return String(v).trim().normalize('NFKC').toLowerCase().replace(/\s+/g,'')}
function syncMapping(i){
  let source=files[i];if(!Number.isInteger(source.h)||source.h< -1||source.h>=source.a.length)return;let headers=getMappingHeaders(source),keys=['v','v2','s','c','run','x','y','pid'],applied=0,skips=[];
  for(let j=0;j<files.length;j++){if(j===i)continue;let target=files[j],targetHeaders=getMappingHeaders(target),updates={},conflict=false;
    if(!$('v'+j)||!targetHeaders||target.h< -1){skips.push(target.name);continue}
    for(let key of keys){let idx=$ (key+i).selectedIndex-(key==='v'?0:1);
      if(idx<0){updates[key]=0;continue}
      let label=normalizeHeader(headers[idx]),matches=targetHeaders.map((v,n)=>normalizeHeader(v)===label?n:-1).filter(n=>n>=0);
      if(!label||matches.length!==1||headers.filter(v=>normalizeHeader(v)===label).length!==1){conflict=true;break}
      updates[key]=matches[0]+(key==='v'?0:1)
    }
    if(conflict){skips.push(target.name);continue}
    for(let key of keys)$(key+j).selectedIndex=updates[key];
    for(let key of ['unit','unitB','formula','base','code','codeB','ch']){
      if(!$(key+j)||!$(key+i))continue
      $(key+j).value=$(key+i).value
      if(key==='unit'||key==='unitB')$(key+j).onchange?.()
    }
    applied++
  }
  $('syncStatus').textContent='已同步 '+applied+' 个文件的列、单位、通道和换算设置（不改批次名）。'+(skips.length?'需手动核对：'+skips.join('、'):'');
}
let files=[],pendingRead=null
function imports(folder=false){pendingRead?.abort();files=[];modal('导入测量数据','<input type=file multiple accept=".csv,.txt,.tsv" hidden id=pick><button class=drop onclick="$(\'pick\').click()">点击选择或拖入 CSV 文件（支持多选）</button><p>自动识别中文编码及逗号、制表符、分号分隔的数据。'+(demo?'导入后会替换示例数据。':'新批次将追加到当前数据。')+'</p><div class="measurement-meter" id="readMeter" hidden><span role="status"></span><progress aria-label="文件读取进度"></progress><button type="button">取消导入</button></div><div id=mapping></div>');$('pick').onchange=e=>read(e.target.files)
  if(folder){
    const picker=$('pick')
    picker.setAttribute('webkitdirectory','')
    picker.onchange=()=>{
      const csv=Array.from(picker.files).filter(f=>/\.(csv|txt|tsv)$/i.test(f.name))
      if(!csv.length){$('mapping').textContent='目录内没有 CSV、TXT 或 TSV 文件';return}
      csv.sort((a,b)=>a.webkitRelativePath.localeCompare(b.webkitRelativePath,'zh-CN',{numeric:true}))
      read(csv)
    }
    picker.click()
  }
  $('modal').onclose=()=>{if(!$('modal').open){pendingRead?.abort();files=[]}}
}
document.ondragover=e=>e.preventDefault();document.ondrop=e=>{e.preventDefault();imports();read(e.dataTransfer.files)}
const thick=/厚度|测厚|thick|膜厚|厚差/i
async function read(list){
  if(!list.length)return;
  pendingRead?.abort();
  const controller=pendingRead=new AbortController(), signal=controller.signal;
  const box=$('mapping'),meter=$('readMeter'),selection=Array.from(list);
  files=[];box.textContent='';
  try{
    Input.preflight(selection);
    const progress=Input.meter(meter,selection,controller), staged=[];
    let offset=0, cells=Input.MAX_CELLS, rows=1005000-(demo?0:raw.reduce((n,g)=>n+g.a.length,0));
    for(const [i,file] of selection.entries()){
      let parsed;
      try{parsed=await Input.read(file,{plain:true,keepEmpty:true,maxCells:cells,maxRows:rows,signal,progress:progress(i,offset)})}
      catch(e){throw Error(file.name+' · '+e.message)}
      if(signal.aborted)return;
      const a=parsed.rows;
      cells-=parsed.cells;rows-=a.length;offset+=file.size;
      let h=a.slice(0,80).findIndex(r=>r.some(v=>thick.test(v))&&r.length>1);
      if(h<0)h=a.slice(0,80).findIndex(r=>r.some(v=>/dist|距离|通道|CH\d|测量值/i.test(v)));
      staged.push({name:file.webkitRelativePath||file.name,a,lines:parsed.lines,h:h<0&&Input.numericStart(a[0],a[1])?-1:Math.max(0,h)});
    }
    files=staged;
box.innerHTML='<div class=fields>'+field('sn','默认样品名称',null,demo?'玻璃样品 01':$('sample').value)+field('method','测量方式',['对射测厚','白光干涉测厚','光谱共焦','其他测厚'],'对射测厚')+'</div>'+files.map((f,i)=>'<details '+(!i?'open':'')+'><summary>'+esc(f.name)+'</summary>'+field('head'+i,'表头记录序号（保留内部空行，0 表示无表头）',null,f.h+1)+'<div id="map'+i+'"></div></details>').join('')+'<p id=syncStatus role=status></p><p id=err style="color:#bd4522"></p><button class=primary id=load>确认导入并计算</button>'
files.forEach((f,i)=>{mapFile(i);$('head'+i).onchange=()=>mapFile(i)});$('load').onclick=loadFiles
  }catch(e){
    if(pendingRead===controller){files=[];box.textContent=signal.aborted?'已取消导入，原数据保留。':'解析失败，'+e.message}
  }finally{
    if(pendingRead===controller){pendingRead=null;meter.hidden=true;$('pick').value=''}
  }
}
function mapFile(i){let f=files[i],h=+$('head'+i).value-1;f.h=h;let box=$('map'+i);if(!Number.isInteger(h)||h< -1||h>=f.a.length-1){box.textContent='表头行无效';return}
let a=h<0?f.a[0].map((v,j)=>'列 '+(j+1)):f.a[h],names=a.map((s,j)=>(j+1)+' · '+s),find=r=>names[a.findIndex(v=>r.test(v))],p=find(thick)||find(/测量值|距离|dist|CH\d/i)||names.at(-1),opt=(k,n,r)=>field(k+i,n,['不指定',...names],find(r)||'不指定')
box.innerHTML='<div class=scroll>'+table([names,...f.a.slice(h+1,h+4)].map(r=>r.map(esc)))+'</div><div class=fields>'+field('b'+i,'批次名称',null,f.name.includes('/')?f.name:'第 '+((demo?0:raw.length)+i+1)+' 次测量')+field('ch'+i,'默认通道',null,p.match(/CH\s*\d+|通道\s*\d+/i)?.[0]||'通道 1')+field('v'+i,'厚度或距离甲',names,p)+field('unit'+i,'甲输入单位',['μm','mm','nm'],Input.unitFromHeader(p)||Input.DEFAULT_UNIT)+field('formula'+i,'厚度计算',['直接读取','基准 − 甲 − 乙','甲乙差值的绝对值','甲 + 乙 + 基准'],'直接读取')+opt('v2','距离乙',/dist2|距离2/i)+field('unitB'+i,'乙输入单位',['μm','mm','nm'],Input.unitFromHeader(find(/dist2|距离2/i))||Input.DEFAULT_UNIT)+field('codeB'+i,'乙设备错误码',null,deviceCodes[Input.unitFromHeader(find(/dist2|距离2/i))||Input.DEFAULT_UNIT])+field('base'+i,'基准（按甲单位）',null,0)+field('code'+i,'甲设备错误码（逗号分隔）',null,deviceCodes[Input.unitFromHeader(p)||Input.DEFAULT_UNIT])+opt('s','样品列',/样品|^sample(?:[ _-]?(?:name|no|id))?$/i)+opt('pid','测点编号列',/^(测点编号|测点|点号|点编号|point[ _-]?id)$/i)+opt('c','通道列',/^(通道|通道号|channel|ch)$/i)+opt('run','批次列',/批次|轮次|^run$/i)+opt('x','横坐标列',/^x\b|横坐标|X坐标/i)+opt('y','纵坐标列',/^y\b|纵坐标|Y坐标/i)+'</div><p><small>甲、乙分别转换至 μm，基准按甲单位。请核对输入单位与厚度列；未标注单位时默认 μm。错误码在换算前剔除，可自行修改。</small></p><button onclick="syncMapping('+i+')">将本文件映射同步到匹配表头</button>'; let previous=$('unit'+i).value;$('unit'+i).onchange=()=>{let next=$('unit'+i).value;if($('code'+i).value.trim()===deviceCodes[previous])$('code'+i).value=deviceCodes[next];previous=next}
let previousB=$('unitB'+i).value
$('unitB'+i).onchange=()=>{
 const next=$('unitB'+i).value
 if($('codeB'+i).value.trim()===deviceCodes[previousB])$('codeB'+i).value=deviceCodes[next]
 previousB=next
}
$('v2'+i).onchange=()=>{
 $('unitB'+i).value=Input.unitFromHeader(a[$('v2'+i).selectedIndex-1])||Input.DEFAULT_UNIT
 $('unitB'+i).onchange()
}
$('v'+i).onchange=()=>{
 const name=a[$('v'+i).selectedIndex]
 const unit=Input.unitFromHeader(name)||Input.DEFAULT_UNIT
 $('unit'+i).value=unit;$('unit'+i).onchange()
}}
function readPair(first,second,op,base,unit,unitB,codes,codesB){
  const a=measurementNumber(first,codes),b=op?measurementNumber(second,codesB):0
  const reason=(label,v,list)=>label+(String(v??'').trim()===''?'缺失':list.includes(Number(v))?'设备码':'非数值')
  if(!Number.isFinite(a))return {v:NaN,reason:reason('甲',first,codes)}
  if(!Number.isFinite(b))return {v:NaN,reason:reason('乙',second,codesB)}
  const v=Input.thickness(a,b,op,base,unit,unitB)
  return Number.isFinite(v)?{v}:{v:NaN,reason:'换算超出范围'}
}
function validateGrouping(file,start,columns){
  const required=columns.filter(([,index])=>index>=0)
  if(!required.length)return
  let missing=0
  const first=[]
  for(let j=start;j<file.a.length;j++){
    const row=file.a[j]
    if(required.every(([,index])=>row[index]))continue
    missing++
    if(first.length<3){
      const labels=required.filter(([,index])=>!row[index]).map(([label])=>label)
      first.push('第 '+(file.lines?.[j]??j+1)+' 行缺'+labels.join('、'))
    }
  }
  if(missing)throw Error(file.name+' 有 '+missing+' 条记录无法确定分组（'+first.join('，')+'）。请补齐标识并保留空读数，或将对应分组列改为“不指定”后统一使用默认值。')
}
function loadFiles(){
  if(pendingRead||!files.length)return
  const previous=demo?[]:raw,out=[]
  const key=(s,c,b)=>JSON.stringify([s,c,b])
  const names=new Set(previous.map(g=>key(g.s,g.c,g.b))),suffixes=new Map()
  let count=previous.reduce((n,g)=>n+g.a.length,0)
  try{
    // Validate the entire selection before allocating points or changing the workspace.
    const plans=files.map((f,i)=>{
      const val=k=>$(k+i).value.trim(),idx=k=>$(k+i).selectedIndex,h=+val('head')-1
      if(h!==f.h||!Number.isInteger(h)||h< -1||h>=f.a.length-1)throw Error('请核对表头行')
      count+=f.a.length-h-1
      if(count>Input.MAX_ROWS)throw Error('累计超过 1,000,000 条，原数据保留，请分批处理。')
      const v=idx('v'),w=idx('v2')-1,op=idx('formula'),base=+val('base')
      const [si,ci,ri,xi,yi,pi]=['s','c','run','x','y','pid'].map(k=>idx(k)-1)
      if(op&&(w<0||v===w||!Number.isFinite(base)||(op!==2&&!val('base'))))throw Error('换算时请指定不同的距离列和有效基准')
      if((xi<0)!==(yi<0))throw Error('请同时指定横纵坐标')
      const unit=val('unit'),unitB=op?val('unitB'):unit
      if(!Input.UNIT[unit]||!Input.UNIT[unitB])throw Error('请核对两列输入单位')
      validateGrouping(f,h+1,[['样品',si],['通道',ci],['批次',ri]])
      const headers=getMappingHeaders(f),codes=parseCodes(val('code')),codesB=op?parseCodes(val('codeB')):codes
      const mapping={point:pi>=0?headers[pi]:'',idMapped:pi>=0,xyMapped:xi>=0,unitB,codesB:codesB.join(','),
        physical:true,column:headers[v],second:op?headers[w]:'',unit,formula:val('formula'),base,codes:val('code')}
      const defaults={sample:$('sn').value.trim()||'样品 01',channel:val('ch')||'通道 1',batch:val('b')||f.name}
      return {f,h,v,w,op,si,ci,ri,xi,yi,pi,codes,codesB,mapping,defaults}
    })
    const method=$('method').value
    for(const {f,h,v,w,op,si,ci,ri,xi,yi,pi,codes,codesB,mapping,defaults} of plans){
      const map=new Map(),{base,unit,unitB}=mapping
      for(let j=h+1;j<f.a.length;j++){
        const r=f.a[j],s=si<0?defaults.sample:r[si],c=ci<0?defaults.channel:r[ci],b=ri<0?defaults.batch:r[ri]
        const id=key(s,c,b)
        if(!map.has(id)){
          if(map.size+names.size>=5000)throw Error('批次超过 5000，请核对样品、通道与批次列')
          map.set(id,{s,c,b,method,file:f.name,mapping:{...mapping},a:[]})
        }
        const a=map.get(id).a,reading=readPair(r[v],r[w],op,base,unit,unitB,codes,codesB)
        a.push({i:a.length+1,...(pi>=0?{id:r[pi]??''}:{}),v:reading.v,reason:reading.reason,
          x:xi<0?undefined:measurementNumber(r[xi],[]),y:yi<0?undefined:measurementNumber(r[yi],[]),
          original:r[v],original2:op?r[w]:undefined,row:f.lines?.[j]??j+1})
      }
      for(const [id,g] of map){
        if(!g.a.some(p=>Number.isFinite(p.v)))throw Error(f.name+' 中 '+g.b+' 无有效厚度，请核对列与单位')
        const b=g.b
        let k=suffixes.get(id)||1
        while(names.has(key(g.s,g.c,g.b))||g.b==='全部批次')g.b=b+' ('+(++k)+')'
        suffixes.set(id,k)
        names.add(key(g.s,g.c,g.b))
        out.push(g)
      }
    }
  }catch(e){$('err').textContent=e.message;return}
  raw=previous.concat(out);demo=false;files=[]
  $('modal').close()
  $('sample').innerHTML=options([out[0].s]);$('channel').innerHTML=options([out[0].c])
  $('batch').selectedIndex=0
  refresh()
  $('projectStatus').textContent=count>(TP?.LARGE??200000)?'超过 20 万点，自动草稿暂停。手动保存时优先分块压缩，请保留原始 CSV。':''
  msg('成功导入 '+out.length+' 组测量数据')
}
/* Project snapshots contain the original mapped measurements (not cached statistics). */
const TP=typeof MeasurementProject==='undefined'?null:MeasurementProject;
function thicknessProjectSnapshot(){
  return {
    review:globalThis.Review?.capture(),
    template:globalThis.StudioTools?.meta()||{},demo,groups:raw.map(g=>({
      s:g.s,c:g.c,b:g.b,method:g.method,file:g.file??'',
      mapping:g.mapping?{point:g.mapping.point??'',idMapped:!!g.mapping.idMapped,xyMapped:!!g.mapping.xyMapped,unitB:g.mapping.unitB||g.mapping.unit,codesB:g.mapping.codesB??g.mapping.codes,physical:!!g.mapping.physical,column:g.mapping.column??'',second:g.mapping.second??'',unit:g.mapping.unit,formula:g.mapping.formula,base:Number.isFinite(g.mapping.base)?g.mapping.base:0,codes:g.mapping.codes}:null,
      points:g.a.map(p=>({i:p.i,...(p.id!==undefined?{id:p.id}:{}),row:p.row??null,x:Number.isFinite(p.x)?p.x:null,y:Number.isFinite(p.y)?p.y:null,
        original:p.original??'',original2:p.original2??'',...(demo?{demoValue:Number.isFinite(p.v)?p.v:null}:{})}))
    })),
    settings:{rule:config.rule,k:config.k,rep:config.rep,dyn:config.dyn,width:config.width,low:config.low,high:config.high,snake:config.snake,
      remove:$('remove').checked,showExcluded:$('showExcluded').checked},
    view:{sample:$('sample').value,channel:$('channel').value,batch:$('batch').value,interval,mode,gridIndex,angle,show:$('show').selectedIndex},
    ...($('conclusionLimit')?{conclusion:{limit:$('conclusionLimit').value,context:$('conclusionContext').value,fixed:$('conclusionFixed').checked}}:{})
  };
}
function validateThicknessProject(p){
  const {assert,object,number,integer,string,boolean,enumeration}=TP;
  const isDemo=boolean(p.demo,'数据来源'),sg=object(p.settings,'分析设置'),view=object(p.view,'视图设置');
  const val=v=>string(v,10000,'文本字段');
  const limit=(v,label)=>{v=string(v,100,label);assert(v===''||Number.isFinite(Number(v)),label+' 无效');return v};
  const nextConfig={rule:enumeration(sg.rule,['标准差法','四分位距法'],'异常识别方法'),k:number(sg.k,'阈值倍数'),
    rep:enumeration(sg.rep,['3σ','6σ','极差'],'重复性'),dyn:enumeration(sg.dyn,['均值极差','3σ（批次均值）','6σ（批次均值）'],'动态重复性'),
    width:integer(sg.width,1,5000000,'每行点数'),low:limit(sg.low,'厚度下限'),high:limit(sg.high,'厚度上限'),snake:boolean(sg.snake,'蛇形扫描')};
  assert(nextConfig.k>0,'阈值倍数必须大于零');
  assert(nextConfig.low===''||nextConfig.high===''||+nextConfig.low<=+nextConfig.high,'厚度上下限顺序无效');
  const remove=boolean(sg.remove,'异常点剔除'),showExcluded=boolean(sg.showExcluded,'显示剔除点');
  assert(Array.isArray(p.groups)&&p.groups.length>0&&p.groups.length<=5000,'项目批次数无效（1–5000）');
  const keys=new Set();let count=0;
  const nextRaw=p.groups.map((group,i)=>{
    object(group,'批次 '+(i+1));
    const g={s:val(group.s),c:val(group.c),b:val(group.b),method:val(group.method),file:val(group.file),a:[]};
    assert(g.s!==''&&g.c!==''&&g.b!==''&&g.b!=='全部批次','样品、通道或批次名称无效');
    const key=JSON.stringify([g.s,g.c,g.b]);assert(!keys.has(key),'项目包含重复的样品、通道和批次');keys.add(key);
    let op=0,fac=1,codes=[],codesB=[];
    if(!isDemo){
      const m=object(group.mapping,'原始列映射');
      const unit=enumeration(m.unit,['μm','mm','nm'],'输入单位');
      const formula=enumeration(m.formula,['直接读取','基准 − 甲 − 乙','甲乙差值的绝对值','甲 + 乙 + 基准'],'厚度计算');
      op=['直接读取','基准 − 甲 − 乙','甲乙差值的绝对值','甲 + 乙 + 基准'].indexOf(formula);
      const base=number(m.base,'基准'),rawCodes=string(m.codes,10000,'设备错误码');
      codes=parseCodes(rawCodes);fac=Input.UNIT[unit];
      const indicatedB=Input.unitFromHeader(m.second)
      assert(!op||m.unitB!=null||!indicatedB||indicatedB===unit,'旧工程未保存乙列独立单位，表头与甲单位不符，请重新导入原始 CSV 并确认两列单位。')
      const unitB=enumeration(m.unitB??unit,['μm','mm','nm'],'乙单位'),rawB=string(m.codesB??rawCodes,10000,'乙错误码')
      codesB=parseCodes(rawB)
      g.mapping={point:val(m.point??''),idMapped:m.idMapped===true,xyMapped:m.xyMapped===true,unitB,codesB:rawB,physical:m.physical===true,column:val(m.column),second:val(m.second),unit,formula,base,codes:rawCodes};
    }else assert(group.mapping===null,'示例数据的映射格式无效');
    assert(Array.isArray(group.points)&&group.points.length>0,'批次缺少测点');
    count+=group.points.length;assert(count<=1000000,'项目总测点超过 1,000,000 条');
    let lastRow=0;
    for(let j=0;j<group.points.length;j++){
      const q=object(group.points[j],'原始测点'),i=integer(q.i,j+1,j+1,'采样点序号');
      const blank=g.mapping?.xyMapped?NaN:undefined
      const x=q.x===null?blank:number(q.x,'横坐标'),y=q.y===null?blank:number(q.y,'纵坐标');
      let v,row,reason,original=string(q.original,1000001,'甲读数'),original2=string(q.original2,1000001,'乙读数');
      if(isDemo){
        assert(q.row===null,'示例数据原始行无效');v=q.demoValue===null?NaN:number(q.demoValue,'示例数值');
      }else{
        row=integer(q.row,lastRow+1,Number.MAX_SAFE_INTEGER,'原始行号');lastRow=row;
        ;({v,reason}=readPair(original,original2,op,g.mapping.base,g.mapping.unit,g.mapping.unitB,codes,codesB))
      }
      g.a.push({i,row,x,y,...(g.mapping?.idMapped?{id:string(q.id,1000001,'测点编号')}:{}),reason,original,original2,v:Number.isFinite(v)?v:NaN});
    }
    assert(g.a.some(x=>Number.isFinite(x.v)),'批次无有效厚度：'+g.b);return g;
  });
  const sample=val(view.sample),channel=val(view.channel),batch=val(view.batch);
  const chosen=nextRaw.filter(g=>g.s===sample&&g.c===channel&&(batch==='全部批次'||g.b===batch));
  assert(chosen.length,'视图中的样品、通道、批次不存在');
  const max=chosen.reduce((m,g)=>Math.max(m,g.a.length),0);
  let selection=null;
  if(view.interval!==null){assert(Array.isArray(view.interval)&&view.interval.length===2,'分析区间格式无效');selection=[integer(view.interval[0],1,max,'区间起点'),integer(view.interval[1],1,max,'区间终点')];assert(selection[0]<=selection[1],'分析区间顺序无效')}
  let conclusion=null;
  if(p.conclusion!==undefined){const c=object(p.conclusion,'结论设置'),limit=string(c.limit,100,'结论限值');assert(limit===''||Number.isFinite(Number(limit))&&Number(limit)>=0,'结论限值无效');conclusion={limit,context:string(c.context,10000,'测量条件'),fixed:boolean(c.fixed,'固定测点条件')}}
  const template={}
  if(p.template!==undefined){
    const m=object(p.template,'报告模板')
    for(const k of ['customer','device','sensor','operatorName'])template[k]=string(m[k]??'',60,'报告字段')
    template.layout=enumeration(m.layout??'标准报告',['标准报告','客户交付','内部复核'],'报告模板')
  }
  const review=p.review===undefined?null:ReviewCore.settings(p.review,chosen,nextRaw)
  return {review,template,demo:isDemo,raw:nextRaw,config:nextConfig,remove,showExcluded,conclusion,
    view:{sample,channel,batch,interval:selection,mode:integer(view.mode,0,2,'图形类型'),gridIndex:integer(view.gridIndex,0,chosen.length-1,'图形批次'),angle:number(view.angle,'视角'),show:integer(view.show,0,5,'明细筛选')}};
}
function restoreThicknessProject(s){
  globalThis.StudioTools?.restoreMeta(s.template)
  raw=s.raw;demo=s.demo;config=s.config;files=[];
  $('remove').checked=s.remove;$('showExcluded').checked=s.showExcluded;
  if($('conclusionLimit')){$('conclusionLimit').value=s.conclusion?.limit||'';$('conclusionContext').value=s.conclusion?.context||'';$('conclusionFixed').checked=false}
  const v=s.view;
  $('sample').innerHTML=options([...new Set(raw.map(g=>g.s))]);$('sample').value=v.sample;
  $('channel').innerHTML=options([...new Set(raw.filter(g=>g.s===v.sample).map(g=>g.c))]);$('channel').value=v.channel;
  $('batch').innerHTML=options(['全部批次',...raw.filter(g=>g.s===v.sample&&g.c===v.channel).map(g=>g.b)]);$('batch').value=v.batch;
  interval=v.interval;mode=v.mode;gridIndex=v.gridIndex;angle=v.angle;$('show').selectedIndex=v.show;
  calc();
  globalThis.Review?.restore(s.review)
}
TP?.bind({module:'thickness',saveButton:'projectSave',loadButton:'projectLoad',input:'projectInput',status:'projectStatus',
  snapshot:thicknessProjectSnapshot,validate:validateThicknessProject,restore:restoreThicknessProject,
  canOperate:()=>!$('modal').open,hasData:()=>!demo&&raw.length>0});

examples();new ResizeObserver(draw).observe(cv)


