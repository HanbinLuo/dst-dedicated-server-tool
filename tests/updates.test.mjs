import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createUpdates} from '../panel/updates.mjs'

function fixture(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'dst-updates-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const updates=createUpdates(root)
  const settings={revision:'v1',mods:[{id:'123456',enabled:true,name:'Test'},{id:'999999',enabled:false}]}
  const file=(folder,shard='Master')=>path.join(folder,'ugc_mods','Cluster_1',shard,'content','322330','123456','modinfo.lua')
  function fill(folder,v) {
    for(const shard of ['Master','Caves']){
      const target=file(folder,shard)
      fs.mkdirSync(path.dirname(target),{recursive:true})
      fs.writeFileSync(target,'version = "'+v+'"')
      fs.writeFileSync(path.join(folder,'ugc_mods','Cluster_1',shard,'appworkshop_322330.acf'),v)
    }
  }
  const live=path.join(root,'server')
  fill(live,'1.0')
  const check=v=>updates.check(settings,async(ids,key)=>{
    assert.deepEqual(ids,['123456'])
    fill(path.join(root,'ModUpdate',key),v)
  })
  return {updates,settings,live,file,check,root}
}

test('check is read-only for active mods, no update for identical copies',async t=>{
  const {updates,live,file,check}=fixture(t)
  await check('1.0')
  assert.deepEqual(updates.status('v1').changes,[])
  await check('1.1')
  const {changes,key}=updates.status('v1')
  assert.equal(changes[0].current,'1.0')
  assert.equal(changes[0].next,'1.1')
  assert.throws(()=>updates.apply(key,'v2'))
  assert.throws(()=>updates.apply('invalid','v1'))
  assert.equal(fs.readFileSync(file(live),'utf8'),'version = "1.0"')
  const undo=updates.apply(key,'v1')
  for(const shard of ['Master','Caves'])assert.equal(fs.readFileSync(file(live,shard),'utf8'),'version = "1.1"')
  undo()
  for(const shard of ['Master','Caves'])assert.equal(fs.readFileSync(file(live,shard),'utf8'),'version = "1.0"')
  updates.clear()
  assert.equal(updates.status('v1').changes,undefined)
})

test('changed files, inconsistent worlds and failed downloads stop before activation',async t=>{
  const {updates,settings,live,file,check}=fixture(t)
  await check('1.2')
  const {key}=updates.status('v1')
  fs.writeFileSync(file(live),'other')
  assert.throws(()=>updates.apply(key,'v1'))
  await assert.rejects(updates.check({...settings,different:true},()=>{}))
  await assert.rejects(updates.check(settings,async()=>{throw Error('no network')}))
  assert.equal(fs.readFileSync(file(live),'utf8'),'other')
})

test('legacy mod folders are replaced as a unit and restored on undo',async t=>{
  const {updates,root,live,check}=fixture(t)
  const rel='mods/workshop-123456'
  fs.mkdirSync(path.join(live,rel),{recursive:true})
  fs.writeFileSync(path.join(live,rel,'old.lua'),'obsolete')
  await check('1.1')
  const undo=updates.apply(updates.status('v1').key,'v1')
  assert.equal(fs.existsSync(path.join(live,rel)),false)
  assert.ok(fs.readdirSync(path.join(root,'Backups')).length)
  undo()
  assert.equal(fs.readFileSync(path.join(live,rel,'old.lua'),'utf8'),'obsolete')
})
