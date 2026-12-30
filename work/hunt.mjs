import {readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
const data=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'))
export const {route,league}=data('./routes.json')
const {types,chart}=data('./matchups.json'),species=data('../assets/species.json')
const norm=n=>n.replace(/[✨★\s]/g,'').replaceAll('(','（').replaceAll(')','）').replace(/^(.+)（超级）$/,'超级$1')
const form=n=>norm(n).replace(/班吉拉斯/g,'班基拉斯').replace(/^mega/i,'超级').replace(/^(.+)（mega）$/i,'超级$1')
const base=n=>form(n).replace(/^超级/,'')
const mega=m=>Number(form(m.name).startsWith('超级'))
const elements=m=>m.types?.length?m.types:types[m.id]||types[species[base(m.name)]]||[]
function bestMega(options,boss){
 const enemy=types[boss]||[]
 const score=m=>{
  const own=elements(m)
  const damage=(attack,defense)=>defense.reduce((v,t)=>v*(chart[attack]?.[t]??1),1)
  const hit=Math.max(0,...own.map(t=>damage(t,enemy)))
  const risk=Math.max(0,...enemy.map(t=>damage(t,own)))
  return hit*10000-risk*500+m.level
 }
 return options.sort((a,b)=>score(b)-score(a))[0]
}
export function upgradePreset({party,pc},boss){
 if(party.some(mega))return party
 const pick=bestMega(pc.filter(x=>x.uid&&x.name&&x.level&&!x.busy&&mega(x)&&party.some(m=>base(m.name)===base(x.name))),boss)
 const next=party.slice()
 if(pick)next[party.findIndex(m=>base(m.name)===base(pick.name))]=pick
 return next
}
const families='皮卡丘 雷丘|鲤鱼王 暴鲤龙|蛋蛋 椰蛋树|小磁怪 三合一磁怪 自爆磁怪|独角犀牛 钻角犀兽|火球鼠 火岩鼠 火暴兽|墨海马 海刺龙 刺龙王|迷你龙 哈克龙 快龙|尼多兰 尼多娜 尼多后|火稚鸡 力壮鸡 火焰鸡|海星星 宝石海星|小火焰猴 猛火猴 烈焰猴|雪笠怪 暴雪王|黑暗鸦 乌鸦头头|伊布 冰伊布|水水獭 双刃丸 大剑鬼|始祖小鸟 始祖大鸟|百合根娃娃 裙儿小姐|功夫鼬 师父鼬|黑眼鳄 混混鳄 流氓鳄|烛光灵 灯火幽灵 水晶灯火灵|火狐狸 长尾火狐 妖火红狐|利欧路 路卡利欧 超级路卡利欧|朝北鼻 大朝北鼻|伊布 水伊布'.split('|').map(x=>x.split(' '))
const pathTo=n=>{
 const row=families.find(f=>f.includes(norm(n)))
 return row?row.slice(0,row.indexOf(norm(n))+1):[norm(n)]
}
// The opening raids share this team. A Mega never satisfies a normal-form prerequisite.
export function raidReadiness(mons){
 return route[0].team.map(name=>{
  const copies=mons.filter(m=>m.name&&form(m.name)===name&&m.level>0)
  const best=copies.sort((a,b)=>Number(b.level===100)-Number(a.level===100)||Number(!!a.busy)-Number(!!b.busy)||b.level-a.level)[0]
  return {name,level:best?.level||0,busy:!!best?.busy&&best.level<100}
 })
}
export function coreName(m){return m.name?form(m.name):''}
export function suggestedIssues(mons,targets){
 const issues=[],onlyMega=[]
 for(const name of targets){
  const copies=mons.filter(m=>m.name&&base(m.name)===base(name))
  const available=copies.filter(m=>!m.busy)
  const ready=available.filter(m=>m.level===100)
  if(!ready.length){
   const level=Math.max(0,...available.map(m=>m.level||0))
   issues.push(name+' '+(!copies.length?'missing':!available.length?'busy':level?'Lv.'+level+' / 100':'level unknown'))
  }else if(ready.every(mega))onlyMega.push(name)
 }
 if(onlyMega.length>1)issues.push('Only one Mega allowed · need normal Lv.100 copies for '+onlyMega.join(' / '))
 return issues
}
export function routeIssues(mons){
 const index=new Map()
 for(const m of mons){
  if(!m.name)continue
  const name=base(m.name)
  if(!index.has(name))index.set(name,[])
  index.get(name).push(m)
 }
 return Object.fromEntries(route.map(t=>[t.id,suggestedIssues(t.team.flatMap(n=>index.get(base(n))||[]),t.team)]))
}
export function collected(all){
 return route.filter(r=>all.some(m=>m.id===r.id||norm(m.name)===norm(r.name))).map(r=>r.id)
}
export function planTeam({party,pc},targets,story,boss,owned=[],strict=false){
 const pool=[...party,...pc].filter(m=>!m.busy&&m.name&&m.level&&m.uid)
 const selected=[],covered=new Set()
 const required=targets.map(base)
 if(strict){
  const issues=suggestedIssues(pool,targets)
  if(issues.length)throw Error('Suggested team unavailable · '+issues.join(' · ')+' · Train or choose My team')
 }
 const normals=pool.filter(m=>!mega(m))
 const missing=story?[]:required.filter(n=>!normals.some(m=>base(m.name)===n&&(!strict||m.level===100)))
 const candidates=pool.filter(m=>mega(m)&&(!strict||m.level===100)&&(missing.length?missing:required).includes(base(m.name)))
 const pick=bestMega(candidates,boss)
 const eligible=pool.filter(m=>!mega(m)||m===pick)
 const add=m=>{selected.push(m);elements(m).forEach(t=>covered.add(t))}
 for(const name of targets){
  const line=(story?pathTo(name):[name]).map(base)
  const found=eligible.filter(m=>(!strict||m.level===100)&&line.includes(base(m.name))&&!selected.some(x=>x.uid===m.uid))
   .sort((a,b)=>line.lastIndexOf(base(b.name))-line.lastIndexOf(base(a.name))||mega(b)-mega(a)||b.level-a.level)[0]
  if(found)add(found)
  else if(!story)throw Error('Suggested team missing '+name+' · choose Current team or free this member')
 }
 // A spare slot can hold the regular form alongside its Mega.
 if(!story&&selected.length<6&&pick&&selected.includes(pick)){
  const partner=normals.filter(m=>base(m.name)===base(pick.name)&&!selected.includes(m)).sort((a,b)=>b.level-a.level)[0]
  if(partner)add(partner)
 }
 // Reserve only an otherwise flexible raid slot until Palkia is in the collection.
 if(!story&&boss&&selected.length<6&&!owned.includes(484)&&!pool.some(m=>m.id===484||base(m.name)==='帕路奇亚')){
  const escavalier=m=>m.id===589||base(m.name)==='骑士蜗牛'
  const filler=normals.filter(escavalier).sort((a,b)=>b.level-a.level)[0]
  if(filler&&!selected.some(escavalier))add(filler)
 }
 while(selected.length<6){
  let best,top=-Infinity
  for(const [rank,m] of eligible.entries()){
   if(selected.some(x=>base(x.name)===base(m.name)))continue
   const score=elements(m).filter(t=>!covered.has(t)).length*22+m.level*.3-rank
   if(score>top){top=score;best=m}
  }
  if(!best)break
  add(best)
 }
 return selected
}
export function hunts({request,daily,send,log,sleep=delay}){
 async function scan(alive,back=true,review,captureId){
  const {read,go}=daily.session(alive)
  const original=await read()
  if(original.layer!=='root')throw Error('Close the open dialog before checking PC')
  let page=await go(original,'team')
  try{
   const mons=await request('training',{op:'collection'})
   const ids=collected(mons)
   // A verified capture ends the battle. Never let returning to it cancel the queue.
   if(captureId&&ids.includes(captureId))back=false
   const report={caught:ids,raidCore:raidReadiness(mons),raidIssues:routeIssues(mons)}
   send(report)
   review?.(report)
   return ids
  }finally{if(back&&alive())await go(page,original.screen)}
 }
 async function compose(targets,story,alive,upgrade=false,boss,owned=[]){
  const {go,read}=daily.session(alive)
  await go(await read(),'team')
  const train=async(op,args={})=>{
   if(!alive())throw Error('Stopped')
   return request('training',{op,priority:'能力',...args})
  }
  for(let n=0;n<4;n++){if((await train('sort')).sorted)break;await sleep(350)}
  let roster=await train('roster')
  const plan=upgrade?upgradePreset(roster,boss):planTeam(roster,targets,story,boss,owned,!story)
  if(!story&&plan.length!==6)throw Error('Need six available members with at most one Mega')
  log('Lineup · '+plan.map(m=>m.name).join(' / '))
  const wanted=new Set(plan.map(m=>m.uid))
  // Replace an outgoing Mega directly before any other swaps.
  for(const m of [...plan].sort((a,b)=>mega(b)-mega(a))){
   if(roster.party.some(p=>p.uid===m.uid))continue
   const equivalent=roster.party.findIndex(p=>!wanted.has(p.uid)&&base(p.name)===base(m.name))
   const outgoing=mega(m)?roster.party.findIndex(p=>mega(p)&&!wanted.has(p.uid)):-1
   const slot=outgoing>=0?outgoing:equivalent>=0?equivalent:roster.party.findIndex(p=>!wanted.has(p.uid))
   if(slot<0)throw Error('Party changed')
   const args={slot,uid:m.uid,name:m.name,order:roster.party.map(x=>x.uid)}
   const result=await train('compose',args)
   if(result.query){
    await sleep(400)
    try{await train('compose',{...args,query:result.query})}
    finally{await request('training',{op:'clearSearch',query:result.query})}
   }
   await sleep(550);roster=await train('roster')
   if(roster.party[slot]?.uid!==m.uid)throw Error('Check swap for '+m.name)
  }
  if(roster.party.filter(mega).length>1)throw Error('Only one Mega allowed per team')
  if(upgrade)return
  if(!story){
   for(const [slot,m] of plan.slice(0,targets.length).entries()){
    if(roster.party[slot].uid===m.uid)continue
    await train('reorder',{slot,uid:m.uid,order:roster.party.map(x=>x.uid)})
    await sleep(500);roster=await train('roster')
    if(roster.party[slot]?.uid!==m.uid)throw Error('Check suggested lead order')
   }
  }else for(const target of targets){
   const path=pathTo(target)
   for(let step=0;step<path.length-1;step++){
    const m=roster.party.find(p=>norm(p.name)===path[step])
    if(!m||path[step+1].startsWith('超级'))continue
    const args={uid:m.uid,order:roster.party.map(x=>x.uid),next:path[step+1],direct:m.name!=='伊布'}
    await train('evolveOpen',args);await sleep(350)
    const result=await train('evolve',args)
    await sleep(450);await read()
    await train('evolveClose',args);await sleep(300)
    roster=await train('roster')
    if(!result.skipped&&!roster.party.some(x=>x.uid===m.uid&&norm(x.name)===args.next))throw Error('Check evolution for '+m.name)
   }
  }
  await go(await read(),'map')
 }
 const prepare=(region,alive)=>compose(league[region],true,alive)
 const locationOf=s=>{
  const m=s.chapter?.match(/(关都|城都|丰缘|神奥|合众|卡洛斯)\s*·?\s*第\s*(\d+)\s*章/)
  if(!m)return null
  const league=/四天王|联盟冠军|宝可梦联盟/.test(s.chapter)||m[1]==='关都'&&+m[2]>=10&&+m[2]<=14
  return {region:m[1],num:+m[2],league}
 }
 async function preset(number,alive,setup){
  const {go,read}=daily.session(alive)
  await go(await read(),'team')
  const get=()=>request('training',{op:'preset'})
  const {active,available}=await get()
  if(setup){
   setup.raid=number||active
   setup.back=setup.returnPreset||active
   if(!available.includes(setup.raid)||!available.includes(setup.back))throw Error('Choose saved, unlocked presets for Raid and Return')
   setup.armed=true
   number=setup.raid
  }
  if(!alive())throw Error('Stopped')
  if(active!==number){
   await request('training',{op:'preset',from:active,select:number})
   for(let i=0;i<10;i++){
    await sleep(250)
    if(!alive())throw Error('Stopped')
    if((await get()).active===number)return
   }
   throw Error('Could not verify preset '+number)
  }
 }
 async function restore(ctx){
  const alive=ctx.connected||(()=>true)
  if(!alive())throw Error('Disconnected before preset restoration')
  if(!ctx.origin){
   await preset(ctx.back,alive)
   await daily.home(alive)
   log('Restored preset '+ctx.back+' · original chapter unknown, kept current map')
   return
  }
  const {region,num,league}=ctx.origin
  const same=s=>{
   const loc=locationOf(s)
   return loc?.region===region&&(league?loc.league:loc.num===num)
  }
  const inspect=()=>request('inspect')
  await preset(ctx.back,alive)
  const {go,read}=daily.session(alive)
  if(!same(await inspect())){
   await go(await read(),'map')
   let map=await inspect()
   if(map.chapterInfo.region!==region){
    await request('story',{op:'region',region});await sleep(500);map=await inspect()
   }
   const row=map.chapterInfo.chapters.find(c=>league?c.key==='L':c.num===num)
   if(!row||row.locked||map.chapterInfo.region!==region)throw Error('Original battle not available')
   const command={op:'restoreBattle',region,key:row.key}
   if(!row.selected){await request('story',{...command,action:'select'});await sleep(400)}
   await request('story',{...command,action:'resume'});await sleep(650)
  }
  await daily.home(alive)
  const state=await inspect()
  if(state.screen!=='adventure'||!same(state))throw Error('Check original battle in '+region)
  const message='Restored preset '+ctx.back+' · '+region+' '+(league?'League':'Ch. '+num)
  log(message);send({hunt:message})
 }
 async function run(id,suggested,alive,ctx,forward){
  const target=route.find(r=>r.id===id)
  if(!target)throw Error('Select a Legendary')
  const {read,go}=daily.session(alive)
  const check=async(ended)=>{
   const owned=await scan(alive,!ended,null,id)
   if(owned.includes(id))send({news:'✓ '+target.name+' · confirmed in PC',captured:id})
   if(ended||owned.includes(id))await daily.betweenRaids(alive)
   if(!owned.includes(id)){
    if(ended&&ctx?.armed)await preset(ctx.raid,alive)
    return false
   }
   return owned
  }
  const startPage=ctx&&!ctx.armed?await request('inspect'):null
  const initial=startPage&&locationOf(startPage)
  const inZone=/传说区域|传说地带|传说副本/.test(startPage?.chapter||'')
  const matchingZone=page=>target.kind==='zone'&&page.screen==='adventure'&&/传说区域|传说地带|传说副本/.test(page.chapter||'')&&page.chapter.includes(target.name)
  let resume=inZone&&target.kind==='zone'&&startPage.chapter.includes(target.name)
  if(startPage?.screen==='adventure'&&!resume&&(target.kind==='roam'||!initial))resume=(await read()).enemyId===id
  let issues=[]
  const inventory=await scan(alive,true,report=>{issues=report.raidIssues[id]},forward?id:null)
  if(inventory.includes(id)){
   if(forward)return inventory
   throw Error(target.name+' already in PC')
  }
  if(suggested&&issues.length)throw Error('Suggested team unavailable · '+issues.join(' · ')+' · Train or choose My team')
  if(ctx?.armed)await preset(ctx.raid,alive)
  else if(ctx){
   ctx.origin=initial
   for(let i=0;!inZone&&!ctx.origin&&i<5&&alive();i++){
    if(i)await sleep(500)
    ctx.origin=locationOf(await request('inspect'))
   }
   if(!ctx.origin&&!inZone){
    await daily.home(alive)
    const current=await read()
    const page=await request('inspect')
    ctx.origin=locationOf(page)
    resume=matchingZone(page)||current.enemyId===id
    if(!ctx.origin&&!resume&&!/传说区域|传说地带|传说副本/.test(page.chapter||''))throw Error('Cannot identify Adventure or active legendary raid')
   }
   await preset(ctx.raidPreset,alive,ctx)
   log('Raid preset '+ctx.raid+' · return to '+ctx.back+(ctx.origin?' in '+ctx.origin.region:' · joined existing raid'))
  }
  if(ctx?.armed&&ctx.raid!==ctx.back&&ctx.raidPreset){
   const mons=await request('training',{op:'collection'})
   if(mons.some(m=>m.name&&!m.inParty&&!m.busy&&mega(m)&&mons.some(n=>n.inParty&&n.name&&!mega(n)&&base(n.name)===base(m.name))))
    await compose([],false,alive,true,id)
  }
  if(suggested){
   await compose(target.team,false,alive,false,id,inventory)
   send({hunt:target.name+' · suggested team ready'})
  }
  const cmd=async args=>{
   if(!alive())throw Error('Stopped')
   return request('story',{op:'hunt',...target,...args})
  }
  let attempts=0,last=''
  const status=text=>{if(text!==last){send({hunt:text,raidAttempt:attempts});log(text);last=text}}
  while(alive()){
   if(daily.undergroundDue?.()&&await daily.betweenRaids(alive)&&ctx?.armed)await preset(ctx.raid,alive)
   let spot={}
   if(resume){
    await daily.home(alive)
    const page=await request('inspect')
    resume=matchingZone(page)||(await read()).enemyId===id
   }
   if(resume){
    resume=false
    status(target.name+' · joined active raid · attempt '+(++attempts))
   }else{
    await go(await read(),'map')
    const map=await request('inspect')
    if(map.chapterInfo.region!==target.region){
     await cmd({op:'region'});await sleep(450)
    }
    spot=await cmd({})
    if(spot.missing&&target.kind==='zone')throw Error(target.name+' · zone unavailable. Check prerequisites and active region.')
    if(spot.missing||spot.seconds!==null&&spot.seconds<=0){
     status(target.name+' · '+target.region+' · '+(spot.missing?'waiting for location or unlock':'waiting for move · '+spot.seconds+' s'))
     if(await daily.betweenRaids(alive)&&ctx?.armed)await preset(ctx.raid,alive)
     await sleep(5000);continue
    }
    const key=spot.key
    if(!spot.selected){await cmd({action:'select',key});await sleep(400);spot=await cmd({})}
    if(!spot.selected||spot.key!==key){await sleep(1200);continue}
    let action
    try{action=await cmd({action:'launch',key})}
    catch(e){
     if(e.message.startsWith('Saved zone lineup')){
      status(target.name+' · waiting for saved zone lineup to clear')
      await daily.betweenRaids(alive)
      await sleep(5000);continue
     }
     if(!/^Waiting for (重新开始|重玩本章)/.test(e.message))throw e
     status(target.name+' · '+e.message)
     await sleep(5000);continue
    }
    if(!action.clicked){await sleep(2000);continue}
    status(target.name+' · '+target.region+' · '+(action.action||spot.action)+' · attempt '+(++attempts))
   }
   const roaming=target.kind==='roam'
   const started=Date.now()
   let escapedAt=null,lastVitals='',zoneBossSeen=false
   let nextCheck=started+30000,seenNotice=false,seenTarget=false,defeatedAt=null
   let previousChapter='',reason='',missingSince=null,breakoutAt=null,lastStep=0,progressAt=started
   while(alive()){
    await sleep(roaming?650:1500)
    const battle=await read(true)
    if(!['adventure','map'].includes(battle.screen)||battle.layer!=='root')throw Error('Check raid prompt')
    const page=await request('inspect')
    const zone=!roaming&&battle.screen==='adventure'&&page.chapter?.includes('传说区域')&&page.chapter.includes(target.name)
    const wave=zone&&page.chapter.match(/第\s*(\d+)\s*步\s*[/／]\s*共\s*(\d+)\s*步/)
    const atBoss=battle.enemyId===id
    if(atBoss&&zone)zoneBossSeen=true
    const vitals={hp:atBoss?battle.bossHP??null:null,rage:atBoss?battle.bossRage??null:null}
    const signature=JSON.stringify(vitals)
    if(signature!==lastVitals){send({raidVitals:vitals});lastVitals=signature}
    const chapter=page.chapter?.match(/(关都|城都|丰缘|神奥|合众|卡洛斯)\s*·?\s*第\s*(\d+)\s*章/)
    const current=chapter?.[0]
    const outside=chapter&&(chapter[1]!==target.region||spot.chapter&&Number(chapter[2])!==spot.chapter)
    const returned=roaming&&current&&((previousChapter&&current!==previousChapter)||outside&&Date.now()-started>4000)
    if(current&&!outside)previousChapter=current
    // A chapter can loop straight back to step one without an encounter or result dialog.
    if(roaming&&!outside){
     const progress=page.chapter?.match(/第\s*(\d+)\s*步\s*[/／]\s*共\s*(\d+)\s*步/)
     if(progress){
      const step=Number(progress[1])
      if(step===1&&lastStep>1&&lastStep>=Number(progress[2])-1&&battle.enemyId!==id)reason='chapter restarted'
      if(step!==lastStep){lastStep=step;progressAt=Date.now()}
     }
     if(!seenTarget&&battle.enemyId!==id&&Date.now()-progressAt>=120000)reason='no chapter progress · rechecking location'
    }
    if(daily.undergroundDue?.()&&!atBoss&&battle.screen==='adventure'&&!seenTarget&&!reason&&battle.enemyId){
     if(await daily.betweenRaids(alive)&&ctx?.armed){await preset(ctx.raid,alive);await daily.home(alive)}
    }
    const messages=[...battle.battleLines||[],battle.battle,battle.resultText].filter(Boolean)
    const flee=/逃走|逃跑|逃脱|逃掉|逃了|逃出|溜掉|离开了|捕获未成功|捕捉未成功|没抓住|没能抓住|逃离|溜走|跑掉|跑了|捕获失败|捕捉失败|没能捕|未能捕|挣脱|fled|ran away/i
    const caught=/捕获成功|捕捉成功|成功捕获|成功捕捉|抓到了|捉到了/
    if(battle.enemyId===id){seenTarget=true;missingSince=null}
    for(const line of messages){
     const named=line.includes(target.name)
     // A lingering escape message can still be visible at the start of the next wave.
     if(zone&&named&&/逃走|逃跑|逃脱|逃掉|逃了/.test(line)){
      if(zoneBossSeen)escapedAt??=Date.now()
      continue
     }
     if(zone&&wave&&!zoneBossSeen&&Number(wave[1])<Number(wave[2])&&named&&/倒下|击败|击倒/.test(line)&&!caught.test(line))continue
     if(named&&/出现|遭遇|遇到|野生|倒下|击败|击倒/.test(line))seenTarget=true
     if(named){
      const [before,after]=line.split(target.name)
      if(/击败了?$|击倒了?$|打败了?$|战胜了?$/.test(before.trim())||/^\s*(?:已经|已)?倒下/.test(after))defeatedAt??=Date.now()
     }
     if(roaming&&(named||seenTarget)&&/挣脱|挣开|跳出了?精灵球|冲出了?精灵球/.test(line)){
      seenTarget=true
      breakoutAt??=Date.now()
     }
     const otherFlee=!named&&/^野生.+(?:逃走|逃跑|逃脱|逃掉|逃了|逃出|溜掉|离开了|捕获未成功|捕捉未成功|没抓住|没能抓住|逃离)/.test(line.trim())
     if(!otherFlee&&(named||seenTarget||!roaming)&&flee.test(line)&&!/挣脱/.test(line))reason='escaped'
     if((named||seenTarget||!roaming)&&caught.test(line))reason='checking capture'
     if(/挑战结束|挑战失败|全军覆没|本章结束|挑战成功|战斗结束|通关了?(?:本章|第\s*\d+\s*章)|(?:关卡|章节|本章|冒险)(?:已)?(?:结束|完成|通关)/.test(line))reason||='battle ended'
    }
    // Allow catch animations and further throws before checking a vanished encounter.
    if(breakoutAt!==null&&Date.now()-breakoutAt>=8000)reason||='ball breakout'
    if(seenTarget&&!battle.enemyId){
     missingSince??=Date.now()
     if(Date.now()-missingSince>=8000)reason||=breakoutAt===null?'encounter disappeared':'ball breakout'
    }
    if(seenTarget&&battle.enemyId&&battle.enemyId!==id)reason||='next opponent'
    if(defeatedAt!==null&&Date.now()-defeatedAt>=4000&&(battle.enemyId!==id||Date.now()-defeatedAt>=8000))reason||='target defeated'
    if(returned||battle.screen==='map'||page.chapterInfo.complete)reason||='returned from raid'
    const news=(battle.news||[]).filter(x=>x.includes(target.name))
    const notice=!seenNotice&&news.some(x=>/捕获|捕捉|抓到/.test(x)&&!flee.test(x))
    // A fixed zone may restart itself before the result message disappears.
    // A capture signal always takes priority over an escape or a wave reset.
    if(escapedAt!==null&&zone&&!notice&&reason!=='checking capture'){
     if(wave&&Number(wave[1])>=1&&Number(wave[1])<Number(wave[2])&&!atBoss){
      if(await daily.betweenRaids(alive)){
       if(ctx?.armed)await preset(ctx.raid,alive)
       await daily.home(alive)
      }
      escapedAt=defeatedAt=missingSince=breakoutAt=null
      seenTarget=zoneBossSeen=false
      reason=''
      nextCheck=Date.now()+30000
      status(target.name+' · zone restarted automatically · attempt '+(++attempts))
      continue
     }
     if(Date.now()-escapedAt<6000)continue
     reason='zone escape · no automatic restart'
    }
    // A zone battle can last minutes. Check the PC on a result, or as a
    // fallback when the visible enemy can no longer confirm ongoing combat.
    const fallback=!roaming&&!battle.enemyId&&Date.now()>=nextCheck
    if(reason||notice||fallback){
     if(notice)seenNotice=true
     if(roaming&&reason){
      status(target.name+' · '+reason+' · opening 进度')
      await go(battle,'map')
      // A definite escape needs no PC detour. Re-read the live marker before launch.
      if(reason==='escaped'&&!notice){
       if(await daily.betweenRaids(alive)&&ctx?.armed)await preset(ctx.raid,alive)
       break
      }
     }
     if(reason)status(target.name+' · '+reason+' · checking PC')
     const owned=await check(Boolean(reason))
     if(owned)return owned
     if(reason)break
     nextCheck=Date.now()+30000
    }
   }
   if(alive())status(target.name+' · not caught · locating next attempt')
  }
 }
 return {scan,prepare,async run(id,suggested,alive,options){
  const ctx=options&&!suggested?{...options}:null
  let completed=false
  try{
   let step=route.findIndex(t=>t.id===id)
   if(step<0)throw Error('Select a Legendary')
   while(alive()){
    const target=route[step]
    send({huntStep:target.step,raidVitals:{},raidAttempt:0,hunt:'Checking '+target.name+' · step '+target.step})
    const owned=await run(target.id,suggested,alive,ctx,options?.continueRaid)
    if(!owned||!alive())return
    const next=options?.continueRaid?route.findIndex((t,i)=>i>step&&!owned.includes(t.id)):-1
    if(next<0){
     if(!ctx)await daily.home(alive)
     completed=true
     send({huntDone:true,hunt:options?.continueRaid?'Route finished':'Captured '+target.name})
     return true
    }
    log('Next uncaught target · '+route[next].name)
    step=next
   }
  }
  finally{
   try{await request('service',{stopHunt:true})}catch{}
   if(ctx?.armed&&(completed||!alive())){
    try{await restore(ctx)}catch(e){log('Return incomplete · '+e.message);throw e}
   }
  }
 }}
}

