import assert from 'node:assert/strict'
import {services} from './dailies.mjs'
import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
const browser=await chromium.launch()
try{
 const p=await browser.newPage()
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<meta charset=utf-8><button id="trainer-btn">Test#1</button><main id="screen-raid"></main>'}))
 await p.goto('https://pokecatch-online.app/')
 const src=await readFile(new URL('../extension/worker.js',import.meta.url),'utf8')
 await p.addScriptTag({content:src.slice(src.indexOf('function servicePage('))})
 const read=()=>p.evaluate(()=>servicePage('Test#1',{}))
 const svc=services({request:read,log:()=>{}})
 const snapshot=async html=>{
  await p.locator('main').evaluate((m,h)=>m.innerHTML=h,html)
  await svc.probe()
  return svc.status().tasks
 }
 const panel=h=>'<section class="map-region"><button class="rh-pn-x">关闭</button>'+h+'</section>'
 const home='<button class="rh-hb" data-raid-page="chroma">今日团体战 · 城都<br>向日种子<br>进行中</button><button class="rh-hb candy">糖果工厂<br>第27层<br>进行中<br>纪录：第67层</button><button class="rh-hb bloc">宝可方块首领<br>1次攻击</button>'
 const shiny=(await snapshot(home+panel('异色团体战<br>进行中 · 第7次挑战<br>6/150<div class="faces"><img src="assets/pokemon/art/shiny/191.gif"></div><div class="rc-grp"><span class="rc-mon" title="骑士蜗牛 · Lv.100"><img src="assets/pokemon/589.png?i=2012"></span></div>'))).shiny
 assert.equal(shiny.target,'向日种子');assert.equal(shiny.attempt,'7');assert.equal(shiny.enemy.id,191);assert.equal(shiny.team[0].name,'骑士蜗牛')
 const candy=(await snapshot(home+panel('糖果工厂<br>纪录：第67层<br>▶ 第27层<span class="cr-slot" title="超级路卡利欧"><img src="assets/pokemon/74481.png"></span>'))).candy
 assert.equal(candy.floor,'27');assert.equal(candy.team[0].id,74481)
 const boss=(await snapshot(home+panel('宝可方块首领<br>IV<br>等阶<br>反击<br>今天的攻击：1 / 2'))).boss
 assert.equal(boss.used,1);assert.equal(boss.rank,'IV');assert(!boss.done)
 assert((await snapshot(home.replace('1次攻击','明天再来吧！'))).boss.done)
 await p.locator('main').evaluate(m=>m.id='screen-tower')
 const tower=(await snapshot('5天23小时后进入新的一周<br>还能战斗的宝可梦<br>4/6')).tower
 assert.equal(tower.alive,'4/6');assert.equal(Math.round((tower.end-Date.now())/3600000),143)
 console.log('Details PASS')
}finally{await browser.close()}
