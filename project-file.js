// Local, explicit, versioned project files. Nothing is sent off-device.
(function(root, factory) {
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;else root.MeasurementProject=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const FORMAT='measurement-workbench-project',VERSION=1,MAX_BYTES=120*1024*1024;
  function assert(ok,message){if(!ok)throw Error(message)}
  function object(v,label='项目'){assert(v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype,label+' 格式无效');return v}
  function number(v,label='数值'){assert(typeof v==='number'&&Number.isFinite(v),label+' 必须为有限数值');return v}
  function integer(v,min,max,label='整数'){assert(Number.isSafeInteger(v)&&v>=min&&v<=max,label+' 超出允许范围');return v}
  function string(v,max,label='文本'){assert(typeof v==='string'&&v.length<=max,label+' 格式无效或过长');return v}
  function boolean(v,label='开关'){assert(typeof v==='boolean',label+' 格式无效');return v}
  function enumeration(v,values,label='选项'){assert(values.includes(v),label+' 不是支持的选项');return v}
  function envelope(module,payload){return {format:FORMAT,version:VERSION,module,created:new Date().toISOString(),payload}}
  function decode(text,module,validate){
    let doc;try{doc=JSON.parse(text)}catch{throw Error('文件不是有效的项目 JSON')}
    object(doc);
    assert(doc.format===FORMAT,'不是本工作台的项目文件');
    assert(doc.version===VERSION,'项目版本不兼容，请使用支持该版本的工作台');
    assert(doc.module===module,'该项目属于其他分析模块，请在对应模块打开');
    return validate(object(doc.payload,'项目内容'));
  }
  function fallbackDownload(blob,name){
    try{if(window.parent!==window&&typeof window.parent.saveWorkspaceFile==='function'){window.parent.saveWorkspaceFile(blob,name);return}}catch{}
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function bind({module,saveButton,loadButton,input,status,snapshot,validate,restore,canOperate=()=>true,hasData=()=>true,download=fallbackDownload}){
    const get=x=>typeof x==='string'?document.getElementById(x):x;
    const save=get(saveButton),load=get(loadButton),pick=get(input),note=get(status);
    assert(save&&load&&pick&&note,'项目按钮缺失');
    let busy=false;
    const report=s=>{note.textContent=s};
    const isReady=()=>!busy&&canOperate();
    function setBusy(on){busy=on;save.disabled=load.disabled=pick.disabled=on}
    save.addEventListener('click',()=>{
      if(!isReady()){report('工作区正在处理数据，请稍后再保存。');return}
      setBusy(true);
      try{
        const payload=snapshot();
        validate(payload);
        const blob=new Blob([JSON.stringify(envelope(module,payload))],{type:'application/json;charset=utf-8'});
        assert(blob.size<=MAX_BYTES,'项目超过 120 MB，无法保存，请先移除部分批次或另存原始文件');
        download(blob,module+'-'+new Date().toISOString().slice(0,10)+'.measurement-project.json');
        report('已生成本地项目文件。文件含原始测量记录和设置，请妥善保管。');
      }catch(e){report('保存失败：'+(e.message||'未知错误'))}
      finally{setBusy(false)}
    });
    load.addEventListener('click',()=>{
      if(!isReady()){report('工作区正在处理数据，请稍后再打开项目。');return}
      pick.value='';pick.click();
    });
    pick.addEventListener('change',async()=>{
      const file=pick.files?.[0];pick.value='';
      if(!file)return;
      if(!isReady()){report('工作区正在处理数据，请稍后再打开项目。');return}
      setBusy(true);
      try{
        assert(file.size>0&&file.size<=MAX_BYTES,'项目文件为空或超过 120 MB');
        report('正在验证本地项目文件…');
        const validated=decode(await file.text(),module,validate);
        assert(canOperate(),'工作区正在处理其他数据，请稍后再打开项目');
        if(hasData()&&!confirm('打开项目会替换本模块当前数据与设置。请先确认已保存需要保留的工作。是否继续？')){
          report('已取消打开，当前数据和设置未改变。');return;
        }
        restore(validated);
        report('项目已恢复并重新计算。请核对测量条件后继续分析。');
      }catch(e){report('打开失败：'+(e.message||'未知错误')+'。未使用未验证的数据。')}
      finally{setBusy(false)}
    });
    return {isBusy:()=>busy};
  }
  return {bind,assert,object,number,integer,string,boolean,enumeration,envelope,decode,MAX_BYTES};
});
