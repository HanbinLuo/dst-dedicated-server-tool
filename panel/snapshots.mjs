import fs from 'node:fs'
import path from 'node:path'
import {randomUUID, createHash} from 'node:crypto'
import {cluster,root,shards} from './settings.mjs'

const backups = path.join(root,'Backups','rollback')
const marker = path.join(root,'restore.pending')
const live = shard => path.join(cluster,shard,'save')
const backupName = /^\d{13}-[0-9a-f-]{36}$/
const filePattern = /^(\d{10})(?:\.meta)?$/

function snapshots(save) {
  const index = path.join(save,'shardindex')
  if (!fs.existsSync(index)) return []
  const sid = fs.readFileSync(index,'utf8').match(/\bsession_id\s*=\s*"([0-9A-F]{16})"/i)?.[1]
  if (!sid) return []
  const dir = path.join(save,'session',sid)
  if (!fs.existsSync(dir)) return []
  const points = []
  for (const name of fs.readdirSync(dir).filter(n=>/^\d{10}$/.test(n)).sort().reverse()) {
    const file = path.join(dir,name)
    const stat = fs.statSync(file,{throwIfNoEntry:false})
    if (!stat?.isFile() || stat.size===0 || !fs.existsSync(file+'.meta')) continue
    const meta = fs.readFileSync(file+'.meta','utf8')
    const day = Number(meta.match(/\bcycles=(\d+)/)?.[1])+1
    const season = meta.match(/\bseason="(\w+)"/)?.[1]
    if (!day || !season) continue
    points.push({name,sid,day,season,time:Math.round(stat.mtimeMs),size:stat.size})
  }
  return points
}

function paired(source) {
  const caves = snapshots(source('Caves'))
  const result = []
  for (const surface of snapshots(source('Master'))) {
    const cave = caves.find(p=>p.name===surface.name && p.day===surface.day && p.season===surface.season)
    if (!cave) continue
    const key = createHash('sha256').update(JSON.stringify([surface,cave])).digest('hex')
    result.push({key,number:Number(surface.name),day:surface.day,season:surface.season,time:surface.time})
  }
  return result
}

export function history() {
  const points = paired(live)
  const archives = []
  if (fs.existsSync(backups)) {
    for (const name of fs.readdirSync(backups).filter(n=>backupName.test(n)).sort().reverse()) {
      const file = path.join(backups,name,'complete.json')
      if (!fs.existsSync(file)) continue
      const info = JSON.parse(fs.readFileSync(file,'utf8'))
      archives.push({...info,key:name,archive:true})
    }
  }
  return {points,archives}
}

// Restore original directories if the panel exited between the two renames.
export function recover() {
  if (!fs.existsSync(marker)) return
  const id = fs.readFileSync(marker,'utf8')
  if (!backupName.test(id)) throw new Error('请检查未完成的回滚记录')
  const dir = path.join(backups,id)
  if (!fs.existsSync(path.join(dir,'complete.json'))) {
    for (const shard of shards) {
      const old = path.join(dir,shard)
      if (!fs.existsSync(old)) continue
      if (fs.existsSync(live(shard))) fs.renameSync(live(shard),path.join(dir,'interrupted-'+shard))
      fs.renameSync(old,live(shard))
    }
  }
  fs.unlinkSync(marker)
}

export async function restore(key, beforeSwap) {
  const {points,archives} = history()
  const target = [...points,...archives].find(p=>p.key===key)
  if (!target) throw new Error('快照已变化，请刷新后重新选择')
  const source = target.archive ? shard=>path.join(backups,target.key,shard) : live
  const id = Date.now()+'-'+randomUUID()
  const folder = path.join(backups,id)
  const stage = shard => path.join(folder,'new-'+shard)
  fs.mkdirSync(folder,{recursive:true})
  // Pin both worlds before a shutdown save rotates out an older snapshot.
  for (const shard of shards) {
    const dir = source(shard)
    const sid = snapshots(dir).find(p=>Number(p.name)===target.number)?.sid
    if (!sid) throw new Error('缺少目标存档，已取消回滚')
    const session = path.join(dir,'session',sid) + path.sep
    fs.cpSync(dir,stage(shard),{recursive:true,preserveTimestamps:true,filter(file) {
      if (fs.lstatSync(file).isSymbolicLink()) throw new Error('存档存在链接，无法安全恢复')
      if (target.archive || !file.startsWith(session)) return true
      const entry = path.basename(file).match(filePattern)
      // The per-player directories use the same snapshot sequence.
      return !entry || Number(entry[1])<=target.number
    }})
  }
  if (paired(stage)[0]?.number !== target.number || (!target.archive && !paired(live).some(p=>p.key===key))) {
    throw new Error('快照配对校验失败，已取消回滚')
  }
  await beforeSwap()
  const latest = paired(live)[0]
  if (!latest || shards.some(shard=>Number(snapshots(live(shard))[0]?.name)!==latest.number)) {
    throw new Error('地表和洞穴的最新存档未同步，已取消回滚')
  }
  const temp = path.join(folder,'pending')
  fs.writeFileSync(temp,id)
  fs.renameSync(temp,marker)
  try {
    for (const shard of shards) {
      fs.renameSync(live(shard),path.join(folder,shard))
      fs.renameSync(stage(shard),live(shard))
    }
    if (paired(live)[0]?.number !== target.number) throw new Error('恢复校验失败')
    const manifest = path.join(folder,'backup.tmp')
    fs.writeFileSync(manifest,JSON.stringify({...latest,time:Date.now()}))
    fs.renameSync(manifest,path.join(folder,'complete.json'))
  } finally {
    recover()
  }
}
