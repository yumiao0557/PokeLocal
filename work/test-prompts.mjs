import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {services} from './dailies.mjs'
import {storyAgent} from './story.mjs'
const browser=await chromium.launch()
try{
 const p=await browser.newPage()
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<meta charset=utf-8><button id="trainer-btn">Test#1</button><main id="screen-adventure"></main>'}))
 await p.goto('https://pokecatch-online.app/')
 const src=await readFile(new URL('../extension/worker.js',import.meta.url),'utf8')
 await p.addScriptTag({content:src.slice(src.indexOf('function servicePage('))})
 await p.addScriptTag({content:src.slice(src.indexOf('function identifyTrainer('),src.indexOf('async function handle('))})
 assert.equal(await p.evaluate(()=>identifyTrainer()),'Test#1')
 await p.evaluate(()=>document.querySelector('#trainer-btn').innerText='测试 #9876 图鉴 22/721')
 assert.equal(await p.evaluate(()=>identifyTrainer()),'测试#9876')
 assert.match(await p.evaluate(()=>servicePage('Test#1',{}).error),/Trainer not verified/)
 await p.evaluate(()=>document.querySelector('#trainer-btn').innerText='Test#1')
 const render=async (text,label='继续',manual=false)=>p.evaluate(({text,label,manual})=>{
  const main=document.querySelector('main')
  main.innerHTML='<div class="mon-card">'+text+'<button style="background:yellow"><span>'+label+'</span></button></div>'
  main.querySelector('button').onclick=()=>{window.clicks=(window.clicks||0)+1;if(!manual)main.innerHTML=''}
 },{text,label,manual})
 let race=false
 const request=async(op,cmd)=>{
  if(race&&cmd.click){race=false;await p.locator('.mon-card button').click()}
  const s=await p.evaluate(cmd=>servicePage('Test#1',cmd),cmd)
  if(s.error)throw Error(s.error)
  return s
 }
 const svc=services({request,log:()=>{},sleep:async()=>{}})
 const read=()=>svc.session(()=>true).read()
 await p.evaluate(()=>{
  const overlay=document.createElement('div')
  overlay.style='position:fixed;inset:0;z-index:1'
  overlay.innerHTML='获得精灵球<span>点击继续</span>'
  overlay.onclick=()=>{throw Error('clicked covered prompt')}
  document.body.append(overlay)
  window.covered=overlay
 })
 await render('橡实果 新 No.273 等级 32 已捕获 1')
 await p.evaluate(()=>document.querySelector('.mon-card').style='position:fixed;inset:0;z-index:2')
 await p.evaluate(()=>document.querySelector('.mon-card button').addEventListener('click',()=>window.covered.remove()))
 assert.equal((await read()).layer,'root')
 await render('击败馆主！获得发电徽章','点击继续')
 race=true
 assert.equal((await read()).layer,'root')
 assert.equal(await p.evaluate(()=>window.clicks),2)
 await render('是否消耗钻石获得奖励')
 assert(!('dismiss' in (await request('service',{})).actions))
 await p.evaluate(()=>{
  const main=document.querySelector('main')
  main.innerHTML='<div class="modal">请选择一块化石<button disabled>甲壳化石</button><button>贝壳化石</button></div>'
  main.querySelector('button:last-child').onclick=()=>{
   main.innerHTML='<div class="overlay" style="position:fixed;inset:0"><span style="pointer-events:none">点击继续</span></div>'
   main.firstChild.onclick=e=>{if(e.target===main.firstChild)main.innerHTML=''}
  }
 })
 assert(!('dismiss' in (await request('service',{})).actions))
 assert.equal((await svc.session(()=>true,true).read()).layer,'root')
 assert.equal(await p.locator('main').innerHTML(),'')
 await p.evaluate(()=>document.querySelector('main').innerHTML='<div class="modal">购买请选择化石<button>甲壳化石</button><button>贝壳化石</button></div>')
 assert(!('dismiss' in (await request('service',{story:true})).actions))
 await render('道馆挑战成功','继续',true)
 let polls=0
 const agent=storyAgent({interval:10,sleep:async()=>{},log:()=>{},upkeep:async()=>{
  polls++
  if(polls===3)await p.locator('.mon-card').evaluate(el=>el.remove())
  await read()
 },read:async()=>({verified:true,screen:'map',available:[],chapterInfo:{region:'丰缘',chapters:[{key:'L',done:true}]}}),
 review:async()=>{},request})
 agent.start('丰缘')
 for(let i=0;i<100&&agent.status().running;i++)await new Promise(r=>setTimeout(r,20))
 assert.match(agent.status().last,/Story complete/)
 assert.equal(polls,3)
 assert.equal(await p.evaluate(()=>window.clicks),4)
 console.log('Capture card, gym, manual dismissal, protected choice and story recovery PASS')
}finally{await browser.close()}
