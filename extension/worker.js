const site='https://pokecatch-online.app/'
let socket,heartbeat
function badge(text,title){
 chrome.action.setBadgeText({text})
 chrome.action.setTitle({title})
}
function inspectPage(label,panel,story,expected,training){
 if(location.origin!=='https://pokecatch-online.app')throw Error('Wrong origin')
 const trainer=document.querySelector('#trainer-btn')
 if(!trainer?.checkVisibility()||!expected||trainer.innerText.replace(/\s/g,'').match(/^.*?#\d+/)?.[0]!==expected)return {error:'Trainer not verified'}
 const text=document.body.innerText
 const blocked=/存档冲突|覆盖存档|删除存档|购买确认|确认购买|支付|放弃确认|save conflict/i.test(text)
 const nodes=[...document.querySelectorAll('button,[role],dialog,a[href],select,input[type=checkbox]')].filter(b=>b.checkVisibility({visibilityProperty:true,opacityProperty:true}))
 const elements=nodes.map(b=>({role:b.getAttribute('role')||b.localName,name:(b.innerText||b.ariaLabel||b.title||'').trim().slice(0,160),enabled:!b.matches(':disabled,[aria-disabled=true]')}))
 const visible=nodes.filter((b,i)=>elements[i].role==='button'&&elements[i].enabled)
 const buttons=visible.map(b=>(b.innerText||b.ariaLabel||'').trim())
 const allowed=['进度','队伍/电脑','活动','好友','对战塔','培育屋','娱乐','收藏','点击继续','太棒了！','返回战斗','地下通道','领回']
 const available=blocked?[]:allowed.filter(a=>buttons.filter(n=>n===a).length===1&&(a!=='领回'||text.includes('探险')))
 const screens=['adventure','map','team','tower','underground','raid','pension']
 const shown=b=>b?.checkVisibility({visibilityProperty:true,opacityProperty:true})&&b.getClientRects().length
 const active=screens.filter(id=>shown(document.getElementById('screen-'+id)))
 const screen=active.length===1?active[0]:null
 const side=document.querySelector('#side-chapter')?.innerText||''
 const map=document.querySelector('#screen-map')
 const clean=b=>b.innerText.trim().replace(/\s+/g,' ')
 const regions=screen==='map'?[...map.querySelectorAll('button.rg.open')].filter(shown):[]
 const region=regions.find(b=>b.classList.contains('active'))?.innerText.trim().split(/\s/)[0]
 const rows=screen==='map'?[...map.querySelectorAll('.mp-row[data-ch]')].filter(shown):[]
 const chapters=[]
 for(const b of rows){
  const key=b.dataset.ch,n=b.querySelector('.n')?.innerText.trim()
  if(key!=='L'&&!/^\d+$/.test(n))continue
  chapters.push({key,num:key==='L'?null:Number(n),name:clean(b).slice(0,55),done:b.classList.contains('done'),current:b.classList.contains('current'),selected:b.classList.contains('sel'),locked:!b.matches('button:not(:disabled):not([aria-disabled=true])')||b.matches('.locked,.lock')})
  if(key==='L')break
 }
 const go=screen==='map'?[...map.querySelectorAll('button.mp-go')].filter(shown):[]
 const startLabels=['开始冒险','开始本章','开始章节','开始挑战','挑战本章','开始','前往本章','出发','继续冒险','继续本章','继续挑战','继续挑战联盟','挑战联盟','开始挑战联盟','挑战宝可梦联盟']
 const danger=blocked||/是否购买|是否放弃|消耗钻石|确认支付|覆盖进度|重新开始本章吗/.test(text)
 const dialogs=[...document.querySelectorAll('dialog,[role=dialog],[aria-modal=true]')].filter(shown)
 const chapterInfo={region,chapters,regions:regions.map(b=>clean(b).split(' ')[0]),go:go.length===1?clean(go[0]):'',danger,dialog:!!dialogs.length,
  complete:screen==='adventure'&&/(本章|章节|本章节|第\s*\d+\s*章)\s*(已完成|完成了?|已通关|通关)|下一章|联盟制霸/.test(text)}
 const readMon=b=>{
  const pc=b.matches('.pc-cell')
  const title=pc?b.title:b.querySelector('.name')?.innerText||b.title.split(' —')[0]
  const img=b.querySelector('img[data-id],img[src*="pokemon/"]')
  return {id:Number(img?.dataset.id||img?.src.match(/\/(\d+)\.(?:gif|png|webp)/)?.[1]||0),buddy:!!b.querySelector('img[alt="伙伴"],[aria-label="伙伴"]'),uid:b.dataset.uid||b.dataset.teamUid,name:title.split(/\s*Lv\./)[0].trim(),level:Number((pc?b.title:b.innerText).match(/Lv\.\s*(\d+)/)?.[1]),shiny:!!b.querySelector('.shiny-mk,[aria-label="异色"],img[src*="/shiny/"]'),busy:b.matches('.away,.ug-out,[data-out],.locked,[aria-disabled=true]')||/在培育屋|探险中|出发中|已派出/.test(title),xp:b.querySelector('.xpbar>div')?.style.width}
 }
 const trainingSorts=['能力','等级','等阶','稀有度']
 const rail=screen==='adventure'?[...document.querySelectorAll('#team-rail .tr-row')].filter(shown).map(readMon):[]
 if(training){
  if(training.op==='preset'){
   if(screen!=='team'||danger||dialogs.length)return {error:'Review Team panel'}
   const buttons=[...document.querySelectorAll('#team-sets button[data-set]')].filter(shown)
   const current=buttons.filter(b=>b.getAttribute('aria-pressed')==='true')
   if(current.length!==1)return {error:'Cannot verify active team preset'}
   const active=Number(current[0].dataset.set)+1
   const available=buttons.filter(b=>b.hasAttribute('aria-pressed')&&!b.disabled&&b.querySelector('.ts-six img')).map(b=>Number(b.dataset.set)+1)
   if(!training.select)return {active,available}
   if(active!==training.from||!available.includes(training.select))return {error:'Preset changed, empty or locked'}
   if(active!==training.select){
    const b=buttons.find(b=>Number(b.dataset.set)+1===training.select)
    const rect=b.getBoundingClientRect()
    if(!b.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)))return {error:'Preset covered'}
    b.click()
   }
   return {requested:training.select}
  }
  if(training.op==='collection'){
   if(screen!=='team'||danger||dialogs.length||document.querySelector('#pc-search')?.value||document.querySelector('#pc-shiny.on,#pc-fav.on,#pc-sf .sf-f.on'))return {error:'Open Team and clear filters first'}
   const all=[...document.querySelectorAll('#team-slots .slot.filled,#pc-grid .pc-cell[data-uid]')].filter(shown).map(readMon)
   if(!all.length)return {error:'PC not loaded'}
   return all.map(({name,id,busy,level},i)=>({name,id,busy,level,inParty:i<6}))
  }
  if(['evolveOpen','evolve','evolveClose','buddyOpen','buddySet','buddyClose'].includes(training.op)){
   const slots=[...document.querySelectorAll('#team-slots .slot.filled')].filter(shown)
   const party=slots.map(readMon),i=party.findIndex(m=>m.uid===training.uid),m=party[i]
   const card=[...document.querySelectorAll('.mon-card')].filter(shown)
   const fail=error=>({error})
   if(screen!=='team'||danger||!m||party.length!==6||party.some((x,j)=>x.uid!==training.order[j]))return fail('Buddy lineup changed')
   function clickSafe(b){
    if(!shown(b)||b.matches(':disabled,[aria-disabled=true]'))return fail('Buddy control disabled')
    const r=b.getBoundingClientRect()
    if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return fail('Buddy control covered')
    b.click();return {clicked:training.op}
   }
   if(training.op.startsWith('evolve')){
    if(training.op==='evolveOpen')return !card.length&&!dialogs.length?clickSafe(slots[i].querySelector('.name')):fail('Review evolution dialog')
    if(!card.length&&training.op==='evolveClose')return {closed:true}
    if(card.length!==1||card[0].querySelector('.dc-head')?.innerText.split('\n')[0].trim()!==m.name)return fail('Check evolution identity')
    if(training.op==='evolveClose')return clickSafe(card[0].querySelector('.dc-x'))
    const choices=[...card[0].querySelectorAll('button')].filter(b=>shown(b)&&/^进化(?:为|成)?/.test(clean(b)))
    const b=choices[0]
    if(choices.length!==1||b.disabled||/消耗|需要|购买|钻石|支付|₽|石头|道具|糖果|费用|金币|超级|[0-9]/.test(b.innerText+b.title)||b.querySelector('img[src*="items/"],[class*=cost]')||!((b.title+b.innerText).includes(training.next)||training.direct&&clean(b)==='进化'))return {skipped:true}
    return clickSafe(b)
   }
   if(training.op!=='buddyClose'&&(m.buddy||m.level>=100||!m.level||party.some(x=>x.level<100&&x.level>m.level)))return fail('Buddy candidate changed')
   if(training.op==='buddyOpen'){
    if(card.length||dialogs.length)return fail('Close current dialog first')
    return clickSafe(slots[i].querySelector('.name'))
   }
   if(card.length!==1||card[0].querySelector('.dc-head')?.innerText.split('\n')[0].trim()!==m.name||!card[0].innerText.includes('在队伍中'))return fail('Buddy details do not match')
   if(training.op==='buddyClose')return clickSafe(card[0].querySelector('.dc-x'))
   const b=card[0].querySelector('.dc-buddy')
   if(!b||b.getAttribute('aria-pressed')!=='false'||!b.title.startsWith('设为伙伴')||/消耗|费用|冷却|购买|钻石|支付|₽/.test(b.title)||Number(card[0].innerText.match(/等级\s*Lv\.(\d+)/)?.[1])!==m.level)return fail('Review buddy action manually')
   return clickSafe(b)
  }
  if(danger||dialogs.length||!screen)return {error:'Review training prompt'}
  const fail=error=>({error})
  if(screen==='map'){
   const league=map.querySelector('button.mp-row[data-ch="L"]')
   const loop=league?.querySelector('[data-loop="L"]')
   const state={region,selected:!!league?.classList.contains('sel'),loop:loop?.getAttribute('aria-checked'),action:chapterInfo.go,eligible:!!league?.matches('.done,.current')}
   if(training.op==='route')return state
   if(region!=='关都'||!state.eligible)return fail('Kanto League not verified')
   let b
   if(training.op==='select'&&!state.selected)b=league
   if(training.op==='loop'&&state.loop==='false')b=loop
   if(training.op==='rematch'&&state.selected&&state.loop==='true'&&['继续挑战联盟','再次挑战联盟'].includes(state.action)&&go[0]?.dataset.go==='L')b=go[0]
   if(!shown(b)||b.matches(':disabled,[aria-disabled=true]'))return fail('League action unavailable')
   b.scrollIntoView({block:'nearest',behavior:'instant'})
   const r=b.getBoundingClientRect()
   if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return fail('League control covered')
   b.click();return {clicked:training.op}
  }
  const search=document.querySelector('#pc-search')
  if(screen!=='team')return fail('Open Team/PC')
  if(training.op==='clearSearch'){
   if(search&&search.value===training.query){search.value='';search.dispatchEvent(new Event('input',{bubbles:true}))}
   return {cleared:!search?.value}
  }
  if(search?.value&&!(['swap','compose'].includes(training.op)&&training.query===search.value))return fail('Clear the PC search first')
  const priority=training.priority||'能力'
  if(!trainingSorts.includes(priority))return fail('Invalid PC priority')
  const sort=document.querySelector('#pc-sf .sf-s')
  const sortLabel=sort?.innerText.replace(/\s/g,'')
  if(training.op==='sort'){
   if(!shown(sort))return fail('PC sort unavailable')
   if(sortLabel===priority+'↓'){
    if(sort.getAttribute('aria-expanded')==='true')sort.click()
    return {sorted:true}
   }
   if(sort.getAttribute('aria-expanded')!=='true')sort.click()
   const option=[...document.querySelectorAll('#pc-sf button')].find(b=>shown(b)&&clean(b)===(sortLabel?.startsWith(priority)?'↓ 降序':priority))
   if(!option)return fail('Choose '+priority+' ↓ in PC')
   option.click()
   return {sorting:true}
  }
  if(sortLabel!==priority+'↓')return fail('Choose '+priority+' ↓ in PC')
  if(document.querySelector('#pc-shiny.on,#pc-fav.on,#pc-sf .sf-f.on'))return fail('Clear active PC filters')
  const slots=[...document.querySelectorAll('#team-slots .slot.filled')].filter(shown)
  const cards=[...document.querySelectorAll('#pc-grid .pc-cell[data-uid]')].filter(shown)
  const party=slots.map(readMon),pc=cards.map(readMon)
  if(party.length!==6||party.some(m=>!m.uid||!m.name||!m.level))return fail('Cannot verify six party slots')
  if(training.op==='roster')return {party,pc,sortLabel}
  if(!['swap','compose','reorder'].includes(training.op))return fail('Unknown team operation')
  const idx=training.slot,src=(training.op==='reorder'?slots:cards).find(b=>b.dataset.uid===training.uid),dst=slots[idx]
  if(!src||!dst||training.op==='swap'&&party[idx].level!==100||party.some((m,i)=>m.uid!==training.order?.[i]))return fail('Lineup changed')
  const m=readMon(src)
  if(training.op!=='reorder'&&(m.busy||!m.level||training.op==='swap'&&m.level>=100||m.name!==training.name||party.some((x,i)=>i!==idx&&x.name===m.name)))return fail('Trainee unavailable')
  // The party bar can shrink or stick over the PC grid during a scroll.
  function point(el){
   const r=el.getBoundingClientRect()
   let l=Math.max(0,r.left),t=Math.max(0,r.top),right=Math.min(innerWidth,r.right),bottom=Math.min(innerHeight,r.bottom)
   for(let p=el.parentElement;p&&p!==document.body;p=p.parentElement){
    const style=getComputedStyle(p),box=p.getBoundingClientRect()
    if(style.overflowX!=='visible'){l=Math.max(l,box.left);right=Math.min(right,box.right)}
    if(style.overflowY!=='visible'){t=Math.max(t,box.top);bottom=Math.min(bottom,box.bottom)}
   }
   if(right-l<6||bottom-t<6)return null
   for(const fy of [.5,.25,.75,.12,.88])for(const fx of [.5,.25,.75]){
    const x=l+(right-l)*fx,y=t+(bottom-t)*fy
    if(el.contains(document.elementFromPoint(x,y)))return [x,y]
   }
   return null
  }
  const topOfTeam=()=>{
   const root=document.scrollingElement
   if(root?.scrollTop)root.scrollTo({top:0,behavior:'instant'})
   const team=dst.closest('#team-slots')
   if(team&&!point(dst))team.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
  }
  // The live PC uses document scrolling. Filter before moving the party off screen.
  if(!training.layoutPass&&(training.query||training.op==='reorder'||!point(dst)||!point(src))){
   topOfTeam()
   if(training.op!=='reorder'&&search&&!training.query&&!point(src)){
    const query=m.name.split(/[（(]/)[0].trim()
    if(query){
     search.value=query;search.dispatchEvent(new Event('input',{bubbles:true}))
     return {query}
    }
   }
   return {layoutPending:true}
  }
  let start=point(src),end=point(dst)
  if(!start||!end){
   const reveal=(el,block)=>el.scrollIntoView({block,inline:'nearest',behavior:'instant'})
   if(!start)reveal(src,'nearest')
   if(!point(dst))reveal(dst,'center')
   if(!point(src)){
    reveal(src,'center')
    if(!point(dst))reveal(dst,'center')
   }
   // Re-read the trainer, team order and card IDs after layout settles.
   if(!training.layoutPass)return {layoutPending:true}
   start=point(src);end=point(dst)
  }
  if(!start||!end){
   if(training.op==='reorder'||!search||training.query)
    {
     const el=!start?src:dst,r=el.getBoundingClientRect()
     const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
     const detail=' · y='+Math.round(r.y)+' h='+Math.round(r.height)+' view='+innerHeight+' scroll='+Math.round(scrollY)+' hit='+(hit?.classList?.[0]||hit?.tagName||'offscreen')
     return fail((!start?(training.op==='reorder'?'Source slot':'PC card')+' · '+m.name:'Party slot '+(idx+1))+' covered or outside view · drag skipped'+detail)
    }
   const query=m.name.split(/[（(]/)[0].trim()
   search.value=query;search.dispatchEvent(new Event('input',{bubbles:true}))
   return {query}
  }
  const [x,y]=start,[u,v]=end
  const emit=(target,type,a,b)=>target.dispatchEvent(new PointerEvent(type,{pointerId:1,pointerType:'mouse',isPrimary:true,clientX:a,clientY:b,bubbles:true,cancelable:true,buttons:type==='pointerup'?0:1,button:type==='pointermove'?-1:0}))
  emit(src,'pointerdown',x,y)
  for(let j=1;j<=8;j++)emit(src,'pointermove',x+(u-x)*j/8,y+(v-y)*j/8)
  emit(dst,'pointerup',u,v)
  return {attempted:true}
 }
 if(story){
  if(danger||dialogs.length||screen!=='map')return {error:'Review the map or dialog'}
  let matches=[]
  if(story.op==='restoreBattle'){
   if(region!==story.region)return {error:'Return region changed'}
   const row=rows.find(b=>b.dataset.ch===story.key)
   if(!row||row.disabled||row.matches('.locked,.lz-lock'))return {error:'Original battle unavailable'}
   if(story.action==='select')matches=[row]
   else if(story.action==='resume'&&row.matches('.sel')&&go.length===1&&go[0].dataset.go===story.key&&
    [...startLabels,'重玩本章','再次挑战联盟','重玩章节'].includes(chapterInfo.go)&&!go[0].querySelector('[class*=cost]'))matches=go
  }
  else if(story.op==='hunt'){
   if(region!==story.region)return {error:'Region changed'}
   const found=rows.filter(row=>{
    if(row.disabled||row.matches('.locked,.lz-lock'))return false
    if(story.kind==='zone')return row.dataset.ch==='Z'+story.id
    return [...row.querySelectorAll('[data-roam-until]')].some(el=>el.title?.startsWith(story.name+'在这里徘徊')&&Number(el.dataset.roamUntil)>0)
   })
   if(found.length!==1)return {missing:true}
   const row=found[0],key=row.dataset.ch
   const marker=[...row.querySelectorAll('[data-roam-until]')].find(el=>el.title?.startsWith(story.name+'在这里徘徊'))
   const seconds=marker?Math.ceil((Number(marker.dataset.roamUntil)-Date.now())/1000):null
   const roaming=story.kind==='roam'
   const restart=roaming?[...map.querySelectorAll('button.mp-restart[data-restart]')].filter(b=>shown(b)&&b.dataset.restart===key&&clean(b)==='重新开始'):[]
   const replay=go.filter(b=>b.dataset.go===key&&clean(b)==='重玩本章')
   const here=roaming&&(restart.length>0||row.classList.contains('current')&&!replay.length)
   const result={key,seconds,chapter:Number(row.querySelector('.n')?.innerText)||null,selected:row.classList.contains('sel'),action:here?'重新开始':chapterInfo.go}
   if(!story.action)return result
   if(story.key!==key||seconds!==null&&seconds<=0)return {moved:true}
   if(story.action==='select')matches=[row]
   else if(roaming&&story.action==='launch'){
    if(!result.selected)return {moved:true}
    const candidates=here?restart:replay
    matches=candidates.filter(b=>!b.querySelector('[class*=cost]')&&!/支付|购买|消耗|花费/.test(b.title))
    if(matches.length!==1)return {error:'Waiting for '+(here?'重新开始':'重玩本章')+' · '+key}
   }
   else if(story.kind==='zone'&&result.selected&&go.length===1&&go[0].dataset.zone===String(story.id)&&
    [...map.querySelectorAll('.lz-mons .lz-mon:not(.free):not(.empty)')].some(slot=>{
     const zone=slot.closest('[data-zone]')?.dataset.zone
     return shown(slot)&&(!zone||zone===String(story.id))&&
      (slot.dataset.uid||slot.dataset.teamUid||slot.querySelector('img[data-id],img[src*="pokemon/"]')||/Lv\.?\s*\d+/i.test(slot.innerText))
    }))return {error:'Saved zone lineup visible for '+story.name+' · review this zone before using the Adventure team'}
   else if(result.selected&&go.length===1&&(story.kind==='zone'?go[0].dataset.zone===String(story.id):go[0].dataset.go===key)&&/^(重玩本章|重玩章节|开始冒险|开始本章|挑战|开始挑战|再次挑战|挑战传说宝可梦|继续本章|继续冒险|出发)$/.test(result.action)&&!go[0].querySelector('[class*=cost]'))matches=go
  }
  else if(story.op==='region')matches=regions.filter(b=>clean(b).split(' ')[0]===story.region)
  else{
   if(region!==story.region)return {error:'Region changed'}
   const target=chapters.find(c=>!c.done)
   if(!target||target.locked||target.key!==story.key)return {error:'Chapter changed or cleared'}
   if(story.op==='select')matches=rows.filter(b=>b.dataset.ch===target.key)
   if(story.op==='launch'&&target.selected&&go.length===1&&clean(go[0])===story.action&&startLabels.includes(story.action))matches=go
  }
  const b=matches[0]
  if(matches.length!==1||b.matches(':disabled,[aria-disabled=true]'))return {error:'No unique first-play action'}
  b.scrollIntoView({block:'nearest',behavior:'instant'})
  const r=b.getBoundingClientRect()
  if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return {error:'Chapter control covered'}
  if(story.op==='hunt'&&story.action==='launch'){
   // Preserve short-lived game messages between desktop polls in Chrome's isolated world.
   window.pokeLocalBattle?.stop()
   const lines=[]
   const record=text=>{
    const line=text?.trim().slice(-240)
    if(line&&lines.at(-1)!==line){lines.push(line);if(lines.length>80)lines.shift()}
   }
   const watcher=new MutationObserver(records=>{
    for(const m of records){
     const node=m.target.nodeType===1?m.target:m.target.parentElement
     const log=node?.closest('#battle-log')
     if(log){
      if(m.type==="characterData")record(m.oldValue)
      for(const added of m.addedNodes)record(added.textContent)
      record(log.textContent)
     }else for(const added of m.addedNodes){
      if(added.id==='battle-log')record(added.textContent)
     }
    }
   })
   const stop=()=>{watcher.disconnect();clearTimeout(timeout);delete window.pokeLocalBattle}
   const timeout=setTimeout(stop,1800000)
   window.pokeLocalBattle={lines,stop}
   watcher.observe(document.body,{subtree:true,childList:true,characterData:true,characterDataOldValue:true})
  }
  b.click()
  return {clicked:story.op,action:clean(b)}
 }
 if(panel){
  if(blocked||!screen||[...document.querySelectorAll('dialog,[role=dialog],[aria-modal=true]')].some(shown))return {error:'Panel scan interrupted'}
  if(panel.from!==screen)return {error:'Panel changed during scan'}
  if(panel.to){
   if(!screens.includes(panel.to)||panel.to===screen)return {error:'Unsupported navigation'}
   const b=panel.to==='adventure'?document.querySelector('#side-chapter'):document.querySelector('#tabs button[data-screen="'+panel.to+'"]')
   if(!shown(b)||b.matches(':disabled,[aria-disabled=true]'))return {error:'Navigation unavailable: '+panel.to}
   const r=b.getBoundingClientRect()
   if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return {error:'Navigation covered'}
   b.click()
   return {requested:panel.to}
  }
  const root=document.getElementById('screen-'+screen)
  const result={screen,at:new Date().toISOString(),chapter:document.querySelector('#side-chapter')?.innerText}
  if(screen==='adventure'){
   result.items=[...root.querySelectorAll('.bag-cell')].filter(shown).map(b=>({name:b.ariaLabel||b.title,stock:b.innerText.match(/×[0-9,]+/)?.[0],timer:b.innerText.match(/(?:[0-9]+:)?[0-9]+:[0-9]{2}/)?.[0]}))
   if(!result.items.length)result.error='Consumables collapsed or unavailable'
  }else{
   result.text=root.innerText.slice(0,40000)
   result.controls=[...root.querySelectorAll('button')].filter(shown).map(b=>({name:b.innerText.trim()||b.ariaLabel,enabled:!b.matches(':disabled,[aria-disabled=true]')})).slice(0,300)
   if(screen==='team'){
    result.party=root.querySelector('#team-slots')?.innerText
    result.pc=[...root.querySelectorAll('#pc-grid [title]')].filter(shown).map(b=>b.title).filter(t=>t.includes('Lv.'))
   }
   if(!result.text.trim())result.error='Empty panel'
  }
  return result
 }
 if(label){
  if(!available.includes(label))return {error:'Button unavailable'}
  const b=visible[buttons.indexOf(label)],r=b.getBoundingClientRect()
  if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return {error:'Button covered or outside view'}
  b.click()
  return {clicked:label}
 }
 return {source:'Chrome extension DOM',trainingSorts,rail,chapterInfo,screen,visibility:document.visibilityState,verified:true,blocked,chapter:document.querySelector('#side-chapter')?.innerText,elements:elements.slice(0,400),buttons:buttons.slice(0,150),available,text:text.slice(0,5000)}
}
function identifyTrainer(){
 if(location.origin!=='https://pokecatch-online.app')return null
 const buttons=[...document.querySelectorAll('#trainer-btn')].filter(b=>b.checkVisibility({opacityProperty:true,visibilityProperty:true})&&b.getClientRects().length)
 if(buttons.length!==1)return null
 return buttons[0].innerText.replace(/\s/g,'').match(/^[^#]{1,40}#\d{1,12}(?!\d)/)?.[0]||null
}
async function handle(tab,req){
 if(!['identify','inspect','click','panel','story','training','service','overview'].includes(req.op))throw Error('Unsupported operation')
 const current=await chrome.tabs.get(tab.id)
 if(!current.url?.startsWith(site)||current.windowId!==tab.windowId)throw Error('Select the original game tab')
 if(req.op==='identify'){
  const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:identifyTrainer})
  if(!result)throw Error('Open the signed-in game and wait for the trainer name')
  return result
 }
 const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:req.op==='overview'?teamSnapshot:req.op==='service'?servicePage:inspectPage,args:req.op==='overview'?[req.trainer]:req.op==='service'?[req.trainer,req.label]:[req.op==='click'?req.label:null,req.op==='panel'?req.label:null,req.op==='story'?req.label:null,req.trainer,req.op==='training'?req.label:null]})
 if(req.op==='training'&&result?.layoutPending&&!req.label.layoutPass){
  await new Promise(resolve=>setTimeout(resolve,350))
  return handle(tab,{...req,label:{...req.label,layoutPass:true}})
 }
 if(!result||result.error)throw Error(result?.error||'Unable to read game')
 if(req.op==='inspect')result.bridgeVersion=chrome.runtime.getManifest().version
 return result
}
function connect(tab){
 if(socket){socket.close();return}
 if(!tab.url?.startsWith(site))return badge('GAME','Select the PokeCatch tab')
 const ws=socket=new WebSocket('ws://127.0.0.1:17558')
 ws.onopen=()=>{
  badge('ON','Connected. Click to disconnect.')
  heartbeat=setInterval(()=>{if(ws.readyState===1)ws.send('ping')},20000)
 }
 ws.onmessage=async e=>{
  const req=JSON.parse(e.data)
  try{const data=await handle(tab,req);ws.send(JSON.stringify({id:req.id,data}))}
  catch(err){if(ws.readyState===1)ws.send(JSON.stringify({id:req.id,error:err.message}))}
 }
 ws.onclose=()=>{clearInterval(heartbeat);socket=null;badge('OFF','Run connect in Browser.cmd and click here')}
}
chrome.action.onClicked.addListener(connect)

