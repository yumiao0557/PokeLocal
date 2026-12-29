import {WebSocketServer} from 'ws'
import {randomUUID} from 'node:crypto'
let server,peer,trainer=''
export function resetTrainer(){trainer=""}
export function bindTrainer(name){
 const value=name.replace(/\s/g,'')
 if(!/^[^#]{1,40}#\d{1,12}$/.test(value))throw Error('Enter the trainer name and #number')
 trainer=value
}
const pending=new Map()
let onLost=()=>{}
export function onBridgeLost(callback){onLost=callback}
function drop(ws){
 if(!ws||peer!==ws)return
 peer=null
 for(const done of [...pending.values()])done({error:'Disconnected'})
 onLost()
}
export async function listen(port=17558,autoDetect=false){
 if(!trainer&&!autoDetect)throw Error('Enter a trainer ID before connecting')
 if(!server)await new Promise((ok,fail)=>{
  server=new WebSocketServer({host:'127.0.0.1',port,maxPayload:16000000,
   verifyClient:({origin})=>origin==='chrome-extension://jgialmhncjeedponbndcfegmimcomigj'},ok)
  server.on('error',e=>{server=null;fail(e)})
  server.on('connection',ws=>{
   if(peer)return ws.close()
   peer=ws
   ws.on('error',()=>ws.terminate())
   ws.on('close',()=>drop(ws))
   ws.on('message',raw=>{
    if(String(raw)==='ping')return
    try{const r=JSON.parse(raw);pending.get(r.id)?.(r)}catch{ws.close()}
   })
  })
 })
 return peer?'Connected':'Click PokeLocal Bridge in Chrome on your game tab, then type analyze.'
}
export function request(op,label){
 if(!trainer&&op!=='identify')throw Error('Waiting for trainer verification')
 if(!peer)throw Error('Click PokeLocal Bridge on the game tab first')
 return new Promise((ok,fail)=>{
  const id=randomUUID()
  const timer=setTimeout(()=>{pending.delete(id);fail(Error('Extension timed out. Inspect before retrying.'))},12000)
  pending.set(id,r=>{clearTimeout(timer);pending.delete(id);r.error?fail(Error(r.error)):ok(r.data)})
  peer.send(JSON.stringify({op,label,id,trainer}))
 })
}
export function disconnect(){
 const ws=peer
 drop(ws);ws?.terminate();server?.close();server=null;trainer=''
}
export function connected(){return peer?.readyState===1}
