// Shared by the two measurement modules. Codes are in the source unit.
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MeasurementInput = api;
})(globalThis, function() {
  'use strict';
  const DEFAULT_UNIT = 'μm';
  const UNIT = Object.freeze({'μm':1, mm:1000, nm:0.001});
  const CODES = Object.freeze({
    'μm':Object.freeze([-2147,-2147483648,-2147483.647,-2147483.648,-2147483.65,2147483.647,2147483.65]),
    mm:Object.freeze([-2147,-2147483648,-2147.483647,-2147.483648,-2147.48365,2147.483647,2147.48365]),
    nm:Object.freeze([-2147,-2147483648,-2147483647,2147483647])
  });
  function unitFromHeader(value) {
    const s=String(value??'').normalize('NFKC').toLowerCase();
    const units={'μm':'μm',um:'μm',mm:'mm',nm:'nm','微米':'μm','毫米':'mm','纳米':'nm'};
    // Prefer explicit annotations. An English word such as "sum" is not a unit.
    const explicit=[...s.matchAll(/[(\[{]\s*(μm|um|mm|nm|微米|毫米|纳米)\s*[)\]}]/g)];
    const tokens=explicit.length?explicit:[...s.matchAll(/(?:^|[^a-z])(μm|um|mm|nm)(?![a-z])|(微米|毫米|纳米)/g)];
    const found=new Set(tokens.map(m=>units[m[1]||m[2]]));
    return found.size===1?[...found][0]:'';
  }
  function numericStart(first,second) {
    const number=v=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v)&&Number.isFinite(Number(v));
    const numeric=row=>row.some(number)&&row.every(v=>!v||number(v));
    return !!first&&first.length===second?.length&&numeric(first)&&numeric(second);
  }

  // Shift the base-10 exponent before conversion, then round once to a JS Number.
  const exponent={'μm':0,mm:3,nm:-3};
  function microns(n,unit) {
    if(unit==='μm'||!Number.isFinite(n))return n;
    const [value,e=0]=String(n).split('e');
    return Number(value+'e'+(+e+exponent[unit]));
  }
  function decimal(n,unit) {
    const [value,e=0]=String(n).split('e'), dot=value.indexOf('.');
    return [BigInt(value.replace('.','')),+e+exponent[unit]-(dot<0?0:value.length-dot-1)];
  }
  function thickness(a,b,op,base,unit,unitB) {
    if(!op)return microns(a,unit);
    if(!Number.isFinite(a)||!Number.isFinite(b)||!Number.isFinite(base))return NaN;
    const x=decimal(a,unit),y=decimal(b,unitB),z=decimal(op===2?0:base,unit);
    const e=Math.min(x[1],y[1],z[1]);
    const scale=([v,k])=>k===e||v===0n?v:v*10n**BigInt(k-e);
    const n=op===1?scale(z)-scale(x)-scale(y):op===2?scale(x)-scale(y):scale(x)+scale(y)+scale(z);
    const v=Number(n+'e'+e);
    return op===2?Math.abs(v):v;
  }

  const MB=1024*1024, MAX_ROWS=1000000, MAX_CELLS=8000000;
  const MAX_FILE=40*MB, MAX_SELECTION=120*MB, CHUNK=256*1024;
  function preflight(files) {
    if (files.length>5000 || Array.from(files).reduce((n,f)=>n+f.size,0)>MAX_SELECTION)
      throw Error('一次最多 5000 个文件、120 MiB，请分批导入。');
  }

  // State spans chunks, including split CRLF, quoted newlines and escaped quotes.
  function parser(sep, maxRows, maxCells, plain, preview=false,keepEmpty=false) {
    let lines=[], rows=[], row=[], field='', quoted=false, afterQuote=false, cr=false;
    let line=1, start=1, cells=0;
    function push() {
      if (row.length>=2000) throw Error('单行超过 2000 列，请检查分隔符。');
      row.push(field.trim()); field='';
    }
    function emit() {
      push();
      if (row.some(Boolean)||(keepEmpty&&rows.length)) {
        if (rows.length>=maxRows) throw Error('记录过多，累计最多 1,000,000 条测量记录，请分批导入。');
        cells+=row.length;
        if (cells>maxCells) throw Error('超过单元格预算（800 万格），请减少列或分批导入。');
        if(plain)lines.push(start);
        rows.push(plain ? row : {cells:row,line:start});
      }
      row=[]; start=++line;
    }
    function write(s, last=false) {
      for (const ch of s) {
        if (preview && rows.length>=maxRows) break;
        if (cr && ch==='\n') {cr=false; if(quoted)field+=ch; continue}
        cr=ch==='\r';
        if (field.length>1000000) throw Error('单元格超过 100 万字符，请检查引号。');
        if (afterQuote) {
          afterQuote=false;
          if (ch==='"') {field+=ch; quoted=true; continue}
        }
        if (quoted) {
          if (ch==='"') {quoted=false; afterQuote=true}
          else {field+=ch; if(cr||ch==='\n')line++}
        } else if (ch==='"' && !field.trim()) quoted=true;
        else if (ch===sep) push();
        else if (cr||ch==='\n') emit();
        else field+=ch;
      }
      if (last && !(preview && rows.length>=maxRows)) {
        if (quoted && !preview) throw Error('CSV 引号未闭合');
        if (!quoted && (field||row.length)) emit();
      }
    }
    return {rows,lines,write,get cells(){return cells}};
  }
  function parseCsv(text,sep=',',limit=Infinity) {
    const p=parser(sep,limit,MAX_CELLS,false,Number.isFinite(limit),!Number.isFinite(limit));
    p.write(String(text).replace(/^\uFEFF/,''),true);
    return p.rows;
  }
  function chooseDelimiter(s) {
    let best=',', score=-1;
    for (const sep of [',','\t',';']) {
      const counts=new Map();
      let rows;
      try {rows=parseCsv(s.slice(0,CHUNK),sep,40)} catch {continue}
      for (const {cells} of rows) {
        const n=cells.length;
        if (n>1) counts.set(n,(counts.get(n)||0)+1);
      }
      for (const [n,k] of counts) {
        const weight=k*100+Math.min(n,80);
        if (weight>score) {score=weight; best=sep}
      }
    }
    return best;
  }

  async function localRead(file,{keepEmpty=false,maxRows=MAX_ROWS+5000,maxCells=MAX_CELLS,plain=false,
                           signal,progress=()=>{}}={}) {
    if (!file.size) throw Error('文件为空');
    if (file.size>MAX_FILE) throw Error('单文件超过 40 MiB，请拆分文件。');
    const check=()=>{if(signal?.aborted)throw Error('已取消导入')};
    check();
    const bom=new Uint8Array(await file.slice(0,3).arrayBuffer());
    const encoding=bom[0]===255&&bom[1]===254?'utf-16le':
                   bom[0]===254&&bom[1]===255?'utf-16be':'utf-8';
    async function attempt(enc) {
      const decoder=new TextDecoder(enc,{fatal:true});
      let p,delimiter;
      for (let pos=0;pos<file.size;pos+=CHUNK) {
        check();
        const end=Math.min(file.size,pos+CHUNK), last=end===file.size;
        const chunk=await file.slice(pos,end).arrayBuffer();
        check();
        let s;
        try {s=decoder.decode(chunk,{stream:!last})}
        catch {throw Object.assign(Error('文件编码无法识别，请另存为 UTF-8。'),{decode:true})}
        if (!p) {delimiter=chooseDelimiter(s); p=parser(delimiter,maxRows,maxCells,plain,false,keepEmpty)}
        p.write(s,last);
        progress(end,p.rows.length,enc);
        if (!last) await new Promise(resolve=>setTimeout(resolve,0));
      }
      check();
      if (p.rows.length<2) throw Error('缺少数据行');
      return {rows:p.rows,lines:p.lines,delimiter,cells:p.cells};
    }
    try {return await attempt(encoding)}
    catch(e) {
      if (encoding==='utf-8' && e.decode) return attempt('gb18030');
      throw e;
    }
  }
  const script=typeof document!=='undefined'&&document.currentScript?.src
  async function read(file,options={}){
    if(!script||typeof Worker==='undefined'||file.size<2*1024*1024||!script.startsWith('http'))return localRead(file,options)
    const {signal,progress,...params}=options
    if(signal?.aborted)throw Error('已取消导入')
    let worker
    try{worker=new Worker(new URL('measurement-worker.js?v=20',script))}catch{return localRead(file,options)}
    return new Promise((resolve,reject)=>{
      const done=(fn,v)=>{worker.terminate();signal?.removeEventListener('abort',cancel);fn(v)}
      const cancel=()=>done(reject,Error('已取消导入'))
      signal?.addEventListener('abort',cancel,{once:true})
      worker.onmessage=({data})=>{
        if(data.progress)progress?.(...data.progress)
        else if(data.error)done(reject,Error(data.error))
        else done(resolve,data.result)
      }
      worker.onerror=()=>done(resolve,localRead(file,options))
      try{worker.postMessage({file,params})}catch{done(resolve,localRead(file,options))}
    })
  }
  function meter(el,list,controller) {
    const total=Array.from(list).reduce((n,f)=>n+f.size,0);
    el.hidden=false;
    const cancel=el.querySelector('button'), bar=el.querySelector('progress'), label=el.querySelector('span');
    cancel.onclick=()=>controller.abort();
    bar.max=total||1; bar.value=0;
    const size=(total/MB).toFixed(1)+' MiB';
    label.textContent='准备读取 '+list.length+' 个文件，共 '+size+'。';
    return (i,offset)=>(bytes,n,encoding)=>{
      bar.value=offset+bytes;
      label.textContent=(i+1)+' / '+list.length+' · '+size+' · '+list[i].name+' · '+encoding+
        ' · '+Math.floor(bar.value/bar.max*100)+'% · 本文件已解析 '+n.toLocaleString()+' 行';
    };
  }
  function warnings({name,column,unit,total,valid,invalid=0,excluded=0,unmapped=false,custom=false,second='',unit2=unit}) {
    const issues=[], expected=unitFromHeader(column);
    if(unmapped) return [name+' 未映射，请选择测量列'];
    if (!expected || (second&&!unitFromHeader(second))) issues.push('表头缺单位或单位含糊，当前按 '+unit+(second?' / '+unit2:'')+' 换算，请核对设备设置');
    if ((expected && expected!==unit)||(unitFromHeader(second)&&unitFromHeader(second)!==unit2))
      issues.push('列单位与输入单位不符，请核对 '+unit+' 换算');
    if(custom)issues.push('未启用全部默认错误码，请核对设备协议');
    if(valid<2)issues.push('有效点不足 2 个，无法计算样本标准差');
    if(invalid)issues.push('无效 '+invalid+' 点');
    if(excluded)issues.push('筛除 '+excluded+' 点');
    if(total>0 && valid/total<0.95)issues.push('有效率低于 95%，请检查信号和筛选条件');
    return issues.length?[name+' · '+issues.join('，')]:[];
  }
  function summary(messages) {
    return messages.length?'数据质量提醒　'+messages.slice(0,4).join('；')+
      (messages.length>4?'；另有 '+(messages.length-4)+' 项，请逐批核对。':''):'';
  }
  function display(el,message) {el.hidden=!message;el.textContent=message}
  return {DEFAULT_UNIT,UNIT,CODES,unitFromHeader,numericStart,microns,thickness,MAX_ROWS,MAX_CELLS,MAX_FILE,CHUNK,
          preflight,parseCsv,chooseDelimiter,read,meter,warnings,summary,display};
});
