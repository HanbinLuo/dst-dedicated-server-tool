import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {createRoster} from '../panel/players.mjs'

const shards = ['Master','Caves']
const fake = n => 'KU_' + String(n).padStart(8,'0')
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'dst-test-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const dir=path.join(root,'Cluster_1')
  fs.cpSync(new URL('../preset/',import.meta.url),dir,{recursive:true})
  fs.copyFileSync(path.join(dir,'cluster.ini.template'),path.join(dir,'cluster.ini'))
  return {dir,root}
}

test('join, split UTF-8, migration, logout and rotation across both worlds', t=>{
  const {dir}=fixture(t)
  const log=shard=>path.join(dir,shard,'server_log.txt')
  const append=(shard,text)=>fs.appendFileSync(log(shard),'[00:00:01]: '+text+'\r\n')
  const read=createRoster(dir,shards)
  assert.equal(read('run'),null)
  for(const shard of shards)append(shard,'[ClientObject] Initialized (self/server object, locally trusted) on server: userid='+fake(9))
  append('Master','[Say] Client authenticated: ('+fake(9)+') chat')
  assert.deepEqual(read('run'),[])
  const bytes=Buffer.from('[00:01:00]: Client authenticated: ('+fake(1)+') 中文名\r\n')
  fs.appendFileSync(log('Master'),bytes.subarray(0,-4))
  assert.deepEqual(read('run'),[])
  fs.appendFileSync(log('Master'),bytes.subarray(-4))
  append('Master','[ClientObject] Initialized (authenticated) on server: guid=1 userid='+fake(1)+' netid=2 admin=0')
  assert.deepEqual(read('run'),[{id:fake(1),name:'中文名',shards:['Master']}])
  fs.appendFileSync(log('Master'),'unrelated\n'.repeat(30000))
  append('Caves','Client authenticated: ('+fake(1)+') 中文名')
  append('Caves','Client authenticated: ('+fake(2)+') Other')
  assert.equal(read('run').length,2)
  append('Master','[Shard] ('+fake(1)+') disconnected from Master(1)')
  assert.deepEqual(read('run')[0].shards,['Caves'])
  append('Caves','[Shard] ('+fake(1)+') disconnected from Caves(2)')
  assert.deepEqual(read('run').map(p=>p.id),[fake(2)])
  fs.writeFileSync(log('Caves'),'')
  assert.deepEqual(read('run'),[])
  assert.equal(read(null),null)
})

test('save, read, deduplicate and remove multiple admins in an isolated world',async t=>{
  const {dir,root}=fixture(t)
  const folder=path.join(root,'DedicatedServer','panel')
  fs.mkdirSync(folder,{recursive:true})
  const file=path.join(folder,'settings.mjs')
  fs.copyFileSync(new URL('../panel/settings.mjs',import.meta.url),file)
  const {config,validate,save}=await import(pathToFileURL(file))
  function apply(admins){
    const current=config()
    const next={...current,password:'',admins}
    validate(next,current)
    return save(next)
  }
  const ids=[fake(1),fake(2)]
  apply([...ids,ids[0]])
  assert.deepEqual(config().admins,ids)
  assert.equal(fs.readFileSync(path.join(dir,'adminlist.txt'),'utf8'),ids.join('\r\n')+'\r\n')
  assert.throws(()=>apply(['invalid']))
  assert.throws(()=>apply([[fake(1)]]))
  assert.throws(()=>apply(Array.from({length:33},(_,i)=>fake(i))))
  const restore=apply([ids[1]])
  assert.deepEqual(config().admins,[ids[1]])
  restore()
  assert.deepEqual(config().admins,ids)
  apply([])
  assert.deepEqual(config().admins,[])
})
