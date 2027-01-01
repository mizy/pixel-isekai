import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{createHash}from'node:crypto';import{command,review,sample,draw}from'../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),meta=JSON.parse(fs.readFileSync(path.join(root,'pack-report.json'))),size=[128,128],center=64;
const specs=[
{id:'frost-moon-cut',family:'sword',tier:'epic',parts:['glacial_crescent','violet_fractures'],duration:480,a:[[-12,13,-55,25,0],[-3,0,-28,44,.82],[9,-6,17,56,.7],[18,-10,38,61,.23],[22,-10,48,65,0]],b:[[-10,7,-20,14,0],[6,2,-12,21,.4],[15,-8,22,36,.75],[27,-11,38,42,.27],[32,-13,44,48,0]]},
{id:'solar-silk-cut',family:'sword',tier:'legendary',parts:['gold_silk_arc','amber_comet_dust'],duration:560,a:[[-20,9,-75,25,0],[-10,7,-45,45,.85],[10,-3,20,68,.9],[24,-10,42,70,.40],[28,-16,50,75,0]],b:[[-9,5,-12,16,0],[7,8,0,20,.35],[16,-7,24,30,.85],[25,-9,38,48,.35],[32,-13,45,52,0]]},
{id:'wind-lilac-release',family:'bow',tier:'epic',parts:['windstream','lilac_star_motes'],duration:520,a:[[-8,0,0,18,0],[0,1,0,31,.58],[13,-2,4,46,.85],[29,-2,6,53,.31],[39,-3,8,55,0]],b:[[-6,5,-12,9,0],[5,-3,-9,14,.62],[18,5,13,21,.78],[28,-8,23, thirty(),.25],[34,-10,35,35,0]]},
{id:'golden-echo-release',family:'bow',tier:'legendary',parts:['gold_feather_trail','gold_star_sparks'],duration:600,a:[[-16,3,-8,18,0],[-1,0,0,32,.68],[16,-2,2,51,.9],[33,-1,4,55,.52],[44,-1,4,57,0]],b:[[-7,9,0,11,0],[4,1,8,18,.61],[20,-4,22,26,.88],[29,8,38,39,.4],[33,10,55,45,0]]},
{id:'petal-star-channel',family:'staff',tier:'epic',parts:['emerald_petals','purple_star_veil'],duration:760,a:[[0,0,-45,16,0],[-6,6,-15,28,.58],[3,-3,65,44,.76],[7,-9,125,50,.4],[10,-12,165,55,0]],b:[[0,0,0,11,0],[5,2,28,24,.52],[-1,0,68,35,.82],[-5,-4,120,43,.35],[-8,-7,160,48,0]]},
{id:'sun-bloom-channel',family:'staff',tier:'legendary',parts:['sun_blossom','floating_motes'],duration:880,a:[[0,0,-20,12,0],[0,-1,0,24,.60],[0,-6,35,46,.9],[0,-10,70,55,.43],[0,-15,110,58,0]],b:[[1,2,0,12,0],[-2,-3,18,24,.65],[4,-13,50,36,.85],[1,-16,100,48,.35],[-4,-20,140,52,0]]}
];
function thirty(){return 30}
function tracks(id,rows,duration){
 const times=[0,.22,.45,.72,1].map(x=>Math.round(x*duration)),keys=['x','y','r','scaleX','scaleY','alpha'];
 return Object.fromEntries(keys.map((key,k)=>[id+'.'+key,rows.map((v,i)=>[times[i],k===0?center+v[0]*.75:k===1?center+v[1]*.75:k===2?v[2]:k===3||k===4?v[3]*.72/Math.max(meta[id].size[0],meta[id].size[1]):v[4],'smooth'])]));
}
const report={},frames={};
for(const s of specs){
 const projectDir=path.join(root,'projects',s.id);fs.mkdirSync(path.dirname(projectDir),{recursive:true});assert(!fs.existsSync(projectDir));
 const parts=s.parts.map(id=>({id,path:'textures/'+id+'.png',pivot:meta[id].pivot,license:'Original Pixel Isekai generated magic visual texture'})),bones={root:[null,0,0]};for(const id of s.parts)bones[id]=['root',0,0];
 const input={template:'custom',fps:25,parts,rig:{size,bones,layers:s.parts},clips:{action_effect:{duration:s.duration,loop:false,events:[],tracks:{...tracks(s.parts[0],s.a,s.duration),...tracks(s.parts[1],s.b,s.duration)}}}};
 const created=await command('new',{project:projectDir,root,input});assert(created.ok,JSON.stringify(created));
 const bound=await command('bind',{project:projectDir,base:1});assert(bound.ok,JSON.stringify(bound));
 const p=JSON.parse(fs.readFileSync(path.join(projectDir,'project.json'))),check=review(p);assert(check.issues.every(x=>x.code==='blank'&&(x.tick===0||x.tick===s.duration)),JSON.stringify(check.issues));
 const img=Object.fromEntries(await Promise.all(p.parts.map(async a=>[a.id,await loadImage(path.join(projectDir,a.texture))]))),hashes=new Set(),images=[],alphas=[];let edge=0;
 for(let t=0;t<=s.duration;t+=40){
  const pose=sample(p,'action_effect',Math.min(t,s.duration-1)),c=createCanvas(128,128),ctx=c.getContext('2d');assert.equal(pose.errors.length,0);draw(ctx,p,img,pose);
  const px=ctx.getImageData(0,0,128,128).data;let count=0;for(let y=0;y<128;y++)for(let x=0;x<128;x++){const a=px[(y*128+x)*4+3];if(a>20)count++;if((x===0||y===0||x===127||y===127)&&a>20)edge++}
  const b=c.toBuffer('image/png');hashes.add(createHash('sha256').update(b).digest('hex'));images.push(b.toString('base64'));alphas.push(count);
 }
 assert.equal(edge,0);assert(hashes.size>=images.length*.65);assert(alphas[0]===0&&alphas.at(-1)===0);assert(Math.max(...alphas)<128*128*.2);
 report[s.id]={family:s.family,tier:s.tier,duration:s.duration,frames:images.length,unique:hashes.size,alphas,edge,review:check.metrics,expectedBlankEndpoints:check.issues,parts:s.parts,project:'projects/'+s.id+'/project.json',anchor:s.family==='staff'?'tip':'nearHand',note:'visual attachment only; not registered or triggered in gameplay'};
 frames[s.id]={images,fps:25};console.log(s.id,images.length,hashes.size);
}
fs.writeFileSync(path.join(root,'animation-report.json'),JSON.stringify(report,null,2)+'\n');fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(frames));
