/* 重复性分析核心：输入数据只在浏览器内处理。 */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('../../measurement-input.js'):root.MeasurementInput);if(typeof module==='object'&&module.exports)module.exports=api;else root.RepeatabilityCore=api})(typeof globalThis==='object'?globalThis:this, function(input){
'use strict';
const {UNIT,CODES,unitFromHeader,parseCsv,chooseDelimiter,DEFAULT_UNIT}=input;
const norm=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[\s\u3000:：_\-]/g,'');
function number(v){let s=String(v??'').trim();if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s))return NaN;let n=Number(s);return Number.isFinite(n)?n:NaN}
const measurementRank=v=>{let s=norm(v);return /厚度|测厚|thick|膜厚/.test(s)?3:/距离|位移|distance|dist|displacement/.test(s)?2:/测量值|measurement|value|高度|height/.test(s)?1:0};
const idHeader=v=>/^(测点编号|测点|采样序号|采样编号|点号|点编号|序号|index|sampleid|pointid)$/.test(norm(v));
function chooseHeader(rows){let best=-1,score=0;for(let i=0;i<Math.min(80,rows.length-1);i++){let h=rows[i].cells;let rank=Math.max(0,...h.map(measurementRank));if(rank>score){score=rank;best=i}}if(best>=0)return best;if(input.numericStart(rows[0]?.cells,rows[1]?.cells))return -1;let idx=rows.findIndex((r,i)=>i<rows.length-1&&r.cells.length>1&&r.cells.some(v=>v&&!Number.isFinite(number(v)))&&rows[i+1].cells.some(v=>Number.isFinite(number(v))));return idx>=0?idx:0}
function columns(rec){return rec.header<0?Array.from({length:rec.rows[0]?.cells.length||0},(_,i)=>'列 '+(i+1)):rec.rows[rec.header]?.cells||[]}
function autoColumn(headers){let best=Math.max(0,...headers.map(measurementRank));let candidates=headers.map((v,i)=>measurementRank(v)===best&&best>0?i:-1).filter(i=>i>=0);return candidates.length===1?candidates[0]:-1}
function setupRecord(name,text){let delimiter=chooseDelimiter(text),rows=parseCsv(text,delimiter);return fromRows(name,rows,delimiter)}
function fromRows(name,rows,delimiter){if(rows.length<2)throw Error('数据不足，至少需要两行记录');let rec={name,rows,delimiter,header:chooseHeader(rows),col:-1,point:-1,unit:'auto'};let hs=columns(rec);rec.col=rec.header<0&&hs.length===1?0:autoColumn(hs);rec.point=hs.findIndex(idHeader);return rec}
function selectedUnit(rec){return rec.unit==='auto'?(unitFromHeader(columns(rec)[rec.col])||DEFAULT_UNIT):rec.unit}
function matchHeader(source,target,col){if(col<0)return -1;let key=norm(columns(source)[col]),hs=columns(target),matches=hs.map((x,i)=>norm(x)===key?i:-1).filter(x=>x>=0);return key&&matches.length===1&&columns(source).filter(x=>norm(x)===key).length===1?matches[0]:-1}
function stats(values){let n=0,mean=0,m2=0,min=Infinity,max=-Infinity;for(let v of values){if(!Number.isFinite(v))continue;n++;let delta=v-mean;mean+=delta/n;m2+=delta*(v-mean);min=Math.min(min,v);max=Math.max(max,v)}return {n,mean:n?mean:NaN,sd:n>1?Math.sqrt(Math.max(0,m2/(n-1))):NaN,min:n?min:NaN,max:n?max:NaN,range:n?max-min:NaN}}
function median(a){let s=a.slice().sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2}
function analyze(rec,opts){let unit=selectedUnit(rec),points=[],counts={missing:0,device:0,range:0,mad:0},examples=[];let names=columns(rec);let rows=rec.rows.slice(rec.header+1);if(rec.col<0||rec.col>=names.length||!UNIT[unit])return {name:rec.name,unit,rows:rows.length,points:[],counts,examples,stats:stats([]),unmapped:true};
let codes=[...(opts.device?CODES[unit]:[]),...(opts.extra||[])];
for(let j=0;j<rows.length;j++){let row=rows[j],raw=row.cells[rec.col]??'',num=number(raw),value=input.microns(num,unit),reason='';
if(!Number.isFinite(num)||!Number.isFinite(value))reason='missing';else if(codes.includes(num))reason='device';else if((Number.isFinite(opts.min)&&value<opts.min)||(Number.isFinite(opts.max)&&value>opts.max))reason='range';
let p={i:j+1,line:row.line,id:rec.point>=0?row.cells[rec.point]??'':'',raw,value,use:!reason,reason};points.push(p);if(reason){counts[reason]++;if(examples.length<5)examples.push({line:p.line,raw,reason})}}
if(opts.mad){let valid=points.filter(p=>p.use).map(p=>p.value);if(valid.length>=30){let med=median(valid),mad=median(valid.map(v=>Math.abs(v-med)));if(mad>0){for(let p of points)if(p.use&&Math.abs(p.value-med)>opts.madK*mad){p.use=false;p.reason='mad';counts.mad++;if(examples.length<5)examples.push({line:p.line,raw:p.raw,reason:'mad'})}}}}
return {name:rec.name,unit,rows:rows.length,points,counts,examples,stats:stats((function*(){for(const p of points)if(p.use)yield p.value})()),unmapped:false}}
function strongestStep(points){let ds=[],prev=null;for(let p of points){if(p.use&&prev&&p.i===prev.i+1)ds.push({i:p.i,d:Math.abs(p.value-prev.value)});prev=p.use?p:null}if(ds.length<10)return null;const sorted=ds.slice().sort((a,b)=>b.d-a.d),best=sorted[0],other=sorted.find(x=>Math.abs(x.i-best.i)>2),base=median(ds.map(x=>x.d));if(!(best.d>Math.max(1e-9,base*8)))return null;if(other&&other.d>=best.d*.7)return null;return best.i}
function align(results){let usable=results.filter(r=>r.stats.n>0);if(usable.length<2)return {ok:false,message:'至少需要两个有效批次'};let anchors=usable.map(r=>strongestStep(r.points));if(anchors.some(a=>a===null))return {ok:false,message:'存在不明确或多个相似突变，未自动对齐'};let ref=anchors[0],offsets=new Map(usable.map((r,i)=>[r,ref-anchors[i]]));return {ok:true,offsets,anchors,message:'仅水平平移曲线，不改变高度、统计或原始采样序号'}}
return {fromRows,UNIT,CODES,norm,number,parseCsv,chooseDelimiter,chooseHeader,columns,autoColumn,unitFromHeader,selectedUnit,setupRecord,matchHeader,stats,analyze,strongestStep,align,idHeader};
});
