import {readFileSync} from 'node:fs'
// Static PokeAPI pokemon_types.csv and type_efficacy.csv, local only.
const {types,chart}=JSON.parse(readFileSync(new URL('./matchups.json',import.meta.url)))
const species=JSON.parse(readFileSync(new URL('../assets/species.json',import.meta.url)))
const aliases=Object.fromEntries('一般 normal 格斗 fighting 飞行 flying 毒 poison 地面 ground 岩石 rock 虫 bug 幽灵 ghost 钢 steel 火 fire 水 water 草 grass 电 electric 超能力 psychic 冰 ice 龙 dragon 恶 dark 妖精 fairy'.match(/\S+ \S+/g).map(s=>s.split(' ')))
export function lineup(p,excluded=new Set()){
 const enemies=p.opponents.map(x=>aliases[x]||x).filter(x=>chart[x])
 const current=new Set(p.slots.map(m=>m.uid))
 const pool=[...p.slots,...p.pc].filter(m=>m.uid&&m.level&&!excluded.has(m.uid)&&!p.party.includes(m.uid))
 const selected=[],covered=new Set()
 // Compare same-type damage and incoming damage. Preserve optimized picks on ties.
 for(let i=0;i<3;i++){
  let best,top=-Infinity
  for(const m of pool){
   if(selected.some(x=>x.uid===m.uid))continue
   const own=m.types?.length?m.types:types[m.id]||types[species[m.name]]||[]
   const hits=enemies.map(t=>Math.max(0,...own.map(o=>chart[o]?.[t]??1)))
   const risks=enemies.map(t=>own.reduce((v,o)=>v*(chart[t][o]??1),1))
   const score=m.level*4+(current.has(m.uid)?1:0)+hits.reduce((v,h,j)=>v+(h>=2?(covered.has(j)?4:12):h<1?-3:0)+(risks[j]<1?3:risks[j]>1?-5:0),0)
   if(score>top){top=score;best={...m,hits}}
  }
  if(!best)return null
  selected.push(best);best.hits.forEach((h,j)=>{if(h>=2)covered.add(j)})
 }
 const result=p.slots.map(m=>selected.find(x=>x.uid===m.uid))
 const extras=selected.filter(x=>!current.has(x.uid))
 return result.map(m=>m||extras.shift())
}

export async function dispatch(s,{read,click,request,alive,log,sleep}){
 const visited=new Set(),excluded=new Set()
 while(alive()&&s.layer==='root'&&s.expedition?.remaining>0){
  const bay=s.expedition.bays.find(b=>b.idle&&!visited.has(b.id)&&'bay'+b.id in s.actions)
  if(!bay)break
  visited.add(bay.id)
  let sent=false
  for(let attempt=0;attempt<4&&alive()&&s.layer==='root'&&('bay'+bay.id in s.actions);attempt++){
   s=await click(s,'bay'+bay.id)
   if(s.expedition?.picker!==bay.id||!alive())break
   if(attempt===0){if(!('optimize' in s.actions))break;s=await click(s,'optimize')}
   const p=s.expedition
   if(!alive()||p?.picker!==bay.id||p.slots.length!==3||!p.party.length)break
   const chosen=lineup({...p,opponents:bay.opponents},excluded)
   if(!chosen)break
   for(let i=0;i<3&&alive();i++){
    const slot=s.expedition.slots[i]
    if(slot.uid===chosen[i].uid)continue
    await request('service',{key:s.key,swap:{i,uid:chosen[i].uid}})
    await sleep(300);s=await read()
    if(s.expedition?.picker!==bay.id||s.expedition.slots[i]?.uid!==chosen[i].uid)break
   }
   if(!alive()||s.expedition?.picker!==bay.id||!('launch' in s.actions)||!chosen.every((m,i)=>m.uid===s.expedition.slots[i].uid))break
   s=await click(s,'launch')
   for(let j=0;j<8&&alive()&&!s.expedition?.warning&&!s.expedition?.bays.some(b=>b.id===bay.id&&b.out);j++){await sleep(250);s=await read()}
   if(s.expedition?.warning&&'cancelConflict' in s.actions){
    const warning=s.expedition.warning
    s=await click(s,'cancelConflict')
    const conflicts=chosen.filter(m=>m.name&&warning.includes(m.name))
    if(!conflicts.length)break
    conflicts.forEach(m=>excluded.add(m.uid))
    log(bay.name+' · protected '+conflicts.map(m=>m.name).join(', '))
    continue
   }
   sent=s.expedition?.bays.some(b=>b.id===bay.id&&b.out)
   if(sent)log(bay.name+' · dispatched '+chosen.map(m=>m.name+' Lv.'+m.level).join(' / '))
   break
  }
  if(s.layer==='picker'&&'closePicker' in s.actions)s=await click(s,'closePicker')
  if(!sent)log(bay.name+' · no verified departure')
 }
 return s
}
