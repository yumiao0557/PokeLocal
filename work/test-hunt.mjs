import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {hunts,route,league,collected,planTeam} from './hunt.mjs'
import {services} from './dailies.mjs'
assert.equal(route.length,67)
assert.equal(new Set(route.map(r=>r.id)).size,67)
assert.deepEqual(collected([{id:481,name:'艾姆利多'}]),[481])
const pool=['皮卡丘','暴鲤龙','雷公','妙蛙种子','小火龙','杰尼龟','伊布'].map((name,i)=>({uid:String(i),level:60,name}))
assert.equal(planTeam({party:[],pc:pool},league.关都,true)[0].name,'皮卡丘')
assert.throws(()=>planTeam({party:[],pc:pool},route[0].team,false),/missing/)
const b=await chromium.launch()
try{
 const p=await b.newPage()
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<meta charset=utf-8><button id="trainer-btn">Test#1</button><main id="screen-map"><button class="rg open active">神奥</button><button class="mp-row sel" data-ch="55"><span title="艾姆利多在这里徘徊" data-roam-until="1"></span></button><button class="mp-go" data-go="55">重玩本章</button></main>'}))
 await p.goto('https://pokecatch-online.app/')
 const src=await readFile(new URL('../extension/worker.js',import.meta.url),'utf8')
 await p.addScriptTag({content:src.slice(src.indexOf('function inspectPage'),src.indexOf('async function handle'))})
 const cmd=(args)=>p.evaluate(t=>inspectPage(null,null,t,'Test#1',null),{op:'hunt',...route[0],...args})
 const setTime=sec=>p.evaluate(n=>document.querySelector('[data-roam-until]').dataset.roamUntil=Date.now()+n*1000,sec)
 await setTime(0)
 assert((await cmd({action:'launch',key:'55'})).moved)
 await p.evaluate(()=>{const d=document.createElement('div');d.id='battle-log';document.body.append(d)})
 await setTime(5)
 assert((await cmd({action:'launch',key:'55'})).clicked)
 await p.evaluate(()=>{document.querySelector('#battle-log').textContent='艾姆利多逃走了！'})
 await p.evaluate(()=>{document.querySelector('#battle-log').textContent='下一场'})
 assert((await p.evaluate(()=>window.pokeLocalBattle.lines)).includes('艾姆利多逃走了！'))
 await setTime(180)
 assert((await cmd({})).seconds>30)
 assert((await cmd({action:'launch',key:'55'})).clicked)
 await p.evaluate(()=>{
  const row=document.querySelector('.mp-row'),go=document.querySelector('.mp-go')
  row.classList.add('current')
  go.innerText='继续'
  go.onclick=()=>window.pressed='continue'
  go.insertAdjacentHTML('beforebegin','<button class="btn outline mp-restart" data-restart="55">重新开始</button>')
  document.querySelector('.mp-restart').onclick=()=>window.pressed='restart'
 })
 assert.equal((await cmd({})).action,'重新开始')
 assert((await cmd({action:'launch',key:'55'})).clicked)
 assert.equal(await p.evaluate(()=>window.pressed),'restart')
 await p.evaluate(()=>{
  const row=document.querySelector('.mp-row')
  row.classList.remove('current','sel');row.dataset.ch='58'
  row.onclick=()=>{
   row.classList.add('sel')
   const go=document.querySelector('.mp-go')
   go.dataset.go='58';go.innerText='重玩本章';go.onclick=()=>window.pressed='replay'
  }
 })
 assert((await cmd({action:'launch',key:'55'})).moved)
 assert((await cmd({action:'select',key:'58'})).clicked)
 assert.equal((await cmd({action:'launch',key:'58'})).action,'重玩本章')
 assert.equal(await p.evaluate(()=>window.pressed),'replay')
 await p.evaluate(()=>{document.querySelector('.mp-row').dataset.ch='Z145';const go=document.querySelector('.mp-go');go.dataset.zone='145';go.innerText='挑战'})
 assert((await cmd({action:'launch',key:'Z145',kind:'zone',id:145})).clicked)
 await p.evaluate(()=>{
  const m=document.querySelector('main');m.id='screen-team'
  m.innerHTML='<div id="team-slots">'+Array.from({length:6},(_,i)=>'<div class="slot filled" data-uid="'+i+'"><span class="name">鲤鱼王</span> Lv.50</div>').join('')+'</div><div class="mon-card"><div class="dc-head">鲤鱼王</div><button>进化</button></div>'
 })
 const evolve=()=>p.evaluate(()=>inspectPage(null,null,null,'Test#1',{op:'evolve',uid:'0',next:'暴鲤龙',direct:true,order:['0','1','2','3','4','5']}))
 assert.equal((await evolve()).clicked,'evolve')
 await p.locator('.mon-card button').evaluate(el=>el.innerText='进化 X12')
 assert((await evolve()).skipped)
 await p.evaluate(()=>{
  const team=document.querySelector('main')
  team.innerHTML='<div id="team-sets"><button data-set="0" aria-pressed="true"><span class="ts-six"><img></span>1</button><button data-set="1" aria-pressed="false"><span class="ts-six"><img></span>2</button><button data-set="2">3</button></div>'
  team.onclick=e=>{for(const b of team.querySelectorAll('button[aria-pressed]'))b.setAttribute('aria-pressed',String(b===e.target))}
 })
 const preset=select=>p.evaluate(select=>inspectPage(null,null,null,'Test#1',{op:'preset',from:1,select}),select)
 assert.deepEqual(await preset(),{active:1,available:[1,2]})
 assert((await preset(3)).error)
 await preset(2);assert.equal((await preset()).active,2)
 console.log('Guide, planning, evolution, roaming cutoff and fixed zones PASS')
}finally{await b.close()}
let screen='adventure',tries=0,polls=0,elapsed=0
const now=Date.now
Date.now=()=>now()+elapsed
const events=[]
async function request(op,args){
 if(op==='training')return tries===2?[{id:481,name:'艾姆利多'}]:[]
 if(op==='inspect')return {chapterInfo:{region:'神奥',complete:screen==='adventure'&&tries>0&&elapsed>=40000}}
 if(op==='story'){
  if(args.action==='launch'){
   assert.equal(args.key,tries?'58':'55')
   assert(polls>=2);elapsed=0;tries++;screen='adventure';return {clicked:true}
  }
  return {selected:true,seconds:++polls===1?0:5,key:tries?'58':'55'}
 }
 if(args.click){if(tries===1)assert.notEqual(args.click,'go-adventure','Miss must go directly to map');if(tries)assert(elapsed>=40000,'Left active encounter before the result');screen=args.click.slice(3)}
 return {screen,layer:'root',body:'',badges:[],cards:{},actions:{'go-team':'team','go-map':'map','go-adventure':'home'}}
}
let limit=250
const sleep=async ms=>{elapsed+=ms;if(!--limit)throw Error('Timeout')}
const daily=services({request,sleep,log:()=>{}})
await hunts({daily,request,sleep,send:e=>events.push(e),log:()=>{}}).run(481,false,()=>true)
Date.now=now
assert.equal(tries,2)
assert(events.some(e=>e.captured===481))
assert.equal(screen,'adventure')
console.log('Wait, relocate, retry, verify PC and notify PASS')

