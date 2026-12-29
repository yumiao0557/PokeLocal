import {desktop} from './desktop.mjs'
import {listen,request} from './extension.mjs'
import {predictText} from './qwen.mjs'
import {gather} from './sections.mjs'
import {analyze} from './analysis.mjs'

process.chdir(import.meta.dirname)
const state=()=>request('inspect')
async function suggest(){
 const s=await state()
 if(!s.verified||s.blocked)throw Error('Review the game prompt')
 const options=s.available.filter(x=>['领回','太棒了！','返回战斗','点击继续'].includes(x))
 return {prediction:await predictText({screen:analyze(s).screen,chapter:s.chapter,options})}
}
await desktop({connect:()=>listen(17558,true),state,suggest,collect:(alive,observe)=>gather(request,alive,false,observe),
 demo:false,press:label=>request('click',label)})
