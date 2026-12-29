import {raidReadiness,coreName,routeIssues} from './hunt.mjs'
import {setTimeout as wait} from 'node:timers/promises'
const ids=party=>party.map(m=>m.uid)
const matches=(party,order)=>party?.length===6&&party.every((m,i)=>m.uid===order[i])
const isLeague=s=>/关都\s*·\s*第1[0-4]章/.test(s.chapter)
const priorities=['能力','等级','等阶','稀有度']
export function pick({party,pc,sortLabel},keep=[],priority='能力'){
 if(!priorities.includes(priority)||sortLabel!==priority+'↓'||party.length!==6||new Set(ids(party)).size!==6)throw Error('Unverified party or PC sort')
 const slot=party.findIndex((m,i)=>m.level===100&&!keep.includes(i))
 if(slot<0)return null
 const target=pc.find(m=>m.uid&&m.name&&!m.busy&&m.level>0&&m.level<100&&!party.some((t,i)=>t.uid===m.uid||(i!==slot&&t.name===m.name)))
 if(!target)throw Error('No eligible trainee found. Check PC filters.')
 return {slot,order:ids(party),uid:target.uid,name:target.name,level:target.level,out:party[slot].name}
}
export function corePlan({party,pc},keep=[]){
 const rows=raidReadiness([...party,...pc])
 const needed=rows.filter(r=>r.level>0&&r.level<100&&!r.busy).map(r=>r.name)
 const active=party.filter(m=>needed.includes(coreName(m))&&!m.busy&&m.level>0&&m.level<100)
 const target=pc.filter(m=>m.uid&&!m.busy&&m.level>0&&m.level<100&&needed.includes(coreName(m))&&!party.some(p=>coreName(p)===coreName(m)))
  .sort((a,b)=>b.level-a.level)[0]
 const slot=party.map((m,i)=>i).filter(i=>!keep.includes(i)&&!active.includes(party[i]))
  .sort((a,b)=>party[b].level-party[a].level)[0]
 const swap=target&&slot!==undefined?{slot,order:ids(party),uid:target.uid,name:target.name,level:target.level,out:party[slot].name}:null
 return {rows,active,swap}
}
export function bestBuddy(party,active){
 const candidates=party.filter(m=>m.level>0&&m.level<100)
 const top=Math.max(...candidates.map(m=>m.level))
 return candidates.find(m=>m.level===top&&(m.buddy||m.uid===active))||candidates.find(m=>m.level===top)
}
export function trainingAgent({onCore=()=>{},upkeep,read,request,log,sleep=wait,interval=5000}){
 let focused=false,activeIds=[]
 let manageBuddy=false,buddyId=null,priority='能力',first=true,running=false,busy=false,last='',checks=0,verifiedTransitions=0,timer,keep=[],pending=null,routeChecked=false,previous='',team=[],lastRoute=0
 const status=()=>({focused,running,busy,last,checks,verifiedTransitions,team,buddyId,pending:!!pending})
 function note(s){if(last!==s){last=s;log(s)}}
 function stop(reason='Training stopped'){running=false;clearTimeout(timer);note(reason)}
 function guard(){if(!running)throw Error('Stopped')}
 async function get(){
  guard();const s=await read();guard()
  if(!s.verified||s.blocked||s.chapterInfo?.danger)throw Error('Review the game prompt')
  if(!s.trainingSorts?.includes(priority))throw Error('Reload PokeLocal Bridge 1.5 in Chrome')
  if(s.rail.length===6)team=s.rail
  return s
 }
 async function send(op,args={}){guard();const v=await request('training',{op,priority,...args});guard();return v}
 async function waitFor(fn,test,msg){
  for(let i=0;i<8;i++){await sleep(350);guard();const v=await fn();if(test(v))return v}
  throw Error(msg)
 }
 async function panel(from,to){
  guard();await request('panel',{from,to})
  return waitFor(get,s=>s.screen===to,'Open '+to+' manually')
 }
 async function rotate(){
  for(let i=0;i<3;i++){
   if((await send('sort')).sorted)break
   await sleep(400)
  }
  let roster=await send('roster')
  team=roster.party
  for(let index=0;index<6;index++){
   const swap=focused?corePlan(roster,keep).swap:pick(roster,keep,priority)
   if(!swap)break
   const op=focused?'compose':'swap'
   note('Slot '+(swap.slot+1)+' · '+swap.out+' Lv.'+team[swap.slot].level+' → '+swap.name+' Lv.'+swap.level)
   guard()
   const attempt=await request('training',{op,priority,...swap})
   if(attempt.query){
    try{
     await sleep(450)
     await send(op,{...swap,query:attempt.query})
    }finally{
     await request('training',{op:'clearSearch',query:attempt.query})
     await sleep(450)
    }
   }
   guard()
   const order=swap.order.slice();order[swap.slot]=swap.uid
   roster=await waitFor(()=>send('roster'),v=>{
    if(matches(v.party,order))return true
    if(!matches(v.party,swap.order))throw Error('Unexpected party change. Inspect all six slots.')
    return false
   },'Drag not confirmed. Check Team/PC. No repeat attempted.')
   team=roster.party;pending=order;verifiedTransitions++
   note('Verified slot '+(swap.slot+1)+' · '+swap.name+' in Team/PC')
  }
  if(focused){
   const {rows,active}=corePlan(roster,keep)
   activeIds=ids(active)
   const all=[...roster.party,...roster.pc]
   onCore(rows,routeIssues(all))
   if(!active.length){
    const remaining=rows.filter(r=>r.level!==100)
    const home=await panel('team','adventure')
    stop(remaining.length?'Raid prep paused · missing, busy or pinned · '+remaining.map(r=>r.name).join(' / '):'Raid team ready · 4/4 Lv.100')
    return home
   }
  }
  if(!focused&&team.every((m,i)=>keep.includes(i)||m.level===100))throw Error('No training slots available')
  if(manageBuddy){
   const m=bestBuddy(focused?team.filter(m=>activeIds.includes(m.uid)):team)
   if(m&&!m.buddy){
    const args={uid:m.uid,order:ids(team)}
    await send('buddyOpen',args)
    await sleep(450)
    await send('buddySet',args)
    await sleep(450)
    await send('buddyClose',args)
    const verified=await waitFor(()=>send('roster'),r=>matches(r.party,args.order)&&r.party.some(x=>x.uid===m.uid&&x.buddy),'Buddy change unverified')
    team=verified.party
    note('Buddy verified · '+m.name+' Lv.'+m.level)
   }
   buddyId=team.find(m=>m.buddy)?.uid
  }
  return panel('team','adventure')
 }
 async function route(s){
  if(s.screen==='adventure')s=await panel('adventure','map')
  if(s.screen!=='map')throw Error('Open Progress or a Kanto League battle')
  if(s.chapterInfo.region!=='关都'){
   if(!s.chapterInfo.regions.includes('关都'))throw Error('Kanto unavailable')
   guard();await request('story',{op:'region',region:'关都'})
   await waitFor(get,t=>t.chapterInfo.region==='关都','Kanto not selected')
  }
  let r=await send('route')
  if(!r.eligible)throw Error('Clear Kanto League first')
  if(!r.selected){
   await send('select')
   r=await waitFor(()=>send('route'),x=>x.selected,'League selection unverified')
  }
  if(r.loop==='false'){
   await send('loop')
   r=await waitFor(()=>send('route'),x=>x.loop==='true','League loop not enabled')
  }
  if(r.loop!=='true')throw Error('Cannot verify League loop')
  if(!['继续挑战联盟','再次挑战联盟'].includes(r.action))throw Error('Review League action: '+r.action)
  if(r.action==='继续挑战联盟'&&isLeague(s))await panel('map','adventure')
  else{
   if(Date.now()-lastRoute<15000)throw Error('Repeated League restart')
   await send('rematch');lastRoute=Date.now()
  }
  const battle=await waitFor(get,t=>t.screen==='adventure'&&isLeague(t),'League start not verified')
  routeChecked=true;note('Kanto League · loop verified')
  return battle
 }
 async function tick(){
  busy=true
  try{
   if(upkeep)await upkeep(()=>running)
   if(!running)return
   let s=await get();checks++
   const prompts=['太棒了！','返回战斗','点击继续'].filter(x=>s.available.includes(x))
   if(prompts.length===1&&isLeague(s)){
    if(previous===prompts[0])throw Error('Repeated prompt')
    previous=prompts[0];guard();await request('click',previous)
    await waitFor(get,t=>!t.buttons.includes(previous),'Prompt did not clear');return
   }
   previous=''
   if(s.chapterInfo?.dialog||prompts.length)throw Error('Review dialog')
   if(s.screen==='team'){s=await rotate();first=false;if(!running)return}
   if(!focused&&s.screen==='adventure'&&!isLeague(s))throw Error('Finish the current run, then open Progress to train in Kanto')
   if(!routeChecked||s.screen==='map')s=await route(s)
   if(s.screen!=='adventure'||!isLeague(s))throw Error('Kanto battle unavailable')
   if(first){
    await panel('adventure','team')
    await rotate();first=false;return
   }
   if(s.rail.length!==6||s.rail.some(m=>!m.level||!m.uid)){note('Waiting for the battle lineup');return}
   if(pending){
    if(!matches(s.rail,pending)){note('Team/PC verified · waiting for the next Pokémon Center');return}
    pending=null;note('Live party verified')
   }
   const trainees=focused?s.rail.filter(m=>activeIds.includes(m.uid)):s.rail
   if(focused&&trainees.length!==activeIds.length){note('Waiting for raid trainees at the next Pokémon Center');return}
   const changeBuddy=manageBuddy&&bestBuddy(trainees,buddyId)?.uid!==buddyId
   if(changeBuddy||trainees.some((m,i)=>m.level===100&&(focused||!keep.includes(i)))){
    await panel('adventure','team');await rotate();return
   }
   note('Training · '+s.rail.map(m=>m.name+' '+m.level).join(' / '))
  }catch(e){if(running)stop('Paused: '+e.message)}
  finally{busy=false;if(running)timer=setTimeout(tick,interval)}
 }
 function start(protectedSlots=[],order='能力',buddy=false,core=false){
  if(!priorities.includes(order))throw Error('Invalid PC priority')
  if(running||busy||protectedSlots.length>=6)throw Error('Select at least one training slot')
  focused=core;activeIds=[]
  manageBuddy=buddy===true;buddyId=null;priority=order;first=true;keep=protectedSlots;routeChecked=false;checks=verifiedTransitions=0;pending=null;previous='';team=[];running=true
  note('Training · PC '+priority+' ↓');void tick()
 }
 return {start,stop,status}
}