for(const cause of ['flee','returned','defeat','immediate']){
 screen='adventure';tries=0;elapsed=0;limit=65
 Date.now=()=>now()+elapsed
 const mock=async(op,args)=>{
  if(op==='training')return tries===2?[{id:481,name:'艾姆利多'}]:[]
  if(op==='inspect')return {chapterInfo:{region:'神奥',complete:tries===2},chapter:cause==='immediate'||cause==='returned'&&elapsed>1600?'关都 · 第11章':'神奥 · 第8章'}
  if(op==='story'){
   if(args.action==='launch'){
    assert.equal(args.key,tries?'58':'55')
    tries++;screen='adventure';elapsed=0;return {clicked:true}
   }
   return {selected:true,seconds:7,chapter:8,key:tries?'58':'55'}
  }
  if(args.click){
   if(tries===1){
    assert.notEqual(args.click,'go-adventure')
    assert(elapsed>=1600&&elapsed<10000)
   }
   screen=args.click.slice(3)
  }
  const lines=elapsed<1600?['野生小拳石逃走了！']:cause==='flee'?['艾姆利多逃走了！']:cause==='defeat'?['艾姆利多倒下了！']:[]
  return {screen,layer:'root',body:'',battleLines:lines,battle:'继续前进',badges:[],cards:{},actions:{'go-team':'team','go-map':'map','go-adventure':'home'}}
 }
 const svc=services({request:mock,sleep,log:()=>{}})
 await hunts({daily:svc,request:mock,sleep,send:()=>{},log:()=>{}}).run(481,false,()=>true)
 Date.now=now
 assert.equal(tries,2)
 console.log('Retry after '+cause+' PASS')
}

