/* Common local measurement-file picker and drop adapter. Never uploads files. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.MeasurementImport=api;
})(typeof window!=='undefined'?window:globalThis,()=>{
  'use strict';
  const supported=file=>/\.(csv|txt|tsv)$/i.test(file?.name||'');
  const includesFiles=transfer=>Array.from(transfer?.types||[]).includes('Files');
  function bind({input,onFiles,single=false,describe='CSV / TXT / TSV',anchor}){
    const doc=input.ownerDocument;
    const hint=doc.createElement('div');
    hint.className='measurement-drop-hint';
    hint.textContent=single?'可拖入一个 '+describe+' 文件':'可拖入一个或多个 '+describe+' 文件';
    const message=doc.createElement('div');
    message.className='measurement-drop-message';
    message.setAttribute('role','status');
    message.hidden=true;
    anchor.insertAdjacentElement('afterend',message);
    anchor.insertAdjacentElement('afterend',hint);
    const overlay=doc.createElement('div');
    overlay.className='measurement-drop-overlay';
    overlay.hidden=true;
    overlay.setAttribute('aria-hidden','true');
    overlay.textContent='松开鼠标，导入测量文件';
    doc.body.append(overlay);
    let depth=0,busy=false;
    function report(text){message.textContent=text;message.hidden=!text}
    function hide(){depth=0;overlay.hidden=true}
    async function take(list){
      if(!list.length)return;
      if(busy){report('正在读取上一批文件，请稍后再试。');return}
      if(single&&list.length!==1){report('此模块每次只支持一个文件；本次未导入，请单独选择。');return}
      const good=list.filter(supported),bad=list.filter(x=>!supported(x));
      if(bad.length){report('未导入不支持的文件：'+bad.map(x=>x.name).join('、')+'。请仅选择 '+describe+'。');return}
      if(!good.length)return;
      report('');busy=true;
      try{await onFiles(good)}catch(e){report('导入失败：'+(e?.message||'未知错误'))}
      finally{busy=false}
    }
    input.addEventListener('change',e=>{const files=Array.from(e.target.files||[]);e.target.value='';take(files)});
    doc.addEventListener('dragenter',e=>{if(!includesFiles(e.dataTransfer))return;e.preventDefault();depth++;overlay.hidden=false});
    doc.addEventListener('dragover',e=>{if(!includesFiles(e.dataTransfer))return;e.preventDefault();e.dataTransfer.dropEffect=busy?'none':'copy'});
    doc.addEventListener('dragleave',e=>{if(!includesFiles(e.dataTransfer))return;depth=Math.max(0,depth-1);if(!depth)overlay.hidden=true});
    doc.addEventListener('drop',e=>{if(!includesFiles(e.dataTransfer))return;e.preventDefault();hide();take(Array.from(e.dataTransfer.files||[]))});
    doc.defaultView.addEventListener('blur',hide);
    return {get busy(){return busy},take};
  }
  return {bind,supported,includesFiles};
});
