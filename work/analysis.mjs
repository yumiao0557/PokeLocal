export function analyze(s){
 const text=s.text||''
 const controls=s.elements||s.buttons.map(name=>({role:'button',name,enabled:true}))
 const names=controls.filter(c=>c.enabled&&c.role==='button').map(c=>c.name.trim())
 const chapter=s.chapter||names.find(b=>/第\s*\d+\s*章/.test(b))||'Chapter unavailable'
 const prompts=names.filter(b=>/^(领回|太棒了！?|点击继续|返回战斗|再次挑战联盟|继续挑战联盟|地下通道\s*\d+)$/.test(b))
 const alerts=[...new Set(text.match(/存档冲突|覆盖存档|删除存档|确认购买|购买确认|确认支付|是否放弃|save conflict/gi)||[])]
 const screen=alerts.length||s.blocked?'Review required':names.includes('领回')||names.includes('召回')||/探险[：:]\s*\d+/.test(text)?'Underground':names.includes('×3')&&names.includes('×1')?'Battle':names.some(b=>/已捕获\s*\d+/.test(b))?'Progress':names.includes('筛选')&&names.some(b=>b.includes('能力'))?'Team / PC':'Unclassified'
 const counters=text.match(/探险[：:]\s*\d+\s*\/\s*\d+|第\s*\d+\s*层|第\s*\d+\s*步\s*\/\s*共?\s*\d+\s*步/g)||[]
 const disabled=controls.filter(c=>!c.enabled).map(c=>c.name)
 const dialogs=controls.filter(c=>c.role==='dialog').map(c=>c.name||'dialog')
 const summary=[screen,chapter,...new Set(counters.slice(0,5)),...alerts,...dialogs,...prompts,controls.length+' controls, '+disabled.length+' disabled'].join(' | ').replace(/\s+/g,' ')
 return {source:s.source,screen,chapter,prompts,alerts,dialogs,disabled,counters,summary}
}
