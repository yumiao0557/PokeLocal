import {hunts} from './hunt.mjs'
import {services} from './dailies.mjs'
import {trainingAgent} from './training.mjs'
import {predictText} from './qwen.mjs'
import {storyAgent} from './story.mjs'
import {request,bindTrainer,resetTrainer} from './extension.mjs'
import {agent} from './auto.mjs'
import {connected,disconnect,onBridgeLost} from './extension.mjs'
import {createInterface} from 'node:readline/promises'

import {readFileSync} from 'node:fs'
const version=JSON.parse(readFileSync(new URL('../extension/manifest.json',import.meta.url),'utf8')).version
export async function desktop({connect,open,state,suggest,collect,press,demo}){
 const send=data=>process.stdout.write(JSON.stringify(data)+'\n')
 let nextProbe=0,probing=false,nextTeam=0
 let account='',overviewError='',legacy=false
 function publishPanel(id,panel){
  if(!verified||!panel||panel.error)return
  const team={trainer:account,fallback:true}
  if(id==='map')team.regions=Array.from((panel.text||'').matchAll(/(关都|城都|丰缘|神奥|合众|卡洛斯)\s*已捕获\s*(\d+)\/(\d+)/g),m=>({name:m[1],caught:+m[2],total:+m[3]}))
  if(id==='team')team.party=Array.from((panel.party||'').matchAll(/([^\n]+)\s*\n\s*Lv\.\s*(\d+)/g),m=>({name:m[1].trim(),level:+m[2]}))
  if(id==='adventure')team.items=panel.items
  if(id==='underground')daily.expeditions(null,panel.text)
  if(team.regions?.length||team.party?.length||team.items?.length)send({team})
 }
 async function overview(){
  if(legacy)return false
  try{
   const team=await request('overview')
   if(!verified||team.trainer!==account)return false
   daily.expeditions(team.underground)
   if(team.wallet?.length)send({wallet:team.wallet})
   if(team.regions?.length||team.party?.length||team.items?.length)send({team})
   overviewError=''
   return !!(team.regions?.length&&team.party?.length&&team.items?.length&&team.underground)
  }catch(e){
   legacy=/Unsupported operation/.test(e.message)
   if(overviewError!==e.message)log('Team · '+e.message+' · using panel reads. Reload PokeLocal Bridge for live artwork.')
   overviewError=e.message
   return false
  }
 }
 async function refreshTeam(initial=false){
  const complete=await overview()
  if(complete&&initial)return
  const start=await read()
  let from=start.screen
  if(!from||start.blocked)throw Error('Close open prompts and return to a game panel first')
  async function go(to){
   if(from===to)return
   await request('panel',{from,to})
   for(let i=0;i<10;i++){
    await new Promise(r=>setTimeout(r,180))
    if((await state()).screen===to){from=to;return}
   }
   throw Error('Could not verify '+to)
  }
  try{
   for(const id of ['map','team','adventure','underground']){
    if(cancel)break
    try{
     await go(id)
     publishPanel(id,await request('panel',{from}))
    }catch(e){
     if(!e.message.startsWith('Navigation unavailable'))throw e
     log(e.message)
    }
   }
  }finally{await overview();if(from!==start.screen)await go(start.screen)}
 }
 let listening=false,verified=false,task='',cancel=false,closing=false,checking=false,last=''
 const log=message=>send({message})
 async function read(){
  const s=await state()
  if(!s.verified)throw Error('Trainer not verified')
  send({chapter:s.chapter,available:s.available})
  if(s.screen==='underground')daily.expeditions(null,s.text)
  if(legacy){
   if(s.screen==='adventure'&&s.rail?.length){
    const dex=s.text?.match(/图鉴\s*([\d,]+)\s*\/\s*([\d,]+)/)
    send({team:{trainer:account,fallback:true,party:s.rail,dex:dex?dex[1]+' / '+dex[2]:null,source:'Adventure'}})
   }
   const values=s.text?.match(/([\d,]+)\s*₽\s*([\d,]+)\s+([\d,]+)\s+([\d,]+)/)
   if(values)send({wallet:['宝可梦币','代币','对战点数','碎片'].map((title,j)=>({title,amount:values[j+1]}))})
  }
  return s
 }
 async function scan(alive){
  const r=await collect(alive,async(id,panel)=>{
   publishPanel(id,panel)
   if(id==='underground'||id==='raid')await daily.probe().catch(e=>log('Status · '+e.message))
  })
  await overview()
  send({report:r.finished})
  return r
 }
 let initialize=false,afterStory=null,follow=false,oldBridge=false
 const daily=services({request,log,onNews:news=>send({news}),onDone(){
  if(cancel||!verified||closing)return
  if(afterStory){follow=true;story.start(afterStory.region,afterStory.queue)}
  else auto.start()
 }})
 const hunt=hunts({request,daily,send,log})
 const upkeep=demo?undefined:daily.upkeep
 async function mainCheck(alive){
  if(demo)return
  await daily.home(alive)
  if(initialize){
   initialize=false
   try{await daily.probe(true,alive)}catch(e){log('Initial status · '+e.message)}
   await daily.home(alive)
  }
  if(alive())await overview()
  if(alive())await upkeep(alive)
 }
 const auto=agent({upkeep:mainCheck,read,predict:async()=> (await suggest()).prediction,press,
  report:line=>{log(line.slice(25).replace('Type stop to end.','Use Stop to end.'));}})
 auto.setIntervalSeconds(10)
 const story=storyAgent({prepare:hunt.prepare,upkeep,read,request,review:predictText,log:message=>{
  log(message)
  
 }})
 const training=trainingAgent({onCore:(raidCore,raidIssues)=>send({raidCore,raidIssues}),upkeep,read,request,log:message=>{
  log(message)
  
 }})
 let exitTrain=false,manualTrainer='',connectionEpoch=0
 onBridgeLost(()=>{
  connectionEpoch++
  if(!listening||closing)return
  verified=false;oldBridge=false
  stop()
  daily.configure(null,{})
  account=manualTrainer
  if(!account)resetTrainer()
  send({bridgeLost:true,manualTrainer})
  log('Chrome disconnected · jobs stopped. Reconnect the extension to verify the trainer.')
 })
 async function refreshRoster(initial){
  const alive=()=>!cancel&&verified&&!closing
  try{await refreshTeam(initial)}catch(e){log('Team refresh · '+e.message)}
  if(!alive())return
  try{await hunt.scan(alive)}catch(e){
   if(alive())send({pcError:e.message,message:'PC scan · '+e.message+' · use Refresh PC to retry'})
  }
 }
 function stop(){exitTrain=false;cancel=true;follow=false;daily.stop();if(training.status().running)training.stop();if(story.status().running)story.stop();if(auto.status().running)auto.stop()}
 function update(){
  const link=demo?listening:connected()
  if(!link)oldBridge=false
  if(!link&&verified){verified=false;stop();log('Chrome disconnected. Reconnect the extension.')}
  if(follow&&!story.status().running&&!story.status().busy){
   follow=false
   if(!cancel&&verified&&/Story complete/.test(story.status().last))auto.start()
  }
  const a=auto.status()
  if((task==='hunt'||daily.status().running)&&verified&&!cancel&&Date.now()>=nextTeam){
   nextTeam=Date.now()+a.interval*1000
   void overview()
  }
  if(!daily.status().running&&!demo&&verified&&link&&!probing&&!closing&&!task&&!a.running&&!a.busy&&Date.now()>=nextProbe){
   if(!cancel&&Date.now()>=nextTeam){nextTeam=Date.now()+auto.status().interval*1000;void overview()}
   probing=true;nextProbe=Date.now()+5000
   daily.probe().then(()=>{
    if(!cancel&&verified&&!task&&!story.status().running&&!training.status().running&&daily.undergroundDue())void command({op:'background'})
    else if(!cancel&&verified&&daily.berryDue())void command({op:'fruit'})
   }).catch(()=>{}).finally(()=>probing=false)
  }
  const info={listening,link,verified,oldBridge,task,auto:a,story:story.status(),training:training.status(),daily:daily.status()}
  const key=JSON.stringify(info)
  if(key!==last){send({info});last=key}
  if(closing){
   if(!task&&!daily.status().busy&&!training.status().busy&&!a.busy&&!story.status().busy){disconnect();process.exit(0)}
   return
  }
  if(link&&!oldBridge&&!verified&&!task&&!checking){
   checking=true
   const epoch=connectionEpoch
   const verify=async()=>{
    if(!demo&&!account){
     let detected
     try{detected=await request('identify')}
     catch(e){
      if(e.message==='Unsupported operation'){oldBridge=true;log('Update and reload PokeLocal Bridge, then reconnect.');return}
      throw e
     }
     if(epoch!==connectionEpoch||!listening||!connected()||closing)return
     bindTrainer(detected)
     account=detected
    }
    return read()
   }
   verify().then(async s=>{
    if(!s||epoch!==connectionEpoch)return
    if(closing||!listening||(!demo&&!connected()))return
    if(demo){verified=true;return}
    if(s.bridgeVersion!==version){oldBridge=true;log('Reload PokeLocal Bridge '+version+' in chrome://extensions and reconnect');return}
    daily.configure(account)
    send({detectedTrainer:account})
    verified=true;legacy=false;nextTeam=Date.now()+15000;task='loading team';cancel=false
    log('Trainer verified · Bridge '+(s.bridgeVersion||'older version'))
    try{await refreshRoster(true)}
    finally{task=''}
    if(epoch===connectionEpoch&&verified&&connected()&&!cancel&&!closing){
     initialize=true;daily.reset();auto.start()
    }
   }).catch(e=>log(e.message)).finally(()=>{setTimeout(()=>checking=false,3000)})
  }
 }
 async function command({op,id,suggested,afterRaid,raidPreset,returnPreset,continueStory,interval,label,trainer,region,queue,keep,priority,buddy,flags}){
  if(op==='exitTrain'){
   if(task==='hunt'&&!cancel){exitTrain=true;send({hunt:'Leaving raid for Level 100…'})}
   return
  }
  if(op==='interval'){auto.setIntervalSeconds(interval);update();return}
  if(op==='stop'||op==='quit'){daily.configure(null,flags);stop();closing=op==='quit';update();return}
  if(op==='flags'||op==='fruit'){daily.configure(null,flags);if(op==='flags')return}
  if(task==='switching')return
  if(['daily','weekly','hunt','story','raidTrain','training'].includes(op)&&auto.status().running){
   task='switching';cancel=false
   while(auto.status().busy&&!cancel)await new Promise(r=>setTimeout(r,100))
   task=''
   if(cancel)return
   auto.stop()
  }
  if(task||daily.status().running||daily.status().busy||training.status().running||training.status().busy||story.status().running||story.status().busy||auto.status().busy||auto.status().running||closing)return
  task=op;cancel=false;update()
  try{
   daily.configure(null,flags)
   if(op==='connect'){
    account=(trainer||'').trim().replace(/\s/g,'')
    manualTrainer=account
    if(account)bindTrainer(account)
    else resetTrainer()
    if(demo)await open();else await connect()
    listening=true;log(demo?'Offline demo': 'Click PokeLocal Bridge on the game tab in Chrome.')
   }else if(op==='disconnect'){stop();verified=listening=false;disconnect()}
   else if(!verified)throw Error('Connect the game first')
   else if(op==='background'&&!demo)await daily.betweenRaids(()=>!cancel&&verified)
   else if(op==='fruit'&&!demo)await daily.fruit(()=>!cancel)
   else if(op==='availability'&&!demo)await daily.probe(true,()=>!cancel)
   else if(op==='daily'&&!demo){afterStory=continueStory?{region,queue}:null;void daily.start(false)}
   else if(op==='weekly'&&!demo){afterStory=null;void daily.start('only')}
   else if(op==='hunt'&&!demo){
    exitTrain=false
    let finished=false
    try{
     finished=await hunt.run(id,suggested,()=>!exitTrain&&!cancel&&verified,{continueRaid:afterRaid==='continue',raidPreset,returnPreset,connected:()=>verified&&connected()})
    }catch(e){if(!exitTrain||e.message!=='Stopped')throw e}
    if(!cancel&&!closing&&verified&&connected()&&(exitTrain||finished&&afterRaid==='train')){
     await daily.home(()=>!cancel&&verified)
     if(!cancel&&verified&&!closing){
      training.start(keep,priority,buddy)
      send({huntTraining:true,hunt:'Raid ended · Level 100 started'})
     }
    }
   }
   else if(op==='collection'&&!demo)await hunt.scan(()=>!cancel&&verified)
   else if(op==='raidTrain'&&!demo){
    let ready=false
    await hunt.scan(()=>!cancel&&verified,true,report=>{ready=report.raidCore.some(m=>m.level>0&&m.level<100&&!m.busy)})
    if(!ready)send({hunt:'No available raid trainees · check missing or busy members'})
    else if(!cancel&&verified)training.start(keep,priority,buddy,true)
   }
   else if(op==='training'&&!demo)training.start(keep,priority,buddy)
   else if(op==='story'&&!demo)story.start(region,queue)
   else if(op==='auto'){initialize=true;daily.reset();auto.setIntervalSeconds(interval??10);auto.start()}
   else if(op==='teamRefresh'&&!demo)await refreshRoster(false)
   else if(op==='sections')await scan(()=>!cancel)
   else if(op==='suggest'){
    const {prediction}=await suggest()
    if(!cancel)log('Qwen · '+prediction.action+' — '+prediction.reason)
   }else if(op==='analyze'){
    const s=await read();log('Available · '+s.available.join('  '))
    send({inspection:s})
   }else if(op==='click'){
    const s=await read()
    if(!cancel&&!s.blocked&&s.available.includes(label)){
     await press(label);log('Clicked '+label);await read()
    }else log('Button unavailable')
   }
  }catch(e){if(op==='collection')send({pcError:e.message});if(op==='hunt')send({hunt:cancel?'Stopped':'Paused · '+e.message});log(e.code==='EADDRINUSE'?'Another controller is connected. Type quit in the old Browser.cmd window, then click Connect again.':e.message)}
  finally{task='';update()}
 }
 const input=createInterface({input:process.stdin})
 input.on('line',line=>{try{void command(JSON.parse(line))}catch{log('Invalid command')}})
 input.on('close',()=>{stop();closing=true;update()})
 setInterval(update,350);update()
}
