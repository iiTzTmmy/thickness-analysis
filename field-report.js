// The company template is a styled copy of the downloadable PPTX.
// Read only bounded, unencrypted OpenXML packages and never execute template content.
globalThis.FieldReport=(()=>{
 'use strict'
 const decoder=new TextDecoder(),MB=1048576
 const mime='application/vnd.openxmlformats-officedocument.presentationml.presentation'
 async function template(){
  const res=await fetch('../../field-template.pptx?v=15')
  if(!res.ok)throw Error('空白模板未加载，请检查离线资源')
  return res.blob()
 }
 function check(ok,reason='请使用下载的八页模板，保留文本占位符与 SITE、PLOT 图片'){
  if(!ok)throw Error(reason)
 }
 async function unpack(blob){
  check(blob.size<=16*MB&&blob.size>=22,'模板须小于 16 MiB')
  const buf=await blob.arrayBuffer(),view=new DataView(buf)
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
  const end=buf.byteLength-22
  check(u32(end)===0x06054b50&&u16(end+10)<=1000)
  let pos=u32(end+16),total=0
  const files=Object.create(null)
  for(let i=0;i<u16(end+10);i++){
   check(u32(pos)===0x02014b50&&!(u16(pos+8)&1))
   const method=u16(pos+10),size=u32(pos+20),length=u32(pos+24),n=u16(pos+28),off=u32(pos+42)
   const path=decoder.decode(new Uint8Array(buf,pos+46,n))
   check(/^[\w.\-\[\]\/]+$/.test(path)&&!path.includes('..')&&!path.startsWith('/')&&!(path in files))
   check(/^ppt\/printerSettings\/printerSettings[0-9]+\.bin$/.test(path)||!/\.bin$|embeddings\/|activeX\/|\.vba/i.test(path),'不支持包含宏、控件或嵌入对象的模板')
   check(u32(off)===0x04034b50&&[0,8].includes(method)&&(total+=length)<=64*MB&&length<=20*MB)
   const start=off+30+u16(off+26)+u16(off+28)
   check(start+size<=buf.byteLength)
   let bytes=new Uint8Array(buf,start,size)
   if(method===8){
    const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
    bytes=new Uint8Array(length)
    let used=0
    while(true){
     const {value,done}=await reader.read()
     if(done)break
     if(used+value.length>length){await reader.cancel();throw Error('模板解压长度异常')}
     bytes.set(value,used);used+=value.length
    }
    check(used===length)
   }
   check(bytes.length===length)
   if(path.endsWith('.rels'))check(!/TargetMode\s*=\s*["']External/i.test(decoder.decode(bytes)),'请删除模板外部链接')
   files[path]=bytes;pos+=46+n+u16(pos+30)+u16(pos+32)
  }
  return files
 }
 const clean=s=>String(s??'').replace(/[\x00-\x1f]/g,' ').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 async function render(blob,values,images){
  const parts=await unpack(blob),seen=new Set(),targets=new Set()
  check(Object.keys(parts).filter(k=>/^ppt\/slides\/slide\d+\.xml$/.test(k)).length===8)
  for(let i=1;i<=8;i++){
   const path='ppt/slides/slide'+i+'.xml'
   let slide=decoder.decode(parts[path])
   if(i===4||i===6){
    const id=i===4?'SITE':'PLOT'
    const pic=(slide.match(/<p:pic>[\s\S]*?<\/p:pic>/g)||[]).find(s=>s.includes('name="'+id+'"'))
    const rid=pic?.match(/r:embed="(\w+)"/)?.[1]
    const rel=decoder.decode(parts['ppt/slides/_rels/slide'+i+'.xml.rels'])
    const target=rel.match(/<Relationship\s[^>]+>/g)?.find(s=>s.includes('Id="'+rid+'"'))?.match(/Target="\.\.\/(media\/[\w.-]+\.png)"/)?.[1]
    check(rid&&target&&parts['ppt/'+target]&&!targets.has(target))
    targets.add(target)
    if(images[id])parts['ppt/'+target]=images[id]
   }
   parts[path]=slide.replace(/\{\{(\w+)\}\}/g,(_,key)=>{
    check(Object.hasOwn(values,key));seen.add(key);return clean(values[key])
   })
  }
  check(Object.keys(values).every(k=>seen.has(k)))
  return zip(parts).slice(0,undefined,mime)
 }
 async function image(source){
  const c=document.createElement('canvas');c.width=1600;c.height=540
  const ctx=c.getContext('2d');ctx.fillStyle='#f5f8fc';ctx.fillRect(0,0,1600,540)
  const k=Math.min(1600/source.width,540/source.height),w=source.width*k,h=source.height*k
  ctx.drawImage(source,(1600-w)/2,(540-h)/2,w,h)
  const png=await new Promise(resolve=>c.toBlob(resolve,'image/png'))
  return new Uint8Array(await png.arrayBuffer())
 }
 const clip=(s,n)=>{const a=Array.from(String(s||'未填写'));return a.length>n?a.slice(0,n-1).join('')+'…':a.join('')}
 async function generate(){
  const {meta,testConclusion:t}=reportView(),rows=t.rows
  check(rows.length&&all.some(p=>p.use),'当前选区无有效数据')
  const photo=$('sitePhoto').files[0],custom=$('pptTemplate').files[0]
  const x=stat(all,usedValue)
  const {over,excludedOver}=counts
  const fields={
   source:demo?'模拟示例，非实测':'导入数据',date:new Date().toLocaleDateString('zh-CN'),
   sample:clip($('sample').value,28),customer:clip($('customer').value,32),channel:clip($('channel').value,25),
   device:clip($('device').value,48),sensor:clip($('sensor').value,48),operator:meta.customer?'':clip($('operatorName').value,32),
   goal:clip($('reportGoal').value,135),scope:scopeLabel()+' · '+rows.length+' 批 · '+all.length+' 点',
   limits:(config.low||'不限')+' 至 '+(config.high||'不限')+' μm',photo:photo?'现场照片 · 用户提供':'未提供现场照片',
   method:[...new Set(groups.map(g=>g.method))].join('、'),filter:config.rule+' × '+config.k+' · '+($('remove').checked?'剔除离群点':'保留离群点')+' · 始终排除无效值',
   conditions:clip($('conclusionContext').value,115),stats:'纳入 '+x.n+' 点   /   均值 '+f(x.m)+' μm   /   样本 SD '+f(x.sd)+' μm   /   极差 '+f(x.r)+' μm',
   batchnote:'共 '+rows.length+' 批'+(rows.length>8?'，仅展示前八批，完整明细请导出 Excel':'')+'。按未舍入 3σ 判定。批次名过长时缩略。',
   counts:'纳入 '+x.n+' / '+all.length+' 点，无效 '+all.filter(p=>p.invalid).length+'，剔除 '+all.filter(p=>!p.use&&!p.invalid).length+'。'+($('measurementWarning').hidden?'':'有质量提醒，请核对工作台。'),
   verdict:(t.fixed?'已声明固定位置。':'未确认固定位置，仅描述批内波动。')+'3σ 上限 '+t.limit.text+'。'+(t.limit.status==='set'?'限内 '+t.pass+' 批，超限 '+t.fail+' 批，不足 '+t.insufficient+' 批。':'不作判定。'),
   outcome:(limited()?'纳入点中 '+over+' 点厚度超限。':'未设置厚度限值。')+
    (excludedOver?'另有 '+excludedOver+' 个剔除点原值越限，需复核。':'')+'未纳入点不判定。批内离散度不代表绝对准确度，准确度需使用独立标准件验证。'
  }
  for(let i=0;i<8;i++){
   const r=rows[i]
   const values=r?[clip(r.name,13),r.validN,f(r.mean),f(r.sigma),f(r.range),r.verdict.startsWith('有效')?'数据不足':r.verdict]:Array(6).fill('')
   values.forEach((v,j)=>fields['v'+(i+1)+j]=v)
  }
  const images={PLOT:await image(cv)}
  if(photo){
   check(photo.size<=12*MB&&['image/jpeg','image/png'].includes(photo.type),'请选择 12 MiB 以内的 PNG 或 JPEG')
   const bitmap=await createImageBitmap(photo)
   try{images.SITE=await image(bitmap)}finally{bitmap.close()}
  }
  return render(custom||await template(),fields,images)
 }
 return {template,render,generate}
})()
