import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.goto(pathToFileURL(join(process.argv[2],'index.html')).href)
  await page.waitForFunction(()=>window.preview,null,{timeout:5000})
  await page.click('#pause')
  await page.selectOption('#action','idle')
  const snapshot=()=>page.evaluate(async()=>{
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    const c=document.querySelector('canvas').getContext('2d')
    return [[0,200,360,360],[360,260,360,100],[360,400,360,52],[360,530,360,18],[720,200,360,360]].map(rect=>{
      const bytes=c.getImageData(...rect).data
      return bytes.reduce((n,b)=>Math.imul(n^b,16777619),2166136261)
    })
  })
  const base=await snapshot()
  await page.selectOption('#topwear','ember')
  const coat=await snapshot()
  await page.selectOption('#legs','base')
  const legs=await snapshot()
  assert.deepEqual(errors,[])
  const changes=(a,b)=>a.map((x,i)=>x!==b[i])
  assert.deepEqual(changes(base,coat),[false,false,true,false,false])
  assert.deepEqual(changes(coat,legs),[false,false,false,true,false])
  const combinations=await page.evaluate(()=>{
    const {rig,render}=preview
    const control=id=>document.getElementById(id)
    const ctx=control('stage').getContext('2d')
    let cases=0
    for(const [id,clip] of Object.entries(rig.clips)){
      control('action').value=id
      const seen=new Set()
      for(const top of control('topwear').options)for(const legs of control('legs').options){
        control('topwear').value=top.value
        control('legs').value=legs.value
        render(clip.duration/2)
        const pixels=ctx.getImageData(360,130,360,440).data
        seen.add(pixels.reduce((n,b)=>Math.imul(n^b,16777619),2166136261))
        cases++
      }
      if(seen.size!==9)throw Error(id+' has only '+seen.size+' distinct looks')
    }
    return cases
  })
  assert.equal(combinations,99)
  const count=await page.evaluate(()=>{
    const {rig,render,total}=preview
    document.querySelector('#action').value=''
    for(let i=0;i<total;i+=40)render(i,true)
    return Object.keys(rig.clips).length
  })
  assert.equal(count,11)
  assert.deepEqual(errors,[])
  console.log('99 looks across 11 actions / independent clothing slots / offline playback passed')
}finally{await browser.close()}
