/* Standalone, local-only within-batch measurement evidence. No acceptance standard is assumed. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.ThicknessConclusion=api;
})(typeof globalThis==='object'?globalThis:this, function(){
  'use strict';
  const finite=Number.isFinite;
  const fmt=n=>finite(n)?n.toFixed(3):'—';
  function parseLimit(value,badInput=false){
    const s=String(value??'').trim();
    if(badInput)return {value:null,status:'invalid',text:'无效（未判定）'};
    if(!s)return {value:null,status:'unset',text:'未设置'};
    const n=Number(s);
    return finite(n)&&n>=0?{value:n,status:'set',text:s+' μm'}:{value:null,status:'invalid',text:'无效（未判定）'};
  }
  function exactCompareDisplay(v,limit){
    if(!finite(v))return '—';
    // At the displayed boundary, retain the actual measured precision rather
    // than allowing a rounded value to appear inconsistent with a verdict.
    return limit.status==='set'&&v>limit.value&&Number(v.toFixed(3))<=limit.value?String(v):fmt(v);
  }
  function adjacent(points){
    let prev=null,max=NaN,count=0;
    for(const p of points||[]){
      if(p.use&&finite(p.v)){
        if(prev&&p.i===prev.i+1){
          const d=Math.abs(p.v-prev.v);
          if(finite(d)){max=count?Math.max(max,d):d;count++}
        }
        prev=p;
      }else prev=null;
    }
    return {max,count};
  }
  function build(groups,options={}){
    // Each group is a mapped batch for the currently selected sample/channel.
    const limit=parseLimit(options.limit,options.badInput);
    const fixed=!!options.fixed,rows=[];
    let pointN=0,total=0,filtered=0,invalid=0,pass=0,fail=0,insufficient=0,worst=null;
    let low=Infinity,high=-Infinity,meanLow=Infinity,meanHigh=-Infinity,meansN=0,sigmaMin=Infinity,sigmaMax=-Infinity,rMin=Infinity,rMax=-Infinity;
    for(const g of groups){
      const s=g.t||{},validN=Number.isInteger(s.n)&&s.n>=0?s.n:0;
      const sigma=validN>=2&&finite(s.sd)&&finite(3*s.sd)?3*s.sd:NaN;
      const sd=finite(sigma)?s.sd:NaN,r=validN&&finite(s.r)?s.r:NaN;
      let verdict='未设置';
      if(!finite(sigma)){verdict='有效次数不足或数值无效';insufficient++}
      else if(limit.status==='set'){
        // Use the original double-precision value, not the displayed figure.
        verdict=sigma<=limit.value?'限内':'超限';
        if(sigma<=limit.value)pass++;else fail++;
      }else verdict=limit.status==='invalid'?'限值无效':'未设置限值';
      if(validN&&finite(s.min)&&finite(s.max)){low=Math.min(low,s.min);high=Math.max(high,s.max)}
      if(validN&&finite(s.m)){meansN++;meanLow=Math.min(meanLow,s.m);meanHigh=Math.max(meanHigh,s.m)}
      if(finite(sigma)){sigmaMin=Math.min(sigmaMin,sigma);sigmaMax=Math.max(sigmaMax,sigma)}
      if(finite(sigma)&&finite(r)){rMin=Math.min(rMin,r);rMax=Math.max(rMax,r)}
      pointN+=validN;total+=(g.a||[]).length;filtered+=g.filtered||0;invalid+=g.invalid||0;
      const adj=fixed?adjacent(g.a):{max:NaN,count:0};
      const row={name:String(g.b??'未命名批次'),validN,mean:s.m,sd,sigma,range:r,adjacent:adj.max,adjacentN:adj.count,verdict};
      rows.push(row);
      if(finite(sigma)&&(!worst||sigma>worst.sigma))worst=row;
    }
    const batchCount=rows.length,calculable=batchCount-insufficient;
    const terms=fixed?'固定位置批内重复离散度':'批内测点离散度';
    const sample=String(options.sample??'').trim()||'未指定样品';
    const channel=String(options.channel??'').trim()||'未指定通道';
    const source=options.demo?'【模拟示例，非实测】':'';
    const methods=[...new Set(groups.map(g=>g.method).filter(Boolean))].join('、');
    const context=String(options.context??'').trim();
    const summaryLines=[
      source+'1. 数据范围：'+sample+' / '+channel+(methods?' / '+methods:'')+'，'+(options.scope||'全部测点')+'；'+batchCount+' 批，纳入 '+pointN+' / '+total+' 个测点，无效 '+invalid+' 个，统计离群剔除 '+filtered+' 个。'+(context?' 测试条件（填写）：'+context+'。':''),
      '2. '+terms+'：'+(calculable?'可计算 '+calculable+' / '+batchCount+' 批；批内 3σ '+fmt(sigmaMin)+'～'+fmt(sigmaMax)+' μm，批内极差 '+fmt(rMin)+'～'+fmt(rMax)+' μm；最大 3σ 批次为「'+worst.name+'」（'+exactCompareDisplay(worst.sigma,limit)+' μm）。':'暂无可计算的批内样本标准差（有效点数至少为 2，且计算值有限）。'),
      '3. 独立 3σ 上限：'+(limit.status==='set'?limit.text+'；限内 '+pass+' 批，超限 '+fail+' 批，不足或无效 '+insufficient+' 批。'+(batchCount&&pass===batchCount?'本次全部批次在自设 3σ 限内。':fail?'存在超限批次。':'无法给出全部批次限内结论。'):limit.status==='invalid'?'输入无效，不作限值判定。':'未设置，不作限值判定。')+(fixed?' 已声明固定位置重复测量。':' 未确认同一固定测点条件，本项仅描述批内波动，不能作为测量系统重复性验收。'),
      '4. 其他统计：'+(pointN&&finite(low)&&finite(high)?'纳入点厚度 '+fmt(low)+'～'+fmt(high)+' μm；':'无有效厚度范围；')+(meansN>1?'批次均值之间的极差 '+fmt(meanHigh-meanLow)+' μm。':'批次均值之间的极差数据不足。')+' 合并测点离散度、批次均值波动与批内 3σ 是不同指标。'+(options.thicknessText?' '+options.thicknessText:''),
      '5. 结论边界：标准差采用样本标准差（n−1）；判定基于未四舍五入的 3σ。无效及剔除数据不参与计算。'+(fixed?' 相邻差仅计算原始连续且均纳入统计的点。':' 重复扫描的同一真实位置请使用工作台“同测点重复性”。')+' 未提供可追溯基准及准确度验证数据，不评定绝对准确度。'
    ];
    const headers=['测量批次','有效点数 N','均值 (μm)','样本 SD (μm)','批内 3σ (μm)','极差 (μm)','相邻最大差 (μm)','相邻对数','3σ 上限结果'];
    const evidence=rows.map(r=>[r.name,r.validN,fmt(r.mean),fmt(r.sd),exactCompareDisplay(r.sigma,limit),fmt(r.range),fmt(r.adjacent),fixed?r.adjacentN:'—',r.verdict]);
    const rawEvidence=rows.map(r=>[r.name,r.validN,finite(r.mean)?r.mean:'—',finite(r.sd)?r.sd:'—',finite(r.sigma)?r.sigma:'—',finite(r.range)?r.range:'—',finite(r.adjacent)?r.adjacent:'—',fixed?r.adjacentN:'—',r.verdict]);
    return {limit,fixed,headers,evidence,rawEvidence,rows,worst,pass,fail,insufficient,summary:summaryLines.join('\n')};
  }
  return {build,parseLimit,adjacent};
});
