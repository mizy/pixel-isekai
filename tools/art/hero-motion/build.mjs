import {garment} from './garments.mjs'
// Run from the game root. All generated files belong to a new candidate folder.
import fs from 'node:fs'
import {resolve,join} from 'node:path'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {createServer} from 'vite'
import {command} from '../../mz-animate/sdk/index.mjs'
import {clips} from './motion.mjs'
import assert from 'node:assert/strict'

const root=resolve(process.argv[2])
fs.mkdirSync(root)
const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null},optimizeDeps:{noDiscovery:true}})
async function hero(){
  try {
    const {bindHero}=await server.ssrLoadModule('/src/assets/index.ts')
    globalThis.document={createElement:()=>createCanvas(1,1)}
    return bindHero(await loadImage('public/assets/web/dawn-hero.webp'))
  } finally {delete globalThis.document; await server.close()}
}
const skin=await hero()
const {head,scarf,coat,torso,near,far}=skin.side
const layers={head,scarf,coat,torso,...near,arm:far.upper,hand:far.glove,leg:far.thigh,shoe:far.boot}
const parts=[],sets={}
for(const tone of ['base','silver','ember']){
  const textures=sets[tone]={}
  for(const [id,raw] of Object.entries(layers)){
    const r=skin.dress(raw,{coat:tone,trousers:tone})
    const {x,y,width:w,height:h,pivotX,pivotY}=r
    const pad=20,c=createCanvas(w+2*pad,h+2*pad).getContext('2d')
    c.drawImage(skin.sheet,x,y,w,h,pad,pad,w,h)
    if(tone!=='base')garment(c,id,pivotX+pad,pivotY+pad,tone)
    const file=tone+'-'+id+'.png'
    const bytes=c.canvas.toBuffer('image/png')
    textures[id]='data:image/png;base64,'+bytes.toString('base64')
    if(tone==='base'){
      fs.writeFileSync(join(root,file),bytes)
      parts.push({id,path:file,pivot:[pivotX+pad,pivotY+pad],license:'Pixel Isekai / dawn-hero.webp'})
    }
  }
}
for(const k of ['silver','ember']){
  assert.equal(sets[k].head,sets.base.head)
  for(const part of ['upper','boot','torso'])assert.notEqual(sets[k][part],sets.base[part])
}
const slots={coat:['torso','coat','scarf','upper','arm'],legs:['leg','thigh','boot','shoe']}
for(const name of ['silver','ember']){
  for(const id of Object.keys(sets[name]))if(!Object.values(slots).flat().includes(id))delete sets[name][id]
}
const wardrobe=JSON.stringify({slots,sets})
fs.writeFileSync(join(root,'wardrobe.json'),wardrobe)
const input={template:'traveler',parts,clips}
fs.writeFileSync(join(root,'input.json'),JSON.stringify(input,null,2))
const project=join(root,'project')
async function run(action,options){
  const r=await command(action,{project,...options})
  assert(r.ok,JSON.stringify(r).slice(0,500))
}
await run('new',{input,root})
await run('bind',{base:1})
await run('validate',{revision:2})
for(const format of ['runtime','web'])await run('export',{format,revision:2,out:join(root,format)})
const read=name=>fs.readFileSync(join(root,'runtime',name),'utf8')
const html=fs.readFileSync(new URL('./wardrobe.html',import.meta.url),'utf8')
fs.writeFileSync(join(root,'index.html'),html.replace('/* PLAYER */',()=>read('player.mjs'))
  .replace('/* INPUT */',()=> 'const rig='+read('runtime.json')+';const {slots,sets}='+wardrobe))
