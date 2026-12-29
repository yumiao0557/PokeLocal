import {setTimeout as sleep} from 'node:timers/promises'
import {writeFile,rename} from 'node:fs/promises'
const names={map:'进度',team:'队伍/电脑',tower:'对战塔',underground:'地下通道',raid:'活动',adventure:'消耗品'}
export async function gather(request,alive=()=>true,save=true,observe){
 const start=await request('inspect')
 if(!start.verified)throw Error('Verify your trainer before scanning')
 if(start.blocked)throw Error('Resolve the game prompt before scanning')
 if(!names[start.screen]&&start.screen!=='pension')throw Error('Open Adventure, Daycare, Team, Map, Tower, Underground or Events before scanning')
 const report={started:new Date().toISOString(),sections:{}}
 const sections=report.sections
 let from=start.screen
 async function go(to){
  if(from===to)return
  await request('panel',{from,to})
  for(let i=0;i<8;i++){
   await sleep(250)
   const s=await request('inspect')
   if(s.screen===to&&s.verified&&!s.blocked){from=to;return}
   if(s.blocked||!s.verified||s.screen&&s.screen!==from)break
  }
  throw Error('Unable to verify '+(names[to]||to))
 }
 try{
  for(const id of [start.screen,...Object.keys(names).filter(x=>x!==start.screen)].filter(id=>names[id])){
   if(!alive())break
   try{
    await go(id)
    sections[names[id]]=await request('panel',{from})
    if(observe)await observe(id,sections[names[id]])
   }catch(e){
    sections[names[id]]={error:e.message}
    if(!e.message.startsWith('Navigation unavailable'))break
   }
  }
 }finally{
  if(from!==start.screen)await go(start.screen)
 }
 for(const name of Object.values(names))sections[name]??={error:'Skipped'}
 report.finished=new Date().toISOString()
 report.summary=Object.entries(sections).map(([k,v])=>k+' '+(v.error||v.at.slice(11,19))).join(' | ')
 if(save){
  await writeFile('../sections.tmp',JSON.stringify(report,null,2))
  await rename('../sections.tmp','../sections.json')
 }
 return report
}
export function overview(report){
 if(!report)return 'No report yet'
 return Object.entries(report.sections).map(([name,v])=>{
  if(v.error)return name+' — '+v.error
  const text=(v.text||'').replace(/\s+/g,' ')
  let details=text.slice(0,200)
  if(v.screen==='map')details=[v.chapter,...(text.match(/(?:关都|城都|丰缘|神奥|合众|卡洛斯)\s*已捕获\s*\d+\/\d+/g)||[details])].join(' ')
  if(v.screen==='team')details=(v.party||details)+' | PC entries '+v.pc.length
  if(v.screen==='raid')details=text.slice(-380)
  if(v.screen==='underground')details=text.slice(0,60)+' | '+v.controls.filter(b=>/领回|召回|出发/.test(b.name||'')).map(b=>b.name+(b.enabled?'':' (disabled)')).join(' ')
  if(v.items)details=v.items.map(i=>[i.name,i.stock,i.timer].filter(Boolean).join(' ')).join(' | ')
  return name+' '+v.at.slice(11,19)+' UTC  '+details.replace(/\s+/g,' ')
 }).join('\n')
}
