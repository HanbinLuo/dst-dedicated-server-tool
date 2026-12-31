import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {setTimeout as wait} from 'node:timers/promises'
import {randomBytes} from 'node:crypto'
import {root,cluster,shards,config,validate,save,roomPassword} from './settings.mjs'
import {history,restore,recover} from './snapshots.mjs'
import {createRoster} from './players.mjs'
import {createUpdates} from './updates.mjs'

const updates=createUpdates(root)
const roster = createRoster(cluster,shards)
const run = promisify(execFile)
const host = '127.0.0.1:17888'
const site = 'http://' + host
const read = file => fs.existsSync(file) ? fs.readFileSync(file,'utf8') : ''
let busy = ''
let lobby = {}
let nextCheck = 0

function tail(file, size = 262144, includeStart = false) {
  if (!fs.existsSync(file)) return ''
  const fd = fs.openSync(file,'r')
  try {
    const length = fs.fstatSync(fd).size
    const buffer = Buffer.alloc(Math.min(size, length))
    fs.readSync(fd, buffer, 0, buffer.length, length - buffer.length)
    if (!includeStart || length <= size) return buffer.toString('utf8')
    const start = Buffer.alloc(Math.min(size,length-size))
    fs.readSync(fd,start,0,start.length,0)
    return start.toString('utf8') + '\n' + buffer.toString('utf8')
  } finally { fs.closeSync(fd) }
}

function workerKey() {
  return tail(path.join(root,'control.log'),8192).trim().split(/\r?\n/).at(-1)
}

function workers(last = workerKey()) {
  const entry = last.match(/^(\S+) Master (\d+), Caves (\d+)$/)
  if (!entry) return []
  return entry.slice(2).map(value => {
    try { process.kill(Number(value),0); return true } catch { return false }
  })
}

