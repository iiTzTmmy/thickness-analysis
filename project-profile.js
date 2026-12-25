/* Shared structural validation for the profile project adapters. Only parsed
 * source rows and explicit configuration enter this format, never executable code. */
(function(root){
'use strict';
const P=root.MeasurementProject;
function rows(value,limit){
  P.assert(Array.isArray(value)&&value.length>0&&value.length<=limit,'源记录数量无效，或超过项目限制。');
  let previous=0;
  return value.map((row,i)=>{
    P.object(row,'源记录');
    const line=P.integer(row.line,previous+1,100000000,'源记录行号');previous=line;
    P.assert(Array.isArray(row.cells)&&row.cells.length>0&&row.cells.length<=10000,'源记录列数无效。');
    return {line,cells:row.cells.map(v=>P.string(v,1000000,'源记录字段'))};
  });
}
function field(v,label,max=10000){return P.string(v,max,label)}
function numericField(v,label){
  v=field(v,label,100);
  P.assert(v===''||Number.isFinite(Number(v))&&v.trim()!=='',label+' 必须是有限数值或空白。');
  return v;
}
function selected(v,n,label='当前文件'){return P.integer(v,0,n-1,label)}
function total(files,limit){P.assert(Array.isArray(files)&&files.length>0&&files.length<=1000,'文件列表无效。');let n=0;for(const f of files){P.object(f,'文件');P.assert(Array.isArray(f.rows),'文件无源记录。');n+=f.rows.length;P.assert(n<=limit,'项目累计源记录超过 '+limit.toLocaleString()+' 行。')}}
root.MeasurementProfileProject={rows,field,numericField,selected,total};
})(window);
