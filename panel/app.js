const $ = id => document.getElementById(id)
const paths = {
  pause:'M6 4h4v16H6zM14 4h4v16h-4z',
  play:'M6 4l14 8-14 8z',
  save:'M4 3h13l4 4v14H3V3zM7 3v6h9V3M7 21v-8h10v8',
  undo:'M3 10h11a6 6 0 0 1 0 12h-4M3 10l6-6M3 10l6 6',
  tent:'M2 20 14 3M10 3l12 17H2M8 20l4-7 4 7M18 4v4m-2-2h4',
  monitor:'M3 4h18v13H3zM12 17v4m-5 0h10',
  refresh:'M20 10a8 8 0 1 0 0 5M20 4v6h-6',
  power:'M12 2v10M7 5a9 9 0 1 0 10 0',
  leaf:'M20 3C17 6 4 3 4 14a6 6 0 0 0 6 6C21 20 20 8 20 3ZM2 22l12-12',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  chevron:'M9 6l6 6-6 6',plus:'M12 4v16M4 12h16',x:'M6 6l12 12M18 6 6 18',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  tree:'M12 2 6 10h3l-5 7h16l-5-7h3zM12 17v5M8 22h8',
  cave:'M2 20 5 9l6-6 7 4 4 13H2ZM7 20l2-7 4-3 4 10M5 9l4 1m5-5-1 5',
  heart:'M12 21 3 12C-2 4 8 0 12 7c4-7 14-3 9 5Z',
  sign:'M12 2v2m0 10v8M3 5h14l5 4-5 4H3zM8 9h5',
  target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 2v5m0 10v5M2 12h5m10 0h5M12 12h.1',
  eye:'M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  spiral:'M12 12c-1-3 4-3 4 0 0 6-9 6-9 0C7 3 20 3 20 12c0 12-17 12-17 0Q3 5 10 3',
  pin:'M12 22s8-8 8-13A8 8 0 1 0 4 9c0 5 8 13 8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  snow:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4m10 14-1-4 4-1M4 14l4 1-1 4M17 5l-1 4 4 1',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  tune:'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z',
  box:'m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10'
}
const icons = {'1185229307':['heart','red'],'1595631294':['sign','gold'],'2078243581':['target','red'],
  '2287303119':['eye','blue'],'362175979':['spiral','purple'],'378160973':['pin','green'],
  '3858272865':['snow','blue'],'786654500':['search','gold']}
