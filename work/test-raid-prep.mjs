import assert from 'node:assert/strict'
import {raidReadiness,route,hunts,routeIssues,planTeam} from './hunt.mjs'
import {trainingAgent,corePlan} from './training.mjs'
import {setTimeout as wait} from 'node:timers/promises'
const core=route[0].team.map((name,i)=>({name,uid:'core'+i,level:i===3?95:100}))
const mega={name:'超级班基拉斯',uid:'mega',level:100}
const other={name:'皮卡丘',uid:'other',level:30}
assert.equal(raidReadiness([mega])[0].level,0)
assert.equal(raidReadiness([{name:'班吉拉斯',level:70},mega])[0].level,70)
assert.match(routeIssues(core)[481][0],/Lv.95/)
assert.match(routeIssues(core.slice(0,3))[481][0],/missing/)
assert.match(routeIssues([mega,{name:'超级巨金怪',level:100},core[1],core[3]])[481].join(' '),/Only one Mega/)
const fake=hunts({
 daily:{session:()=>({read:async()=>({layer:'root',screen:'adventure'}),go:async()=>({})})},
 request:async(op,args)=>{
  if(op==='service'&&args.stopHunt)return
  assert.equal(op,'training')
  assert.equal(args.op,'collection')
  return core
 },send:()=>{},log:()=>{}
})
await assert.rejects(fake.run(481,true,()=>true,{continueRaid:true}),/Suggested team unavailable.*超甲狂犀.*95/)
assert.throws(()=>planTeam({party:core,pc:[]},route[0].team,false,481,[],true),/Lv.95/)
console.log('Suggested team preflight PASS')
const party=[...core.slice(0,3),mega,other,{name:'伊布',uid:'pin',level:100}]
const pc=[{name:'皮卡丘',level:90,uid:'extra'},core[3]]
assert.equal(corePlan({party,pc},[0,1,2,3,5]).swap.slot,4)
assert.equal(corePlan({party,pc:[{...core[3],busy:true}]}).swap,null)
let screen='adventure',moves=0,rows=[]
const agent=trainingAgent({
 log:console.log,onCore:v=>rows=v,interval:5,sleep:async()=>{},
 read:async()=>({screen,verified:true,available:[],trainingSorts:['能力'],rail:party,chapter:'关都 · 第10章',chapterInfo:{region:'关都'}}),
 request:async(op,args)=>{
  if(op==='panel'){screen=args.to;return}
  if(args.op==='route')return {eligible:true,selected:true,loop:'true',action:'继续挑战联盟'}
  if(args.op==='sort')return {sorted:true}
  if(args.op==='roster')return {party:party.slice(),pc:pc.slice(),sortLabel:'能力↓'}
  if(args.op==='compose'){
   assert.equal(args.uid,'core3');assert.equal(args.slot,4)
   const old=party[4];party[4]=pc[1];pc[1]=old;moves++;return {}
  }
  throw Error(args.op)
 }
})
agent.start([0,1,2,3,5],'能力',false,true)
await wait(35)
assert.equal(moves,1)
assert(agent.status().running)
party[4].level=100
await wait(40)
assert.equal(moves,1)
assert.equal(agent.status().running,false)
assert(rows.every(r=>r.level===100))
assert.equal(screen,'adventure')
console.log('Raid prep PASS')
