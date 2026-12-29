import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import WebSocket from 'ws'
import {listen,bindTrainer,request,disconnect} from './extension.mjs'
const key=JSON.parse(readFileSync(new URL('../extension/manifest.json',import.meta.url))).key
const id=createHash('sha256').update(Buffer.from(key,'base64')).digest('hex').slice(0,32).replace(/./g,x=>String.fromCharCode(97+parseInt(x,16)))
for(const trainer of ['Example#1234','测试#999']){
 await assert.rejects(listen(17559))
 assert.throws(()=>bindTrainer('no-id'))
 bindTrainer(trainer)
 await listen(17559)
 try{
  const peer=new WebSocket('ws://127.0.0.1:17559',{origin:'chrome-extension://'+id})
  await once(peer,'open')
  peer.on('message',raw=>{
   const msg=JSON.parse(raw)
   peer.send(JSON.stringify({id:msg.id,data:msg.trainer}))
  })
  assert.equal(await request('inspect'),trainer)
 }finally{disconnect()}
}
console.log('Trainer binding passed')
