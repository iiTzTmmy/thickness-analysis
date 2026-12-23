(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const registry = window.ANALYSIS_MODULES;
  const ids = new Set();
  const modules = registry.map(m => {
    if (!/^[a-z0-9-]+$/.test(m.id) || ids.has(m.id)) throw new Error('Invalid or duplicate module id: '+m.id);
    ids.add(m.id);
    if (m.status==='ready' && (!m.entry || !m.entry.startsWith('./modules/'+m.id+'/'))) throw new Error('Invalid module entry: '+m.id);
    return m;
  });
  const paths={
    dashboard:'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z',
    home:'M3 10 12 3l9 7v10H3zM9 20v-7h6v7',
    thickness:'M4 7h16M4 17h16M12 3v4m0 10v4M9 4l3 3 3-3m-6 16 3-3 3 3M5 11h14v2H5z',
    plane:'M3 16 9 8l12 4-6 8zM3 16l12 4M9 8l6 12M4 5h13M7 2v6',
    step:'M3 4v16h18M6 16h6v-7h8M12 9v7M16 8v8m-2-6 2-2 2 2m-4 4 2 2 2-2',
    repeat:'M19 7H5l4-4M5 7l4 4M5 17h14l-4-4m4 4-4 4',
    wave:'M3 12h3l2-6 4 12 3-9 3 6h3'
  };
  function icon(name){let svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('stroke-width','1.8');svg.setAttribute('aria-hidden','true');let path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[name]||paths.home);svg.append(path);return svg}
  function el(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node}
  function statusText(m){return m.status==='ready'?'已上线':'待接入'}
  function navLink(id,name,ico,planned){const link=el('a','nav-item');link.href='#'+id;link.dataset.route=id;link.append(icon(ico),el('span','',name));if(planned)link.append(el('span','side-state','待接入'));return link}
  const nav=$('nav');nav.append(navLink('overview','工作台总览','home',false));
  for(const group of new Set(modules.map(m=>m.group))){nav.append(el('div','nav-group',group));for(const m of modules.filter(x=>x.group===group))nav.append(navLink(m.id,m.name,m.icon,m.status!=='ready'))}
  $('totalModules').textContent=modules.length;$('liveModules').textContent=modules.filter(m=>m.status==='ready').length;$('plannedModules').textContent=modules.filter(m=>m.status!=='ready').length;
  const quick=modules.find(m=>m.id==='thickness'&&m.status==='ready')||modules.find(m=>m.status==='ready');$('quickStart').hidden=!quick;if(quick){$('quickStart').textContent='开始'+quick.name;$('quickStart').onclick=()=>location.hash=quick.id}
  $('backOverview').onclick=()=>location.hash='overview';
  let filter='all';
  const filters=[['all','全部模块'],['ready','已上线'],['planned','待接入'],...Array.from(new Set(modules.map(m=>m.group)),g=>[g,g])];
  for(const [value,label] of filters){let b=el('button','filter',label);b.type='button';b.dataset.filter=value;b.setAttribute('aria-pressed',String(value===filter));b.onclick=()=>{filter=value;for(const x of $('filterBar').children)x.setAttribute('aria-pressed',String(x.dataset.filter===filter));renderCatalog()};$('filterBar').append(b)}
  function card(m){let c=el('article','module-card '+m.status),meta=el('div','card-meta'),badge=el('div','module-icon '+m.tone);badge.append(icon(m.icon));meta.append(badge,el('span','status '+m.status,statusText(m)));let tags=el('div','tags');for(const tag of m.tags||[])tags.append(el('span','',tag));let action=el('div','card-action'),link=el('a','',m.status==='ready'?'进入分析 ›':'查看规划 ›');link.href='#'+m.id;link.setAttribute('aria-label',link.textContent.replace(' ›','')+'：'+m.name);action.append(el('span','',m.group),link);c.append(meta,el('h3','',m.name),el('p','',m.description),tags,action);return c}
  const aliases={
    thickness:'玻璃 对射 白光干涉 光谱共焦 厚度 测厚 区间 离群 限值',
    flatness:'平面拟合 点云 最小区域 平整度',
    step:'台阶 高差 高度差',
    repeatability:'标准差 极差 稳定性 重复测量',
    roughness:'表面轮廓 粗糙度',
    'data-dashboard':'数据表 编辑 分组'
  }
  function renderCatalog(){
    const terms=$('search').value.trim().toLowerCase().split(/\s+/)
    const list=modules.filter(m=>{
      const haystack=[m.id,m.name,m.group,m.description,aliases[m.id],...(m.tags||[])].join(' ').toLowerCase()
      return (filter==='all'||m.status===filter||m.group===filter)&&terms.every(term=>haystack.includes(term))
    })
    const box=$('catalog')
    box.replaceChildren(...list.map(card))
    if(!list.length){
      const reset=el('button','filter','清除筛选')
      reset.onclick=()=>{$('search').value='';$('filterBar').firstElementChild.click();$('search').focus()}
      const empty=el('div','empty','没有匹配的模块。 ')
      empty.append(reset);box.append(empty)
    }
  }
  document.addEventListener('keydown',e=>{
    if(e.isComposing||e.metaKey||e.ctrlKey||e.altKey)return
    if(e.key==='Escape'&&document.body.classList.contains('expanded'))expand(false)
    if(active!=='overview')return
    if(e.target===$('search')){
      if(e.key==='Escape'){$('search').value='';renderCatalog()}
      if(e.key==='Enter')$('catalog').querySelector('a')?.click()
    }else if(e.key==='/'&&!e.target.isContentEditable&&!e.target.matches('input,textarea,select')){
      e.preventDefault();$('search').focus()
    }
  })
  $('search').addEventListener('input',renderCatalog);renderCatalog();
  // 同源子模块可调用这个下载入口；在主页面发起下载，避免 iframe 下载事件丢失。
  window.saveWorkspaceFile=(blob,filename)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=String(filename).replace(/[\\/:*?"<>|]/g,'_');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)};
  const frames=new Map();
  function getFrame(m){if(frames.has(m.id))return frames.get(m.id);let frame=el('iframe','module-frame');frame.title=m.name+'工作区';frame.id='module-'+m.id;frame.src=m.entry;frame.setAttribute('allowfullscreen','');frames.set(m.id,frame);$('frames').append(frame);return frame;}
  document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault();$('main-content').focus()});
  let active='overview';
  // 导航栏状态独立于工作区聚焦模式，不重建 iframe 或改变模块路由。
  const sidebar=$('workbenchSidebar'), sidebarToggle=$('sidebarToggle');
  const sidebarKey='measurement-workspace:sidebar-collapsed';
  let sidebarCollapsed=false;
  try{sidebarCollapsed=localStorage.getItem(sidebarKey)==='1'}catch{}
  function renderSidebar(){
    const hidden=sidebarCollapsed||document.body.classList.contains('expanded');
    // 如果焦点仍在导航栏中，先将其移到始终可见的切换按钮。
    if(hidden&&sidebar.contains(document.activeElement))sidebarToggle.focus();
    document.body.classList.toggle('nav-collapsed',sidebarCollapsed);
    sidebar.inert=hidden;
    sidebarToggle.setAttribute('aria-expanded',String(!hidden));
    const label=hidden?'展开导航':'收起导航';
    sidebarToggle.setAttribute('aria-label',label);
    sidebarToggle.title=label;
    sidebarToggle.querySelector('span').textContent=label;
  }
  function setSidebarCollapsed(value){
    sidebarCollapsed=value;
    try{localStorage.setItem(sidebarKey,value?'1':'0')}catch{}
    renderSidebar();
  }
  sidebarToggle.addEventListener('click',()=>{
    if(document.body.classList.contains('expanded')){
      setSidebarCollapsed(false);
      expand(false);
    }else setSidebarCollapsed(!sidebarCollapsed);
  });
  renderSidebar();
  function expand(on){
    document.body.classList.toggle('expanded',on)
    $('focusMode').setAttribute('aria-pressed',String(on))
    $('focusMode').textContent=on?'恢复布局':'展开工作区'
    renderSidebar();
    window.scrollTo(0,0)
  }
  $('focusMode').onclick=()=>expand(!document.body.classList.contains('expanded'))
  function refreshOpenTabs(){
    const strip=$('openTabs')
    strip.hidden=frames.size===0
    strip.replaceChildren(el('span','tabs-caption','已打开 '+frames.size))
    for(const id of frames.keys()){
      const m=modules.find(m=>m.id===id)
      const tab=el('div','open-tab')
      const link=el('a','tab-link',m.name)
      link.href='#'+id
      if(active===id)link.setAttribute('aria-current','page')
      const close=el('button','tab-close','×')
      close.type='button'
      close.title='关闭 '+m.name+'（清除该模块工作区）'
      close.setAttribute('aria-label','关闭 '+m.name)
      close.onclick=()=>closeTab(id)
      tab.append(link,close)
      strip.append(tab)
    }
    const selected=strip.querySelector('[aria-current]')?.parentElement
    if(selected){
      const s=strip.getBoundingClientRect(),t=selected.getBoundingClientRect()
      if(t.left<s.left)strip.scrollLeft-=s.left-t.left+8
      else if(t.right>s.right)strip.scrollLeft+=t.right-s.right+8
    }
  }
  function closeTab(id){
    const frame=frames.get(id)
    if(!frame)return
    const m=modules.find(m=>m.id===id)
    if(!confirm('关闭「'+m.name+'」？该模块尚未导出的数据、设置与分析结果将被清除，其他模块不受影响。'))return
    const opened=[...frames.keys()],i=opened.indexOf(id)
    frames.delete(id)
    frame.remove()
    if(active===id){
      const next=opened[i+1]||opened[i-1]||'overview'
      // Replace the closed route so Back does not immediately recreate it.
      history.replaceState(null,'','#'+next)
      route()
    }else refreshOpenTabs()
    const target=$('openTabs').querySelector('[aria-current]')||$('openTabs').querySelector('a')||$('sidebarToggle')
    target.focus()
  }
  function route(){let requested=location.hash.slice(1)||'overview';let m=modules.find(x=>x.id===requested);let id=m?m.id:'overview';if(requested!==id&&requested!=='overview')history.replaceState(null,'','#overview');active=id;
    $('overview').hidden=!!m;$('moduleView').hidden=!m;$('openDirect').hidden=!m||m.status!=='ready';$('currentCrumb').textContent=m?m.name:'总览';document.title=m?m.name+' · 数据分析工作台':'数据分析工作台';for(const a of nav.querySelectorAll('[data-route]')){if(a.dataset.route===id)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
    for(const [key,f] of frames){f.hidden=key!==id||m?.status!=='ready'}
    if(m){$('moduleGroup').textContent=m.group;$('moduleTitle').textContent=m.name;$('moduleDescription').textContent=m.description;$('moduleStatus').textContent=statusText(m);$('moduleStatus').className='status '+m.status;$('reservedPanel').hidden=m.status==='ready';
      if(m.status==='ready'){const frame=getFrame(m);frame.hidden=false;$('openDirect').href=m.entry}
      else {$('reservedIcon').className='module-icon '+m.tone;$('reservedIcon').replaceChildren(icon(m.icon))}
    }
    $('focusMode').hidden=m?.status!=='ready'
    if($('focusMode').hidden)expand(false)
    refreshOpenTabs()
    window.scrollTo(0,0);
  }
  window.addEventListener('hashchange',route);route();
})();