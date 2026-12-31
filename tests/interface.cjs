const assert=require('node:assert/strict')
const vm=require('node:vm')
const read=file=>require('node:fs').readFileSync(require('node:path').join(__dirname,'..',file),'utf8')
const storage=new Map()
function element(){
 return {
  value:'',dataset:{},children:[],classList:{toggle(){},contains(){return false}},
  append(...items){this.children.push(...items)},
  replaceChildren(...items){this.children=items},
  addEventListener(event,fn){this['on'+event]=fn},
  setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},
  focus(){},querySelectorAll(){return []},
  querySelector(q){return q==='span'?element():this.children.find(c=>c['aria-pressed']==='true')}
 }
}
function page(file){
 const nodes={}
 for(const [,id] of read(file).matchAll(/\sid=["']?([\w-]+)/g)){
  assert.ok(!nodes[id],'duplicate '+id)
  nodes[id]=element()
 }
 return nodes
}
function start(){
 const nodes=page('index.html')
 const context=vm.createContext({
  document:{body:element(),getElementById:id=>nodes[id],createElement:element,createElementNS:element,
   querySelector:element,addEventListener(){}},
  location:{hash:''},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  addEventListener(){},scrollTo(){}
 })
 context.window=context
 for(const file of ['modules.js','workspace.js'])vm.runInContext(read(file),context,{filename:file})
 return nodes
}
const pin=card=>card.children[0].children.find(c=>c.dataset.pin)
const home=start()
const items=home.catalog.children
const chosen=pin(items[1])
chosen.onclick()
const restored=start()
assert.equal(pin(restored.catalog.children[0]).dataset.pin,chosen.dataset.pin)
assert.equal(restored.catalog.children.length,3)
restored.moreTools.onclick()
assert.equal(restored.catalog.children.length,6)
restored.moreTools.onclick()
assert.equal(restored.catalog.children.length,3)
pin(restored.catalog.children[0]).onclick()
assert.equal(pin(restored.catalog.children[1]).dataset.pin,chosen.dataset.pin)
home.search.value='fft GR&R'
home.search.oninput()
assert.deepEqual(home.catalog.children.map(c=>pin(c).dataset.pin),['thickness'])
const file='modules/thickness/index.html'
const panels=page(file)
const buttons=Array.from(read(file).matchAll(/data-go="([^"]+)"/g),([,go],i)=>{
 const panel=panels[go]
 assert.ok(panel,go)
 panel.getBoundingClientRect=()=>({top:i*250})
 panel.scrollIntoView=()=>{panel.scrolled=true}
 return {...element(),dataset:{go}}
})
panels.advanced.tagName='DETAILS'
const header={offsetHeight:96,getBoundingClientRect:()=>({bottom:96}),querySelectorAll:()=>buttons}
vm.runInNewContext(read('section-nav.js'),{
 document:{querySelector:()=>header,getElementById:id=>panels[id],addEventListener(){},documentElement:{style:{setProperty(){}}}},
 window:{scrollY:0,addEventListener(){}},ResizeObserver:class{observe(){}}
})
assert.equal(buttons[0]['aria-current'],'location')
for(const b of buttons){b.onclick();assert.ok(panels[b.dataset.go].scrolled)}
assert.ok(panels.advanced.open)
console.log('PASS workspace favorites, reload, search and section navigation')
