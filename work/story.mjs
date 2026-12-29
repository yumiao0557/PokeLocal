import {setTimeout as wait} from 'node:timers/promises'
export const regions=['关都','城都','丰缘','神奥','合众','卡洛斯']
export function choose(rows){
 if(!rows.length)throw Error('No chapter rows found')
 let n=0
 for(const row of rows){
  if(row.key!=='L'&&row.num!==++n)throw Error('Chapter order unclear or locked')
  if(!row.done){
   if(row.locked)throw Error('Next chapter locked')
   return row
  }
  if(row.key==='L')return null
 }
 throw Error('No unlocked continuation. Check region requirements.')
}
export function storyAgent({prepare,upkeep,read,request,log,review,sleep=wait,interval=5000}){
 let prepared="",queue=false,launched=null
 let running=false,busy=false,timer,region,checks=0,verifiedTransitions=0,last='',due=0,expected=null,lastAction=''
 const status=()=>({running,busy,checks,verifiedTransitions,last,region})
 function note(s){if(last!==s){last=s;log(s)}}
 function stop(reason='Story stopped'){running=false;clearTimeout(timer);note(reason)}
 function guard(){if(!running)throw Error('Stopped')}
 async function get(){
  guard()
  const s=await read()
  guard()
  if(!s.chapterInfo)throw Error('Reload PokeLocal Bridge 1.3')
  if(!s.verified||s.blocked||s.chapterInfo.danger)throw Error('Check trainer or protected prompt')
  return s
 }
 async function change(op,arg,test){
  guard()
  await request(op,arg)
  for(let i=0;i<10;i++){
   await sleep(350)
   const s=await get()
   if(test(s))return s
  }
  throw Error('Could not verify '+(arg.op||arg.to||arg)+'. No retry.')
 }
 const panel=to=>change('panel',{from:to==='map'?'adventure':'map',to},s=>s.screen===to)
 function here(s){return Number(s.chapter?.match(new RegExp(region+'\\s*·?\\s*第\\s*(\\d+)\\s*章'))?.[1])||0}
 async function tick(){
  busy=true
  try{
   if(upkeep)await upkeep(()=>running,false,true)
   if(!running)return
   let s=await get();checks++
   const prompts=['太棒了！','点击继续','返回战斗'].filter(x=>s.available.includes(x))
   if(prompts.length){
    if(prompts.length!==1||!here(s))throw Error('Review prompt')
    lastAction=prompts[0]
    try{await request('click',lastAction)}
    catch(e){if(!/^Button unavailable|^Button covered or outside view/.test(e.message))throw e}
    guard()
    note('Dismissed '+lastAction);due=0;return
   }
   lastAction=''
   if(s.chapterInfo.dialog)throw Error('Review dialog')
   if(!['map','adventure'].includes(s.screen))throw Error('Open Progress or battle first')
   if(s.screen==='adventure'&&Date.now()<due&&!s.chapterInfo.complete&&here(s)){
    note('Playing '+region+' · '+here(s));return
   }
   const fromBattle=s.screen==='adventure'
   if(fromBattle)s=await panel('map')
   if(s.chapterInfo.region!==region){
    if(!s.chapterInfo.regions.includes(region))throw Error(region+' is locked')
    s=await change('story',{op:'region',region},t=>t.chapterInfo.region===region)
   }
   const rows=s.chapterInfo.chapters
   const target=choose(rows)
   if(!target){
    const next=regions[regions.indexOf(region)+1]
    if(queue&&next){
     if(!s.chapterInfo.regions.includes(next))throw Error(region+' cleared. '+next+' is still locked.')
     note('Qwen checking '+region+' → '+next)
     const decision=await review({task:'region',current:region,next,leagueCleared:true,unlocked:s.chapterInfo.regions})
     guard()
     if(decision.action!=='advance')throw Error('Qwen requested review: '+decision.reason)
     const fresh=await get()
     if(fresh.screen!=='map'||fresh.chapterInfo.region!==region||fresh.chapterInfo.dialog||choose(fresh.chapterInfo.chapters)!==null||!fresh.chapterInfo.regions.includes(next))throw Error('Map changed during review')
     note('Qwen confirmed '+region+' → '+next+' · '+decision.reason)
     await change('story',{op:'region',region:next},t=>t.chapterInfo.region===next)
     region=next;expected=launched=null;due=0
     return
    }
    if(fromBattle)await panel('adventure')
    stop(region+' League cleared. Story complete.');return
   }
   if(prepare&&prepared!==region+target.key){
    await prepare(region,()=>running)
    guard();prepared=region+target.key;due=0
    return
   }
   const n=target.num??rows.indexOf(target)+1
   if(expected!==null&&n<expected)throw Error('Unexpected earlier chapter')
   if(expected!==null&&n>expected+1)throw Error('Unexpected chapter gap')
   if(expected!==null&&n>expected)note('Confirmed chapter '+expected+' cleared')
   expected=n
   const key=target.key
   if(!target.selected)s=await change('story',{op:'select',region,key},t=>t.chapterInfo.chapters.some(c=>c.key===key&&c.selected))
   const action=s.chapterInfo.go
   if(/重玩|重新|再次|重赛|重挑战/.test(action)){
    if(fromBattle)await panel('adventure')
    stop('Replay skipped · '+region+' '+n);return
   }
   if(target.current&&here(s)&&(here(s)===n||key==='L'&&here(s)>=n)){
    await panel('adventure')
    note('Continuing '+region+' · '+n)
   }else{
    if(launched===key)throw Error('Already started this chapter. Check battle result.')
    if(!action)throw Error('No first-play button for '+region+' '+n)
    if(key==='L'?!/联盟/.test(action):/联盟/.test(action))throw Error('Unexpected chapter action '+action)
    note('Starting '+region+' · '+n+' · '+action)
    await change('story',{op:'launch',region,key,action},t=>t.screen==='adventure'&&(here(t)===n||key==='L'&&here(t)>=n))
    launched=key;verifiedTransitions++;note('Verified '+region+' · '+n)
   }
   due=Date.now()+60000
  }catch(e){
   if(running&&/^(Story prompt settling|Navigation covered|Control changed · dismiss|Covered control · dismiss)$/.test(e.message)){
    note('Waiting for story prompt · checking again')
    due=0
   }else if(running)stop('Paused: '+e.message)
  }
  finally{busy=false;if(running)timer=setTimeout(tick,interval)}
 }
 function start(name,follow=false){
  if(busy||running||!regions.includes(name))throw Error('Choose an available story region')
  prepared='';queue=follow===true;region=name;expected=launched=null;checks=verifiedTransitions=due=0;lastAction='';running=true
  note('Checking first unfinished chapter · '+name);void tick()
 }
 return {start,stop,status}
}