function world(shard, running) {
  const log = path.join(cluster,shard,'server_log.txt')
  const text = tail(log,262144,true)
  const sid = [...text.matchAll(/(?:session\/|new session identifier: )([A-F0-9]{16})/g)].at(-1)?.[1]
  const directory = sid && path.join(cluster,shard,'save','session',sid)
  const meta = directory && fs.existsSync(directory) && fs.readdirSync(directory).filter(n => /^\d+\.meta$/.test(n)).sort().at(-1)
  const snap = meta ? read(path.join(directory,meta)) : ''
  const linked = text.lastIndexOf('is now connected') > text.lastIndexOf('is now disconnected')
  const failed = /Your Server Will Not Start|LUA ERROR stack traceback|Invalid server token/i.test(text)
  const status = !running ? '已停止' : failed ? '启动失败' : linked ? '已连接' : '启动中'
  const mods = [...new Set([...text.matchAll(/Loading mod: workshop-(\d+)/g)].map(m => m[1]))]
  const events = text.split(/\r?\n/).filter(line =>
    /Online Server Started|Communication Success|Sim (un)?paused|Loading mod:|Loading world:|is now connected|is now disconnected|ready!|Shutting down|c_shutdown|CURL ERROR|Account Failed|Will Not Start|LUA ERROR|ModIndex: Load sequence finished|OnLoadPermissionList: .*adminlist|Saving world|Loaded modoverrides|Connection to master failed|World generated|^.*\[Warning\] Could not confirm port/.test(line)
    && !/token|password|pds-|cluster_key|KU_|https?:/i.test(line)
  ).slice(-48).map(s => s.replace(/([A-Z]:\\.*)adminlist\.txt/i,'adminlist.txt').replace(/session\/\w+\//,'存档 ').slice(0,185))
  const scale = [...text.matchAll(/\]: DST_PANEL_[a-f0-9]{24}\s+(\d+)/g)].at(-1)?.[1]
  const paused = running && scale === '0'
  const idle = running && text.lastIndexOf('Sim paused') > text.lastIndexOf('Sim unpaused')
  return {shard,status,mods,events,sid,paused,idle,day:Number(snap.match(/cycles=(\d+)/)?.[1])+1,season:snap.match(/season="(\w+)"/)?.[1]}
}

async function refreshLobby(id) {
  if (!id || Date.now() < nextCheck) return
  nextCheck = Date.now() + 30000
  const regions = [...new Set([lobby.region,'ap-east-1','ap-southeast-1','us-east-1','eu-central-1'].filter(Boolean))]
  for (const region of regions) {
    try {
      const response = await fetch('https://lobby-v2-cdn.klei.com/' + region + '-Steam.json.gz',{signal:AbortSignal.timeout(6500)})
      if (!response.ok) continue
      const room = (await response.json()).GET.find(r => r.session === id && r.dedicated)
      if (room) {
        lobby = {id,region,count:room.connected,time:Date.now()}
        return
      }
    } catch { /* Lobby availability is independent of local server health. */ }
  }
}

function state() {
  const session = workerKey()
  const pids = workers(session)
  const worlds = shards.map((shard,i) => world(shard,pids[i]))
  const running = pids.some(Boolean)
  const ready = worlds.every(w => w.status === '已连接')
  const sid = worlds[0].sid
  if (ready) void refreshLobby(sid)
  const players = roster(ready ? session : null)
  const lobbyCount = ready && lobby.id === sid && Date.now()-lobby.time < 80000 ? lobby.count : null
  const settings = config()
  const missing = ready && settings.mods.some(m => m.enabled && worlds.some(w => !w.mods.includes(m.id)))
  const status = !running ? '已停止' : worlds.some(w => w.status === '启动失败') ? '启动失败' :
    !ready ? '启动中' : missing ? '模组未就绪' : '运行中'
  const paused = worlds.some(w=>w.paused)
  const pauseStatus = !ready ? '' : worlds.every(w=>w.paused) ? '手动暂停' :
    paused ? '暂停未同步' : worlds.every(w=>w.idle) && settings.pause ? '无人自动暂停' : ''
  return {settings,updates:updates.status(settings.revision),running,status,worlds,players,online:players?.length ?? lobbyCount,lobbyCount,busy,ready,paused,pauseStatus,history:history(),
    version:read(path.join(root,'server','version.txt')).trim()}
}

async function command(operation) {
  const tag = randomBytes(12).toString('hex')
  const request = path.join(root,'panel.request')
  const temporary = request+'.'+tag
  const latest = history().points[0]?.number ?? 0
  fs.writeFileSync(temporary,operation+' '+tag+' '+(Date.now()+8000))
  fs.renameSync(temporary,request)
  const marker = new RegExp('\\]: DST_PANEL_'+tag+'\\s+(\\d+)')
  const deadline = Date.now()+20000
  while (Date.now()<deadline) {
    await wait(300)
    const scales = shards.map(shard=>tail(path.join(cluster,shard,'server_log.txt'),32768).match(marker)?.[1])
    if (scales.includes(undefined)) continue
    if (operation==='snapshot') {
      if ((history().points[0]?.number ?? 0)>latest) return
    } else if (scales.every(s=>s===(operation==='pause'?'0':'1'))) return
  }
  throw new Error('两个世界未确认操作，请检查世界状态和运行日志')
}

async function rollback(data,running) {
  if (running!==data.restart) throw new Error('服务器状态已变化，请重新选择快照')
  busy='正在校验快照'
  let stopped = false
  try {
    await restore(data.key,async()=>{
      if (running) {
        await control('Stop')
        stopped = true
      }
      busy='正在备份和恢复两个世界'
      await powershell('control.ps1',['CheckStopped'],10000)
    })
  } finally {
    if (stopped) await control('Start')
  }
}

async function powershell(file, args, timeout) {
  await run('powershell.exe',['-NoProfile','-ExecutionPolicy','RemoteSigned','-File',path.join(root,file),...args],
    {windowsHide:true,cwd:root,timeout,maxBuffer:4194304})
}

async function control(action) {
  busy = action === 'Stop' ? '正在保存并关服' : '正在启动'
  try {
    await powershell('control.ps1',[action],155000)
    if (action === 'Stop') {
      for (let i=0;i<20 && tail(path.join(root,'control.log')).trim().endsWith('Stopped') === false;i++) await wait(250)
      if (workers().some(Boolean)) throw new Error()
    }
    lobby = {}
    nextCheck = 0
  } catch { throw new Error('操作未完成，请检查 DedicatedServer 下的 control.log 和世界日志') }
}

async function action(data) {
  if (busy) throw new Error('上一项操作还在执行')
  const {running,settings,ready} = state()
  const operation = data.operation
  if (operation==='checkMods' || operation==='updateMods') {
    if (running && !ready) throw new Error('请等待两个世界连接完成')
    if (settings.revision!==data.revision) throw new Error('设置已更改，请刷新页面')
    if (operation==='checkMods') {
      const local=updates.status(settings.revision).source==='Local'
      busy=local?'正在检查本机模组缓存':'正在从 Steam 下载并校验模组'
      await updates.check(settings,async(ids,key)=>{
        try { await powershell('mods.ps1',['-Items',ids.join(','),'-Stage',key],600000) }
        catch { throw new Error(local?'缓存不完整，请先在 Steam 订阅并更新所有已启用的模组。原文件未修改。':'Steam 下载或校验失败，请检查网络或模组编号。原文件未修改。') }
      })
      return
    }
    if (running!==data.restart) throw new Error('开服状态已变化，请重新确认更新')
    if (running && state().paused) throw new Error('请先解除手动暂停，或保存关服后更新')
    busy='正在核对待更新的模组'
    updates.verify(data.key,settings.revision)
    if (running) await control('Stop')
    let undo
    try {
      busy='正在备份并更新模组'
      await powershell('control.ps1',['CheckStopped'],10000)
      undo=updates.apply(data.key,config().revision)
      if (running) await control('Start')
    } catch (error) {
      if (running && !workers().some(Boolean) && !error.message.startsWith('模组恢复失败')) {
        undo?.()
        await control('Start')
      }
      throw error
    }
    updates.clear()
    return
  }
  if (operation==='rollback') {
    if (running && !ready) throw new Error('请等待地表与洞穴连接完成')
    return rollback(data,running)
  }
  if (['pause','resume','snapshot'].includes(operation)) {
    if (!ready) throw new Error('请等待地表与洞穴连接完成')
    busy = {pause:'正在暂停',resume:'正在恢复',snapshot:'正在保存两个世界'}[operation]
    try { await command(operation) }
    catch (error) {
      if (operation==='pause') await command('resume')
      throw error
    }
    return
  }
  if (operation === 'stop' && running) return control('Stop')
  if (operation === 'start' && !running) return control('Start')
  if (operation === 'restart' && running) {
    await control('Stop')
    return control('Start')
  }
  if (operation !== 'save' || running !== data.restart) throw new Error('服务器状态已变化，请刷新面板')
  const next = data.settings
  validate(next,settings)
  const needsDownload = next.mods.filter(m => m.enabled && !settings.mods.some(old => old.id === m.id && old.enabled))
  if (needsDownload.length) {
    busy = '正在准备 Steam 模组'
    try { await powershell('mods.ps1',['-Items',needsDownload.map(m => m.id).join(','),'-DownloadOnly'],600000) }
    catch { throw new Error(read(path.join(root,'source.txt')).trim()==='Local' && read(path.join(root,'mod-source.txt')).trim()!=='SteamCMD' ?
      '请先在 Steam 创意工坊订阅并下载模组，再重试。原设置已保留。' :
      'Steam 模组下载未完成，原设置已保留。请检查创意工坊编号和网络。') }
  }
  if (config().revision !== settings.revision) throw new Error('设置已更新，请刷新页面')
  if (running) await control('Stop')
  let restore
  try {
    busy = '正在应用设置'
    if (needsDownload.length) {
      try { await powershell('mods.ps1',['-Items',needsDownload.map(m => m.id).join(','),'-InstallOnly'],60000) }
      catch { throw new Error('模组安装失败，请检查创意工坊文件') }
    }
    restore = save(next)
    if (running) await control('Start')
  } catch (error) {
    if (!workers().some(Boolean)) {
      restore?.()
      if (running) await control('Start')
    }
    throw error
  }
}

const assets = new Map([['/','index.html'],['/style.css','style.css'],['/app.js','app.js'],['/scene.js','scene.js']])
const mime = {html:'text/html',css:'text/css',js:'text/javascript'}
const server = http.createServer(async (req,res) => {
  const send = (status, body, type='application/json') => {
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"})
    res.end(type === 'application/json' ? JSON.stringify(body) : body)
  }
  if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== site)) return send(403,{})
  try {
    if (req.method === 'GET' && assets.has(req.url)) {
      const file = assets.get(req.url)
      return send(200,read(path.join(import.meta.dirname,file)),mime[file.split('.').at(-1)])
    }
    if (req.method === 'GET' && req.url === '/api/status') return send(200,state())
    if (req.method !== 'POST' || req.url !== '/api/action') return send(404,{})
    if (req.headers.origin !== site || req.headers['x-dst-panel'] !== '1' || req.headers['content-type'] !== 'application/json') return send(403,{})
    req.setEncoding('utf8')
    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (body.length > 65536) return send(413,{})
    }
    const data = JSON.parse(body)
    if (busy) return send(409,{error:'操作进行中，请稍候'})
    if (data.operation === 'viewPassword') return send(200,{password:roomPassword()})
    try { await action(data) } finally { busy = '' }
    send(200,state())
  } catch (error) {
    send(400,{error:/^[\u4e00-\u9fff]/.test(error.message) ? error.message : '操作失败，请检查配置文件和日志'})
  }
})
server.listen(17888,'127.0.0.1',recover)

