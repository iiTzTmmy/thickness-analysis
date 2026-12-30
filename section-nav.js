// Keep the original panels and chart nodes mounted when jumping between sections.
(()=>{
 const header=document.querySelector('header')
 // 工作台内只有章节导航条固定在顶部，定位偏移按它计算；无此条时退回整个标题栏。
 // 导航条须移出 display:contents 的标题栏，否则粘性定位被标题栏高度限制、会随页面滚走。
 const jump=document.documentElement.classList?.contains('in-workbench')?header.querySelector?.('.jump'):null
 if(jump)header.after(jump)
 const bar=jump||header
 const buttons=Array.from(bar.querySelectorAll('[data-go]'))
 // 「更多操作」菜单点选后自动收起，点菜单外也收起。
 const menu=document.querySelector?.('.more-menu')
 if(menu?.addEventListener){
  menu.addEventListener('click',e=>{if(e.target.closest?.('button'))menu.open=false})
  document.addEventListener('click',e=>{if(menu.open&&!menu.contains(e.target))menu.open=false})
 }
 const sections=buttons.map(b=>document.getElementById(b.dataset.go))
 let scheduled=false
 function update(){
  scheduled=false
  const line=bar.getBoundingClientRect().bottom+18
  let current=0
  sections.forEach((s,i)=>{if(s.getBoundingClientRect().top<=line)current=i})
  if(window.scrollY>0&&window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-2)current=buttons.length-1
  buttons.forEach((b,i)=>{
   if(i===current)b.setAttribute('aria-current','location')
   else b.removeAttribute('aria-current')
  })
 }
 buttons.forEach((b,i)=>{
  const target=sections[i]
  b.setAttribute('aria-controls',target.id)
  b.onclick=()=>{
   if(target.tagName==='DETAILS')target.open=true
   target.tabIndex=-1
   target.focus({preventScroll:true})
   target.scrollIntoView({block:'start'})
   update()
  }
 })
 function resize(){
  document.documentElement.style.setProperty('--nav-offset',(bar.offsetHeight+16)+'px')
  update()
 }
 new ResizeObserver(resize).observe(bar)
 window.addEventListener('scroll',()=>{
  if(!scheduled){scheduled=true;requestAnimationFrame(update)}
 },{passive:true})
 document.addEventListener('toggle',update,true)
 resize()
})()
