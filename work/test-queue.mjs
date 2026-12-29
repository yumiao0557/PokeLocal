import assert from 'node:assert/strict'
import {services} from './dailies.mjs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const dir=await mkdtemp(join(tmpdir(),'poke-test-'))
try{
 let screen='adventure',layer='root',caught=false,pity=6,ticks=0,done=0,week=25
 const actions=[],news=[]
 const request=async(op,{click})=>{
  if(click){
   actions.push(click)
   if(click.startsWith('go-'))screen=click.slice(3)
   if(click==='shiny')layer='detail'
   if(click==='close')layer='root'
   if(click==='climb')week=0
   return {}
  }
  const raid=screen==='raid'
  const cards=raid?{shiny:caught?'已捕获':'进行中'}:{}
  const body=layer==='detail'?'异色团体战\n进行中 · 第7次挑战\n'+pity+'/150':screen==='tower'?week?week+'小时后进入新的一周':'本周已通关':''
  return {screen,layer,body,news:['进化成功'],badges:[],cards,shiny:[],target:raid?'向日种子':null,
   actions:{'go-adventure':'home','go-team':'team','go-raid':'raid','go-tower':'tower',shiny:'shiny',close:'close',climb:'开始挑战'}}
 }
 const svc=services({request,onNews:x=>news.push(x),log:()=>{},file:join(dir,'book.json'),onDone:()=>done++,sleep:async ms=>{
  if(ms===10000){
   assert.equal(svc.status().tasks.shiny.pity,pity)
   assert.equal(svc.status().tasks.shiny.done,false)
   if(++ticks===2)caught=true
   if(ticks>2)throw Error('did not detect catch')
   pity++
  }
 }})
 svc.configure('test',{boss:false,candy:false})
 await svc.start(false)
 assert.equal(ticks,2);assert.equal(done,1);assert.equal(screen,'adventure')
 assert(svc.status().tasks.shiny.done);assert(!actions.includes('go-tower'));assert.deepEqual(news,['进化成功'])
 actions.length=0;await svc.start('only');assert(!actions.includes('go-raid'));assert(!actions.includes('climb'));assert.equal(done,2)
 week=23
 actions.length=0;await svc.start('only');assert(!actions.includes('go-raid'));assert(actions.includes('climb'));assert(svc.status().tasks.tower.done);assert.equal(screen,'adventure')
 console.log('Shiny monitoring, early catch, notifications and weekly gating PASS')
}finally{await rm(dir,{recursive:true})}
