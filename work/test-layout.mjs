import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await chromium.launch()
try{
 const page=await browser.newPage({viewport:{width:480,height:300}})
 const src=await readFile(new URL('../extension/worker.js',import.meta.url),'utf8')
 await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:`<meta charset=utf-8>
 <style>body{margin:0}#team-slots{display:flex;position:sticky;top:0;background:white;z-index:1}
 .slot{width:72px;height:54px;font-size:10px}#pc-grid{height:90px;overflow:auto}
 .pc-cell{width:90px;height:50px}#cover{position:fixed;left:0;top:0;width:72px;height:32px;z-index:5}</style>
 <button id=trainer-btn>Test#1</button><main id=screen-team>
 <div id=team-slots>${Array.from({length:6},(_,i)=>'<div class="slot filled" data-uid="'+i+'"><span class="name">old'+i+'</span> Lv.100</div>').join('')}</div>
 <div id=pc-sf><button class=sf-s>能力 ↓</button></div><div id=pc-grid><div style="height:500px"></div>
 <div class=pc-cell data-uid=next title="New Lv.50">New</div></div>
 <div style="height:700px"></div></main><div id=cover></div>`}))
 await page.goto('https://pokecatch-online.app/')
 await page.addScriptTag({content:src.slice(src.indexOf('function inspectPage'),src.indexOf('async function handle'))})
 await page.evaluate(()=>{
  window.scrollTo(0,45)
  window.events=[]
  for(const type of ['pointerdown','pointerup'])document.addEventListener(type,e=>{
   events.push([type,e.target.dataset.uid,e.target.contains(document.elementFromPoint(e.clientX,e.clientY))])
  })
 })
 const run=layoutPass=>page.evaluate(flag=>inspectPage(null,null,null,'Test#1', {op:'compose',slot:0,uid:'next',name:'New',order:['0','1','2','3','4','5'],layoutPass:flag}),layoutPass)
 assert((await run(false)).layoutPending)
 await page.evaluate(()=>document.querySelectorAll('.slot').forEach(s=>s.style.height='43px'))
 assert((await run(true)).attempted)
 assert.deepEqual(await page.evaluate(()=>events),[['pointerdown','next',true],['pointerup','0',true]])
 await page.evaluate(()=>document.querySelector('#cover').style.height='100px')
 assert.match((await run(true)).error,/Party slot 1/)
 await page.evaluate(()=>document.querySelector('.slot').dataset.uid='changed')
 assert.match((await run(true)).error,/Lineup changed/)
 assert.equal(await page.evaluate(()=>events.length),2)
 await page.setViewportSize({width:2550,height:1249})
 await page.evaluate(()=>{
  document.querySelector('#cover').remove()
  document.querySelector('.slot').dataset.uid='0'
  document.querySelector('#team-slots').style='position:static;margin-top:130px'
  document.querySelectorAll('.slot').forEach(el=>el.style='width:241px;height:241px')
  const grid=document.querySelector('#pc-grid')
  grid.style='height:auto;overflow:visible'
  grid.firstElementChild.style.height='1250px'
  const input=document.createElement('input')
  input.id='pc-search'
  grid.before(input)
  input.oninput=()=>grid.firstElementChild.hidden=!!input.value
  window.scrollTo(0,118)
  window.events=[]
 })
 const fifth=query=>page.evaluate(query=>inspectPage(null,null,null,'Test#1',{op:'compose',slot:4,uid:'next',name:'New',order:['0','1','2','3','4','5'],...query}),query)
 assert.equal((await fifth({})).query,'New')
 assert.equal(await page.evaluate(()=>window.scrollY),0)
 assert((await fifth({query:'New'})).layoutPending)
 assert((await fifth({query:'New',layoutPass:true})).attempted)
 assert.deepEqual(await page.evaluate(()=>events),[['pointerdown','next',true],['pointerup','4',true]])
 console.log('Live-size static party and distant PC card to slot 5 PASS')
 console.log('Scrolled grid, shrinking party, blocked destination and changed lineup PASS')
}finally{await browser.close()}
