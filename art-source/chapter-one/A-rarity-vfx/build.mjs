import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';

const root=path.dirname(fileURLToPath(import.meta.url));
const meta=JSON.parse(fs.readFileSync(path.join(root,'pack-report.json')));
const center=[64,64],size=[128,128],fps=25;
// Distinct authored motions, not palette swaps. Each pair keeps the same anchor.
const motifs=[
 {id:'veil-weaver',tier:'史诗',parts:['violet_ribbon','violet_comet'],duration:2400,a:[{x:-23,y:7,r:-26,w:45,o:.36},{x:-17,y:-13,r:-8,w:52,o:.52},{x:21,y:6,r:38,w:45,o:.38},{x:14,y:17,r:6,w:39,o:.28}],b:[{x:25,y:9,r:25,w:24,o:.22},{x:10,y:20,r:70,w:28,o:.55},{x:-24,y:-2,r:8,w:22,o:.27},{x:-6,y:-14,r:-35,w:24,o:.46}]},
 {id:'amethyst-orbit',tier:'史诗',parts:['amethyst_shard','violet_flare'],duration:2000,a:[{x:-22,y:-7,r:-28,w:20,o:.72},{x:0,y:-23,r:-10,w:23,o:.82},{x:23,y:-7,r:31,w:20,o:.62},{x:0,y:13,r:9,w:18,o:.48}],b:[{x:18,y:-15,r:0,w:19,o:.20},{x:24,y:0,r:15,w:25,o:.48},{x:-18,y:-16,r:30,w:20,o:.26},{x:-25,y:3,r:45,w:14,o:.12}]},
 {id:'twilight-breath',tier:'史诗',parts:['twilight_mist','violet_dust'],duration:2800,a:[{x:0,y:15,r:-10,w:51,o:.24},{x:0,y:13,r:0,w:67,o:.44},{x:0,y:14,r:10,w:57,o:.32},{x:0,y:15,r:0,w:49,o:.20}],b:[{x:-18,y:5,r:0,w:35,o:.28},{x:14,y:-6,r:14,w:39,o:.38},{x:20,y:4,r:20,w:42,o:.43},{x:-10,y:14,r:-13,w:33,o:.22}]},
 {id:'solar-feather',tier:'传奇',parts:['solar_feather','gold_leaf'],duration:2200,a:[{x:-24,y:6,r:-35,w:38,o:.61},{x:-9,y:-20,r:10,w:46,o:.85},{x:23,y:-6,r:42,w:38,o:.73},{x:9,y:18,r:66,w:33,o:.48}],b:[{x:22,y:14,r:0,w:32,o:.32},{x:30,y:-1,r:12,w:40,o:.61},{x:-20,y:1,r:-15,w:34,o:.43},{x:-10,y:16,r:3,w:30,o:.28}]},
 {id:'amber-prism',tier:'传奇',parts:['amber_prism','prism_burst'],duration:1800,a:[{x:0,y:4,r:-6,w:22,o:.74},{x:-19,y:-9,r:16,w:24,o:.82},{x:0,y:-15,r:38,w:27,o:.9},{x:20,y:-8,r:16,w:24,o:.82}],b:[{x:22,y:-14,r:0,w:14,o:.12},{x:-23,y:3,r:22,w:18,o:.32},{x:0,y:-15,r:45,w:40,o:.85},{x:21,y:3,r:68,w:16,o:.28}]},
 {id:'ember-crown',tier:'传奇',parts:['phoenix_plume','ember_trail'],duration:2000,a:[{x:-24,y:15,r:-35,w:38,o:.46},{x:-24,y:-10,r:5,w:54,o:.85},{x:23,y:-8,r:40,w:51,o:.8},{x:24,y:12,r:69,w:35,o:.48}],b:[{x:26,y:17,r:-12,w:26,o:.31},{x:0,y:-20,r:18,w:32,o:.65},{x:-26,y:1,r:-25,w:30,o:.51},{x:-8,y:18,r:8,w:23,o:.27}]},
];
const tracksFor=(id,rows,duration)=>{
 const points=[...rows,rows[0]],times=[0,duration*.25,duration*.5,duration*.75,duration],f={x:'x',y:'y',r:'r',scaleX:'w',scaleY:'w',alpha:'o'};
 return Object.fromEntries(Object.entries(f).map(([key,prop])=>[id+'.'+key,points.map((v,i)=>[times[i],prop==='x'?center[0]+v.x*.64:prop==='y'?center[1]+v.y*.64:prop==='w'?v.w*.64/meta[id].size[0]:v[prop],'smooth'])]));
};
const hash=b=>createHash('sha256').update(b).digest('hex');
const all={};const rendered={};
for(const m of motifs){
 const p=path.join(root,'projects',m.id);fs.mkdirSync(path.dirname(p),{recursive:true});
 if(fs.existsSync(p)) throw Error('project already exists; explicit version needed '+p);
 const bones={root:[null,0,0]};for(const id of m.parts)bones[id]=['root',0,0];
 const parts=m.parts.map(id=>({id,path:'textures/'+id+'.png',pivot:meta[id].pivot,license:'Original Pixel Isekai generated effect texture'}));
 const tracks={...tracksFor(m.parts[0],m.a,m.duration),...tracksFor(m.parts[1],m.b,m.duration)};
 const input={template:'custom',fps,parts,rig:{size,bones,layers:m.parts},clips:{equipment_loop:{duration:m.duration,loop:true,tracks,events:[]}}};
 const created=await command('new',{project:p,root,input});assert(created.ok,JSON.stringify(created));
 const bound=await command('bind',{project:p,base:1});assert(bound.ok,JSON.stringify(bound));
 const project=JSON.parse(fs.readFileSync(path.join(p,'project.json')));
 const rv=review(project);assert.equal(rv.issues.length,0,JSON.stringify(rv.issues));
 const images=Object.fromEntries(await Promise.all(project.parts.map(async a=>[a.id,await loadImage(path.join(p,a.texture))])));
 let distinct=new Set(),frames=[],maxAlpha=0,maxCoverage=0;
 for(let tick=0;tick<m.duration;tick+=40){
  const pose=sample(project,'equipment_loop',tick);assert.equal(pose.errors.length,0);assert.equal(pose.layers.length,2);
  const canvas=createCanvas(...size),ctx=canvas.getContext('2d');draw(ctx,project,images,pose);
  const pixels=ctx.getImageData(0,0,...size).data;let count=0;
  for(let i=3;i<pixels.length;i+=4){maxAlpha=Math.max(maxAlpha,pixels[i]);if(pixels[i]>30)count++}
  maxCoverage=Math.max(maxCoverage,count/(size[0]*size[1]));const b=canvas.toBuffer('image/png');distinct.add(hash(b));frames.push(b.toString('base64'));
 }
 const loopStart=sample(project,'equipment_loop',0);const end=sample(project,'equipment_loop',m.duration-.001);const loopDelta=Math.max(...loopStart.layers.map((l,i)=>Math.hypot(l.m[0]-end.layers[i].m[0],l.m[1]-end.layers[i].m[1])));
 assert(loopDelta<.01);assert(distinct.size>frames.length*.8);assert(maxCoverage<.24);
 all[m.id]={tier:m.tier,duration:m.duration,frames:frames.length,uniqueFrames:distinct.size,review:rv.metrics,loopDelta,maxAlpha,maxCoverage,parts:m.parts,anchor:center,actualProject:'projects/'+m.id+'/project.json'};
 rendered[m.id]={fps,frames};
 console.log(m.id,all[m.id]);
}
fs.writeFileSync(path.join(root,'animation-report.json'),JSON.stringify(all,null,2)+'\n');
fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(rendered));
