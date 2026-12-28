importScripts('measurement-input.js?v=14')
self.onmessage=async({data:{file,params}})=>{
 try{
   const result=await MeasurementInput.read(file,{...params,progress:(...progress)=>postMessage({progress})})
   postMessage({result})
 }catch(e){postMessage({error:e.message})}
}