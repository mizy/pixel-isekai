import {writePng,makeBuf} from '../../../scripts/pixel-buffer.mjs';
import {existsSync,readFileSync,mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {recipe,actions,render,model,size,pivot,frames} from './model.mjs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const stress=process.argv[2]==='--benchmark';
const dir=fileURLToPath(new URL(stress?'../../../.verify/iron-benchmark/':'./generated/',import.meta.url));
mkdirSync(dir,{recursive:true});
function bake(r,key){
 const stride=size*frames*4,buf=makeBuf(size*frames,size*8),hands=[],tips=[],off=[];
 const meshes=Array.from({length:frames},(_,i)=>model(r,key,i));
 for(let d=0;d<8;d++)for(let i=0;i<frames;i++){
  const f=render(r,key,i,d,.34,meshes[i]);
  if([...f.hand,...f.tip].some(x=>x<=0||x>=size-1))throw Error(key+' clipped');
  for(let y=0;y<size;y++)buf.data.set(f.rgba.subarray(y*size*4,(y+1)*size*4),(d*size+y)*stride+i*size*4);
  hands.push(f.hand);tips.push(f.tip);off.push(f.off);
 }
 const src=key+'-'+createHash('sha256').update(buf.data).digest('hex').slice(0,16)+'.png';
 writePng(dir+src,buf);
 return {key,name:actions[key],src,size,pivot,hands,tips,off,frames,fps:key==='idle'?8:key==='run'?16:18};
}
const names=process.argv.slice(2);
const append=names[0]==='--append';
const items=stress?Array.from({length:100},(_,i)=>({
 ...recipe(i%2?'铁剑主角':'银发剑士'),name:'bench-'+i,
 coat:((0x3151af+i*0x31b753)&0xffffff).toString(16).padStart(6,'0')
})):append?JSON.parse(names[1]):(names.length?names:['铁剑主角','银发红巾绿衣剑士']).map(recipe);
const actors=!stress&&existsSync(dir+'index.json')?JSON.parse(readFileSync(dir+'index.json')).actors:[];
for(const r of items){
 if(actors.some(x=>JSON.stringify(x.recipe)===JSON.stringify(r)))continue;
 const clips=Object.keys(actions).map(k=>bake(r,k));
 console.log(r.name,clips.length*frames*8,'frames');
 actors.push({name:r.name,recipe:r,clips});
}
const tmp=dir+process.pid+'.tmp';
writeFileSync(tmp,JSON.stringify({actors}));
renameSync(tmp,dir+'index.json');
