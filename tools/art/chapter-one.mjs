import {creatureSources} from '../../art-source/creatures/source.mjs';
// Publish only runtime textures, timed transforms and game-owned data from editable sources.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,existsSync,unlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {sample,layerTransform} from 'mz-animate/core';
import {publishedCatalog,releaseRows} from '../workbench/published.mjs';
import {submissions} from '../workbench/submissions.mjs';

const root='art-source/chapter-one/',out='public/assets/chapter-one/';
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const write=(f,v)=>writeFileSync(f,JSON.stringify(v)+'\n');
const hash=data=>createHash('sha256').update(data).digest('hex');
import {residentProjects} from '../../.agents/skills/pixel-character-factory/scripts/chapter-parts.mjs';
const residents=residentProjects(out);
const onlyActors=process.argv.includes('--residents-only');
const pack=submissions(root);
if(pack.errors.length)throw Error(pack.errors.join('\n'));
const release='tools/workbench/chapter-published.json';
const selected=releaseRows(pack.items,read(release).sources);
const registry='src/assets/atlases/creatures.json',creatures=creatureSources();
const dialogueFaces=read('src/assets/atlases/dialogue-faces.json');
const index={portraits:{},gear:{},projects:{},routes:{},icons:{},sources:[]};
const weapons=[],garments=[];
mkdirSync(out,{recursive:true});
const merged=(a,b)=>Object.values(Object.fromEntries([...a,...b].map(c=>[c.id,c])));
for(const row of selected){
 const {value:id,preview:p,base,run,slot}=row;
 if(onlyActors && (p.kind!=='project'||row.id!=='actor'||id==='xiaoman_cat'))continue;
 index.sources.push(run);
 const file=pack.files.get(p.image);
 if(p.kind==='creature'){
   const entry=creatures[id];
   if(!entry)throw Error(id);
   const rig=entry.rig,delta=p.config;
   if(run.includes('/F.B1/')||run.includes('/F.B2/'))continue; // already included in F.B3 exports
   entry.rig={...rig,...delta,views:{...rig.views,...delta.views},clips:merged(rig.clips,delta.clips)};
   if(file){
     entry.hash=hash(readFileSync(file));
     entry.file=id+'-'+entry.hash.slice(0,12)+'.png';
     copyFileSync(file,'public/assets/monsters/rigs/'+entry.file);
   }
   continue;
 }
 if(p.kind==='portrait'){
   if(/^D1[45789]$|^D20$/.test(run.split('/')[1]))continue;
   const key=run.includes('expressions')?row.version:id;
   const match=/^(.+)-(speak|think|surprise)$/.exec(key);
   if(match&&Object.hasOwn(dialogueFaces,match[1])){
     const file='../actors/expressions/'+match[1]+'-dialogue.webp';
     if(!existsSync(out+file))throw Error('缺少动态头像 '+key);
     index.portraits[key]=file;
   }else{
     copyFileSync(file,out+key+'.png');index.portraits[key]=key+'.png';
   }
 }
 if(p.kind==='quest')index.routes[id]=p.config;
 if(p.kind==='weapon'||p.kind==='garment'){
   const name=row.name.split(' · ')[0].replace(/^A[78] /,'');
   if(base)weapons.push({id,name,base});else garments.push({id,name,slot});
   if(base)copyFileSync(file,out+id+'.png');
   index.gear[id]=base?{...p.config,slot,base}:{slot};
 }
 if(p.kind!=='project')continue;
 const key=run.split('/')[1]+'-'+id;
 const poses={},textures=new Map(),parts=[],names={},pivots={};
 for(const [view,path] of Object.entries(p.views)){
   const source=pack.files.get(path+'/project.json');
   const proj=read(source);
   const ids=names[view]={};pivots[view]={};
   const effects=/^(ring|dust|gold_sparks|crescent|trail|blue_sparks|charge|ice_charge|ice_ring|ice_crystal|star_charge|star_aura|star_ripple|gather|grit|wind|wisp|stroke|shards)$/;
   function included(name){
     if(['jump_slash','crescent','fire','frost','starlight','stone','parry','gust','dodge','rewrite'].includes(id))return effects.test(name);
     if(id==='geln')return !['hearth','firePulse','anvil'].includes(name);
     if(id==='luna')return name!=='lectern';
     if(id==='town_fountain_water')return name!=='baseFountain';
     if(id==='town_banner')return name!=='hallBase';
     if(id==='modern_room_curtain'||id==='modern_room_touch')return !name.startsWith('base');
     if(id==='farm_wheat_wind')return name.startsWith('wheat_');
     if(id==='town_floral_petals')return name.startsWith('petal_');
     if(id==='forest_canopy_leaves')return !name.startsWith('tree');
     if(id==='lake_river_surface')return name.includes('shimmer');
     if(id==='wilderness_camp_material')return /_(flame|smoke)/.test(name);
     if(['dungeon_gate','dungeon_interior','northwest_ruins'].includes(id))return /^(violet_|torch_|dust_|stele_glint)/.test(name);
     return true;
   }
   for(const part of proj.parts){
     if(!included(part.id))continue;
     const src=pack.files.get(path+'/'+part.texture);
     const h=hash(readFileSync(src));
     if(!textures.has(h)){
       textures.set(h,parts.length);
       parts.push(await loadImage(src));
     }
     ids[part.id]=textures.get(h);pivots[view][part.id]=part.pivot;
   }
   const [fx,fy]=p.feet[view];
   const clips={};
   for(const [motion,c] of Object.entries(proj.clips)){
     const frames=[];
     for(let t=0;t<c.duration;t+=40){
       const pose=sample(proj,motion,t);
       if(pose.errors.length)throw Error(key+pose.errors.join());
       frames.push(pose.layers.filter(l=>l.color[3]>0&&Object.hasOwn(ids,l.id)).map(l=>[
         ids[l.id],...layerTransform(l).map((v,i)=>i===4?v-fx:i===5?v-fy:v),l.color[3]
       ].map(v=>Math.round(v*1000)/1000)));
     }
     // Split comparison sheets into independent world-space patches.
     function patch(name,test,dx,dy){
       clips[name]={duration:c.duration,frames:frames.map(frame=>frame.filter(test).map(([n,a,b,c,d,u,v,t])=>[n,a,b,c,d,u+dx,v+dy,t]))};
     }
     if(id==='wilderness_camp_material'){
       for(const [i,camp] of ['camp_north','camp_west','camp_bandit','camp_south'].entries())
         patch(motion+'_'+camp,l=>Number(l[5]>=0)+2*Number(l[6]>=-150)===i,180-i%2*180-84,300-Math.floor(i/2)*150-120);
     }else if(id==='lake_river_surface'){
       patch(motion+'_lake',l=>l[5]<0,80,72);
       patch(motion+'_river',l=>l[5]>0,-80,72);
     }else if(id==='farm_wheat_wind'){
       for(let i=0;i<4;i++)patch(motion+i,l=>Math.floor((l[6]+256)/64)===i,288,256-8-i*64);
     }else clips[motion]={duration:c.duration,frames};
   }
   poses[view]=clips;
 }
 if(!parts.length)throw Error(key);
 if(row.id==='actor'&&id!=='xiaoman_cat'){
   residents.add(key,parts,textures,poses,names,pivots);
   (index.projects[id]??=[]).push({key,actions:Object.keys(poses.down),texture:'story-props.png'});
   continue;
 }
 const width=Math.max(1024,...parts.map(i=>i.width+2));
 let x=0,y=0,h=0;
 const cuts=parts.map(i=>{
   if(x+i.width>width){x=0;y+=h+2;h=0}
   const cut=[x,y,i.width,i.height];h=Math.max(h,i.height);x+=i.width+2;return cut;
 });
 const canvas=createCanvas(width,y+h),ctx=canvas.getContext('2d');
 parts.forEach((image,i)=>ctx.drawImage(image,cuts[i][0],cuts[i][1]));
 writeFileSync(out+key+'.png',canvas.toBuffer('image/png'));
 write(out+key+'.json',{cuts,poses});
 (index.projects[id]??=[]).push({key,actions:Object.keys(poses.down)});
}
residents.publish();
if(onlyActors){
 const file='src/assets/atlases/chapter-one.json',book=read(file);
 Object.assign(book.projects,index.projects);
 write(file,book);
 process.exit(0);
}
const farm=read(root+'E4/coverage.json');
const trees=read(root+'E5/coverage.json').proposedVisualTargets;
write('src/scenes/overworld/chapter-sites.json',{wheat:farm.spans.map(({x,z,width,variant})=>[x,z,width,variant]),
 grass:farm.grassCandidates.filter((_,i)=>i%3===0),trees:trees.filter((t,i)=>t.originalSolid&&i%8===0).map(t=>[t.x,t.y])});