// Runs in Chrome's isolated world. Rebuild the allowlist for every click.
function servicePage(expected,cmd){
 const q=(sel,root=document)=>[...root.querySelectorAll(sel)]
 const visible=b=>b.checkVisibility({opacityProperty:true,visibilityProperty:true})&&b.getClientRects().length
 const shown=(sel,root)=>q(sel,root).filter(visible)
 const clean=s=>s.replace(/\s/g,'')
 const name=b=>clean(b.innerText||b.ariaLabel||b.title||'')
 const trainer=shown('#trainer-btn')[0]
 if(location.origin!=='https://pokecatch-online.app'||!trainer||!expected||!name(trainer).startsWith(expected)||name(trainer).match(/^.*?#\d+/)?.[0]!==expected)return {error:'Trainer not verified'}
 const roots=shown('[id^="screen-"]')
 if(roots.length!==1||/存档冲突|覆盖存档|删除存档|购买确认|确认购买|支付|放弃确认|save conflict/i.test(document.body.innerText))return {error:'Review game screen'}
 const root=roots[0],screen=root.id.slice(7)
 const picker=shown('.evt-x')[0]?.closest('.map-region')
 const detail=shown('.rh-pn-x',root)[0]?.closest('.map-region')
 const conflict=screen==='underground'&&shown('.modal').find(b=>/仍然派出/.test(b.innerText))
 // Prefer the foreground result card over the previous reveal behind it.
 const controls=shown('button,[role=button]')
 const onTop=b=>{
  const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
  return hit&&b.contains(hit)
 }
 const result=controls.find(b=>(/^太棒了[!！]?$/.test(name(b))||name(b)==='重新加载'&&/有新版本/.test(document.body.innerText))&&onTop(b))
 function reveal(){
  if(result||screen!=='adventure'||!document.body.innerText.includes('继续'))return
  const isContinue=b=>/^(?:点击|点按|轻触)?(?:任意位置|任意地方|屏幕任意位置)?继续[！!。…]*$/.test(name(b))
  const hints=[...new Set([...controls.filter(isContinue),...q('body *').filter(b=>!b.childElementCount&&/继续/.test(b.textContent)&&visible(b)&&isContinue(b)).map(b=>b.closest('button,[role=button]')||b)])]
  for(const hint of hints){
   if(!isContinue(hint)||hint.matches(':disabled,[aria-disabled=true],.disabled'))continue
   const r=hint.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
   if(!hit||(!hint.contains(hit)&&!hit.contains(hint)))continue
   for(let box=hint.parentElement;box&&box!==document.body&&box!==root;box=box.parentElement){
    if(!box.matches('.modal,dialog,[role=dialog],[aria-modal=true],.mon-card,.overlay')&&!['fixed','absolute'].includes(getComputedStyle(box).position))continue
    if(!box.contains(hit))continue
    const text=box.innerText
    if(/购买|支付|花费|消耗|放弃|是否|确认|选择|使用道具|钻石|金币|付费|覆盖存档|交换|释放/.test(text)||
       shown('button,[role=button],input,select,a[href],[class*=cost]',box).some(b=>b!==hint&&!b.contains(hint)&&!hint.contains(b)))break
    if(!/精灵球|送给|赠送|获得|收下|进化|孵化|Lv\.?\s*\d+|已捕获|捕获成功|捕捉成功|图鉴|徽章|道馆|馆主|战胜|击败|胜利|挑战成功|通关|等级\s*\d+/i.test(text)&&!/^点击.*继续/.test(name(hint)))continue
    if(cmd?.story&&/^点击.*继续/.test(name(hint))&&!hint.closest('button,[role=button]')&&onTop(box)){
     const rect=box.getBoundingClientRect()
     if(rect.width>=innerWidth*0.8&&rect.height>=innerHeight*0.8)return {box,hint:box}
    }
    return {box,hint}
   }
  }
 }
 function fossilReward(){
  if(!cmd?.story||screen!=='adventure'||result||!document.body.innerText.includes('化石'))return
  for(const box of shown('.modal,dialog,[role=dialog],[aria-modal=true],.overlay,.mon-card,[class*=fossil],[style*=fixed]')){
   const text=box.innerText
   if(!/化石/.test(text)||!/选择|挑选|选取|选一个|选一块|二选一|任选|选哪/.test(text))continue
   if(/购买|支付|花费|消耗|放弃|是否|确认|使用道具|钻石|金币|付费|交换|出售|释放|₽|💎/.test(text)||box.querySelector('input,select,[class*=cost]'))continue
   const choices=shown('button,[role=button],[data-fossil]',box).filter(el=>/化石/.test(name(el)+' '+(el.querySelector('img')?.alt||''))||el.hasAttribute('data-fossil'))
   if(choices.length<2)continue
   const hint=choices.find(el=>!el.matches(':disabled,[aria-disabled=true],.disabled')&&onTop(el))
   if(hint)return {box,hint}
  }
 }
 const gift=fossilReward()||reveal()
 const prompt=gift?.box||result&&(result.closest('.modal,dialog,[role=dialog],.mon-card,.map-region')||result.parentElement.parentElement)
 const modal=prompt||conflict||shown('dialog,[role=dialog],[aria-modal=true],.mon-card').at(-1)
 const area=prompt||conflict||picker||(modal?.contains(detail)?detail:modal)||detail||root
 const body=area.innerText.slice(0,3500)
 const actions=new Map(),badges=[]
 function add(key,b){
  if(!b||!visible(b)||b.matches(':disabled,[aria-disabled=true],.disabled')||/购买|消耗|花费|付费|钻石|放弃|₽|💎|花费|水晶|金币|付钱/.test([b.innerText,b.title,b.ariaLabel].join(''))||b.querySelector('[class*=cost],img[alt*=钻石]'))return
  if(!actions.has(key))actions.set(key,b)
 }
 const access={}
 function lockReason(b){
  const reason=[b.dataset.why,b.title,b.ariaLabel,b.innerText].filter(Boolean).join(' ')
  if(b.matches('.locked,[data-locked=true]')||b.querySelector('.lock,.locked')||/未解锁|尚未开放|解锁条件|后解锁|才能解锁|尚未解锁|需要通关|通过第.{1,8}章后|达到.{1,8}级后|🔒|not unlocked|requires chapter/i.test(reason))return reason.slice(0,180)||'Locked'
  return b.matches(':disabled,[aria-disabled=true],.disabled')&&!/明天再来|已捕获|已完成/.test(reason)?null:''
 }
 const tabs=q('#tabs button[data-screen]')
 for(const b of tabs)if(['pension','underground','tower','raid'].includes(b.dataset.screen))access[b.dataset.screen]=lockReason(b)
 for(const b of tabs)if(['pension','underground'].includes(b.dataset.screen)&&
  (b.querySelector('.new:not([hidden]),.badge:not([hidden]),.dot:not([hidden]),.notif:not([hidden])')||b.matches('.new,.notify')||/[●•!！]|\d/.test(b.innerText)))badges.push(b.dataset.screen)
 if(area===root){
  for(const id of ['pension','underground','team','raid','tower','map','adventure']){
   const b=tabs.find(b=>b.dataset.screen===id)
   if(!b)continue
   
   add('go-'+id,id==='adventure'?document.querySelector('#side-chapter'):b)
  }
  add('expand',shown('#tabs button[aria-expanded=false]').find(b=>name(b).startsWith('娱乐')))
 }
 const buttons=shown('button,[role=button]',area)
 function by(key,re){for(const b of buttons)if(re.test(name(b)))add(key,b)}
 const cards={}
 if(screen==='raid'){
  for(const [key,cls] of Object.entries({shiny:'walk',candy:'candy',boss:'bloc'})){
   const b=shown(key==='shiny'?'button[data-raid-page="chroma"],button.rh-hb.walk':'.rh-hb.'+cls,root)[0]
   const item=b||shown('.rh-hb',root).find(x=>x.innerText.includes({shiny:'异色团体战',candy:'糖果工厂',boss:'宝可方块首领'}[key]))
   if(item)access[key]=lockReason(item)
   if(b){cards[key]=b.innerText;if(area===root&&!access[key])add(key,b)}
  }
 }
 if(screen==='pension'){
  for(const b of shown('button.pen-egg[data-egg]',area))if(/快要孵化|点击让它孵化/.test(name(b))||!/后孵化/.test(name(b)))add('egg',b)
  by('egg',/^(点击让它孵化|点击孵化|领取蛋|领取宝可梦蛋|收取蛋|孵化|孵化蛋|开始孵化|放入孵化器|孵化全部)$/)
 }
 let expedition
 if(screen==='underground'){
  const remaining=Number(clean(root.innerText).match(/探险[:：]?(\d+)\//)?.[1]??0)
  const bays=shown('.ug-bay[data-bay]:not(.locked)',root).map(b=>{
   const id=b.dataset.bay,idle=b.matches('.idle')||!b.matches('.run')&&!!b.querySelector('button.ug-slot:enabled')&&!/召回|领回|领取/.test(b.innerText)
   const opponents=shown('[data-type]',b).map(x=>x.dataset.type)
   if(idle&&area===root&&remaining>0)add('bay'+id,shown('button.ug-slot',b)[0])
   return {id,idle,out:b.matches('.run'),floor:Number(b.querySelector('.ug-fl')?.textContent.match(/\d+/)?.[0]||0),name:b.querySelector('.ug-th-n')?.textContent.trim()||b.innerText.split('\n')[1]||'Team '+id,
    opponents:opponents.length?opponents:(b.innerText.split('对手')[1]||'').split('起点')[0].trim().split(/\s+/)}
  })
  expedition={remaining,bays,total:Number(clean(root.innerText).match(/探险[:：]?\d+\/(\d+)/)?.[1]||0)||undefined}
  if(conflict){
   expedition.warning=body
   by('cancelConflict',/^取消$/)
  }else if(area===root){
   by('claim',/^(领回|领取奖励|领取|全部领回)$/)
   add('exp',shown('[data-ug-tab="exp"]:not(.on)',root)[0])
  }else if(picker){
   const bay=String(Number(clean(body).match(/队伍(\d+)·地下通道/)?.[1])-1)
   const party=[...new Set(q('[data-team-uid],#team-slots .slot.filled[data-uid],#team-rail .tr-row[data-uid]').map(b=>b.dataset.teamUid||b.dataset.uid).filter(Boolean))]
   const mon=b=>({uid:b.dataset.uid||'',name:b.title.split(/\s*(?:·|Lv\.)/)[0].trim(),id:Number(b.querySelector('img[data-id]')?.dataset.id||0),
    level:Number((b.title+' '+b.innerText).match(/Lv\.\s*(\d+)/i)?.[1]||0),types:q('.slot-types [data-type]',b).map(x=>x.dataset.type)})
   const slots=shown('.slot[data-slot]',picker).sort((a,b)=>a.dataset.slot-b.dataset.slot)
   const pc=shown('.pc-cell[data-uid]').filter(b=>!b.matches('.away,.ug-out,.locked,.disabled,[aria-disabled=true],[data-out]')&&!party.includes(b.dataset.uid)&&!/(战斗中|队伍中|培育屋|探险中|派出)/.test(b.title))
   Object.assign(expedition,{picker:bay,party,slots:slots.map(mon),pc:pc.map(mon)})
   if(bays.some(b=>b.id===bay&&b.idle)&&remaining&&slots.length===3&&party.length&&slots.every(b=>b.dataset.uid&&!party.includes(b.dataset.uid))){
    const go=shown('.evt-go button.mp-go,button.mp-go',picker).find(b=>name(b)==='出发')||shown('.evt-go button.mp-go').find(b=>name(b)==='出发')
    add('launch',go)
   }
   if(cmd?.swap){
    const src=pc.find(b=>b.dataset.uid===cmd.swap.uid),dst=slots[cmd.swap.i]
    if(!src||!dst||!party.length||cmd.key!==('underground/picker///'+bay+'/'+slots.map(b=>b.dataset.uid).join(',')))return {error:'Expedition lineup changed'}
    src.scrollIntoView({block:'nearest',behavior:'instant'})
    const center=b=>{const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}
    const [x,y]=center(src),[u,v]=center(dst)
    if(!src.contains(document.elementFromPoint(x,y))||!dst.contains(document.elementFromPoint(u,v)))return {error:'Expedition slot covered'}
    const emit=(b,t,X,Y)=>b.dispatchEvent(new PointerEvent(t,{pointerId:1,pointerType:'mouse',isPrimary:true,clientX:X,clientY:Y,bubbles:true,cancelable:true,buttons:t==='pointerup'?0:1,button:t==='pointermove'?-1:0}))
    emit(src,'pointerdown',x,y)
    for(let j=1;j<=8;j++)emit(src,'pointermove',x+(u-x)*j/8,y+(v-y)*j/8)
    emit(dst,'pointerup',u,v)
    return {attempted:true}
   }
  }
 }
 if(['raid','tower','underground'].includes(screen)){
  by('optimize',/^一键优化$/)
  if(picker)add('closePicker',picker.querySelector('.evt-x'))

  if(screen==='tower'){by('watch',/^观看挑战$/);by('climb',/^开始挑战$/)}
  if(screen==='raid'&&area!==root&&!picker){
   if(detail&&area===detail)add('close',detail.querySelector('.rh-pn-x'))
   add('choose',shown('button[data-raid-edit]',area)[0])
   by('choose',/^(更换|选择队伍|选择你的宝可梦|选择宝可梦)$/)
   add('choose',shown('.cr-slot,[title="选择你的宝可梦"],[title="选择队伍"]',area)[0])
   by('draw',/^(抽取|抽取团体战|抽取今日团体战|抽取我的团体战)$/)
   by('reroll',/^(免费)?(重抽|重新抽取|重新抽签|重新抽|再抽|换一个|重新随机|重掷)(一次|1次|[（(]免费[）)])?$/)
   add('raidFight',shown('button[data-raid-go]',area)[0])
   by('raidFight',/^团体战$/);by('candyFight',/^开始挑战$/);by('bossFight',/^攻击$/)
  }
  by('resume',/^(继续挑战|继续战斗|观看战斗|观看挑战|继续攀登|下一层|继续前进)$/)
  by('reward',/^(领取奖励|领取全部奖励|收下奖励)$/)
 }
 if(gift)add("dismiss",gift.hint)
 else if(result&&!/确认购买|仍然派出|是否消耗|确认支付|仍要继续/.test(body))add(name(result)==='重新加载'?'reload':'dismiss',result)
 else if(!/是否|购买|消耗|支付|放弃|确认|选择|钻石|付费/.test(body)&&/挑战结束|战斗结束|孵化成功|攻击结束|获得奖励/.test(body))by('dismiss',/^(好的|收下|点击继续|继续|知道了)[！!]?$/)
 const shiny=screen==='team'?q('#pc-grid .pc-cell').filter(b=>b.querySelector('.shiny-mk,[aria-label="异色"],img[alt="异色"],img[src*="/shiny/"]')).map(b=>b.title.split(/\s*Lv\./i)[0].trim()).filter(Boolean):[]
 const layer=prompt||conflict?'dialog':picker?'picker':area===detail?'detail':modal?'dialog':'root'
 const count=clean(body).match(/今天的(?:挑战|攻击)[:：]?\d\/2/)?.[0]||''
 // A manual click can replace one 继续 card with another between read and click.
 const promptKey=screen==='adventure'&&prompt?'/'+clean(body).slice(0,160):''
 const key=screen+'/'+layer+promptKey+'/'+(detail?.innerText.split('\n')[0]||'')+'/'+count+(expedition?.picker?'/'+expedition.picker+'/'+expedition.slots.map(m=>m.uid).join(','):'')
 const target=cards.shiny?.match(/今日团体战[^\n]*\n([^\n]+)/)?.[1]?.trim()
 // A card's timer changes every second. Bind clicks to the event and species.
 const actionName=(k,b)=>k.startsWith('berry:')?k+'|'+b.classList.contains('on')+'|'+Number(b.querySelector('.bag-qty')?.textContent.replace(/\D/g,'')):['shiny','boss','candy'].includes(k)?k+(k==='shiny'?(target||'draw'):''):name(b)
 const berries=[]
 for(const b of q('#screen-adventure button.bag-cell.berry[data-k]')){
  const id=b.dataset.k,active=b.matches('.on'),stock=Number(b.querySelector('.bag-qty')?.textContent.replace(/\D/g,'')||0)
  if(!/^[a-z-]+-berry$/.test(id))continue
  const timer=b.querySelector('.bag-timer')?.textContent.trim()||''
  const seconds=/^\d+:\d\d(?::\d\d)?$/.test(timer)?timer.split(':').reduce((n,x)=>60*n+Number(x),0):null
  berries.push({id,name:b.ariaLabel||id,active,stock,seconds,timer})
  if(screen==='adventure'&&area===root&&stock>0&&(!active||seconds!==null&&seconds<3600||cmd?.second===true&&seconds!==null))add('berry:'+id,b)
 }
 const signature=area.querySelector('button.pen-egg[data-egg]:enabled')?.dataset.egg||''
 if(cmd?.click){
  if(/是否消费|确认花费|是否购买|是否使用|放弃挑战吗|消耗钻石/.test(body))return {error:'Review cost prompt'}
  const b=actions.get(cmd.click)
  if(cmd.key!==key||!b||cmd.label!==actionName(cmd.click,b))return {error:'Control changed · '+cmd.click}
  b.scrollIntoView({block:'nearest'})
  const r=b.getBoundingClientRect()
  const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
  if(gift&&b===gift.hint&&hit?.contains(b)&&gift.box.contains(hit)){
   hit.click();return {clicked:cmd.click}
  }
  if(!b.contains(hit))return {error:'Covered control · '+cmd.click}
  if(cmd.click==='reload')setTimeout(()=>b.click(),80);else b.click();return {clicked:cmd.click}
 }
 // Only read the game's own portrait elements, never the page or tab pixels.
 const portraits={}
 {
  function portrait(img,title){
   const match=img?.getAttribute('src')?.match(/(?:^|\/)assets\/pokemon\/(?:art\/)?(?:shiny\/)?(\d+)\.(?:png|gif|webp)/)
   const item={id:Number(match?.[1]||0),name:(title||'').split(' · ')[0].trim()}
   if(match&&img.naturalWidth&&new URL(img.src).origin===location.origin){
    try{
     const c=document.createElement('canvas')
     c.width=c.height=56
     const scale=56/Math.max(img.naturalWidth,img.naturalHeight)
     const w=img.naturalWidth*scale,h=img.naturalHeight*scale
     c.getContext('2d').drawImage(img,(56-w)/2,(56-h)/2,w,h)
     item.png=c.toDataURL('image/png').split(',')[1]
    }catch{}
   }
   return item
  }
  if(screen==='pension'&&area===root){
   portraits.residents=shown('.pen-res[data-uid]',root).map(b=>({...portrait(b.querySelector('img[src*="pokemon/"]'),b.title.replace(/^领回/,'')||b.innerText.split('\n')[1]),level:b.innerText.match(/Lv\.(\d+)/)?.[1]}))
   portraits.eggs=shown('.pen-egg[data-egg]',root).map(b=>{
    const timer=b.querySelector('small')?.innerText.trim()||''
    const hints=q('.egg-mon',b).map(e=>portrait(e.querySelector('img'),e.title||e.querySelector('img')?.alt))
    return {id:b.dataset.egg,hints,timer,ready:!b.disabled}
   })
  }
  if(detail&&area===detail){
  const enemy=detail.querySelector('.faces img[src*="pokemon/art/"],.bb-boss img[src*="pokemon/art/"]')
  if(enemy)portraits.enemy=portrait(enemy,body.includes('异色团体战')?target:body.match(/([^\s]+)喜欢.{1,5}味/)?.[1])
  portraits.team=shown('.rc-grp .rc-mon,.cr-slot',detail).slice(0,6).map(b=>({...portrait(b.querySelector('img[src*="pokemon/"]'),b.title.split('Lv.')[0]),level:(b.title+b.innerText).match(/Lv\.\s*(\d+)/)?.[1]})).filter(x=>x.id||x.name)
 }
 }
 const news=q('#newsbar .news-line').map(b=>b.textContent.trim()).filter(Boolean).slice(-60)
 const battle=document.querySelector('#battle-log')?.innerText||''
 if(cmd?.stopHunt)window.pokeLocalBattle?.stop()
 const battleLines=cmd?.huntRead?window.pokeLocalBattle?.lines.splice(0)||[]:[]
 const enemy=document.querySelector('#enemy-slot img[data-id],#enemy-slot img[src*="pokemon/"]')
 const enemyId=Number(enemy?.dataset.id||enemy?.src.match(/\/(\d+)\.(?:gif|webp|png)/)?.[1]||0)
 const meter=selector=>{
  if(!cmd?.huntRead||screen!=='adventure'||!enemyId)return null
  const bar=document.querySelector('#enemy-slot .mini-hp '+selector+' > div')
  const width=bar?.style.width
  if(!width?.endsWith('%')||!visible(bar.parentElement))return null
  const value=parseFloat(width)
  return value>=0&&value<=100?Math.round(value*10)/10:null
 }
 return {battleLines,enemyId,bossHP:meter('.hp:not(.rage)'),bossRage:meter('.hp.rage'),battle,news,screen,layer,key,body,target,berries,expedition,portraits,signature,access,badges,cards,shiny,actions:Object.fromEntries([...actions].map(([k,b])=>[k,actionName(k,b)]))}
}

async function teamSnapshot(expected){
 const trainer=document.querySelector('#trainer-btn')
 if(location.origin!=='https://pokecatch-online.app'||!trainer?.checkVisibility()||!expected||trainer.innerText.replace(/\s/g,'').match(/^.*?#\d+/)?.[0]!==expected)return {error:'Trainer not verified'}
 const all=selector=>Array.from(document.querySelectorAll(selector))
 function png(img,size=48){
  if(!img?.naturalWidth||new URL(img.src).origin!==location.origin)return ''
  try{
   const c=document.createElement('canvas')
   c.width=c.height=size
   const scale=size/Math.max(img.naturalWidth,img.naturalHeight)
   const w=img.naturalWidth*scale,h=img.naturalHeight*scale
   c.getContext('2d').drawImage(img,(size-w)/2,(size-h)/2,w,h)
   return c.toDataURL().split(',')[1]
  }catch{return ''}
 }
 const regions=await Promise.all(all('#screen-map .rg[data-rg]').map(async b=>{
  const count=b.querySelector('.rg-caught')?.textContent.match(/([\d,]+)\s*\/\s*([\d,]+)/)
  const badges=Array.from(b.querySelectorAll('.rg-badges .pbadge'))
  const gyms=b.matches('.active')?all('#screen-map .mp-row.gym-bg[data-ch]').filter(row=>row.querySelector('.pbadge')):[]
  const owned=badges.map((el,i)=>{
   if(!b.matches('.open')||b.matches('.locked,[disabled]'))return false
   if(gyms.length===badges.length&&gyms[i])return gyms[i].matches('.done')
   if(el.matches('[data-owned=false],[data-owned="0"]')||Array.from(el.classList).some(k=>!['pbadge','owned','done','earned','on'].includes(k)))return false
   for(let node=el;node!==b;node=node.parentElement){
    const style=getComputedStyle(node)
    if(/grayscale\((?!0\))/.test(style.filter)||Number(style.opacity)<0.8)return false
   }
   return true
  })
  const region={name:b.querySelector('.rg-top b')?.textContent.trim(),owned,caught:count?Number(count[1].replaceAll(',','')):null,total:count?Number(count[2].replaceAll(',','')):null}
  if(badges.length){
   const c=document.createElement('canvas')
   c.width=16*badges.length;c.height=16
   const ctx=c.getContext('2d'),images=new Map()
   await Promise.all(badges.map(async(el,i)=>{
    const style=el.getAttribute('style')||''
    const file=(style+' '+getComputedStyle(el).backgroundImage).match(/assets\/badges\/[\w-]+\.png/)?.[0]
    if(!file)return
    if(!images.has(file)){
     const img=new Image()
     img.src=new URL(file,location.origin+'/').href
     images.set(file,Promise.race([img.decode().then(()=>img),new Promise(resolve=>setTimeout(resolve,1300))]).catch(()=>null))
    }
    const img=await images.get(file)
    if(!img?.naturalWidth)return
    const index=img.naturalWidth===16?0:Number(style.match(/var\(--z\)\s*\*\s*(\d+)/)?.[1]??i)
    ctx.drawImage(img,index*16,0,16,16,i*16,0,16,16)
   }))
   try{if(ctx.getImageData(0,0,c.width,16).data.some(x=>x))region.strip=c.toDataURL().split(',')[1]}catch{}
  }
  return region
 }))
 const slots=all('#team-slots .slot.filled[data-uid]')
 const active=document.querySelector('#screen-adventure')?.checkVisibility()
 const rail=all('#screen-adventure #team-rail .tr-row[data-uid]')
 const useRail=rail.length>0&&(active||!document.querySelector('#screen-team')?.checkVisibility())
 const party=(useRail?rail:slots).map(b=>{
  const img=b.querySelector('img[data-id]')
  const slot=slots.find(el=>el.dataset.uid===b.dataset.uid)
  const name=useRail?b.title.split(' —')[0].trim():b.querySelector('.name')?.textContent.trim()
  const lv=b.querySelector('.tr-lv')?.textContent||b.textContent
  return {uid:b.dataset.uid,id:Number(img?.dataset.id||0),name,level:Number(lv.match(/Lv\.\s*(\d+)/i)?.[1]||0),png:png(img,96),
   buddy:!!slot?.querySelector('img[alt="伙伴"]'),shiny:!!b.querySelector('.shiny-ico,.shiny-mk,img[alt="异色"],img[src*="/shiny/"]')}
 }).filter(m=>m.name&&m.level)
 const dex=trainer.innerText.match(/图鉴\s*([\d,]+)\s*\/\s*([\d,]+)/)
 const items=all('#screen-adventure .bag-cell').map(b=>({berry:b.matches('.berry')?b.dataset.k:null,name:b.ariaLabel||b.title,stock:b.querySelector('.bag-qty')?.textContent.trim()||b.textContent.match(/×[\d,]+/)?.[0],png:png(b.querySelector('img')),timer:b.querySelector('.bag-timer')?.textContent.trim()})).filter(x=>x.name&&x.stock)
 const ug=document.querySelector('#screen-underground')
 const count=ug?.textContent.replace(/\s/g,'').match(/探险[:：](\d+)\/(\d+)/)
 const bays=all('#screen-underground .ug-bay[data-bay]:not(.locked)').map(b=>{
  const id=b.dataset.bay
  const name=b.querySelector('.ug-th-n')?.textContent.trim()||b.textContent.match(/骸骨|冰封|繁茂/)?.[0]||'Team '+(Number(id)+1)
  const floor=Number(b.querySelector('.ug-fl')?.textContent.match(/\d+/)?.[0]||0)
  return {id,name,out:b.matches('.run'),floor}
 })
 const underground=count&&bays.length?{remaining:Number(count[1]),total:Number(count[2]),bays}:null
 const labels={money:'宝可梦币',coin:'代币',bp:'对战点数',shard:'碎片'}
 const balances=new Map()
 for(const el of all('#topbar .side-money,.side-wallet .side-money')){
  const cash=el.querySelector('#money')
  const title=labels[cash?'money':el.dataset.cur]||el.title
  const value=(cash||el.querySelector('b')||el).textContent
  const amount=value.match(/\d(?:[\d,.\u202f\u00a0]*\d)?(?:万|亿|[KMB])?/i)?.[0]
  if(!amount||!Object.values(labels).includes(title)||balances.has(title)&&!el.checkVisibility())continue
  balances.set(title,{title,amount,png:png(el.querySelector('img'),36)})
 }
 const wallet=[...balances.values()]
 return {trainer:expected,dex:dex?dex[1]+' / '+dex[2]:null,regions,party,items,underground,wallet,source:active&&useRail?'Adventure':'Game'}
}
