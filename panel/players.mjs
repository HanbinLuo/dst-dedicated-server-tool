import fs from 'node:fs'
import path from 'node:path'

// Read only current server logs. Never infer users from chat, saves or the local host object.
function event(players, line, shard) {
  const body = line.match(/^\[\d+:\d{2}:\d{2}\]:\s*(.*)$/)?.[1]
  if (!body) return
  const joined = body.match(/^Client authenticated: \((KU_[A-Za-z0-9_-]{8,32})\)\s*(.*)$/)
  if (joined) {
    const name = joined[2].replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,96)
    players.set(joined[1], name)
    return
  }
  const client = body.match(/^\[ClientObject\] Initialized \(authenticated\) on server: .*?\buserid=(KU_[A-Za-z0-9_-]{8,32})(?=\s|$)/)
  if (client && !players.has(client[1])) players.set(client[1], '')
  const left = body.match(/^\[Shard\] \((KU_[A-Za-z0-9_-]{8,32})\) disconnected from (Master|Caves)\b/)
  if (left && left[2] === shard) players.delete(left[1])
  const lost = body.match(/^Client disconnected: \((KU_[A-Za-z0-9_-]{8,32})\)/)
  if (lost) players.delete(lost[1])
}

// Keep a byte offset and an unfinished line so a split UTF-8 name survives the next poll.
function update(cache, dir, shard, session) {
  const fd = fs.openSync(path.join(dir,shard,'server_log.txt'),'r')
  try {
    const stat = fs.fstatSync(fd)
    const key = [session,stat.ino,stat.birthtimeMs].join('/')
    let log = cache.get(shard)
    if (!log || key !== log.key || stat.size < log.offset ||
        (stat.size === log.offset && stat.mtimeMs !== log.modified)) {
      log = {key,offset:0,partial:Buffer.alloc(0),players:new Map()}
      cache.set(shard,log)
    }
    while (log.offset < stat.size) {
      const block = Buffer.allocUnsafe(Math.min(65536,stat.size-log.offset))
      const n = fs.readSync(fd,block,0,block.length,log.offset)
      if (!n) throw new Error('日志已轮换')
      log.offset += n
      const bytes = Buffer.concat([log.partial,block.subarray(0,n)])
      const end = bytes.lastIndexOf(10)+1
      for (const line of bytes.toString('utf8',0,end).split(/\r?\n/)) {
        event(log.players,line,shard)
      }
      log.partial = bytes.length-end < 8192 ? bytes.subarray(end) : Buffer.alloc(0)
    }
    log.modified = stat.mtimeMs
    return log.players
  } finally { fs.closeSync(fd) }
}

export function createRoster(dir,shards) {
  const cache = new Map()
  return session => {
    if (!session) {
      cache.clear()
      return null
    }
    const combined = new Map()
    try {
      for (const shard of shards) {
        for (const [id,name] of update(cache,dir,shard,session)) {
          const player = combined.get(id) ?? {id,name,shards:[]}
          player.name ||= name
          player.shards.push(shard)
          combined.set(id,player)
        }
      }
    } catch {
      cache.clear()
      return null
    }
    return [...combined.values()]
  }
}
