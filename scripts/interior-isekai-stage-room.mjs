// Stage only artwork actually referenced by the approved Moon Deer layout.
// Original PNG/atlas and all unused material-library assets remain untouched.
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root='art-source/interior-isekai-v1/baked',layoutPath='src/world/interiors/moon-deer-layout.json',dest='public/assets/ai/interiors/moon-deer';
const sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
export function roomAssets(layout){return [...new Set([layout.floorMaterial,...(layout.kitchen?[layout.kitchen.material]:[]),...layout.walls.map(([id])=>id),...layout.staticArchitecture,...(layout.rugs??[]).flatMap(g=>g.art?[g.art]:[]),...layout.wallHangs.map(p=>p.art??p.id),...layout.props.flatMap(p=>[p.art??p.id,...(p.top||[]).map(t=>t.art??t.id)])])].sort()}
export function stageRoom(out=dest,source=root,plan=layoutPath){
 const layout=JSON.parse(fs.readFileSync(plan,'utf8')),library=JSON.parse(fs.readFileSync(path.join(source,'interior-art.json'),'utf8'));
 if(!['moon-deer-tavern','morningstar-guild','morningstar-smithy','star-tower'].includes(layout.id)||library.hdScale!==3||layout.logicalTileSize!==16)throw Error('unrecognized source');
 fs.mkdirSync(out,{recursive:true});const assets=[];
 const extensionRoots=['guild-life-v1','workshop-tower-life-v1'].map(name=>path.join(path.dirname(path.dirname(source)),name,'baked'));
 if(layout.id==='morningstar-smithy'||layout.id==='star-tower')extensionRoots.push(path.join(path.dirname(source),'studies',layout.id==='star-tower'?'tower-floor-material-v2':'smithy-floor-material-v2','baked'));
 if(layout.id==='morningstar-guild')extensionRoots.push(path.join(path.dirname(source),'studies','guild-rug-textures-v1','baked'));
 if(layout.id==='moon-deer-tavern'||layout.id==='star-tower')extensionRoots.push(path.join(path.dirname(source),'studies','tavern-tower-rug-textures-v1',layout.id==='moon-deer-tavern'?'moon-deer':'star-tower','baked'));
 const extensions=extensionRoots.flatMap(root=>{
   const file=path.join(root,'interior-art.json');
   if(!fs.existsSync(file))return [];
   const catalog=JSON.parse(fs.readFileSync(file,'utf8'));
   if(catalog.hdScale!==library.hdScale)throw Error('extension HD scale mismatch');
   return [{root,catalog}];
 });
 for(const id of roomAssets(layout)){
  const core=library.assets.find(a=>a.id===id),extras=extensions.flatMap(e=>e.catalog.assets.filter(a=>a.id===id).map(a=>({asset:a,root:e.root})));
  if(extras.length+(core?1:0)>1)throw Error('duplicate interior art '+id);
  const a=core??extras[0]?.asset;if(!a)throw Error('missing '+id);
  const original=path.join(core?source:extras[0].root,a.file),file=id+'.webp',target=path.join(out,file);
  execFileSync('cwebp',['-quiet','-lossless','-exact','-z','6',original,'-o',target]);
  assets.push({id,file,logicalWidth:a.logicalWidth,logicalHeight:a.logicalHeight,artWidth:a.artWidth,artHeight:a.artHeight,pad:a.pad,anchor:a.anchor,kind:a.kind,sourceSha256:sha(original),sha256:sha(target),bytes:fs.statSync(target).size});
 }
 // Existing authored animated effect is staged losslessly from its separate source receipt.
 for(const id of layout.effectAssets??[]){
  const effectRoot=path.join(path.dirname(path.dirname(source)),'interior-effects-v1'),effect=JSON.parse(fs.readFileSync(path.join(effectRoot,'manifest.json'),'utf8'));
  if(effect.id!==id||assets.some(a=>a.id===id))throw Error('unknown or duplicate interior effect '+id);
  const {originalSha256,sourceBBox,...a}=effect,original=path.join(effectRoot,'baked',id+'.png'),runtime=path.join(effectRoot,'baked',a.file);
  if(sha(original)!==a.sourceSha256||sha(runtime)!==a.sha256||fs.statSync(runtime).size!==a.bytes)throw Error('interior effect receipt mismatch '+id);
  fs.copyFileSync(runtime,path.join(out,a.file));assets.push(a);
 }
 assets.sort((a,b)=>a.id.localeCompare(b.id));
 const receipt={schema:layout.id==='moon-deer-tavern'?'pixel-isekai.moon-deer-art.v1':'pixel-isekai.interior-art.v1',room:layout.id,scope:'static-art-only',logicalTileSize:16,hdScale:3,layoutSha256:sha(plan),assets};
 fs.writeFileSync(path.join(out,'room-art.json'),JSON.stringify(receipt,null,2)+'\n');return receipt;
}
export const stageMoonDeerRoom=stageRoom;
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const m=stageRoom(process.argv[2],root,process.argv[3]);console.log(m.assets.length,'lossless runtime art files,',m.assets.reduce((n,a)=>n+a.bytes,0),'bytes');}
