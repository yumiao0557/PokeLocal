import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
import {services} from './dailies.mjs'
import {lineup} from './expedition.mjs'
import assert from 'node:assert/strict'
const browser=await chromium.launch()
try{
 const p=await browser.newPage()
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<meta charset=utf-8><button id="trainer-btn">Test#1</button><main id="screen-adventure"></main>'}))
 await p.goto('https://pokecatch-online.app/')
 const src=await readFile(new URL('../extension/worker.js',import.meta.url),'utf8')
 await p.addScriptTag({content:src.slice(src.indexOf('function servicePage('))})
 const request=async(op,cmd)=>{const r=await p.evaluate(c=>servicePage('Test#1',c),cmd);if(r.error)throw Error(r.error);return r}
 const svc=services({request,log:console.log,sleep:async()=>{}})
 await p.evaluate(()=>{
  const main=document.querySelector('main')
  main.innerHTML='<button class="bag-cell berry" data-k="pinap-berry" aria-label="凰梨果"><span class="bag-timer"></span><span class="bag-qty">×10</span></button>'
  const b=main.firstChild
  let n=10
  b.onclick=()=>{b.classList.add('on');b.lastChild.innerText='×'+(--n);b.firstChild.innerText=n===9?'1:00:00':'1:59:59'}
 })
 svc.configure('test',{'berry:pinap-berry':true})
 await svc.fruit(()=>true)
 assert.equal(svc.status().berries[0].stock,8)
 for(const [timer,amount] of [['1:00:00',8],['59:59',7],['1:59:58',7]]){
  await p.locator('.bag-timer').evaluate((b,t)=>b.innerText=t,timer)
  await svc.fruit(()=>true)
  assert.equal(svc.status().berries[0].stock,amount)
 }
 await p.evaluate(()=>{
  const m=document.querySelector('main');m.id='screen-pension'
  m.innerHTML='<button class="pen-res" data-uid="d" title="领回百变怪">Lv.99</button>孵化器 1/4<button class="pen-egg" data-egg="e" disabled><small>1 h 07后孵化</small><span class="egg-mon" title="幼基拉斯"></span></button>'
 })
 await svc.probe()
 const pen=svc.status().tasks.pension
 assert.equal(pen.residents[0].name,'百变怪');assert.equal(pen.eggs[0].hints[0].name,'幼基拉斯')
 assert.equal(Math.round((pen.eggs[0].end-Date.now())/60000),67)
 await p.evaluate(()=>{
  const root=document.querySelector('main');root.id='screen-underground'
  root.innerHTML='<div data-team-uid="protected"></div><span>探险：10/10</span>'
  let left=10
  window.actions=[]
  for(let id=0;id<3;id++){
   const bay=document.createElement('div');root.append(bay);bay.className='ug-bay idle';bay.dataset.bay=id
   bay.innerHTML='🌿<br>繁茂<br>对手<br>草<br>虫<br>起点<button class="ug-slot">空位</button>'
   bay.lastChild.onclick=()=>{
    const pick=document.createElement('section');pick.className='map-region team-panel';document.body.append(pick)
    pick.innerHTML='队伍'+(id+1)+' · 地下通道<button id="evt-opt">一键优化</button><button class="evt-x">关闭</button>'
    const footer=document.createElement('div');footer.className='evt-go';document.body.append(footer)
    footer.innerHTML='<button class="mp-go">出发</button>'
    const close=()=>{pick.remove();footer.remove()}
    pick.querySelector('.evt-x').onclick=close
    pick.querySelector('#evt-opt').onclick=()=>{
     actions.push('opt'+id)
     for(let j=0;j<3;j++){
      const slot=document.createElement('div');pick.append(slot);slot.className='slot filled';slot.dataset.slot=j;slot.dataset.uid=j===0?'protected':'x'+id+j
      slot.title='火伊布';slot.innerText='Lv.100'
      slot.onpointerup=()=>{slot.dataset.uid='sub'+id;slot.title='妖火红狐'}
     }
     pick.insertAdjacentHTML('beforeend','<div class="pc-cell" data-uid="sub'+id+'" title="妖火红狐 Lv.100">Lv.100</div>')
    }
    footer.firstChild.onclick=()=>{
     actions.push(pick.querySelector('[data-slot="0"]').dataset.uid)
     close();bay.className='ug-bay run';root.querySelector('span').innerText='探险：'+(--left)+'/10'
    }
   }
  }
 })
 svc.configure('test',{underground:true})
 await svc.upkeep(()=>true)
 assert.deepEqual(await p.evaluate(()=>actions),['opt0','sub0','opt1','sub1','opt2','sub2'])
 assert.equal(svc.status().tasks.underground.out,3)
 assert.equal(svc.status().tasks.underground.remaining,7)
 const slot=(uid,id,level=100)=>({uid,id,level})
 const picked=lineup({opponents:['草','虫'],slots:[slot('a',134),slot('b',134),slot('c',134)],pc:[slot('d',136),slot('e',655,5)],party:['p']})
 assert(picked.some(x=>x.uid==='d')&&!picked.some(x=>x.uid==='e'))
 await p.evaluate(()=>{
  const modal=document.createElement('div')
  modal.className='modal'
  modal.innerHTML='骑士蜗牛正在战斗中：它会离开你的队伍<button>取消</button><button>仍然派出</button>'
  modal.querySelector('button').onclick=()=>modal.remove()
  document.body.append(modal)
 })
 const warning=await request('service',{})
 assert(warning.expedition.warning.includes('骑士蜗牛'))
 assert.equal(warning.actions.cancelConflict,'取消')
 assert(!Object.values(warning.actions).includes('仍然派出'))
 await request('service',{click:'cancelConflict',key:warning.key,label:'取消'})
 assert.equal((await request('service',{})).layer,'root')
 svc.expeditions(null,'地下通道\n探险：7/10\n纪录：第109层\n骸骨\n第28层\n召回\n冰封\n第28层\n召回\n繁茂\n第27层\n召回')
 const ug=svc.status().tasks.underground
 assert.deepEqual(ug.lineup.map(t=>t.floor),[28,28,27])
 assert.equal(ug.out,3)
 assert.equal(ug.remaining,7)
 await p.evaluate(()=>{
  const m=document.querySelector('main');m.id='screen-adventure';m.innerHTML='<div class="modal">有新版本！<button>重新加载</button></div>'
  m.querySelector('button').onclick=()=>m.innerHTML=''
 })
 assert.equal((await request('service',{})).actions.reload,'重新加载')
 await p.evaluate(()=>{
  const m=document.querySelector('main')
  m.innerHTML='<div class="modal">幼基拉斯<button>太棒了！</button></div>'
  m.querySelector('button').onclick=()=>m.innerHTML=''
 })
 await svc.home(()=>true)
 assert.equal(await p.locator('.modal').count(),0)
 for(const pointer of ['auto','none']){
  await p.evaluate(pointer=>{
   const box=document.createElement('div')
   box.style='position:fixed;inset:0'
   box.innerHTML='<div>大吾在家里给你留了一个精灵球：是铁哑铃！</div><div>铁哑铃 Lv.40</div><span>点击继续</span>'
   box.lastChild.style.pointerEvents=pointer
   box.onclick=()=>box.remove()
   document.body.append(box)
  },pointer)
  const resumed=await svc.session(()=>true).read(true)
  assert.equal(resumed.layer,'root')
  assert.match(resumed.resultText,/铁哑铃/)
  assert.equal(await p.getByText('点击继续').count(),0)
 }
 await p.evaluate(()=>document.querySelector('main').innerHTML='<div style="position:fixed;inset:0">是否消耗精灵球？<span>点击继续</span></div>')
 assert.equal((await request('service',{})).actions.dismiss,undefined)
 // No notification: the first dispatch has no eligible team, then a slot opens.
 let page='adventure',visits=0,claimed=0
 const requestUg=async(op,cmd)=>{
  if(cmd.click?.startsWith('go-')){page=cmd.click.slice(3);if(page==='underground')visits++}
  if(cmd.click==='claim')claimed++
  const actions={'go-adventure':'home','go-underground':'underground'}
  const data={screen:page,body:'',layer:'root',actions,cards:{},badges:[]}
  if(page==='underground'){
   if(visits===3&&!claimed)actions.claim='领取'
   data.expedition={remaining:visits===1?1:0,total:10,bays:[{id:'0',name:'骸骨',out:false,idle:true}]}
  }
  return data
 }
 const bg=services({request:requestUg,sleep:async()=>{},log:()=>{}})
 bg.configure('test',{underground:true})
 bg.expeditions({remaining:1,total:10,bays:[{id:'0',name:'骸骨',out:false}]})
 const now=Date.now
 let elapsed=0
 Date.now=()=>now()+elapsed
 try{
  assert(bg.undergroundDue())
  await bg.betweenRaids(()=>true)
  assert(!bg.undergroundDue())
  elapsed+=11000
  assert(bg.undergroundDue())
  await bg.betweenRaids(()=>true)
  elapsed+=11000
  assert(!bg.undergroundDue())
  assert.equal(visits,2)
  const event=await requestUg('service',{})
  const notify=services({request:async(op,cmd)=>cmd.huntRead?{...event,badges:['underground']}:requestUg(op,cmd),sleep:async()=>{},log:()=>{}})
  notify.configure('test',{underground:true})
  notify.expeditions({remaining:0,total:10,bays:[{id:'0',name:'骸骨',out:false}]})
  await notify.session(()=>true).read(true)
  await notify.betweenRaids(()=>true)
  assert.equal(claimed,1)
  assert.equal(page,'adventure')
 }finally{Date.now=now}
 console.log('Global, badge-free dispatch retry and final claim PASS')
}finally{await browser.close()}
