import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const browser=await chromium.launch()
try{
 const p=await browser.newPage()
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<meta charset=utf-8><button id="trainer-btn">Test#1</button><main id="screen-adventure"><div id="enemy-slot"><img data-id="144"><div class="mini-hp"><div class="hp"><div style="width:8.16594%"></div></div><div class="hp rage"><div style="width:60%"></div></div></div></div></main><div id="topbar"><div class="side-money"><small>Region 4</small><b><span id="money">12,345</span> ₽</b></div><div class="side-money" data-cur="bp"><b>0</b></div><div class="side-money" title="Coins" data-cur="coin"><b>10</b></div><div class="side-money" data-cur="shard"><b>2</b></div></div><div hidden id="screen-map"><button data-rg="1" class="rg open active"><div class="rg-badges"><i class="pbadge"></i><i class="pbadge"></i></div></button><div data-ch="1" class="mp-row gym-bg done"><i class="pbadge"></i></div><div data-ch="2" class="mp-row gym-bg"><i class="pbadge"></i></div><button data-rg="2" class="rg"><div class="rg-badges"><i class="pbadge"></i></div></button></div>'}))
 await p.goto('https://pokecatch-online.app/')
 const src=await readFile(new URL('../extension/worker.js',import.meta.url),'utf8')
 await p.addScriptTag({content:src.slice(src.indexOf('function servicePage('))})
 const data=await p.evaluate(()=>teamSnapshot('Test#1'))
 assert.deepEqual(Object.fromEntries(data.wallet.map(x=>[x.title,x.amount])),{'宝可梦币':'12,345','代币':'10','对战点数':'0','碎片':'2'})
 assert.deepEqual(data.regions.map(r=>r.owned),[[true,false],[false]])
 const m=await p.evaluate(()=>servicePage('Test#1',{huntRead:true}))
 assert.deepEqual([m.enemyId,m.bossHP,m.bossRage],[144,8.2,60])
 console.log('Wallet, gym completion and raid meters PASS')
}finally{await browser.close()}