function el(tag,cls='',text=''){
  const node=document.createElement(tag)
  node.className=cls
  node.textContent=text
  return node
}
function icon(key,cls=''){
  const node=el('i',cls)
  node.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[key]+'"/></svg>'
  return node
}
document.querySelectorAll('[data-icon]').forEach(i=>i.replaceWith(icon(i.dataset.icon)))
function show(page){
  for(const item of document.querySelectorAll('nav button')){
    const active=item.dataset.page===page
    item.classList.toggle('active',active)
    $(item.dataset.page).hidden=!active
  }
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>show(b.dataset.page))
$('editLimit').onclick=()=>{show('settings');$('max').focus();$('max').select()}
let current, draft, sending=false, dirty=false
function notify(text=''){
  $('notice').textContent=text
  $('notice').hidden=!text
}
function changed(value=true){
  dirty=value
  $('saveBar').hidden=!dirty
  if(current)renderUpdates(current)
}
function dialog(title,content,ok,onSubmit){
  $('dialogTitle').textContent=title
  $('dialogContent').replaceChildren(...content)
  $('confirm').textContent=ok
  $('dialogForm').onsubmit=event=>{
    event.preventDefault()
    if(onSubmit()!==false) $('modal').close()
  }
  $('modal').showModal()
}
$('close').onclick=$('back').onclick=()=>$('modal').close()
let hideTimer
$('modal').onclose=()=>{
  clearTimeout(hideTimer)
  $('dialogContent').replaceChildren()
  $('dialogForm').onsubmit=null
}
$('reveal').onclick=async()=>{
  $('reveal').disabled=true
  try {
    const {password}=await request({operation:'viewPassword'})
    if($('settings').hidden || $('modal').open || document.hidden)return
    dialog('当前房间密码',[el('code','roomCode',password || '未设置密码'),el('small','','20 秒后自动隐藏')],'知道了',()=>{})
    hideTimer=setTimeout(()=>$('modal').close(),20000)
  }catch(e){notify(e.message)}
  finally{$('reveal').disabled=false}
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && $('dialogContent').querySelector('.roomCode'))$('modal').close()
})
$('changePassword').onclick=()=>{
  const {field,input}=inputField('新房间密码','password','')
  input.autocomplete='new-password'
  input.maxLength=32
  input.pattern='[!-~]+'
  input.required=true
  dialog('更换房间密码',[field,el('small','','保存设置后生效，最多 32 个英文字符、数字或符号，不含空格。')],'应用修改',()=>{
    draft.password=input.value
    $('passwordLabel').textContent='房间密码 · 新密码待保存'
    changed()
  })
}
function inputField(title,type,value){
  const field=el('label',type==='checkbox'?'toggle':'',title)
  const input=el('input')
  input.type=type
  if(type==='checkbox')input.checked=value
  else input.value=value
  if(type==='number'){input.step='any';input.required=true}
  field.append(input)
  return {field,input}
}
function editMod(mod){
  const values=Object.entries(mod.options).map(([key,v])=>{
    const type={boolean:'checkbox',number:'number',string:'text'}[typeof v]
    return {key,...inputField(key || '默认选项',type,v)}
  })
  dialog(mod.name,values.map(v=>v.field),'应用参数',()=>{
    for(const {key,input} of values){
      mod.options[key]=input.type==='checkbox'?input.checked:input.type==='number'?input.valueAsNumber:input.value
    }
    changed()
  })
}
$('add').onclick=()=>{
  const {field,input}=inputField('Steam 创意工坊 ID 或物品链接','text','')
  input.placeholder='例如 1185229307'
  input.required=true
  input.oninput=()=>input.setCustomValidity('')
  dialog('添加服务器模组',[field],'添加',()=>{
    const value=input.value.trim()
    const id=value.match(/^\d{6,12}$/)?.[0] || value.match(/[?&]id=(\d{6,12})(?:&|$)/)?.[1]
    if(!id || draft.mods.some(m=>m.id===id)){
      input.setCustomValidity(id?'此模组已在列表中':'请填写有效的创意工坊物品编号')
      input.reportValidity()
      return false
    }
    draft.mods.push({id,name:'创意工坊 '+id,enabled:true,options:{}})
    renderMods()
    changed()
  })
}
function renderMods(){
  $('modcount').textContent=draft.mods.filter(m=>m.enabled).length+' / '+draft.mods.length+' 已启用'
  $('modlist').replaceChildren(...draft.mods.map(mod=>{
    const row=el('div','mod')
    const [shape,tint]=icons[mod.id]||['box','green']
    const label=el('div','label')
    label.append(el('b','',mod.name),el('small','',mod.id))
    const toggle=el('input')
    toggle.type='checkbox'
    toggle.setAttribute('role','switch')
    toggle.setAttribute('aria-label',mod.name)
    toggle.checked=mod.enabled
    toggle.onchange=()=>{
      mod.enabled=toggle.checked
      $('modcount').textContent=draft.mods.filter(m=>m.enabled).length+' / '+draft.mods.length+' 已启用'
      changed()
    }
    row.append(icon(shape,'tile '+tint),label)
    if(Object.keys(mod.options).length){
      const button=el('button','icon')
      button.title='配置 '+mod.name
      button.setAttribute('aria-label',button.title)
      button.append(icon('tune'))
      button.onclick=()=>editMod(mod)
      row.append(button)
    }
    row.append(toggle)
    return row
  }))
}
const idPattern=/^KU_[A-Za-z0-9_-]{8,32}$/
let lastRoster=''
function idLine(id){
  const row=el('div','idLine')
  const code=el('code','',id)
  const copy=el('button','text','复制')
  copy.setAttribute('aria-label','复制 Klei ID '+id)
  copy.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(id)
      copy.textContent='已复制'
      setTimeout(()=>copy.textContent='复制',1600)
    }catch{
      window.getSelection().selectAllChildren(code)
      notify('已选中 Klei ID，请按 Ctrl+C 复制。')
    }
  }
  row.append(code,copy)
  return row
}
function renderRoster(){
  const {players,settings,running,ready,busy,lobbyCount}=current
  const key=JSON.stringify([players,settings.admins,draft.admins,running,ready,!!busy,sending,lobbyCount])
  if(lastRoster===key)return
  lastRoster=key
  const list=$('players')
  list.replaceChildren()
  if(!players?.length){
    list.append(el('small','',!running?'开服后可查看玩家的 Klei ID':!ready?'等待两个世界连接':
      !players?'暂时无法读取玩家名单':lobbyCount>0?'正在等待本机与大厅人数同步':'暂无在线玩家'))
  }
  for(const {id,name,shards} of players||[]){
    const row=el('div','playerRow')
    const title=el('div','row')
    title.append(el('b','',name || '未获取昵称'),el('small','',shards.length>1?'跨世界切换中':shards[0]==='Master'?'地表':'洞穴'))
    const line=idLine(id)
    const saved=settings.admins.includes(id)
    if(draft.admins.includes(id)){
      line.append(el('span','roleTag',saved?'管理员':'待添加'))
    }else{
      const button=el('button','text',saved?'撤销移除':'设为管理员')
      button.disabled=!!busy||sending
      button.onclick=()=>{
        if(!current.players?.some(p=>p.id===id))return
        if(!addAdmins([id]))return
        notify('已加入管理员草稿，保存后生效。')
      }
      line.append(button)
    }
    row.append(title,line)
    list.append(row)
  }
  if(players?.length && lobbyCount!=null && lobbyCount!==players.length){
    list.append(el('small','','Klei 大厅显示 '+lobbyCount+' 人，可能存在同步延迟。'))
  }
  $('adminCount').textContent=draft.admins.length+' / 32'
  const names=new Map((players||[]).map(p=>[p.id,p.name]))
  const entries=draft.admins.map(id=>{
    const card=el('div','adminRow')
    const label=el('div')
    const status=!settings.admins.includes(id)?'待添加':names.has(id)?'在线':'已配置'
    label.append(el('small','', [names.get(id),status].filter(Boolean).join(' · ')),idLine(id))
    const remove=el('button','text','移除')
    remove.setAttribute('aria-label','移除管理员 '+id)
    remove.onclick=()=>{
      draft.admins=draft.admins.filter(a=>a!==id)
      changed()
      notify('已从管理员草稿移除，保存后生效。')
      renderRoster()
    }
    card.append(label,remove)
    return card
  })
  $('admins').replaceChildren(...entries)
  if(!entries.length)$('admins').append(el('small','','尚未配置管理员'))
}
function addAdmins(ids){
  const combined=[...new Set([...draft.admins,...ids])]
  if(combined.length>32){notify('管理员最多 32 人。');return false}
  if(combined.length===draft.admins.length)return false
  draft.admins=combined
  changed()
  renderRoster()
  return true
}
$('manageAdmins').onclick=()=>{
  show('settings')
  $('adminPanel').scrollIntoView({block:'nearest'})
}
$('addAdmin').onclick=()=>{
  const field=el('label','','Klei ID')
  const input=el('textarea')
  input.placeholder='粘贴一个或多个 KU_ 开头的 ID'
  input.rows=4
  input.maxLength=1800
  input.spellcheck=false
  input.required=true
  input.oninput=()=>input.setCustomValidity('')
  field.append(input)
  dialog('添加管理员',[field,el('small','','多个 ID 可用换行、空格、逗号或分号分隔，重复项自动合并。')],'加入名单',()=>{
    const ids=input.value.split(/[,，;；\s]+/).filter(Boolean)
    const size=new Set([...draft.admins,...ids]).size
    const error=!ids.length||ids.some(id=>!idPattern.test(id))?'请检查每个 Klei ID，须以 KU_ 开头。':
      size>32?'最多添加 32 名管理员。':size===draft.admins.length?'这些 ID 已在名单中。':''
    if(error){input.setCustomValidity(error);input.reportValidity();return false}
    addAdmins(ids)
    notify('已更新管理员草稿，保存后生效。')
  })
  input.focus()
}
function reset(){
  draft=structuredClone(current.settings)
  $('room').value=draft.name
  $('max').value=draft.max
  renderRoster()
  $('pause').checked=draft.pause
  $('pvp').checked=draft.pvp
  $('passwordLabel').textContent=draft.hasPassword?'房间密码 · 已设置':'房间密码 · 未设置'
  renderMods()
  changed(false)
}
$('settings').oninput=()=>changed()
$('cancel').onclick=()=>{reset();notify()}
function renderLogs(){
  const log=current.worlds[Number($('shard').value)].events.join('\n') || '暂无运行记录'
  if($('events').textContent!==log){
    $('events').textContent=log
    $('events').scrollTop=$('events').scrollHeight
  }
}
$('shard').onchange=renderLogs
const seasons={autumn:'秋季',summer:'夏季',spring:'春季',winter:'冬季'}
const formatTime=new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'medium',hour12:false})
let lastHistory=''
function renderSnapshots(data){
  const {points,archives}=data.history
  const blocked=!!data.busy || sending || (data.running&&!data.ready)
  $('snapshot').disabled=blocked||!data.ready
  $('snapshot').title=data.ready?'同步保存地表与洞穴':'请先启动服务器并等待两个世界连接'
  const signature=JSON.stringify([points,archives,blocked,data.running])
  if(signature===lastHistory)return
  lastHistory=signature
  function snapshotRow(point,index){
    const row=el('div','point')
    const label=el('div')
    const date=formatTime.format(point.time)
    const day='第 '+point.day+' 天 · '+(seasons[point.season]||point.season)
    label.append(el('b','',day),el('small','',date))
    const action=point.archive?'恢复备份':'回滚'
    const button=el('button','',action)
    button.prepend(icon('undo'))
    button.disabled=blocked
    button.setAttribute('aria-label',action+' #'+point.number+' '+date)
    button.onclick=()=>{
      const text='将地表、洞穴和玩家进度恢复至 '+date+'（'+day+'，#'+point.number+'）。'
      const impact=data.running?'所有在线玩家将断开，备份当前进度后自动重启。':'备份当前进度后保持关服。'
      confirmAction('确认'+action,text+impact,{operation:'rollback',key:point.key,restart:data.running})
    }
    row.append(el('span','number','#'+point.number),label)
    if(!point.archive && index===0)row.append(el('span','latest','最新'))
    row.append(button)
    return row
  }
  $('points').replaceChildren(...points.map(snapshotRow))
  if(!points.length)$('points').append(el('p','hint','暂无地表和洞穴都保存完整的快照。'))
  $('previous').hidden=!archives.length
  $('archives').replaceChildren(...archives.map(snapshotRow))
}
function renderUpdates(data){
  const info=data.updates
  const local=info?.source==='Local'
  const count=info?.changes?.length || 0
  const locked=!!data.busy||sending||dirty||(data.running&&!data.ready)
  $('checkMods').disabled=locked||!data.settings.mods.some(m=>m.enabled)
  $('updateMods').disabled=locked||data.paused
  $('updateMods').hidden=!count
  $('updateMods').textContent='应用更新 ('+count+')'
  const text=dirty?'请先保存或撤销当前修改。':
    data.busy|| (info?.time ? '已检查 '+info.count+' 个模组 · '+(count?count+' 个有变化':'文件一致') :
    local?'本机 Steam 库 · 请先在 Steam 完成下载':'SteamCMD · 检查时下载并校验已启用的模组')
  $('updateHint').textContent=text
  $('updateHint').title=info?.time?formatTime.format(info.time):''
  $('changes').replaceChildren(...(info?.changes||[]).map(change=>{
    const row=el('div','row')
    const meta=change.current && change.next && change.current!==change.next?
      change.current+' → '+change.next:'文件有变化'
    row.append(el('span','',change.name),el('code','',meta))
    return row
  }))
  if(count&&data.paused)$('updateHint').textContent+=' · 解除手动暂停后可更新'
  const last=data.history.points[0]
  $('latestSave').textContent=last?'#'+last.number+' · 第 '+last.day+' 天 · '+formatTime.format(last.time):'等待两个世界保存'
  $('quickSave').disabled=!!data.busy||sending||!data.ready
}
$('quickSave').onclick=()=>execute({operation:'snapshot'})
$('openHistory').onclick=()=>show('snapshots')
$('checkMods').onclick=()=>execute({operation:'checkMods',revision:draft.revision})
$('updateMods').onclick=()=>{
  const names=current.updates.changes.map(change=>change.name).join('、')
  const impact=current.running?'将保存关服，备份旧模组并重启。在线玩家需要重新加入。':'将备份旧模组并更新，完成后保持关服。'
  confirmAction('确认更新模组',names+'。'+impact,{operation:'updateMods',revision:draft.revision,key:current.updates.key,restart:current.running})
}
$('copySave').onclick=async()=>{
  try{
    await navigator.clipboard.writeText('c_save()')
    $('copySave').textContent='已复制'
    setTimeout(()=>$('copySave').textContent='复制命令',1800)
  }catch{window.getSelection().selectAllChildren($('saveCommand'));notify('请按 Ctrl+C 复制选中的命令。')}
}
function render(data){
  current=data
  const {settings,running,status,online,busy}=data
  if(!draft || (!dirty && settings.revision!==draft.revision))reset()
  $('status').textContent=busy || (status==='运行中' && data.pauseStatus ? status+' · '+data.pauseStatus : status)
  $('status').className=status==='运行中'&&!busy&&!data.paused?'good':''
  $('name').textContent=settings.name
  $('protection').replaceChildren(icon('lock'),settings.hasPassword?'密码房间':'公开房间')
  $('version').textContent='v'+data.version
  $('power').replaceChildren(icon('power'),running?'保存并关服':'启动服务器')
  $('restart').hidden=!running
  $('manual').hidden=!running
  $('manual').disabled=!data.ready||!!busy||sending
  $('manual').replaceChildren(icon(data.paused?'play':'pause'),data.paused?'继续':'暂停')
  $('manual').title=data.paused?'解除手动暂停，无人时仍遵循自动暂停设置':'同时暂停地表和洞穴'
  $('online').textContent=running?(online??'—'):0
  $('limit').textContent='/ '+settings.max
  $('sync').textContent=!running?'离线':data.players?'本机名单':online===null?'待同步':'Klei 大厅'
  renderRoster()
  $('seats').replaceChildren(...Array.from({length:Math.min(settings.max,64)},(_,i)=>el('span',i<online?'filled':'')))
  $('worlds').replaceChildren(...data.worlds.map((world,index)=>{
    const row=el('div','world')
    const label=el('div')
    const meta=world.day?'第 '+world.day+' 天 · '+(seasons[world.season]||'未知季节'):'等待存档'
    label.append(el('strong','',index?'洞穴':'地表'),el('small','',meta))
    row.append(icon(index?'cave':'tree','tile '+(index?'purple':'green')),label,
      el('span','health '+(world.status==='已连接'&&!world.paused?'good':''),world.paused?'已暂停':world.status))
    return row
  }))
  $('save').textContent=running?'保存并重启':'保存设置'
  for(const id of ['power','restart','save','add','cancel'])$(id).disabled=!!busy||sending
  $('settings').inert=$('modlist').inert=!!busy||sending
  renderLogs()
  renderSnapshots(data)
  renderUpdates(data)
}
async function request(body){
  const response=await fetch(body?'/api/action':'/api/status',body?{
    method:'POST',headers:{'Content-Type':'application/json','X-DST-Panel':'1'},body:JSON.stringify(body)
  }:{})
  const data=await response.json()
  if(!response.ok)throw new Error(data.error || '面板请求失败')
  return data
}
async function execute(payload){
  sending=true
  render(current)
  notify('正在执行，请稍候…')
  try{
    const result=await request(payload)
    if(payload.operation==='save'){dirty=false;draft=null}
    render(result)
    const messages={
      checkMods:result.updates?.changes?.length?'已准备更新，请核对模组清单后再应用。':'已校验，当前模组与来源一致，无需重启。',
      updateMods:result.running?'模组已更新，服务器正在启动。请等待两个世界连接。':'模组已更新，服务器保持关闭。',
      save:'设置已保存。',pause:'地表和洞穴均已手动暂停。',
      resume:result.pauseStatus==='无人自动暂停'?'已解除手动暂停，玩家加入后游戏继续。':'已解除手动暂停。',
      snapshot:'地表和洞穴已保存快照 #'+result.history.points[0]?.number+'。',
      rollback:'已恢复所选进度，原进度可在「回滚前备份」中找回。'
    }
    notify(messages[payload.operation]||'')
  }catch(e){notify(e.message)}
  finally{sending=false;render(current)}
}
function confirmAction(title,description,payload){
  dialog(title,[el('p','',description)],title,()=>{void execute(payload)})
}
$('power').onclick=()=>current.running?
  confirmAction('保存并关服','将保存地表和洞穴进度，所有在线玩家都会断开连接。',{operation:'stop'}):execute({operation:'start'})
