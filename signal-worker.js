importScripts('signal-analysis.js?v=24')
self.onmessage=({data})=>{
 try{
  const values=SignalAnalysis.filter(...data)
  self.postMessage({values},[values.buffer])
 }catch(e){self.postMessage({error:e.message})}
}
