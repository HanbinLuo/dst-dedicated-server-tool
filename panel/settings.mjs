import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'

export const root = path.resolve(import.meta.dirname, '..')
export const cluster = path.join(root, '..', 'Cluster_1')
export const shards = ['Master', 'Caves']
export const setup = path.join(root, 'server', 'mods', 'dedicated_server_mods_setup.lua')
const ini = path.join(cluster, 'cluster.ini')
const admins = path.join(cluster, 'adminlist.txt')
const modfile = shard => path.join(cluster, shard, 'modoverrides.lua')
const read = file => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
const itemID = /^\d{6,12}$/
const names = {
  '1185229307': '史诗血量条', '1595631294': '智能小木牌', '2078243581': '攻击范围显示',
  '2287303119': 'Show Me（中文）', '362175979': '虫洞标记', '378160973': '全球定位',
  '3858272865': '更好的冰箱（修复版）', '786654500': '物品查找'
}

function requireValid(condition, message = '请检查提交的设置') {
  if (!condition) throw new Error(message)
}

function parseMods(text) {
  // Only touch the flat option tables produced by the game. Never execute Lua.
  const result = []
  const entry = /\["workshop-(\d+)"\]\s*=\s*\{\s*configuration_options\s*=\s*\{([^{}]*)\}\s*,\s*enabled\s*=\s*(true|false)\s*,?\s*\}/g
  for (const [, id, table, enabled] of text.matchAll(entry)) {
    const options = {}
    const pair = /(?:\["([^"\\]*)"\]|([A-Za-z_]\w*))\s*=\s*("(?:\\.|[^"\\])*"|true|false|-?\d+(?:\.\d+)?)/g
    const rest = table.replace(pair, (_, quoted, bare, value) => {
      const key = quoted ?? bare
      requireValid(!['__proto__', 'prototype','constructor'].includes(key))
      options[key] = JSON.parse(value)
      return ''
    })
    requireValid(!rest.replace(/[\s,]/g, ''), '检测到复杂 Lua 参数，已保护原配置')
    result.push({id, name: names[id] || '创意工坊 ' + id, enabled: enabled === 'true', options})
  }
  const rest = text.replace(entry, '').replace(/^(KLEI\s+1\s+)?return\s*/, '').replace(/[\s,{}]/g, '')
  requireValid(!rest && result.length === new Set(result.map(m => m.id)).size, '无法完整读取模组配置，已保护原文件')
  return result
}

function luaString(value) {
  return JSON.stringify(value)
}

function renderMods(mods) {
  const rows = mods.map(mod => {
    const options = Object.entries(mod.options).map(([key, value]) =>
      '      [' + luaString(key) + '] = ' + luaString(value))
    return '  ["workshop-' + mod.id + '"] = {\n    configuration_options = {\n' +
      options.join(',\n') + '\n    },\n    enabled = ' + mod.enabled + '\n  }'
  })
  return 'return {\n' + rows.join(',\n') + '\n}\n'
}

function iniValue(source, key) {
  return source.match(new RegExp('^' + key + '[ \\t]*=[ \\t]*(.*)$', 'm'))?.[1].trim() ?? ''
}

export function roomPassword() {
  const source = read(ini)
  requireValid(source.length > 0, '未找到 Cluster_1 的配置')
  return iniValue(source, 'cluster_password')
}

export function config() {
  const source = read(ini)
  requireValid(source.length > 0, '未找到 Cluster_1 的配置')
  const get = key => iniValue(source,key)
  const master = read(modfile('Master'))
  const caves = read(modfile('Caves'))
  const adminText = read(admins)
  const revision = createHash('sha256').update([source, master, caves, adminText, read(setup)].join('\0')).digest('hex')
  return {
    revision, name: get('cluster_name'), max: Number(get('max_players')), pause: get('pause_when_empty') === 'true',
    pvp: get('pvp') === 'true', hasPassword: Boolean(get('cluster_password')),
    admins: [...new Set(adminText.trim().split(/[,，;；\s]+/).filter(Boolean))], mods: parseMods(master),
    different: JSON.stringify(parseMods(master)) !== JSON.stringify(parseMods(caves))
  }
}

export function validate(next, current) {
  requireValid(next.revision === current.revision, '设置已在其他位置更改，请刷新后再试')
  requireValid(!current.different, '两世界的模组配置不同，已保护各自的设置')
  requireValid(typeof next.name === 'string' && next.name.trim().length && Buffer.byteLength(next.name) <= 80 && !/[\x00-\x1f]/.test(next.name), '房间名不能为空，最多 80 字节')
  requireValid(Number.isInteger(next.max) && next.max >= 1 && next.max <= 64, '人数上限应为 1 到 64 的整数')
  requireValid(typeof next.pause === 'boolean' && typeof next.pvp === 'boolean')
  requireValid(typeof next.password === 'string' && /^[!-~]{0,32}$/.test(next.password), '新密码最多 32 个英文字符、数字或符号，不含空格')
  requireValid(Array.isArray(next.admins) && next.admins.length <= 32 && next.admins.every(a => typeof a === 'string' && /^KU_[A-Za-z0-9_-]{8,32}$/.test(a)), '管理员最多 32 人，请填写 KU_ 开头的 Klei ID')
  requireValid(Array.isArray(next.mods) && next.mods.length <= 80 && new Set(next.mods.map(m => m.id)).size === next.mods.length, '模组编号重复或超出数量上限')
  const known = new Map(current.mods.map(m => [m.id, m]))
  for (const mod of next.mods) {
    requireValid(typeof mod.id === 'string' && itemID.test(mod.id) && typeof mod.enabled === 'boolean')
    const original = known.get(mod.id)?.options ?? {}
    requireValid(Object.keys(original).length === Object.keys(mod.options).length)
    for (const [key, value] of Object.entries(mod.options)) {
      requireValid(Object.hasOwn(original,key) && typeof original[key] === typeof value)
      if (typeof value === 'string') requireValid(value.length <= 120 && !/[\x00-\x1f{}]/.test(value), '模组参数含有无效字符')
      if (typeof value === 'number') requireValid(Number.isFinite(value) && Math.abs(value) < 1e12 && !String(value).includes('e'))
    }
  }
  requireValid(current.mods.every(m => next.mods.some(n => n.id === m.id)), '请使用模组开关停用模组')
}

function writeAtomic(file, text) {
  const temp = file + '.' + randomUUID() + '.tmp'
  fs.writeFileSync(temp, text)
  fs.renameSync(temp, file)
}

export function save(next) {
  let text = read(ini)
  const fields = {cluster_name:next.name.trim(), max_players:next.max, pvp:next.pvp, pause_when_empty:next.pause}
  if (next.password) fields.cluster_password = next.password
  for (const [key,value] of Object.entries(fields)) {
    const pattern = new RegExp('^' + key + '[ \\t]*=.*$', 'm')
    requireValid(pattern.test(text), '缺少配置字段 ' + key)
    text = text.replace(pattern, () => key + ' = ' + value)
  }
  const changes = new Map([[ini, text], [admins, [...new Set(next.admins)].join('\r\n') + '\r\n']])
  if (JSON.stringify(next.mods) !== JSON.stringify(config().mods)) {
    const lua = renderMods(next.mods)
    parseMods(lua)
    for (const shard of shards) changes.set(modfile(shard), lua)
    changes.set(setup, next.mods.filter(m => m.enabled).map(m => 'ServerModSetup("' + m.id + '")').join('\n') + '\n')
  }
  const originals = new Map()
  const backup = path.join(root,'Backups','settings-' + Date.now())
  for (const [file, value] of changes) {
    if (value === read(file)) continue
    originals.set(file, read(file))
    const dest = path.join(backup,path.basename(path.dirname(file)),path.basename(file))
    fs.mkdirSync(path.dirname(dest),{recursive:true})
    fs.writeFileSync(dest, originals.get(file))
  }
  const restore = () => {
    for (const [file, data] of originals) writeAtomic(file, data)
  }
  try {
    for (const file of originals.keys()) writeAtomic(file, changes.get(file))
  } catch (error) {
    restore()
    throw error
  }
  return restore
}
