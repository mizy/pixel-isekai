// Stage only artwork actually referenced by the approved Moon Deer layout.
// Original PNG/atlas and all unused material-library assets remain untouched.
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root='art-source/interior-isekai-v1/baked',layoutPath='src/world/interiors/moon-deer-layout.json',dest='public/assets/ai/interiors/moon-deer';
const sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
export function roomAssets(layout){return [...new Set([layout.floorMaterial,...(layout.kitchen?[layout.kitchen.material]:[]),...layout.walls.map(([id])=>id),...layout.staticArchitecture,...layout.wallHangs.map(p=>p.art??p.id),...layout.props.flatMap(p=>[p.art??p.id,...(p.top||[]).map(t=>t.art??t.id)])])].sort()}
export function stageRoom(out=dest,source=root,plan=layoutPath){
 const layout=JSON.parse(fs.readFileSync(plan,'utf8')),library=JSON.parse(fs.readFileSync(path.join(source,'interior-art.json'),'utf8'));
 if(!['moon-deer-tavern','morningstar-guild','morningstar-smithy','star-tower'].includes(layout.id)||library.hdScale!==3||layout.logicalTileSize!==16)throw Error('unrecognized source');
 fs.mkdirSync(out,{recursive:true});const assets=[];
 const extensionRoot=path.join(path.dirname(path.dirname(source)),'guild-life-v1','baked');
 const extensionFile=path.join(extensionRoot,'interior-art.json');
 const extension=fs.existsSync(extensionFile)?JSON.parse(fs.readFileSync(extensionFile,'utf8')):null;
 if(extension&&extension.hdScale!==library.hdScale)throw Error('extension HD scale mismatch');
 for(const id of roomAssets(layout)){
  const core=library.assets.find(a=>a.id===id),extra=extension?.assets.find(a=>a.id===id);
  if(core&&extra)throw Error('duplicate interior art '+id);
  const a=core??extra;if(!a)throw Error('missing '+id);
  const original=path.join(core?source:extensionRoot,a.file),file=id+'.webp',target=path.join(out,file);
  execFileSync('cwebp',['-quiet','-lossless','-exact','-z','6',original,'-o',target]);
  assets.push({id,file,logicalWidth:a.logicalWidth,logicalHeight:a.logicalHeight,artWidth:a.artWidth,artHeight:a.artHeight,pad:a.pad,anchor:a.anchor,kind:a.kind,sourceSha256:sha(original),sha256:sha(target),bytes:fs.statSync(target).size});
 }
 const receipt={schema:layout.id==='moon-deer-tavern'?'pixel-isekai.moon-deer-art.v1':'pixel-isekai.interior-art.v1',room:layout.id,scope:'static-art-only',logicalTileSize:16,hdScale:3,layoutSha256:sha(plan),assets};
 fs.writeFileSync(path.join(out,'room-art.json'),JSON.stringify(receipt,null,2)+'\n');return receipt;
}
export const stageMoonDeerRoom=stageRoom;
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const m=stageRoom(process.argv[2],root,process.argv[3]);console.log(m.assets.length,'lossless runtime art files,',m.assets.reduce((n,a)=>n+a.bytes,0),'bytes');}
