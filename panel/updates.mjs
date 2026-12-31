import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomBytes} from 'node:crypto'

const worlds = ['Master','Caves']
const ugc = shard => path.join('ugc_mods','Cluster_1',shard)
const item = (shard,id) => path.join(ugc(shard),'content','322330',id)
const legacy = id => path.join('mods','workshop-'+id)
const manifest = shard => path.join(ugc(shard),'appworkshop_322330.acf')

// Compare content, including removed files. Never load a mod's Lua into the panel.
function digest(file) {
  if (!fs.existsSync(file)) return '-'
  const hash = createHash('sha256')
  function visit(target) {
    const stat=fs.lstatSync(target)
    if (stat.isSymbolicLink()) throw new Error('检测到链接，已停止更新')
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(target).sort()) visit(path.join(target,child))
    } else {
      hash.update(JSON.stringify([path.relative(file,target),stat.size]))
      hash.update(fs.readFileSync(target))
    }
  }
  visit(file)
  return hash.digest('hex')
}

function version(dir) {
  const info=path.join(dir,'modinfo.lua')
  if (!fs.existsSync(info)) return ''
  return fs.readFileSync(info,'utf8').match(/^\s*version\s*=\s*["']?([\d.a-z_-]{1,24})/im)?.[1] || ''
}

export function createUpdates(root) {
  const live=path.join(root,'server')
  const work=path.join(root,'ModUpdate')
  let pending
  function source() {
    for (const name of ['mod-source.txt','source.txt']) {
      const file=path.join(root,name)
      if (fs.existsSync(file)) return fs.readFileSync(file,'utf8').trim()==='Local'?'Local':'SteamCMD'
    }
    return fs.existsSync(path.join(root,'steamcmd','steamcmd.exe'))?'SteamCMD':'Local'
  }
  function clear() {
    const stage=pending?.stage
    pending=null
    if (stage) fs.rmSync(stage,{recursive:true,force:true})
  }
  function status(revision) {
    return {source:source(),...(pending?.revision===revision ? pending.report : {})}
  }
  async function check(settings,prepare) {
    if (settings.different) throw new Error('两个世界的模组配置不同，请先核对')
    const mods=settings.mods.filter(m=>m.enabled)
    if (!mods.length || mods.some(m=>!/^\d{6,12}$/.test(m.id))) throw new Error('请先检查已启用的模组编号')
    clear()
    const key=randomBytes(12).toString('hex')
    const stage=path.join(work,key)
    const changes=[], files=new Map()
    function track(rel) {
      const before=digest(path.join(live,rel)), after=digest(path.join(stage,rel))
      if (before===after) return false
      files.set(rel,{before,after})
      return true
    }
    try {
      await prepare(mods.map(m=>m.id),key)
      for (const {id,name} of mods) {
        const oldStyle=fs.existsSync(path.join(stage,legacy(id),'modinfo.lua'))
        const paths=[legacy(id)]
        for (const shard of worlds) {
          const rel=item(shard,id)
          if (!fs.existsSync(path.join(stage,rel,oldStyle?'':'modinfo.lua'))) throw new Error('模组文件不完整，请重新检查')
          paths.push(rel)
        }
        const changed=paths.map(track).some(Boolean)
        if (changed) {
          const current=version(path.join(live,legacy(id))) || version(path.join(live,item('Master',id)))
          const next=version(path.join(stage,oldStyle?legacy(id):item('Master',id)))
          changes.push({id,name,current,next})
        }
      }
      if (changes.length) {
        for (const shard of worlds) {
          if (!fs.existsSync(path.join(stage,manifest(shard)))) throw new Error('缺少创意工坊清单')
          track(manifest(shard))
        }
      } else fs.rmSync(stage,{recursive:true,force:true})
      pending={revision:settings.revision,stage,files,report:{key,time:Date.now(),count:mods.length,changes}}
    } catch (error) {
      fs.rmSync(stage,{recursive:true,force:true})
      throw error
    }
  }
  function verify(key,revision) {
    if (!pending || pending.report.key!==key || pending.revision!==revision || !pending.files.size) {
      throw new Error('更新清单已变化，请重新检查')
    }
    for (const [rel,expected] of pending.files) {
      if (digest(path.join(live,rel))!==expected.before || digest(path.join(pending.stage,rel))!==expected.after)
        throw new Error('模组文件已变化，请重新检查')
    }
  }
  function apply(key,revision) {
    verify(key,revision)
    const {stage,files}=pending
    const backup=path.join(root,'Backups','mods-'+Date.now()+'-'+key)
    const moves=[]
    function move(from,to) {
      rename(from,to)
      moves.push([from,to])
    }
    function undo() {
      for (const [from,to] of moves.reverse()) rename(to,from)
    }
    function rename(from,to) {
      fs.mkdirSync(path.dirname(to),{recursive:true})
      fs.renameSync(from,to)
    }
    try {
      for (const [rel,expected] of files) {
        const file=path.join(live,rel)
        if (expected.before!=='-') move(file,path.join(backup,rel))
        if (expected.after!=='-') move(path.join(stage,rel),file)
      }
    } catch {
      try { undo() } catch { throw new Error('模组恢复失败，请先检查 Backups 下的备份') }
      throw new Error('模组替换失败，原文件已恢复')
    }
    return undo
  }
  return {check,verify,apply,clear,status}
}
