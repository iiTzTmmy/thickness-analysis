/* 同测点严格匹配，不使用图形对齐偏移，不混合测量采样字段。 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.SamePointCore=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const source=typeof module==='object'?require('../../measurement-input'):globalThis.MeasurementInput;
function indexBatch(result,mode){
  const index=new Map(),duplicates=new Set();
  let blank=0,invalid=0,duplicateRows=0;
  for(const p of result.points){
    const key=mode==='id'?String(p.id??'').trim():String(p.i);
    if(!key){blank++;continue}
    if(duplicates.has(key)){duplicateRows++;continue}
    if(index.has(key)){
      index.delete(key);duplicates.add(key);duplicateRows+=2;continue;
    }
    // Store invalid entries until duplicate detection finishes, so repeats
    // with one invalid measurement are still ambiguous.
    index.set(key,p);
  }
  for(const [key,p] of index){
    if(!p.use||!Number.isFinite(p.value)){index.delete(key);invalid++}
  }
  return {index,audit:{name:result.name,total:result.rows,blank,duplicateRows,duplicateKeys:duplicates.size,invalid,eligible:index.size}};
}
function compare(results,mode){
  if(mode!=='id'&&mode!=='sequence')throw Error('请选择匹配方式。');
  if(results.length<2)throw Error('至少导入两个测量批次，才能计算同测点重复性。');
  if(results.some(r=>r.unmapped))throw Error('有批次尚未映射测量列，请先完成列映射。');
  const batches=results.map(r=>indexBatch(r,mode)),audit=batches.map(b=>b.audit);
  const matched=[];let sumVar=0,maxSD=null,maxRange=null;
  // Strict intersection of unique valid point keys across every imported batch.
  // Iterate first batch in acquisition order; a missing or duplicate key is
  // excluded from the pointwise comparison, not replaced by another point.
  for(const [key,first] of batches[0].index){
    let n=1,mean=first.value,m2=0,min=mean,max=mean,all=true;
    const points=[first];
    for(let j=1;j<batches.length;j++){
      const p=batches[j].index.get(key);
      if(!p){all=false;break}
      const v=p.value;points.push(p);n++;const delta=v-mean;mean+=delta/n;m2+=delta*(v-mean);
      min=Math.min(min,v);max=Math.max(max,v);
    }
    if(!all)continue;
    const sd=Math.sqrt(Math.max(0,m2/(n-1))),range=max===min?0:source.thickness(max,min,2,0,'μm','μm');
    if(![mean,sd,range].every(Number.isFinite))throw Error('数值超出可计算范围，请核查原始单位与测量值。');
    const row={key,n,mean,sd,range,min,max,points};
    sumVar+=sd*sd;matched.push(row);
    if(!maxSD||sd>maxSD.sd)maxSD=row;
    if(!maxRange||range>maxRange.range)maxRange=row;
  }
  const rms=matched.length?Math.sqrt(sumVar/matched.length):NaN;
  if(matched.length&&!Number.isFinite(rms))throw Error('数值超出可计算范围，请核查原始单位与测量值。');
  return {mode,matched,audit,reference:audit[0].eligible,coverage:audit[0].eligible?matched.length/audit[0].eligible:0,rms,maxSD,maxRange,batchCount:results.length};
}
return {compare};
});
