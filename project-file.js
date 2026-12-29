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
  // A gzip stream of JSON lines keeps large projects out of a single giant string.
  // First line = settings and record counts. Every block checks its index and offset.
  const LARGE=200000,MAX_EXPANDED=256*1024*1024,MAX_LINE=32*1024*1024,BLOCK=2048;
  function layoutOf(module) {
    if(module==='repeatability')return ['files','rows'];
    if(module==='thickness')return ['groups','points'];
    return null;
  }
  function countRecords(module,payload) {
    const layout=layoutOf(module);
    if(!layout)return 0;
    const [key,rows]=layout;
    return payload[key].reduce((sum,g)=>sum+g[rows].length,0);
  }
  function* blocks(module,payload,report){
    const [key,rows]=layoutOf(module),groups=payload[key],total=countRecords(module,payload);
    const descriptors=groups.map(g=>({...g,[rows]:g[rows].length}));
    yield {...envelope(module,{...payload,[key]:descriptors}),version:2};
    let done=0;
    for(let i=0;i<groups.length;i++){
      const a=groups[i][rows];
      for(let j=0;j<a.length;j+=BLOCK){
        const chunk=a.slice(j,j+BLOCK);
        yield [i,j,chunk];
        done+=chunk.length;
        report('正在压缩项目 '+Math.floor(100*done/total)+'%');
      }
    }
  }
  async function encodeFile(module,payload,report=()=>{}){
    const large=countRecords(module,payload)>LARGE;
    const gzip=layoutOf(module)&&typeof CompressionStream==='function'&&typeof DecompressionStream==='function';
    if(!large||!gzip){
      const blob=new Blob([JSON.stringify(envelope(module,payload))],{type:'application/json;charset=utf-8'});
      if(blob.size<=MAX_BYTES)return blob;
      assert(gzip,'项目超过 120 MiB，请分批保存或使用支持 gzip 的浏览器');
    }
    const iterator=blocks(module,payload,report),encoder=new TextEncoder();
    let bytes=0,size=0;
    const stream=new ReadableStream({pull(controller){
      const {value,done}=iterator.next();
      if(done){controller.close();return}
      const data=encoder.encode(JSON.stringify(value)+'\n');
      bytes+=data.length;
      assert(bytes<=MAX_EXPANDED&&data.length<=MAX_LINE,'项目内容过大，请分批保存');
      controller.enqueue(data);
    }}).pipeThrough(new CompressionStream('gzip'));
    const parts=[],reader=stream.getReader();
    try{
      while(true){
        const {value,done}=await reader.read();
        if(done)break;
        size+=value.length;
        assert(size<=MAX_BYTES,'压缩后仍超过 120 MiB，请分批保存');
        parts.push(value);
      }
    }finally{await reader.cancel().catch(()=>{})}
    return new Blob(parts,{type:'application/gzip'});
  }
  async function readFile(file,module,validate,report=()=>{}){
    assert(file.size>0&&file.size<=MAX_BYTES,'项目文件为空或超过 120 MiB');
    const sig=new Uint8Array(await file.slice(0,2).arrayBuffer());
    if(sig[0]!==31||sig[1]!==139)return decode(await file.text(),module,validate);
    const layout=layoutOf(module);
    assert(layout&&typeof DecompressionStream==='function','请在对应的测厚或重复性模块使用支持 gzip 的浏览器');
    const [key,rows]=layout,decoder=new TextDecoder('utf-8',{fatal:true});
    let bytes=0,line='',payload,index=0,counts,total=0,loaded=0,cells=0;
    function unpack(text){
      let data;
      try{data=JSON.parse(text)}catch{throw Error('项目数据块格式错误')}
      if(!payload){
        object(data);
        assert(data.format===FORMAT&&data.version===2,'压缩项目格式或版本不兼容');
        assert(data.module===module,'该项目属于其他分析模块，请在对应模块打开');
        payload=object(data.payload);
        assert(Array.isArray(payload[key])&&payload[key].length<=5000,'项目批次数无效');
        counts=payload[key].map(g=>{
          const n=integer(object(g)[rows],1,1005000,'记录数');
          total+=n;
          assert(total<=1005000,'项目记录过多');
          g[rows]=[];
          return n;
        });
        return;
      }
      assert(Array.isArray(data)&&data.length===3&&data[0]===index&&index<counts.length,'项目数据块顺序无效');
      const out=payload[key][index][rows],chunk=data[2];
      assert(data[1]===out.length&&Array.isArray(chunk)&&chunk.length>0&&chunk.length<=BLOCK&&out.length+chunk.length<=counts[index],'项目数据块长度无效');
      if(module==='repeatability')for(const r of chunk){
        assert(Array.isArray(r?.cells)&&r.cells.length<=2000&&(cells+=r.cells.length)<=8000000,'项目单元格超过限制');
      }
      out.push(...chunk);
      loaded+=chunk.length;
      if(out.length===counts[index])index++;
      report('正在解压项目 '+Math.floor(100*loaded/total)+'%');
    }
    const reader=file.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    try{
      while(true){
        const {value,done}=await reader.read();
        if(done)break;
        bytes+=value.length;
        assert(bytes<=MAX_EXPANDED,'项目展开后超过 256 MiB');
        const parts=decoder.decode(value,{stream:true}).split('\n');
        parts[0]=line+parts[0];
        line=parts.pop();
        assert(line.length<=MAX_LINE,'项目数据块过大');
        for(const part of parts)unpack(part);
      }
      line+=decoder.decode();
      assert(payload&&!line&&index===counts.length,'压缩项目不完整');
    }finally{await reader.cancel().catch(()=>{})}
    report('正在验证项目并重算…');
    return validate(payload);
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
    save.addEventListener('click',async()=>{
      if(!isReady()){report('工作区正在处理数据，请稍后再保存。');return}
      setBusy(true);
      try{
        const payload=snapshot();
        validate(payload);
        const blob=await encodeFile(module,payload,report);
        const packed=blob.type==='application/gzip';
        download(blob,module+'-'+new Date().toISOString().slice(0,10)+'.measurement-project.'+(packed?'jsonl.gz':'json'));
        report('已生成本地'+(packed?'压缩':'')+'项目（'+(blob.size/1048576).toFixed(2)+' MiB）。含原始测量记录和设置，请妥善保管。');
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
        report('正在验证本地项目文件…');
        const validated=await readFile(file,module,validate,report);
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
  return {bind,assert,object,number,integer,string,boolean,enumeration,envelope,decode,MAX_BYTES,encodeFile,readFile,LARGE};
});
