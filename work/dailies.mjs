import {dispatch} from './expedition.mjs'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
export function towerMinutes(text){
 const t=text.replace(/\s/g,'').match(/((?:\d+(?:天|小时|分钟|秒|h|min|s))+?)后进入新的一周/)?.[1]
 if(!t)return null
 return [...t.matchAll(/(\d+)(天|小时|分钟|秒|h|min|s)/g)].reduce((n,[,v,u])=>n+v*({天:1440,小时:60,h:60,分钟:1,min:1,秒:1/60,s:1/60}[u]),0)
}
export function services({request,log,onDone=()=>{},onNews=()=>{},sleep=delay,file=new URL('./daily-state.json',import.meta.url)}){
 let running=false,busy=false,last='',checks=0,timer,trainer='',options={}
 const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date())
 let due={},towerDue=0,book={},day='',pending=new Set()
 const events=['shiny','candy','boss']
 let tasks={},eventLock='',summaryDate=today()
 let berries=[],holds=new Map()
 let activeKind="",weekly=false,feed=[],runIndex=null
 const status=()=>({towerDue,activeKind,running,busy,last,checks,tasks,berries})
 const enabled=k=>options[k]!==false&&!tasks[k]?.locked&&(!events.includes(k)||!eventLock)
 function progress(k,value,text){
  tasks[k]={...tasks[k],value:Math.max(0,Math.min(100,Math.round(value))),text}
 }
 function info(k,fields){
  if(tasks[k]?.locked)return
  tasks[k]??={text:'Ready',value:0}
  for(const [key,val] of Object.entries(fields))if(val!==undefined)tasks[k][key]=val
 }
 function expeditions(snapshot,text=''){
  if(tasks.underground?.locked)return
  const count=text.match(/探险\s*[:：]\s*(\d+)\s*\/\s*(\d+)/)
  const remaining=snapshot?.remaining??Number(count?.[1]),total=snapshot?.total??Number(count?.[2])
  if(!Number.isInteger(remaining)||!(total>0))return
  // Older bridges expose the visible expedition panel as plain text.
  const records=text.split(/(?=^(?:骸骨|冰封|繁茂)\s*$)/m).slice(1)
  const bays=snapshot?.bays?.length?snapshot.bays:records.map((row,i)=>({id:String(i),name:row.split('\n')[0].trim(),out:row.includes('召回')}))
  if(!bays.length)return
  const teams=bays.map((b,i)=>{
   const block=records.find(x=>x.startsWith(b.name))||records[i]||''
   const floor=b.floor||Number(block.match(/(?:^|\n)\s*第\s*(\d+)\s*层/)?.[1]||0)
   return {number:Number(b.id??i)+1,name:b.name,out:b.out,floor}
  })
  const out=teams.filter(b=>b.out)
  if(options.underground&&remaining>0&&out.length<bays.length)pending.add('underground')
  info('underground',{remaining,total,out:out.length,teams:bays.length,lineup:teams,names:out.map(b=>b.name)})
  progress('underground',100*out.length/bays.length,remaining+'/'+total+' remaining · '+out.length+'/'+bays.length+' teams out')
 }
 function factory(n,index,floor){
  const data=load()
  const floors=data.floors??=[null,null]
  if(floor!=null&&[0,1].includes(index))floors[index]=floor
  info('candy',{used:n,done:n===2,floors:[...floors]})
  progress('candy',50*n,n+'/2')
 }
 function observe(s){
  const date=today()
  if(s.news?.length){
   for(const line of s.news)if(!feed.includes(line))onNews(line)
   feed=s.news
  }
  for(const k of s.badges||[])if(options[k])pending.add(k)
  if(date!==summaryDate){summaryDate=date;due={};if(options.underground)pending.add('underground');for(const k of events)delete tasks[k]}
  if(s.berries?.length){
   berries=s.berries
   for(const item of berries)if(item.active&&item.seconds>=3600)holds.delete(item.id)
  }
  const access=s.access||{}
  if(access.raid!=null){
   if(eventLock&&!access.raid)for(const k of events)delete tasks[k]
   eventLock=access.raid
  }
  for(const k of [...events,'tower','pension','underground']){
   const reason=events.includes(k)&&eventLock||access[k]
   if(reason==null)continue
   if(reason)tasks[k]={locked:reason}
   else if(!tasks[k]||tasks[k].locked){
    if(tasks[k]?.locked){delete due[k];if(k==='tower')towerDue=0}
    tasks[k]={value:0,text:k==='underground'?'Checking expeditions…':'Ready'}
   }
  }

  const compact=s.body.replace(/\s/g,'')
  for(const [k,card] of Object.entries(s.cards)){
   if(tasks[k]?.locked)continue
   if(k==='shiny'&&s.target){
    if(tasks[k]?.target&&tasks[k].target!==s.target)delete tasks[k]
    info(k,{target:s.target})
   }
   if(k==='candy')info(k,{floor:card.split('纪录')[0].match(/第(\d+)层/)?.[1]})
   if(k==='boss')info(k,{rank:card.match(/今天[：:]\s*等阶([IVX]+)/)?.[1],used:card.includes('明天再来')?null:undefined})
   if(k==='shiny'){
    const done=card.includes('已捕获')||tasks.shiny?.done
    const pity=tasks.shiny?.pity??0
    info(k,{done:!!done});progress(k,done?100:pity/1.5,pity+'/150');continue
   }
   if(k==='candy'){
    const n=card.includes('今天的挑战已完成')?2:tasks.candy?.used??load().finished??0
    const final=card.match(/今天的挑战[：:]\s*第(\d+)层/)?.[1]
    factory(n,n-1,final&&!load().floors?.[n-1]?+final:undefined);continue
   }
   if(/明天再来|今天没有/.test(card)){
    info(k,{done:true});progress(k,100,k==='boss'?'No attacks left':'Complete')
   }
   else if(k==='boss'&&/([012])次攻击/.test(card)){
    const used=2-Number(card.match(/([012])次攻击/)[1])
    info(k,{used});progress(k,used*50,used+' / 2 attacks')
   }
  }
  if(s.screen==='raid'&&s.layer==='detail'){
   const {team,enemy}=s.portraits||{}
   const heading=compact.replace(/^(?:关闭|×|✕)/,'')
   if(heading.startsWith('异色团体战')){
    const pity=Number(compact.match(/(\d+)\/150/)?.[1]??tasks.shiny?.pity??0)
    const done=!!tasks.shiny?.done||/已捕获|捕获成功/.test(heading.split('队伍')[0])
    progress('shiny',done?100:pity/1.5,pity+'/150')
    info('shiny',{done,pity,enemy,team:team?.length?team:undefined,attempt:s.body.match(/第\s*(\d+)\s*次挑战/)?.[1]})
   }else if(heading.startsWith('糖果工厂')){
    const used=Number(compact.match(/今天的挑战[:：]?(\d)\/2/)?.[1])
    const active=/进行中|▶第\d+层|继续挑战|观看挑战|停止挑战/.test(compact)&&!('candyFight' in s.actions)
    if(used<=2){
     runIndex=active?Math.max(0,used-1):used
     factory(Math.max(load().finished||0,runIndex),runIndex,active?compact.match(/(?:▶|当前)第(\d+)层/)?.[1]:null)
    }
    info('candy',{team:team?.length?team:undefined,floor:s.body.match(/(?:▶|当前|今天的挑战[：:])\s*第(\d+)层/)?.[1]})
   }else if(heading.startsWith('宝可方块首领')){
    const phase=s.body.split('反击')[0]
    info('boss',{enemy,rank:phase.match(/(?:^|\n)([IVX]+)\s*等阶/)?.[1],level:phase.match(/(?:^|\n)(\d+)\s*等级/)?.[1]})
   }
   const n=compact.match(/今天的攻击[:：]?(\d)\/2/)
   if(n){info('boss',{used:+n[1],done:+n[1]===2});progress('boss',50*n[1],n[1]+' / 2 attacks')}
  }
  if(s.screen==='pension'&&s.layer==='root'){
   const eggs=(s.portraits?.eggs||[]).map(egg=>{
    const t=egg.timer.replace(/\s/g,'')
    const hm=t.match(/(\d+)(?:h|小时)(\d+)?/),ms=t.match(/(\d+)(?:min|分钟)(\d+)?/),sec=t.match(/(\d+)(?:s|秒)/)
    const duration=hm?+hm[1]*3600+Number(hm[2]||0)*60:ms?+ms[1]*60+Number(ms[2]||0):sec?+sec[1]:null
    return {...egg,end:duration===null?null:Date.now()+duration*1000}
   })
   const residents=s.portraits?.residents||[]
   const ditto=m=>m.id===132||/百变怪|Ditto/i.test(m.name)
   info('pension',{eggs,residents,warning:!residents.some(ditto)?'需要百变怪':!residents.some(m=>!ditto(m))?'需要另一只宝可梦':''})
   const n=compact.match(/孵化器(?:i)?(\d+)\/(\d+)/)
   if(n&&+n[2])progress('pension',100*n[1]/n[2],n[1]+' / '+n[2]+' incubating')
   else progress('pension',0,'Checking eggs')
  }
  if(s.screen==='underground'&&s.layer==='root')expeditions(s.expedition,s.body)
  if(s.screen==='tower'){
   const mins=towerMinutes(s.body)
   const alive=s.body.match(/还能战斗的宝可梦\s*(\d+(?:\s*\/\s*\d+)?)/)?.[1]
   if(mins!==null){
    const end=Date.now()+mins*60000
    if(tasks.tower?.end&&end-tasks.tower.end>86400000)delete tasks.tower
    if(Math.abs((tasks.tower?.end||0)-end)>60000)info('tower',{end})
   }
   
   info('tower',{alive:alive||null})
   if(/本周挑战已完成|本周已通关|挑战完成|本周已完成/.test(s.body)){info('tower',{done:true});progress('tower',100,'Complete')}
   else if(!tasks.tower?.done&&mins>1440)progress('tower',0,'Opens in '+Math.ceil((mins-1440)/60)+' h')
   else if('watch' in s.actions)progress('tower',60,'Climbing')
  }
  return s
 }
 async function probe(visit=false,alive=()=>true){
  const {read,go}=session(alive)
  const s=visit?await read():observe(await request('service',{}))
  if(!visit||s.layer!=='root'||!['map','team','adventure','pension','tower','underground','raid'].includes(s.screen))return
  const {click}=session(alive)
  let page=s
  if('expand' in page.actions&&!('go-tower' in page.actions))page=await click(page,'expand')
  if(!eventLock&&('go-raid' in page.actions||page.screen==='raid')){
   page=await go(page,'raid')
   for(const kind of events){
    // Never enter the pre-draw card during a read-only refresh.
    if(!(kind in page.actions)||tasks[kind]?.locked||(kind==='shiny'&&!page.target))continue
    page=await click(page,kind)
    if(page.layer!=='detail'||!('close' in page.actions))throw Error('Review open event panel')
    page=await click(page,'close')
   }
  }
  if(!tasks.tower?.locked&&'go-tower' in page.actions)page=await go(page,'tower')
  if(page.screen!==s.screen)await go(page,s.screen)
 }
 const note=s=>{last=s;log(s)}
 function configure(id,flags){
  if(id&&trainer!==id){weekly=false;last='';checks=0;berries=[];holds.clear();trainer=id;due={};towerDue=0;day='';tasks={};eventLock='';pending.clear();feed=[];runIndex=null}
  if(flags){
   if(flags.underground&&!options.underground&&trainer&&tasks.underground)pending.add('underground')
   for(const k of ['pension','underground'])if(!flags[k]){pending.delete(k);delete due[k]}
   for(const k of holds.keys())if(!flags['berry:'+k])holds.delete(k)
   options=flags
  }
 }
 function load(){
  const date=today()
  if(date!==day){
   book=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{}
   if(book[trainer]?.day!==date)book[trainer]={day:date,tower:book[trainer]?.tower}
   day=date
  }
  return book[trainer]
 }
 function mark(k){load()[k]=true;writeFileSync(file,JSON.stringify(book))}
 function session(alive,story=false){
  const guard=()=>{if(!alive())throw Error('Stopped')}
  async function read(huntRead=false){
   let resultText=''
   const lines=[]
   let lastDismiss='',adventure=false
   for(let i=0;i<8;i++){
    guard()
    const s=observe(await request('service',huntRead?{huntRead:true}:story?{story:true}:{}))
    if(huntRead){lines.push(...s.battleLines||[]);s.battleLines=lines}
    const k=['reload','dismiss'].find(a=>a in s.actions)
    if(!k)return resultText?{...s,resultText}:s
    adventure=s.screen==='adventure'&&k==='dismiss'
    if(adventure){
     const token=s.key+'|'+s.actions[k]
     if(lastDismiss===token)throw Error('Story prompt settling')
     lastDismiss=token
    }
    if(k==='dismiss')resultText+=s.body
    const passed=s.body.replace(/\s/g,'').match(/通过的层数[:：]?(\d+)/)
    if(s.screen==='raid'&&activeKind==='shiny'&&/捕获成功|成功捕获|成功捕捉/.test(s.body)){
     info('shiny',{done:true});progress('shiny',100,'Caught')
    }
    if(passed&&s.screen==='raid'&&/挑战结束/.test(s.body)&&runIndex!=null&&runIndex<2){
     factory(runIndex+1,runIndex,+passed[1]);load().finished=runIndex+1
     writeFileSync(file,JSON.stringify(book));runIndex=null
    }
    guard()
    try{await request('service',{...(story?{story:true}:{}),key:s.key,label:s.actions[k],click:k})}
    catch(e){
     if(!adventure||!/^Control changed · dismiss|^Covered control · dismiss/.test(e.message))throw e
     await sleep(250)
     continue
    }
    note(s.actions[k])
    await sleep(k==='reload'?1500:400)
    if(k==='reload'){
     for(let j=0;j<30;j++){
      guard()
      try{await request('service',{});break}catch(e){if(j===29)throw e;await sleep(1000)}
     }
    }
   }
   throw Error(adventure?'Story prompt settling':'Review repeated game prompt')
  }
  async function click(s,k,record){
   guard()
   if(!(k in s.actions))throw Error('Unavailable · '+k)
   await request('service',{key:s.key,label:s.actions[k],click:k})
   if(record)mark(record)
   note(s.screen+' · '+(s.actions[k]||k).slice(0,38))
   await sleep(420)
   return read()
  }
  async function go(s,id){
   if(s.screen===id&&s.layer==='root')return s
   if(s.layer!=='root')throw Error('Review open '+s.layer)
   if(!('go-'+id in s.actions)&&'expand' in s.actions&&['pension','tower','underground'].includes(id))s=await click(s,'expand')
   const source=s.screen
   for(let attempt=0;;attempt++){
    try{s=await click(s,'go-'+id);break}
    catch(e){
     // Only retry an explicitly rejected navigation. Never replay a battle or reward click.
     if(id!=='adventure'||e.message!=='Control changed · go-adventure'||attempt>=2)throw e
     guard()
     s=await read()
     if(s.layer!=='root'||(s.screen!==source&&s.screen!==id))throw e
     if(s.screen===id)break
    }
   }
   if(s.screen!==id)throw Error('Waiting for '+id)
   return s
  }
  async function optimize(s){
   if(!('optimize' in s.actions))s=await click(s,'choose')
   s=await click(s,'optimize')
   if(s.layer==='picker')s=await click(s,'closePicker')
   return s
  }
  return {read,click,go,optimize}
 }
 function berryDue(){
  return berries.some(b=>options['berry:'+b.id]&&b.stock>=(b.active?1:2)&&(!b.active||b.seconds!==null&&b.seconds<3600)&&!holds.has(b.id))
 }
 async function fruit(alive){
  if(!Object.keys(options).some(k=>k.startsWith('berry:')&&options[k]))return
  const {read,go}=session(alive)
  let s=await read()
  if(s.layer!=='root'||!['map','team','adventure','raid','tower','underground','pension'].includes(s.screen))return
  const from=s.screen
  for(const item of s.berries||[]){
   const id=item.id,k='berry:'+id
   if(!options[k]||!item.stock)continue
   if(item.active&&item.seconds>=3600){holds.delete(id);continue}
   if(item.active&&item.seconds===null||holds.has(id))continue
   s=await go(s,'adventure')
   const current=()=>s.berries.find(x=>x.id===id)
   const first=current()
   if(!first||first.active&&(first.seconds===null||first.seconds>=3600))continue
   const uses=first.active?1:2
   if(first.stock<uses){note(first.name+' · insufficient stock');holds.set(id,true);continue}
   for(let i=0;i<uses&&alive()&&options[k];i++){
    const old=current()
    if(!old||!old.stock||s.layer!=='root')break
    if(i===0&&!(k in s.actions)){holds.set(id,true);note(old.name+' · open the berry inventory and re-enable');break}
    if(i===1&&(!old.active||old.seconds===null))break
    holds.set(id,true)
    await request('service',{click:k,second:i===1,key:s.key,label:k+'|'+old.active+'|'+old.stock})
    let verified=false
    for(let j=0;j<8;j++){
     await sleep(350);s=await read()
     const now=current()
     if(s.layer!=='root'||!now)break
     if(now.stock===old.stock-1&&now.active&&now.seconds!==null&&(!old.active||now.seconds>old.seconds)){verified=true;break}
    }
    if(!verified){note(old.name+' · use unverified, paused');break}
    note(old.name+' · verified '+(i+1)+'/'+uses)
    if(current().seconds>=3600)holds.delete(id)
   }
   if(s.layer!=='root')throw Error('Review berry prompt')
  }
  if(s.screen!==from)await go(s,from)
 }
 function undergroundDue(){
  return !!options.underground&&enabled('underground')&&pending.has('underground')&&Date.now()>=(due.underground||0)
 }
 async function betweenRaids(alive){
  if(!alive()||(!pending.size&&!berryDue()))return false
  return upkeep(alive,true)
 }
 async function upkeep(alive,raidBreak=false,story=false){
  let visited=false
  const initial=await session(alive,story).read()
  if(!raidBreak&&!running&&towerDue&&Date.now()>=towerDue&&enabled('tower')&&initial.layer==='root'){
   await tower(alive)
   const {read,go}=session(alive)
   await go(await read(),initial.screen)
  }
  if(!raidBreak||berryDue())await fruit(alive)
  if(!options.pension&&!options.underground)return
  const {read,click,go,optimize}=session(alive)
  let s=await read()
  for(const k of s.badges)if(options[k])pending.add(k)
  if(s.layer!=='root'||!['adventure','team','map','raid','tower','pension','underground'].includes(s.screen))return
  const from=s.screen
  for(const id of ['pension','underground']){
   if(!options[id]||!enabled(id)||raidBreak&&!pending.has(id))continue
   if(due[id]&&(!pending.has(id)||Date.now()<due[id]))continue
   if(s.screen!==id&&!('go-'+id in s.actions)&&!('expand' in s.actions)){progress(id,0,'Unavailable');continue}
   pending.add(id);due[id]=Date.now()+10000
   if(raidBreak)note('Between raids · '+(id==='pension'?'培育屋':'地下通道'))
   visited=true
   s=await go(s,id)
   if(id==='underground'&&'exp' in s.actions)s=await click(s,'exp')
   let previous=''
   for(let i=0;i<16&&options[id]&&s.screen===id;i++){
    const key=(id==='pension'?['egg','ack']:['claim','ack']).find(k=>k in s.actions)
    if(!key)break
    const signature=key+s.signature+s.body
    if(signature===previous)break
    previous=signature
    s=await click(s,key)
   }
   if(id==='underground'&&options[id]&&s.expedition?.remaining>0&&s.expedition.bays.some(b=>b.idle&&!('bay'+b.id in s.actions))){
    await sleep(550);s=await read()
   }
   if(id==='underground'&&options[id])s=await dispatch(s,{read,click,request,alive:()=>alive()&&options[id],log:note,sleep})
   if(s.screen!==id||s.layer!=='root')throw Error('Review '+id+' prompt')
   const retry=id==='underground'&&options[id]&&('claim' in s.actions||
    s.expedition?.remaining>0&&s.expedition.bays.some(b=>b.idle))
   if(!retry)pending.delete(id)
   s=await go(s,from)
   due[id]=Date.now()+10000
  }
  return visited
 }
 async function run(){
  const {read,click,go,optimize}=session(()=>running)
  let s=await read()
  if(s.screen==='raid'&&s.layer==='detail'&&'close' in s.actions&&/异色团体战|宝可方块首领|糖果工厂/.test(s.body))s=await click(s,'close')
  if(s.layer!=='root')throw Error('Close the open panel first')
  await upkeep(()=>running)
  s=await read()
  let owned=[]
  if(events.some(k=>options[k]!==false)&&!eventLock&&('go-raid' in s.actions||s.screen==='raid')){
   s=await go(s,'raid')
   if(enabled('shiny')&&s.cards.shiny&&!/已捕获|进行中/.test(s.cards.shiny)){
    s=await go(s,'team');owned=s.shiny;s=await go(s,'raid')
   }
  }
  let bossQueued=enabled('boss')
  async function battle(kind,fight){
   activeKind=kind
   if(!enabled(kind))return
   s=await read()
   if(s.layer==='root')s=await go(s,'raid')
   const card=s.cards[kind]
   if(tasks[kind]?.done||/今天没有/.test(card))return
   if(!card){note(kind+' · unavailable');return}
   if(!(kind in s.actions))throw Error(kind+' entry unavailable')
   s=await click(s,kind)
   if(kind==='shiny'&&!/进行中|已捕获/.test(s.body)&&!card.includes('进行中')){
    // Drawing and rerolling can both return to Events before the detail appears.
    async function settle(page,afterRoll=false){
     let entered=false,drew=false
     for(let j=0;j<25;j++){
      if(page.screen==='raid'&&page.layer==='root'&&!entered&&'shiny' in page.actions&&page.target){
       entered=true;page=await click(page,'shiny');continue
      }
      if(!afterRoll&&!drew&&'draw' in page.actions){
       drew=true;page=await click(page,'draw');continue
      }
      if(/进行中|已捕获/.test(page.body)||page.layer!=='root'&&['raidFight','resume','choose','optimize',...(afterRoll?[]:['reroll'])].some(k=>k in page.actions))return page
      await sleep(400);page=await read()
     }
     throw Error('Shiny draw unresolved · '+page.body.slice(0,120))
    }
    s=await settle(s)
    const clean=x=>x.replace(/[✨★]/g,'').replace(/^(?:今日团体战|异色团体战|今日首领|异色)[:：]\s*/,'').trim()
    const target=s.target||card.match(/今日团体战[^\n]*\n([^\n]+)/)?.[1]
    const names=(target?[target]:s.body.split('\n').slice(0,8)).map(clean)
    const duplicate=owned.some(n=>names.includes(n))
    if(duplicate&&!load().reroll&&!('reroll' in s.actions))note('Owned shiny · no free reroll available · proceeding to battle')
    if(!load().reroll&&'reroll' in s.actions&&duplicate){
     note('Owned shiny · '+(target||'duplicate')+' · reroll once')
     s=await click(s,'reroll','reroll')
     s=await settle(s,true)
    }
   }
   let submitted='',stale=0
   while(running&&enabled(kind)){
    checks++
    if(tasks[kind]?.done)break
    if(s.layer==='root'){
     if(s.screen!=='raid')s=await go(s,'raid')
     if(tasks[kind]?.done)break
     if(kind in s.actions){s=await click(s,kind);if(s.layer==='root'&&++stale>3)throw Error('Event did not open');continue}
    }
    const text=s.body.replace(/\s/g,'')
    const used=Number(text.match(kind==='boss'?/今天的攻击[:：]?(\d)\/2/:/今天的挑战[:：]?(\d)\/2/)?.[1])
    const ongoing=kind==='shiny'?/进行中|离开团体战/.test(text)||s.cards.shiny?.includes('进行中'):kind==='candy'&&/进行中|观看挑战|停止挑战|▶第\d+层/.test(text)&&!(fight in s.actions)
    const token=kind==='shiny'?String(tasks.shiny?.pity??0):String(used)
    if(kind==='boss'&&(used===2||/明天再来/.test(text))){info(kind,{done:true,used:2});progress(kind,100,'2/2');break}
    if('reward' in s.actions){s=await click(s,'reward');continue}
    if('resume' in s.actions&&/^继续/.test(s.actions.resume)&&!ongoing&&submitted!=='resume'+token){
     submitted='resume'+token;s=await click(s,'resume');continue
    }
    if(!ongoing&&s.layer==='detail'&&(kind==='shiny'||used<2)&&submitted!==token&&('choose' in s.actions||'optimize' in s.actions)){
     if(kind==='candy'&&used<(load().finished||0)){if(++stale>30)throw Error('Waiting for Factory counter');await sleep(1000);s=await read();continue}
     s=await optimize(s)
     if(!(fight in s.actions)||kind!=='shiny'&&!s.body.replace(/\s/g,'').includes(used+'/2'))throw Error('Review optimized '+kind+' party')
     if(kind==='candy')runIndex=used
     submitted=token;stale=0
     s=await click(s,fight)
     continue
    }
    if(ongoing){submitted='';stale=0}
    if(kind==='candy'&&ongoing&&'resume' in s.actions&&/^继续/.test(s.actions.resume)&&!tasks.candy.resuming){
     info(kind,{resuming:true});s=await click(s,'resume');continue
    }
    if(kind==='candy'&&!ongoing)info(kind,{resuming:false})
    if(ongoing&&kind!=='boss'&&'close' in s.actions&&(bossQueued||[...pending].some(k=>Date.now()>=(due[k]||0)&&enabled(k))||berryDue())){
     s=await click(s,'close')
     if(bossQueued){bossQueued=false;await battle('boss','bossFight');activeKind=kind}
     await upkeep(()=>running);s=await read()
    }
    if(!ongoing&&++stale>45)throw Error('Waiting for '+kind+' confirmation')
    await sleep(ongoing?10000:1000);s=await read()
   }
   if(s.layer==='detail'&&'close' in s.actions)s=await click(s,'close')
   if(s.layer!=='root')throw Error('Review '+kind+' result')
   await upkeep(()=>running);s=await read()
  }
  await battle('shiny','raidFight')
  await battle('candy','candyFight')
  if(bossQueued)await battle('boss','bossFight')
  activeKind=''
  if(weekly===true&&enabled('tower'))await tower()
  s=await read()
  if(s.layer==='root'&&s.screen!=='adventure')await go(s,'adventure')
  note('Queue finished · returning to Adventure')
 }
 async function tower(alive=()=>running){
  const {read,click,go}=session(alive)
  let s=await read()
  if(!enabled('tower')||s.screen!=='tower'&&!('go-tower' in s.actions)&&!('expand' in s.actions))return
  s=await go(s,'tower')
  const mins=towerMinutes(s.body)
  towerDue=!tasks.tower?.done&&mins>1440?Date.now()+(mins-1440)*60000:0
  if(tasks.tower?.done||mins===null||mins>1440||mins<=0){note('Tower · '+(mins===null?'unknown countdown':mins+' min remaining'));return}
  towerDue=0
  const key=Math.round((Date.now()+mins*60000)/86400000)
  if('watch' in s.actions)s=await click(s,'watch')
  else if('climb' in s.actions&&load().tower!==key){load().tower=key;writeFileSync(file,JSON.stringify(book));s=await click(s,'climb')}
  else return
  progress('tower',60,'Climbing')
  for(let i=0;i<1800;i++){
   for(const id of s.badges)if(options[id])pending.add(id)
   if(undergroundDue()&&s.screen==='tower'&&s.layer==='root'&&'go-underground' in s.actions){
    await betweenRaids(alive)
    s=await read()
   }
   const k=['reward','ack','resume'].find(k=>k in s.actions)
   if(k)s=await click(s,k)
   else if(s.screen==='tower'&&s.layer==='root'&&('climb' in s.actions||'watch' in s.actions)){return}
   else if(tasks.tower?.done)return
   else {await sleep(10000);s=await read()}
  }
  throw Error('Review Tower progress')
 }
 function stop(){running=false;activeKind='';weekly=false;towerDue=0;clearTimeout(timer)}
 async function home(alive){
  const {read,go,click}=session(alive)
  let page=await read()
  if(page.layer==='detail'&&'close' in page.actions)page=await click(page,'close')
  if(page.screen!=='adventure')await go(page,'adventure')
 }
 function reset(){due={};pending.clear();if(options.underground)pending.add('underground')}
 async function start(includeWeekly=false){
  if(running||busy)return
  running=busy=true;checks=0;weekly=includeWeekly
  let finished=false
  try{
   load()
   if(includeWeekly==='only'){
    activeKind='tower'
    await home(()=>running);await tower();await home(()=>running)
    note(towerDue?'Tower scheduled for the last 24 hours · keep Start running':'Tower check finished')
   }else await run()
   finished=running
  }
  catch(e){if(running)note('Daily paused · '+e.message)}
  finally{busy=false;running=false;activeKind='';if(!finished)stop()}
  if(finished)onDone()
 }
 return {undergroundDue,betweenRaids,session,home,reset,configure,start,stop,status,upkeep,probe,expeditions,fruit,berryDue,runOnce:async(includeWeekly=true)=>{weekly=includeWeekly;running=true;try{await run()}finally{stop()}}}
}
