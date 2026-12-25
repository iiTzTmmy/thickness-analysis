const assert=require('node:assert/strict');
const C=require('../thickness-conclusion.js');
function group(b,values){
  const a=values.map((v,i)=>({v,i:i+1,use:Number.isFinite(v)}));
  const valid=values.filter(Number.isFinite), n=valid.length;
  const m=n?valid.reduce((a,b)=>a+b)/n:NaN;
  const sd=n>1?Math.sqrt(valid.reduce((s,x)=>s+(x-m)**2,0)/(n-1)):NaN;
  return {b,a,t:{n,m,sd,r:n?Math.max(...valid)-Math.min(...valid):NaN,min:n?Math.min(...valid):NaN,max:n?Math.max(...valid):NaN},filtered:0,invalid:a.length-n};
}
const opts={limit:'0.5',fixed:true,sample:'模拟样品',channel:'通道1',demo:true};
const p=C.build([group('A',[99.9,100,100.1]),group('B',[100.9,101,101.1])],opts);
assert.equal(p.pass,2); assert.equal(p.fail,0);assert.equal(p.insufficient,0);
assert.ok(Math.abs(p.rows[0].sigma-.3)<1e-12);
assert.ok(p.summary.includes('批内 3σ 0.300～0.300 μm'));
assert.ok(p.summary.includes('批次均值之间的极差 1.000 μm'));
assert.ok(p.summary.includes('模拟示例，非实测'));
const q=C.build([group('A',[99.75,100,100.25]),group('B',[101])],opts);
assert.equal(q.pass,0);assert.equal(q.fail,1);assert.equal(q.insufficient,1);
assert.equal(q.rows[0].sigma,0.75);assert.equal(q.rows[1].verdict,'有效次数不足或数值无效');
assert.equal(q.worst.name,'A');assert.equal(q.rawEvidence[0][4],.75);
assert.ok(q.summary.includes('存在超限批次'));assert.ok(!q.summary.includes('全部批次在自设'));
const r=C.build([group('A',[100,NaN,100.5,100.51])],{...opts,fixed:true});
assert.equal(r.rows[0].adjacentN,1); assert.ok(Math.abs(r.rows[0].adjacent-.01)<1e-9);
assert.equal(C.adjacent([{i:1,v:1,use:true},{i:3,v:3,use:true}]).count,0);
const no=C.build([group('A',[1,2,3])],{limit:'',fixed:false});
assert.ok(no.summary.includes('仅描述批内波动'));
assert.ok(no.summary.includes('未设置，不作限值判定'));
assert.equal(no.evidence[0][6],'—');
assert.equal(C.parseLimit(-1).status,'invalid');assert.equal(C.parseLimit('0').status,'set');
const t=C.build([{...group('boundary',[1,2]),t:{n:2,m:1.5,sd:0.50001/3,r:1,min:1,max:2}}],{limit:'0.5'});
assert.equal(t.fail,1); assert.equal(Number(t.evidence[0][4]),t.rows[0].sigma); // actual IEEE-754 value shown, not rounded into pass

console.log('PASS 2×3 samples within-batch vs mean spread, fail/insufficient, no limit, invalid, unrounded threshold, original adjacent rows, no absolute accuracy');
