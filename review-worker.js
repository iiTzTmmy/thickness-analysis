importScripts('measurement-input.js?v=20','review-core.js?v=24')
self.onmessage=({data:{task,arrays,args,origin}})=>{
 try{
  if(task!=='stable'&&task!=='align')throw Error('未知复核任务')
  const value=ReviewCore[task](...arrays,...args)
  if(task==='stable'&&value)for(let i=0;i<2;i++)value[i]+=origin-1
  self.postMessage({value})
 }catch(e){self.postMessage({error:e.message})}
}