$('restart').onclick=()=>confirmAction('重启服务器','保存两个世界后重新启动，在线玩家需要重新加入。',{operation:'restart'})
$('manual').onclick=()=>execute({operation:current.paused?'resume':'pause'})
$('snapshot').onclick=()=>execute({operation:'snapshot'})
$('save').onclick=()=>{
  if(!$('max').reportValidity())return
  const settings={...draft,name:$('room').value,max:$('max').valueAsNumber,password:draft.password || '',
    pause:$('pause').checked,pvp:$('pvp').checked}
  const payload={operation:'save',restart:current.running,settings}
  const added=settings.admins.filter(id=>!current.settings.admins.includes(id))
  const removed=current.settings.admins.filter(id=>!settings.admins.includes(id))
  if(added.length||removed.length){
    const content=[]
    if(added.length)content.push(el('p','adminDiff','新增管理员（授予管理权限）\n'+added.join('\n')))
    if(removed.length)content.push(el('p','adminDiff','移除管理员\n'+removed.join('\n')))
    if(!settings.admins.length)content.push(el('p','adminDiff','保存后管理员名单将为空。'))
    if(current.running)content.push(el('p','','保存世界并重启后生效，在线玩家需要重新加入。'))
    dialog('确认管理员变更',content,current.running?'保存并重启':'保存设置',()=>{void execute(payload)})
  }else if(current.running)confirmAction('保存并重启','将备份配置并保存世界，重启后启用新设置。在线玩家需要重新加入。',payload)
  else void execute(payload)
}
async function poll(){
  try{
    const data=await request()
    if(!sending || data.busy)render(data)
  }catch(e){$('status').textContent='连接中断';notify(e.message)}
  setTimeout(poll,3500)
}
poll()
