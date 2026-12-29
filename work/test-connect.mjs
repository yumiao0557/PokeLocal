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
let peer,verified=false
try{
 child.stdin.write(JSON.stringify({op:'connect',trainer:''})+'\n')
 for await(const line of createInterface({input:child.stdout})){
  const update=JSON.parse(line)
  if(update.info?.listening&&!peer){
   peer=new WebSocket('ws://127.0.0.1:17559',{origin:'chrome-extension://'+id})
   peer.on('message',raw=>{
    const m=JSON.parse(raw)
    assert.equal(m.trainer,m.op==='identify'?'':'测试#321')
    const data=m.op==='identify'?'测试#321':m.op==='inspect'?{verified:true,bridgeVersion:version,screen:'adventure',text:'',available:[]}:null
    peer.send(JSON.stringify({id:m.id,data,error:data?undefined:'End simulated scan'}))
   })
  }
  if(update.detectedTrainer){
   assert.equal(update.detectedTrainer,'测试#321')
   verified=true
   break
  }
 }
 assert(verified)
 console.log('Blank trainer to verified desktop session PASS')
}finally{
 clearTimeout(timer)
 peer?.terminate()
 child.kill()
}
