import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{createCanvas,loadImage}from'@napi-rs/canvas';import{runnerImport}from'vite';
const r=path.dirname(fileURLToPath(import.meta.url));globalThis.document={createElement:()=>createCanvas(1,1)};const load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module;
const{bindHero}=await load('src/assets/index.ts'),{sampleActorRig,drawSkin}=await load('src/animation/index.ts'),{WEAPON_BY_ID}=await load('src/data/index.ts'),{weaponBranch}=await load('tools/workbench/live/weapon-branches.js'),{weaponForm}=await load('tools/workbench/live/weapon-moves.js'),{templateClips}=await load('tools/workbench/live/sword-templates.js');
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),sheets={hero,skill:hero,skins:[bindHero(hero)],production},def=WEAPON_BY_ID.iron_sword,clips=templateClips(weaponForm(def,weaponBranch(def.id).key,'base'),def.speed);
const dirs=['down','se','right','ne','up','nw','left','sw'],times=[.1,.4,.75],W=180,H=180,origin={x:90,y:151},m=JSON.parse(fs.readFileSync(r+'/asset-manifest.json'));
const report={base:'published main hero rig (not the pending 2.8-head character rebuild)',families:{},mainNoRuntimeChanges:true};
for(const fam of ['sword','staff']){
 const matrix=m.matrix[fam],actions=fam==='sword'?['idle','walk','cut0','cut1','cut2','guard']:['fire','ice'],proof=createCanvas(W*8,H*4),pctx=proof.getContext('2d'),cross=createCanvas(W*4,H*4),cctx=cross.getContext('2d');for(const [c,cnv]of[[pctx,proof],[cctx,cross]]){c.fillStyle='#24313c';c.fillRect(0,0,cnv.width,cnv.height)}
 let samples=0,maxGrip=0,maxTip=0,maxBodyDrift=0;const groups=new Map();
 for(const d of [1,4]){
  const source=await loadImage(r+'/'+fam+'-combinations-'+d+'x.png');
  for(let k=0;k<8;k++)for(const action of actions)for(const t of times){
   const split=fam==='sword'&&action.startsWith('cut')?clips[Number(action.at(-1))]:null,duration=split?split.duration:action==='walk'?.8:1.2,strike=split?.phase(t);
   const pose=fam==='sword'?{dir:'down',aimAngle:(2-k)*Math.PI/4,weapon:'iron_sword',phase:0,moving:action==='walk',stride:t,time:t*duration,...(split?{stage:split.stage,strike,swordMotion:split.motion(dirs[k],strike)}:{}),...(action==='guard'?{defense:{kind:'guard',progress:t}}:{})}:{dir:'down',aimAngle:(2-k)*Math.PI/4,starStaff:action,cast:t,time:t,phase:0,stride:0,moving:false};
   const base=sampleActorRig(sheets,0,pose,origin,2.6).live;assert(base);const ix=base.layers.findIndex(l=>l.name==='near-blade');assert(ix>=0);
   for(let row=0;row<4;row++)for(let col=0;col<4;col++){
    const part={x:col*64*d,y:row*64*d,width:64*d,height:64*d,pivotX:32*d,pivotY:matrix.grip[1]*d,tipLength:matrix.tipLength*d,u:0,v:0};
    let rig,layer;
    if(fam==='sword'){
     rig=sampleActorRig(sheets,0,{...pose,heldArt:{source,density:d,part}},origin,2.6).live;layer=rig.layers.find(l=>l.name==='near-blade');assert.equal(layer.source,source);
    }else{
     const l=base.layers[ix];layer={...l,source,part:{...l.part,...part},scaleX:l.scaleX/d,scaleY:l.scaleY/d};const layers=base.layers.slice();layers[ix]=layer;rig={...base,layers};
    }
    const grip=Math.hypot(layer.x-rig.nearHand.x,layer.y-rig.nearHand.y),len=layer.part.tipLength*layer.scaleY,tip=Math.hypot(layer.x+Math.sin(layer.rotation)*len-rig.tip.x,layer.y-Math.cos(layer.rotation)*len-rig.tip.y);
    const before=base.layers.filter(l=>!l.name.includes('blade')),after=rig.layers.filter(l=>!l.name.includes('blade'));assert.equal(before.length,after.length);let drift=0;for(let i=0;i<before.length;i++)drift=Math.max(drift,Math.hypot(before[i].x-after[i].x,before[i].y-after[i].y),Math.abs(before[i].rotation-after[i].rotation));assert(grip<1e-5&&tip<1e-5&&drift<1e-5,[fam,grip,tip,drift]);
    maxGrip=Math.max(maxGrip,grip);maxTip=Math.max(maxTip,tip);maxBodyDrift=Math.max(maxBodyDrift,drift);
    const c=createCanvas(W,H);drawSkin(c.getContext('2d'),rig);const sha=createHash('sha256').update(c.toBuffer('image/png')).digest('hex');const key=[d,k,action,row,col].join('-');if(!groups.has(key))groups.set(key,new Set());groups.get(key).add(sha);samples++;
    if(d===4&&t===.4&&action===actions[0]&&row<2&&col<2)pctx.drawImage(c,k*W,(row*2+col)*H);
    if(d===4&&t===.4&&k===1&&action===(fam==='sword'?'cut0':'fire'))cctx.drawImage(c,col*W,row*H);
   }
  }
 }
 assert([...groups.entries()].filter(([k])=>!k.includes('-idle-')).every(([,v])=>v.size>=2));
 fs.writeFileSync(r+'/preview/'+fam+'-native-eight.png',proof.toBuffer('image/png'));fs.writeFileSync(r+'/preview/'+fam+'-native-cross.png',cross.toBuffer('image/png'));report.families[fam]={samples,groups:groups.size,maxGrip,maxTip,maxBodyDrift,actions,dirs};
}
fs.writeFileSync(r+'/native-report.json',JSON.stringify(report,null,2)+'\n');console.log(report);
