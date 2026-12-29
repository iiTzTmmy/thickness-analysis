'use strict'
const assert=require('node:assert/strict')
const P=require('../project-file')
const {gzipSync}=require('node:zlib')

async function test(){
  const small={groups:[{points:[{i:1,original:'50'}]}]}
  const json=await P.encodeFile('thickness',small)
  assert.match(json.type,/json/)
  assert.deepEqual(await P.readFile(json,'thickness',x=>x),small)
  // Same inputs as the field incident, with variable source rows and a multibyte name.
  const row={cells:Array(8).fill('050.12345678')}
  const size=process.env.LARGE_CSV==='1'?310000:67000
  const rows=Array.from({length:size+1},(_,i)=>({cells:i?row.cells:['厚度(μm)','A','B','C','D','E','F','G'],line:i+1}))
  const data={files:[1,2,3].map(i=>({name:'样品 '+i,rows})),settings:{mode:'auto'}}
  const log=[]
  const archive=await P.encodeFile('repeatability',data,m=>log.push(m))
  assert.equal(archive.type,'application/gzip')
  assert.ok(archive.size<P.MAX_BYTES)
  assert.match(log.at(-1),/100%/)
  const decoded=await P.readFile(archive,'repeatability',x=>x)
  assert.equal(decoded.files.length,3)
  assert.deepEqual(decoded.settings,data.settings)
  for(const [k,file] of decoded.files.entries()){
    assert.equal(file.name,data.files[k].name)
    assert.equal(file.rows.length,size+1)
    for(let i=0;i<=size;i++){
      const r=file.rows[i]
      if(r.line!==i+1||r.cells.length!==8||r.cells.some((v,j)=>v!==rows[i].cells[j]))throw Error('记录不一致 '+i)
    }
  }
  await assert.rejects(P.readFile(archive,'thickness',x=>x),/其他分析模块/)
  await assert.rejects(P.readFile(archive.slice(0,-6),'repeatability',x=>x))
  const header=JSON.stringify({...P.envelope('thickness',{groups:[{points:1}]}),version:2})+'\n'
  const packed=line=>new Blob([gzipSync(header+line)])
  for(const broken of ['','[0,1,[{}]]\n','[0,0,[{},{}]]\n','[0,0,[{}]]\n[0,0,[{}]]\n']){
    await assert.rejects(P.readFile(packed(broken),'thickness',x=>x),/不完整|顺序|长度/)
  }
  await assert.rejects(P.readFile(packed('[0,0,[{}]]\n'),'thickness',()=>{throw Error('invalid point')}),/invalid point/)
  const intact=await P.readFile(packed('[0,0,[{"id":"001"}]]\n'),'thickness',x=>x)
  assert.equal(intact.groups[0].points[0].id,'001')
  console.log('PASS JSON and gzip projects, '+size*3+' readings, cross-module guard, truncation, block order, validation')
}
test().catch(e=>{console.error(e);process.exitCode=1})