for(const mode of ['exit','stop','continue','blocked']){
 limit=100
 const stop=mode==='stop',chain=mode==='continue',updates=[]
 let active=1,region='关都',chapter='关都 · 第12章\n四天王：菊子',screen='adventure',raids=0,cancel=false
 const switches=[]
 const mock=async(op,args)=>{
  if(op==='training'){
   if(args.op==='collection'&&chain)return route.filter((_,i)=>i===0?raids>=2:i===2?raids>=3:true)
   if(args.op==='collection')return raids===2?[{id:481,name:'艾姆利多'}]:[]
   if(args.select){active=args.select;switches.push(active)}
   return {active,available:[1,2]}
  }
  if(op==='inspect')return {screen,chapter,chapterInfo:{region,complete:screen==='adventure'&&raids>0,chapters:[{key:'L'}]}}
  if(op==='story'){
   if(args.op==='region'){region=args.region;return {}}
   if(args.op==='restoreBattle'){
    assert.equal(active,1);assert.equal(args.key,'L');assert.equal(region,'关都')
    if(args.action==='resume'){screen='adventure';chapter='关都 · 第10章\n四天王：科拿'}
    return {}
   }
   if(args.action==='launch'){
    if(mode==='blocked'&&raids===1)throw Error('Waiting for 重新开始 · 55')
    assert.equal(active,2);assert.equal(args.id,raids<2?481:route[2].id);raids++;screen='adventure';chapter='神奥 · 第8章'
    if(stop)cancel=true
    return {clicked:true}
   }
   return {selected:true,seconds:60,key:'55'}
  }
  if(args.click)screen=args.click.slice(3)
  return {screen,layer:'root',body:'',badges:[],cards:{},actions:{'go-team':'team','go-map':'map','go-adventure':'home'}}
 }
 const svc=services({request:mock,sleep,log:()=>{}})
 const hunt=hunts({daily:svc,request:mock,sleep,send:e=>updates.push(e),log:()=>{}})
 const run=hunt.run(481,false,()=>!cancel,{raidPreset:2,returnPreset:1,continueRaid:chain})
 if(mode==='blocked'){
  await assert.rejects(run,/Waiting for 重新开始/)
  assert.deepEqual(switches,[2])
  assert.equal(screen,'map')
  assert(!updates.some(e=>e.huntDone))
  console.log('Blocked restart stays on raid map PASS')
  continue
 }
 assert.equal(Boolean(await run),!stop)
 assert.deepEqual(switches,[2,1]);assert.equal(screen,'adventure');assert.equal(region,'关都')
 assert.equal(raids,stop?1:chain?3:2)
 assert.deepEqual(updates.filter(x=>x.huntStep).map(x=>x.huntStep),chain?[1,3]:[1])
 assert.equal(updates.filter(x=>x.huntDone).length,stop?0:1)
 console.log('Preset restoration PASS',mode)
}

for(const target of route.slice(0,2)){
 let screen='adventure',tries=0,frames=0,phase='',active=2
 const actions=[]
 const mock=async(op,args)=>{
  if(op==='training'){
   if(args.op==='collection')return tries===2?[target]:[]
   if(args.select)active=args.select
   return {active,available:[1,2]}
  }
  if(op==='inspect')return {screen,chapter:'关都 · 第12章',chapterInfo:{region:target.region,complete:frames>=3}}
  if(op==='story'){
   if(args.action==='launch'){
    assert.equal(active,2)
    assert.equal(args.key,tries?'new':'old')
    if(tries)assert.deepEqual(actions,['egg','dismiss','claim','bay0','optimize','launch'])
    tries++;frames=0;screen='adventure';return {clicked:true}
   }
   return {selected:true,key:tries?'new':'old',seconds:target.kind==='roam'?60:null}
  }
  if(args.huntRead)frames++
  if(args.click){
   if(tries)assert(frames>=3,'Interrupted active fight')
   if(args.click.startsWith('go-'))screen=args.click.slice(3)
   else{
    actions.push(args.click)
    phase=args.click
    if(phase==='launch')active=1
   }
  }
  const s={screen,body:'',layer:'root',cards:{},badges:args.huntRead&&frames===1&&tries===1?['pension','underground']:[],
   actions:{'go-team':'team','go-map':'map','go-adventure':'home','go-pension':'pension','go-underground':'ug'}}
  if(screen==='pension'){
   if(!phase)s.actions.egg='孵化'
   if(phase==='egg'){s.layer='dialog';s.actions.dismiss='太棒了！'}
  }
  if(screen==='underground'){
   const out=phase==='launch'
   s.expedition={remaining:out?0:1,total:10,bays:[{id:'0',name:'骸骨',idle:!out,out,opponents:[]}]}
   if(phase==='dismiss')s.actions.claim='领取'
   if(phase==='claim')s.actions.bay0='空位'
   if(['bay0','optimize'].includes(phase)){
    s.layer='picker'
    Object.assign(s.expedition,{picker:'0',party:['protected'],pc:[],slots:[1,2,3].map(i=>({uid:String(i),name:'mon'+i,level:100}))})
    s.actions.optimize='一键优化';s.actions.launch='出发'
   }
  }
  return s
 }
 const svc=services({request:mock,sleep,log:()=>{}})
 svc.configure('test',{pension:true,underground:true})
 limit=120
 await hunts({daily:svc,request:mock,sleep,send:()=>{},log:()=>{}}).run(target.id,false,()=>true,{raidPreset:2,returnPreset:1})
 assert.equal(tries,2);assert.equal(active,1)
 console.log(target.kind+' · deferred hatch, reward, dispatch and resume PASS')
}
