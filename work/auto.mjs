import {analyze} from './analysis.mjs'
import {setTimeout as delay} from 'node:timers/promises'
const routines=['点击继续','太棒了！','返回战斗','领回']
export function plan(s){
 const a=analyze(s)
 if(!s.verified||s.blocked||a.alerts.length||/是否消费|确认花费|消耗钻石|存档冲突|是否购买|是否使用|选择进化|放弃挑战吗/.test(s.text))throw Error('Review trainer or protected prompt')
 const candidates=routines.filter(x=>s.available.includes(x))
 if(candidates.length>1||routines.some(x=>s.buttons.filter(b=>b===x).length>1))throw Error('Multiple possible targets')
 const label=candidates[0]
 if(!label){
  if(a.dialogs.length)throw Error('Unknown dialog')
  return {screen:a.screen}
 }
 if(label==='领回'&&!/探险/.test(s.text))throw Error('No expedition evidence')
 return {label,screen:a.screen,needsConfirmation:label==='领回'||label==='点击继续'||a.dialogs.length>0}
}
export function agent({upkeep,read,predict,press,scan,report=console.log,sleep=delay}){
 let nextScan=0,period=5000,started=0
 let running=false,busy=false,timer,count=0,clicks=0,last='Off',times=[],previous=''
 const status=()=>({running,busy,interval:period/1000,checks:count,verifiedTransitions:clicks,last})
 function note(msg){last=msg;report(new Date().toISOString()+' '+msg)}
 function stop(reason='Stopped'){running=false;clearTimeout(timer);note(reason)}
 async function tick(){
  busy=true;started=Date.now()
  try{
   if(upkeep)await upkeep(()=>running)
   if(!running)return
   const s=await read()
   if(!running)return
   count++
   const action=plan(s),{label,screen}=action
   if(!label){
    if(scan&&['adventure','map','team','tower','underground','raid','pension'].includes(s.screen)&&Date.now()>=nextScan){
     const report=await scan(()=>running)
     nextScan=Date.now()+60000
     if(running)note('Sections UTC '+report.summary)
     return
    }
    const line='Watching '+screen+' '+(s.chapter||'').replace(/\s+/g,' ')
    if(line!==last||count%12===0)note(line)
    return
   }
   if(action.needsConfirmation){
    note('Checking '+label+' with local Qwen (text only)')
    const prediction=await predict()
    if(!running)return
    if(prediction.action!==label)throw Error('Qwen did not confirm '+label+' ('+prediction.action+')')
   }
   await sleep(350)
   if(!running)return
   const fresh=await read()
   if(!running)return
   const current=plan(fresh)
   if(current.label!==label||current.screen!==screen||current.needsConfirmation!==action.needsConfirmation||fresh.chapter!==s.chapter)throw Error('Screen changed before click')
   const now=Date.now()
   times=times.filter(t=>now-t<60000)
   if(times.length>=6||(previous===label&&now-times.at(-1)<12000))throw Error('Repeated action limit')
   times.push(now);previous=label
   note('Clicking '+label)
   await press(label)
   for(let i=0;i<5&&running;i++){
    await sleep(800)
    if(!running)return
    const next=await read()
    if(!running)return
    if(!next.verified||next.blocked)throw Error('Review after click')
    if(!next.buttons.includes(label)){
     clicks++;note('Verified button disappeared: '+label)
     return
    }
   }
   if(running)throw Error('No verified transition after '+label+'; no retry')
  }catch(e){if(running)stop('Paused: '+e.message)}
  finally{busy=false;if(running)schedule()}
 }
 function schedule(){
  clearTimeout(timer)
  timer=setTimeout(tick,Math.max(100,period-(Date.now()-started)))
 }
 function setIntervalSeconds(seconds){
  if(!Number.isInteger(seconds)||seconds<1||seconds>86400)throw Error('Use an interval between 1 and 86400 seconds')
  period=seconds*1000
  if(running&&!busy)schedule()
 }
 function start(){
  if(running||busy)throw Error('Already active or finishing a check')
  nextScan=0;running=true;count=clicks=0;note('Auto on. Type stop to end.')
  void tick()
 }
 return {start,stop,status,setIntervalSeconds}
}
