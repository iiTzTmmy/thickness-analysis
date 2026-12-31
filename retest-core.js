// Read-only follow-up on the current, already analysed measurement groups.
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./measurement-input'))
  else root.RetestCore=factory(root.MeasurementInput)
})(globalThis,function(Input){
  'use strict'
  const size=20
  const labels=['全部原因','纳入点超限','剔除点越限','无效读数','其他统计离群']
  const status=['','纳入 · 高于上限','纳入 · 低于下限','剔除 · 高于上限','剔除 · 低于下限','无效','离群 · 剔除','离群 · 保留']
  const category=[0,1,1,2,2,3,4,4]
  function classify(p,limits){
    if(!Number.isFinite(p.v))return 5
    // Keep a retained outlier above/below the limit in the admitted count only.
    if(p.over||!p.use){
      if(limits.high!==''&&p.v>+limits.high)return p.use?1:3
      if(limits.low!==''&&p.v<+limits.low)return p.use?2:4
    }
    return !p.use?6:p.bad?7:0
  }
  function* segments(data,filter=0,cursor=[0,0]){
    const {groups,limits}=data
    for(let j=cursor[0];j<groups.length;j++){
      const a=groups[j].a
      for(let k=j===cursor[0]?cursor[1]:0;k<a.length;k++){
        const first=a[k], code=classify(first,limits)
        if(!code||filter&&category[code]!==filter)continue
        const start=k
        let focus=first
        while(k+1<a.length){
          const next=a[k+1]
          if(next.i!==a[k].i+1||classify(next,limits)!==code||code===5&&next.reason!==first.reason)break
          if(code<=4&&(code%2?next.v>focus.v:next.v<focus.v))focus=next
          k++
        }
        yield {j,start,first,last:a[k],n:k-start+1,focus,code}
      }
    }
  }
  function index(groups,{low,high}){
    // Sparse cursors serve both the full list and each filter. No point copies.
    const bins=labels.map(()=>({n:0,points:0,pages:[]}))
    const data={groups,limits:{low,high},bins}
    function count(bin,run){
      if(bin.n%size===0)bin.pages.push([run.j,run.start])
      bin.n++;bin.points+=run.n
    }
    for(const run of segments(data)){
      count(bins[0],run)
      count(bins[category[run.code]],run)
    }
    return data
  }
  function page(data,filter,number){
    const bin=data.bins[filter],start=bin.pages[number],rows=[]
    if(start)for(const run of segments(data,filter,start)){
      rows.push(run)
      if(rows.length===size||number*size+rows.length===bin.n)break
    }
    return rows
  }
  function describe(data,{code,first,focus}){
    const reason=code===5?first.reason||'无效读数':status[code]
    if(code>4)return {reason,excess:''}
    const limit=code%2?data.limits.high:data.limits.low
    const diff=Input.thickness(focus.v,+limit,2,0,'μm','μm')
    return {reason,excess:Number.isFinite(diff)?diff:'超出数值范围'}
  }
  const headers=['来源','样品','通道','测量批次','分析区间','复测原因','起始采样点','结束采样点','点数',
    '定位采样点','定位厚度(μm)','最大越限量(μm)','下限(μm)','上限(μm)','定位测点编号','定位X','定位Y',
    '来源文件','行号类型','起点源行','终点源行','定位源行','起点测点编号','终点测点编号']
  function fields(data,run,{demo,scope}){
    const {j,first,last,focus,n}=run,g=data.groups[j],{low,high}=data.limits
    const {reason,excess}=describe(data,run)
    return [demo?'模拟示例':'导入数据',g.s,g.c,g.b,scope,reason,first.i,last.i,n,focus.i,focus.v,excess,
      low===''?'':+low,high===''?'':+high,focus.id,focus.x,focus.y,g.file,
      g.mapping?.physical?'物理行':g.mapping?'旧工程非空行':'',first.row,last.row,focus.row,first.id,last.id]
  }
  function cell(v){
    if(v==null)return ''
    if(typeof v==='number')return Number.isFinite(v)?String(v):''
    const s=String(v)
    // Spreadsheet formula prefixes in user text must remain text.
    return '"'+(/^[\s\u0000-\u001f]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
  }
  async function csv(data,filter,meta,progress){
    const parts=[]
    let chunk='\uFEFF'+headers.join(',')+'\r\n',bytes=0,count=0
    function flush(){
      const part=new Blob([chunk])
      bytes+=part.size
      if(bytes>120*1024*1024)throw Error('复测清单超过 120 MiB，请按批次、原因或区间分批导出。')
      parts.push(part);chunk=''
    }
    for(const run of segments(data,filter)){
      chunk+=fields(data,run,meta).map(cell).join(',')+'\r\n'
      count++
      if(count%2048===0||chunk.length>=512*1024){
        flush()
        await new Promise(resolve=>setTimeout(resolve,0))
        if(!progress(count))return null
      }
    }
    flush()
    return new Blob(parts,{type:'text/csv;charset=utf-8'})
  }
  return {labels,index,page,describe,csv}
})
