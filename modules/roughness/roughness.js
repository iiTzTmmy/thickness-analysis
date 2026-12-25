(()=>{'use strict';const C=window.RoughnessCore,$=id=>document.getElementById(id),ids=['header','xcol','zcol','xunit','zunit','pitch'],files=[];let index=-1,prep=null,result=null,chart=null,sim=false;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),fmt=(v,d=4)=>Number.isFinite(v)?Number(v.toFixed(d)).toLocaleString('zh-CN',{maximumFractionDigits:d}):'—';
function status(id,t,error=false){$(id).textContent=t;$(id).classList.toggle('error',!!error)}
function options(el,opts,v){el.innerHTML=opts.map(([val,t])=>'<option value="'+esc(val)+'">'+esc(t)+'</option>').join('');el.value=String(v)}
function records(){return files[index]}
function renderFiles(){options($('fileSelect'),files.map((f,i)=>[i,f.name]),index);$('source').textContent=files.length?(sim?'模拟示例':files.length+' 个文件'):'未导入'}
function preview(r){let h=C.headers(r);$('preview').innerHTML='<table><thead><tr><th>原始行</th>'+h.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+r.rows.slice(r.header+1,r.header+7).map(p=>'<tr><td>'+p.line+'</td>'+h.map((_,i)=>'<td>'+esc(p.cells[i])+'</td>').join('')+'</tr>').join('')+'</tbody></table>'}
function mapping(){let r=records();if(!r)return;$('header').value=r.header+1;$('header').max=r.rows.length;let h=C.headers(r).map((s,i)=>[i,(i+1)+' · '+s]);options($('xcol'),[[-1,'无 X 列（按间距）'],...h],r.x);options($('zcol'),[[-1,'请选择高度列'],...h],r.z);$('xunit').value=r.xunit;$('zunit').value=r.zunit;$('pitch').value=r.pitch;$('pitch').disabled=r.x>=0;$('xunit').disabled=r.x<0;preview(r);rebuild()}
function clearResult(msg='请选择轮廓段后计算。',error=false){result=null;status('analysisStatus',msg,error);$('metrics').innerHTML='';$('segStatus').textContent='';$('segTable').innerHTML='';$('legend').textContent='';$('exportCSV').disabled=true;$('exportPNG').disabled=true;draw()}
function parseExtras(){let s=$('extra').value.trim();if(!s)return [];let n=s.split(/[,，;；\s]+/).filter(Boolean).map(C.num);if(n.some(x=>!Number.isFinite(x)))throw Error('自定义无效码必须是数字，多个用逗号分隔');return n}
function rebuild(){let r=records();prep=null;clearResult();if(!r)return;try{prep=C.prepare(r,{device:$('device').checked,extra:parseExtras()});let {runs,counts,dx,irregular,points}=prep;let longest=runs.reduce((best,ps,i)=>ps.length>runs[best].length?i:best,0);options($('run'),runs.map((ps,i)=>[i,'段 '+(i+1)+' · '+ps.length+' 点 · '+fmt(ps[0].x,6)+'→'+fmt(ps.at(-1).x,6)+' mm']),longest);let excluded=Object.values(counts).reduce((a,b)=>a+b,0);status('quality','原始 '+points.length+' 行｜无效高度 '+counts.missing+'｜设备码 '+counts.device+'｜无效 X '+counts.x+'｜有效连续段 '+runs.length+'（重复、反向或偏离间距切断 '+irregular+' 次，默认选择最长段）。'+(runs.length>1?'请核对实际评价段。':'')+(excluded?' 数据未补齐。':''));$('pitchInfo').textContent='估计采样间距 '+fmt(dx,8)+' mm';calculate()}catch(e){options($('run'),[],'');$('pitchInfo').textContent='';status('quality',e.message,true)}}
function saveMap(k){let r=records();if(!r)return;if(k==='header'){let v=+$('header').value;if(!Number.isInteger(v)||v<0||v>=r.rows.length){status('quality','表头行无效：请填 0 或数据中的表头行号',true);return}r.header=v-1;C.remap(r);mapping();return}if(k==='xcol'){r.x=+$('xcol').value;r.xunit=C.unit(C.headers(r)[r.x]);mapping();return}if(k==='zcol'){r.z=+$('zcol').value;r.zunit=C.unit(C.headers(r)[r.z]);mapping();return}r[k]=$(k).value;rebuild()}
ids.forEach(k=>$(k).addEventListener('change',()=>saveMap(k)));$('device').onchange=rebuild;$('extra').onchange=rebuild;$('fileSelect').onchange=()=>{index=+$('fileSelect').value;mapping()};$('run').onchange=calculate;
function add(name,text){let r=C.setup(name,text);files.push(r);index=files.length-1}
function decode(buf){let b=new Uint8Array(buf);if(b[0]===255&&b[1]===254)return new TextDecoder('utf-16le').decode(buf);if(b[0]===254&&b[1]===255)return new TextDecoder('utf-16be').decode(buf);try{return new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch{return new TextDecoder('gb18030').decode(buf)}}
async function importFiles(list){let errors=[],ok=0,wasExample=sim,originalLength=files.length;for(let f of list){try{if(f.size>24*1024*1024)throw Error('文件超过 24MB，请分割');add(f.name,decode(await f.arrayBuffer()));ok++}catch(er){errors.push(f.name+'：'+er.message)}}if(ok){if(wasExample){files.splice(0,originalLength);index=files.length-1}sim=false;renderFiles();mapping()}status('importStatus','成功导入 '+ok+' 个文件。'+(errors.length?' '+errors.join('；'):''),!ok);}const importer=MeasurementImport.bind({input:$('fileInput'),anchor:$('importStatus'),onFiles:importFiles});window.addEventListener('beforeunload',e=>{if(importer.busy||files.length&&!sim||$('paste').value.trim()){e.preventDefault();e.returnValue=''}});$('pick').onclick=()=>$('fileInput').click();$('pasteAdd').onclick=()=>{if(importer.busy)return;const wasExample=sim,originalLength=files.length;try{add('粘贴数据 '+(files.length+1),$('paste').value);if(wasExample){files.splice(0,originalLength);index=files.length-1}sim=false;renderFiles();mapping();status('importStatus','已导入粘贴数据')}catch(e){status('importStatus',e.message,true)}};
$('demo').onclick=()=>{if(importer.busy)return;if(files.length&&!sim&&!confirm('载入模拟示例会替换当前实测数据，确定继续？'))return;let s=['X(mm),Z(μm)'];for(let i=0;i<2000;i++){let x=i*0.005,z=2*Math.sin(2*Math.PI*x/.08)+.6*Math.sin(2*Math.PI*x/1.6)+.2*x;s.push(x.toFixed(3)+','+z.toFixed(6))}files.length=0;add('模拟轮廓_10mm.csv',s.join('\n'));sim=true;$('device').checked=false;$('extra').value='';$('cutoff').value='0.8';$('segment').value='0.8';$('lo').value=$('hi').value=$('length').value='';$('mode').value='filtered';$('level').value='linear';renderFiles();mapping();status('importStatus','模拟示例：10 mm 正弦轮廓叠加低频波动与倾斜，仅用于软件演示。')};
$('clear').onclick=()=>{if(importer.busy)return;if(files.length&&!sim&&!confirm('清空当前粗糙度实测数据？'))return;files.length=0;index=-1;prep=null;renderFiles();['xcol','zcol','run'].forEach(id=>options($(id),[],''));$('preview').innerHTML='';$('pitchInfo').textContent='';status('quality','待配置。');status('importStatus','请选择测量文件或载入示例。');clearResult()};
function calculate(){if(!prep){clearResult();return}try{let opts={run:+$('run').value,level:$('level').value,filtered:$('mode').value==='filtered',cutoff:C.num($('cutoff').value),lo:C.num($('lo').value),hi:C.num($('hi').value),length:C.num($('length').value),segment:C.num($('segment').value)};if(!(opts.segment>0))throw Error('分段长度必须为正数');result=C.analyze(prep,opts);renderResult();status('analysisStatus',(result.filtered?'R 轮廓（高斯滤波残差）':'P 轮廓（仅调平，未做波长分离）')+'｜评价点 '+(result.end-result.start)+' 个｜按采样格计算评价长度 '+fmt(result.span,6)+' mm｜边缘各排除 '+result.radius+' 点｜实际选区 X '+fmt(result.ps[result.start].x,6)+' ～ '+fmt(result.ps[result.end-1].x,6)+' mm');$('exportCSV').disabled=false;$('exportPNG').disabled=false;draw()}catch(e){clearResult(e.message,true)}}
$('calculate').onclick=calculate;$('resetRange').onclick=()=>{$('lo').value=$('hi').value=$('length').value='';calculate()};['level','mode','cutoff','lo','hi','length','segment'].forEach(k=>$(k).onchange=calculate);$('view').onchange=draw;
function renderResult(){let r=result,m=r.m,p=r.filtered?'R':'P',desc={a:'绝对值平均',q:'均方根偏差',p:'最高正峰',v:'最深负谷绝对值',t:'评价区全高',z:'完整段峰谷高度均值'};$('metrics').innerHTML=['a','q','p','v','t','z'].map(k=>'<div class="metric"><small>'+p+k+' · '+desc[k]+'</small><strong>'+fmt(m[k])+'</strong><small>μm</small></div>').join('');$('segStatus').textContent=m.n?'完整段 '+m.n+' 个；每段 '+m.per+' 点，实际段长 '+fmt(m.segmentActual,6)+' mm；尾段 '+m.remaining+' 点不计入 '+p+'z。':'无完整分段或每段点数小于 2；不报告 '+p+'z。';$('segTable').innerHTML=m.n?'<table><thead><tr><th>完整段</th><th>起点 X (mm)</th><th>终点 X (mm)</th><th>峰谷高度 (μm)</th></tr></thead><tbody>'+m.segments.map((v,i)=>'<tr><td>'+(i+1)+'</td><td>'+fmt(r.ps[r.start+i*m.per].x,6)+'</td><td>'+fmt(r.ps[r.start+(i+1)*m.per-1].x,6)+'</td><td>'+fmt(v)+'</td></tr>').join('')+'</tbody></table>':''}
function series(){let r=result,v=$('view').value;if(!r)return [];if(v==='raw')return [{name:'原始高度',y:r.ps.map(p=>p.z),color:'#2465ef'}];if(v==='primary')return [{name:'调平 P 轮廓',y:r.lev,color:'#2465ef'},...(r.filtered?[{name:'高斯低通中线',y:r.low,color:'#e08736'}]:[])];return [{name:r.filtered?'R 评价轮廓':'P 评价轮廓',y:r.v,color:'#2465ef'}]}
function paint(ctx,w,h,withLegend=false){let r=result;ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);if(!r){ctx.fillStyle='#71839a';ctx.font='14px sans-serif';ctx.fillText('计算后显示轮廓',30,40);return null}let ss=series(),left=70,right=w-20,top=40,bottom=h-50,xmin=r.ps[0].x,xmax=r.ps.at(-1).x,ymin=Infinity,ymax=-Infinity;for(let s of ss)for(let y of s.y)if(Number.isFinite(y)){ymin=Math.min(ymin,y);ymax=Math.max(ymax,y)}if(!Number.isFinite(ymin))return null;let span=ymax-ymin||Math.max(Math.abs(ymax)*.1,.01);ymin-=span*.12;ymax+=span*.12;let X=x=>left+(x-xmin)/(xmax-xmin||1)*(right-left),Y=y=>bottom-(y-ymin)/(ymax-ymin)*(bottom-top);ctx.fillStyle='#eaf1ff';let x1=X(r.ps[r.start].x),x2=X(r.ps[r.end-1].x);ctx.fillRect(x1,top,Math.max(1,x2-x1),bottom-top);ctx.font='12px sans-serif';ctx.strokeStyle='#e4e9f1';ctx.fillStyle='#536b87';ctx.lineWidth=1;for(let i=0;i<=5;i++){let y=ymin+(ymax-ymin)*i/5,py=Y(y);ctx.beginPath();ctx.moveTo(left,py);ctx.lineTo(right,py);ctx.stroke();ctx.fillText(fmt(y,3),6,py+4)}for(let i=0;i<=5;i++){let x=xmin+(xmax-xmin)*i/5,px=X(x);ctx.fillText(fmt(x,3),Math.min(px-10,right-24),bottom+20)}ctx.fillText('X (mm)',right-40,h-7);ctx.fillText('Z (μm)',left,16);let lx=left+70;for(let s of ss){ctx.fillStyle=s.color;ctx.fillRect(lx,10,16,3);ctx.fillStyle='#536b87';ctx.fillText(s.name,lx+20,16);lx+=s.name.length*13+32;ctx.strokeStyle=s.color;ctx.lineWidth=1.4;ctx.beginPath();let last=-1;for(let i=0;i<s.y.length;i++){let y=s.y[i];if(!Number.isFinite(y)){last=-1;continue}let x=X(r.ps[i].x),v=Y(y);if(last===i-1)ctx.lineTo(x,v);else ctx.moveTo(x,v);last=i}ctx.stroke()}return {xmin,xmax,left,right}}
function draw(){let canvas=$('plot'),w=canvas.clientWidth||800,h=canvas.clientHeight||300,d=Math.min(devicePixelRatio||1,3);canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);let ctx=canvas.getContext('2d');ctx.scale(d,d);chart=paint(ctx,w,h);$('legend').textContent=result?series().map(s=>s.name).join(' · ')+' · 蓝色阴影=有效评价区':''}
new ResizeObserver(draw).observe($('plot'));$('plot').onmousemove=e=>{if(!chart||!result)return;let x=chart.xmin+(e.offsetX-chart.left)/(chart.right-chart.left)*(chart.xmax-chart.xmin),p=result.ps,idx=Math.max(0,Math.min(p.length-1,Math.round((x-p[0].x)/result.dx)));$('tip').textContent='原始行 '+p[idx].line+' | X '+fmt(p[idx].x,6)+' mm | 原始 '+fmt(p[idx].z)+' μm | '+(result.filtered?'R':'P')+' '+fmt(result.v[idx])+' μm'};
function save(blob,filename){try{if(parent!==window&&typeof parent.saveWorkspaceFile==='function'){parent.saveWorkspaceFile(blob,filename);return}}catch{}let url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function csvCell(v){let s=String(v??'');if(/^[=+@-]/.test(s)&&!Number.isFinite(C.num(s)))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
function out(v){return Number.isFinite(v)?v:''}
$('exportCSV').onclick=()=>{if(!result)return;let r=result,p=r.filtered?'R':'P',rows=[['分析文件',records().name],['轮廓类型',p==='R'?'高斯残差（工程辅助）':'调平P轮廓'],['调平',$('level').value],['截止波长(mm)',r.filtered?$('cutoff').value:'不适用'],['采样间距(mm)',r.dx],['评价长度(mm)',r.span],['分段长度(mm)',r.m.segmentActual],['完整段',r.m.n],['滤波单侧排除点',r.radius],['参数','μm'],...['a','q','p','v','t','z'].map(k=>[p+k,out(r.m[k])]),['原始行','X(mm)','原始Z','换算Z(μm)','调平(μm)','中线(μm)','评价轮廓(μm)','纳入评价','排除原因']];let map=new Map(r.ps.map((p,i)=>[p.line,i]));for(let pt of prep.points){let i=map.get(pt.line),q=i!==undefined,used=q&&i>=r.start&&i<r.end;rows.push([pt.line,out(pt.x),pt.raw,out(pt.z),q?out(r.lev[i]):'',q?out(r.low[i]):'',q?out(r.v[i]):'',used?'是':'否',pt.reason||(!q?'非所选段/范围':used?'':i<r.radius||i>=r.ps.length-r.radius?'滤波边缘':'评价长度之外')])}save(new Blob(['\uFEFF'+rows.map(a=>a.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'粗糙度分析_'+p+'.csv')};
$('exportPNG').onclick=()=>{if(!result)return;let c=document.createElement('canvas');c.width=2400;c.height=960;let x=c.getContext('2d');x.scale(2,2);paint(x,1200,480,true);c.toBlob(b=>{if(b)save(b,'粗糙度轮廓.png')},'image/png')};renderFiles();draw();

// Explicit project restores the selected file, source mapping and processing settings.
function bindRoughProject(){
  const P=MeasurementProject,V=MeasurementProfileProject;
  const settingsKeys=['extra','cutoff','segment','lo','hi','length'];
  function settings(s){
    P.object(s,'粗糙度设置');let o={device:P.boolean(s.device,'设备无效码'),level:P.enumeration(s.level,['linear','mean'],'调平方式'),mode:P.enumeration(s.mode,['filtered','primary'],'轮廓模式'),view:P.enumeration(s.view,['raw','primary','result'],'显示轮廓'),run:P.integer(s.run,-1,250000,'连续轮廓段')};
    for(const key of settingsKeys)o[key]=key==='extra'?V.field(s[key],'额外无效码',10000):V.numericField(s[key],key);
    return o;
  }
  P.bind({
    module:'roughness',saveButton:'projectSave',loadButton:'projectLoad',input:'projectFile',status:'projectStatus',
    canOperate:()=>!importer.busy,hasData:()=>files.length>0||$('paste').value.trim()!=='',
    snapshot(){
      P.assert(files.length>0,'请先导入轮廓记录。');
      const records=files.map(f=>({name:f.name,rows:f.rows,delimiter:f.delimiter,header:f.header,x:f.x,z:f.z,xunit:f.xunit,zunit:f.zunit,pitch:f.pitch}));
      V.total(records,1000000);
      const s={device:$('device').checked,level:$('level').value,mode:$('mode').value,view:$('view').value,run:$('run').value===''?-1:Number($('run').value)};
      for(const key of settingsKeys)s[key]=$(key).value;
      return {files:records,index,sim,settings:s,calculated:!!result,paste:$('paste').value};
    },
    validate(data){
      P.object(data,'粗糙度项目');V.total(data.files,1000000);
      const staged=data.files.map(f=>{
        const rows=V.rows(f.rows,250000),r={name:V.field(f.name,'文件名',1000),rows,delimiter:P.enumeration(f.delimiter,[',','\t',';'],'分隔符'),header:P.integer(f.header,-1,rows.length-1,'表头记录号'),pitch:V.numericField(f.pitch,'采样间距')};
        const h=C.headers(r);for(const key of ['x','z']){r[key]=P.integer(f[key],-1,h.length-1,'列映射');r[key+'unit']=P.enumeration(f[key+'unit'],['','mm','μm','nm'],'输入单位')}
        return r;
      });
      const current=V.selected(data.index,staged.length),s=settings(data.settings),calculated=P.boolean(data.calculated,'已计算标识');
      if(calculated){
        const extra=s.extra.trim()?s.extra.split(/[,，;；\s]+/).filter(Boolean).map(C.num):[];
        P.assert(extra.every(Number.isFinite),'自定义无效码非法。');
        const pre=C.prepare(staged[current],{device:s.device,extra});
        const options={run:s.run,level:s.level,filtered:s.mode==='filtered',cutoff:C.num(s.cutoff),lo:C.num(s.lo),hi:C.num(s.hi),length:C.num(s.length),segment:C.num(s.segment)};
        P.assert(options.segment>0,'分段长度需为正值。');
        const computed=C.analyze(pre,options);P.assert(Number.isFinite(computed.m.a),'无法恢复有效粗糙度值。');
      }
      return {files:staged,index:current,sim:P.boolean(data.sim,'模拟标识'),settings:s,calculated,paste:V.field(data.paste,'粘贴草稿',20000000)};
    },
    restore(data){
      files.splice(0,files.length,...data.files);index=data.index;sim=data.sim;prep=null;result=null;
      const s=data.settings;$('device').checked=s.device;$('level').value=s.level;$('mode').value=s.mode;$('view').value=s.view;
      for(const key of settingsKeys)$(key).value=s[key];
      $('paste').value=data.paste;renderFiles();mapping();
      if(s.run>=0&&Array.from($('run').options).some(o=>Number(o.value)===s.run)){$('run').value=String(s.run);calculate()}
      if(!data.calculated&&!result)clearResult('项目已恢复，请核对轮廓设置后计算。');
      status('importStatus','已恢复本地轮廓项目：'+files.length+' 个文件。');
    }
  });
}
bindRoughProject();
})();