const icons=read(root+'A-icon-qc/icon-map.json');
copyFileSync(root+'A-icon-qc/'+icons.atlas,out+'icons.png');
for(const [key,item] of Object.entries(icons.ids))index.icons[key]=item.localCell;
const previous=existsSync(registry)?read(registry):{};
const catalog={};
for(const [id,entry] of Object.entries(creatures)){
  if(entry.file.includes('/')){
    const input='art-source/creatures/'+entry.file;
    entry.file=id+'-'+entry.hash.slice(0,12)+'.'+input.split('.').pop();
    copyFileSync(input,'public/assets/monsters/rigs/'+entry.file);
  }
  // Mirrored west views sample the eastern tracks, so do not ship unused western keys.
  for(const clip of entry.rig.clips)clip.keys=clip.keys.filter(k=>
    !((k.view==='sw'||k.view==='nw')&&!entry.rig.views[k.view]));
  catalog[id]={file:entry.file,hash:entry.hash};
  write(out+id+'.json',entry);
}
write(registry,catalog);
for(const [id,{file}] of Object.entries(previous)){
  const path='public/assets/monsters/rigs/'+file;
  if(catalog[id]&&file!==catalog[id].file&&/^[a-z_]+-[a-f0-9]{12}\.(png|webp)$/.test(file)&&
    file.startsWith(id+'-')&&existsSync(path))unlinkSync(path);
}
writeFileSync('src/quests/chapter-one.json',JSON.stringify(index.routes,null,2)+'\n');
delete index.routes;
write(release,publishedCatalog(selected));
const count=index.sources.length;
delete index.sources;
write('src/assets/atlases/chapter-one.json',index);
writeFileSync('src/data/equipment/chapter-one.ts','// Generated by tools/art/chapter-one.mjs\nexport const blades = '+JSON.stringify(weapons,null,2)+' as const;\nexport const clothes = '+JSON.stringify(garments,null,2)+' as const;\n');
console.log(count,Object.keys(index.projects).length,weapons.length,garments.length);
