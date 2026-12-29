// Optional, local-only confirmation. A model response never clicks the game directly.
export async function predictText(context){
 const region=context.task==='region'
 const choices=region?['advance','review']:[...context.options,'review']
 const prompt=region?'Only advance if the league is cleared and the next region is unlocked.':
  'Choose a single safe free progress or reward action. Never approve purchases or account changes.'
 try{
  const res=await fetch('http://127.0.0.1:11434/api/generate',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({model:'qwen3:4b',think:false,stream:false,format:'json',
    prompt:prompt+' If uncertain choose review. Return JSON with action and reason. '+JSON.stringify({context,choices})})
  })
  if(!res.ok)throw Error('Unavailable')
  const result=JSON.parse((await res.json()).response)
  if(choices.includes(result.action))return {action:result.action,reason:String(result.reason||'').slice(0,180)}
 }catch{}
 return {action:'review',reason:'Local Qwen unavailable or invalid response. See README for optional Ollama setup.'}
}
