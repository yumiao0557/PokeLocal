import {agent} from './auto.mjs'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
const times=[]
const loop=agent({
 read:async()=>({verified:true,screen:'adventure',buttons:[],available:[],text:'Battle',chapter:'Route'}),
 upkeep:async()=>times.push(Date.now()),
 report:()=>{}
})
loop.setIntervalSeconds(10)
loop.start()
await wait(200)
assert.equal(loop.status().interval,10)
assert.equal(times.length,1)
loop.setIntervalSeconds(1)
await wait(1150)
assert.equal(times.length,2)
assert(times[1]-times[0]>=950)
loop.stop()
await wait(1000)
assert.equal(times.length,2)
console.log('Start interval and Stop PASS')
