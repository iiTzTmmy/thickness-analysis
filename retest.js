globalThis.Retest=(()=>{
  'use strict'
  const core=RetestCore, dialog=$('retestDialog'), filter=$('retestFilter'), list=$('retestRows')
  const save=$('retestSave'), message=$('retestMessage')
  const privacy='仅供内部复核。CSV 包含当前原因的全部页，含文件名、编号和坐标。关闭可取消生成。'
  const guides=[
    '同批次相邻同类读数合为一段。越限段定位偏差最大点，其余定位首点。剔除、无效和单纯离群不判超限。',
    '请优先复测偏差最大点，并对照相邻读数。已纳入且同时离群的超限点只计一次。',
    '请核对剔除设置和原始读数，确认是否为真实厚度变化。这些点未计入合格性统计。',
    '先核对读数列、单位和设备码，再检查信号或补测。原因不同的无效读数分别列出。',
    '核对相邻读数，确认是否有真实台阶或形貌变化。统计离群本身不能判定厚度超限。'
  ]
  let data=null, page=0, runs=[], task=0, previous=null
  function reset(){
    task++
    if(dialog.open)dialog.close()
    data=null;page=0;previous=null;runs=[];list.innerHTML=''
    $('retestScope').textContent=''
  }
  function row(run,i){
    const {first,last,focus,n}=run,g=data.groups[run.j]
    const {reason,excess}=core.describe(data,run)
    const range=first.i+(n>1?'–'+last.i:'')
    const line=focus.row==null?'':(g.mapping?.physical?'源行 ':'旧工程非空行 ')+focus.row
    const id=focus.id?'编号 '+focus.id:''
    const value=Number.isFinite(focus.v)?' · '+focus.v+' μm':''
    const delta=excess===''?'':'<small>最大越限 '+esc(excess)+' μm</small>'
    const label=esc(g.b+' 采样点 '+focus.i)
    return '<tr><td>'+esc(g.b)+'</td><td>'+(excess===''?esc(reason):'<b>'+esc(reason)+'</b>')+delta+
      '</td><td>采样点 '+range+'<small>'+total(n)+' 点</small></td><td>定位点 '+focus.i+value+
      '<small>'+esc([id,line].filter(Boolean).join(' · '))+'</small></td>'+
      '<td><button data-run="'+i+'" aria-label="定位 '+label+'">定位</button></td></tr>'
  }
  function busy(pending){
    const pages=data.bins[filter.selectedIndex].pages.length
    $('retestPrev').disabled=pending||page===0
    $('retestNext').disabled=pending||page+1>=pages
    $('retestNumber').disabled=$('retestGo').disabled=filter.disabled=pending
    save.disabled=pending||!pages
  }
  function render(){
    const type=filter.selectedIndex,bin=data.bins[type],pages=bin.pages.length
    runs=core.page(data,type,page)
    $('retestGuide').textContent=guides[type]
    $('retestCount').textContent=total(bin.n)+' 段 · '+total(bin.points)+' 点'
    $('retestJump').hidden=pages<2
    $('retestNumber').max=pages
    $('retestNumber').value=page+1
    $('retestPage').textContent='/ '+total(pages)
    busy(false)
    message.textContent=pages?privacy:''
    list.innerHTML=pages?'<table><thead><tr><th>批次</th><th>原因</th><th>批内范围</th><th>定位读数</th><th>明细</th></tr></thead><tbody>'+
      runs.map(row).join('')+'</tbody></table>':'<p>当前范围没有符合条件的复测段。'+
      (!limited()?'如需检查超限，请先在「分析参数」设置厚度限值。':'')+'</p>'
    list.scrollTop=0
  }
  $('openRetest').onclick=()=>{
    if(!data){
      data=core.index(groups,config)
      const label=demo?'模拟示例':'导入数据'
      const limits=limited()?[config.low!==''?'下限 '+config.low+' μm':'',config.high!==''?'上限 '+config.high+' μm':''].filter(Boolean).join(' · '):'未设厚度限值，不判超限'
      $('retestScope').textContent=[label,$('sample').value,$('channel').value,$('batch').value,scopeLabel(),limits].join(' · ')
      filter.innerHTML=options(core.labels.map((s,i)=>s+'（'+total(data.bins[i].points)+' 点）'))
      filter.selectedIndex=0
    }
    task++
    render()
    dialog.showModal()
    if(previous!==null){
      list.querySelector('[data-run="'+previous+'"]')?.focus()
      previous=null
    }
  }
  $('closeRetest').onclick=()=>dialog.close()
  dialog.onclose=()=>{if(!dialog.open)task++}
  $('retestJump').onsubmit=e=>{
    e.preventDefault()
    const number=Number($('retestNumber').value)
    if(Number.isInteger(number)&&number>0&&number<=data.bins[filter.selectedIndex].pages.length){
      page=number-1;render()
    }
  }
  filter.onchange=()=>{page=0;render()}
  $('retestPrev').onclick=()=>{page--;render()}
  $('retestNext').onclick=()=>{page++;render()}
  list.onclick=e=>{
    const button=e.target.closest('button[data-run]')
    if(!button)return
    previous=+button.dataset.run
    const run=runs[previous]
    dialog.close()
    locateRetestRun(data.groups[run.j],run)
  }
  function download(blob,name){
    if(parent!==window&&parent.saveWorkspaceFile)return parent.saveWorkspaceFile(blob,name)
    const link=document.createElement('a')
    link.href=URL.createObjectURL(blob);link.download=name;link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
  save.onclick=async()=>{
    const id=++task,active=()=>task===id&&dialog.open
    const type=filter.selectedIndex,bin=data.bins[type]
    busy(true)
    try{
      const file=await core.csv(data,type,{demo,scope:scopeLabel()},n=>{
        if(!active())return false
        message.textContent='正在生成 '+total(n)+' / '+total(bin.n)+' 段，关闭可取消。'
        return true
      })
      if(!active()||!file)return
      download(file,(demo?'模拟示例-':'')+'内部复测清单-'+core.labels[type]+'.csv')
      message.textContent='已生成 '+total(bin.n)+' 段。'+privacy
    }catch(e){
      if(active())message.textContent='导出失败。'+e.message
    }finally{
      if(active())busy(false)
    }
  }
  return {reset}
})()
