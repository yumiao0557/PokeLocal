import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import WebSocket from 'ws'
const {key,version}=JSON.parse(readFileSync('../extension/manifest.json'))
assert.equal(version,JSON.parse(readFileSync('package.json')).version)
const id=createHash('sha256').update(Buffer.from(key,'base64')).digest('hex').slice(0,32).replace(/./g,x=>String.fromCharCode(97+parseInt(x,16)))
const child=spawn(process.execPath,['--input-type=module','-e',`
 import {desktop} from './desktop.mjs'
 import {listen,request} from './extension.mjs'
 await desktop({connect:()=>listen(17559,true),state:()=>request('inspect'),demo:false})
`],{stdio:['pipe','pipe','inherit']})
const timer=setTimeout(()=>child.kill(),8000)
let peer,verified=[],scans=0,starts=0
const trainers=['测试#321','Example#432']
try{
 child.stdin.write(JSON.stringify({op:'connect',trainer:''})+'\n')
 for await(const line of createInterface({input:child.stdout})){
  const update=JSON.parse(line)
  if(update.info?.listening&&!peer||update.bridgeLost){
   const name=trainers[verified.length]
   peer=new WebSocket('ws://127.0.0.1:17559',{origin:'chrome-extension://'+id})
   peer.on('message',raw=>{
    const m=JSON.parse(raw)
    assert.equal(m.trainer,m.op==='identify'?'':name)
    let data,error
    if(m.op==='identify')data=name
    else if(m.op==='inspect')data={verified:true,bridgeVersion:version,screen:'team',text:'',available:[]}
    else if(m.op==='service')data={screen:'team',layer:'root',body:'',actions:{},cards:{},badges:[]}
    else if(m.op==='training'&&m.label.op==='collection'){scans++;data=[{id:145,name:'闪电鸟',level:100}]}
    else error='Simulated unavailable panel'
    peer.send(JSON.stringify({id:m.id,data,error}))
   })
  }
  if(update.detectedTrainer)verified.push(update.detectedTrainer)
  if(update.caught){
   assert.deepEqual(update.caught,[145])
  }
  if(update.message?.startsWith('Auto on.')){
   starts++
   if(starts===2)break
   peer.close()
  }
 }
 assert.deepEqual(verified,trainers)
 assert.equal(scans,2)
 assert.equal(starts,2)
 console.log('Auto trainer, reconnect and independent PC scan PASS')
}finally{
 clearTimeout(timer)
 peer?.terminate()
 child.kill()
}
