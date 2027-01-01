import {checkRatios,targetHeads} from "../../.agents/skills/pixel-character-factory/scripts/proportions.mjs";
import {createCanvas} from '@napi-rs/canvas';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {sample} from 'mz-animate';
import {bind} from './resident-fixture.mjs';
import {motions} from '../../.agents/skills/pixel-character-factory/scripts/motion.mjs';
import {directions} from '../../.agents/skills/pixel-character-factory/scripts/templates.mjs';
import {library} from '../../tools/art/hero-four/library.mjs';

function bounds(ctx){
  const {width:w,height:h}=ctx.canvas;
  const data=ctx.getImageData(0,0,w,h).data;
  let left=w,top=h,right=-1,bottom=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(data[4*(y*w+x)+3]<128)continue;
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(right<left)throw Error('空白分件');
  return {top,bottom:bottom+1,width:right-left+1,height:bottom-top+1};
}

// Sample the game's idle pose. The hem mesh is flat at tick zero.
function still(dir,art,view,body,hero){
  const {rig,parts,images}=bind(dir,art,view);
  const {idle}=motions(dir,hero.rig.bones,rig,body);
  const pose=sample({bones:rig.bones,order:Object.keys(rig.bones),chains:[],timebase:1000,
    width:1152,height:1408,clips:{idle},parts:parts.map(p=>({...p,bone:p.id,
      width:images[p.id].width,height:images[p.id].height}))},'idle',0);
  const canvas=createCanvas(1152,1408),c=canvas.getContext('2d');
  const point={},box={};
  for(const {id,m:[x,y,r],px,py,matrix:[sx,,,sy]} of pose.layers){
    point[id]={x,y};
    box[id]=bounds(images[id].getContext('2d'));
    c.save();c.translate(x,y);c.rotate(r*Math.PI/180);c.scale(sx,sy);
    c.drawImage(images[id],-px,-py);c.restore();
  }
  const size=bounds(c);
  const {x,y,face}=view.proportion??{x:1,y:1,face:1};
  // Check joint placement in source rig units, independently of the final head size.
  const armLength=(box.nearArm.height+box.nearHand.height)/y-34;
  const unit=box.head.height/face;
  return {canvas,metrics:{
    heads:size.height/box.head.height,bottom:size.bottom,height:size.height,headHeight:box.head.height,
    headAspect:box.head.width/box.head.height,
    headStretch:(box.head.width/box.head.height)/(art.head.width/art.head.height),
    headOffset:Math.abs(point.head.x-parts.find(p=>p.id==='head').pivot[0]+box.head.width/2-point.body.x)/box.head.width,
    shoulderSpan:Math.abs(point.nearArm.x-point.farArm.x)*face/(x*box.head.width),
    shoulderDrop:(point.nearArm.y-point.body.y)/(y*unit),
    stance:Math.abs(point.near.x-point.far.x)/box.near.width,
    armLength:armLength/unit,armWidth:box.nearArm.width/(x*armLength),
    chinOverlap:(point.head.y+box.head.height-parts.find(p=>p.id==='head').pivot[1]-point.body.y)/(y*unit)
  }};
}
export function issuesFor(body,views){
  const issues=checkRatios(body,Object.fromEntries(directions.map(d=>[d,views[d].heads]))),child=body==='child';
  const check=(dir,key,lo,hi)=>{
    const n=views[dir][key];
    if(!(n>=lo&&n<=hi))issues.push(dir+' '+key+' '+n.toFixed(3)+' expected '+lo+'..'+hi);
  };
  for(const dir of directions){
    check(dir,'headAspect',.78,1.2);
    check(dir,'headStretch',.83,1.17);
    check(dir,'headOffset',0,.18);
    check(dir,'chinOverlap',.035,.2);
    check(dir,'shoulderDrop',.07,.26);
    check(dir,'armLength',child?.47:.59,.88);
    check(dir,'armWidth',.24,.55);
  }
  for(const dir of ['down','up']){
    check(dir,'shoulderSpan',child?.30:.4,.99);
    check(dir,'stance',body==='sturdy'?1.12:.88,1.65);
  }
  return issues;
}
export function stance(profile,{source,views},out){
  if(profile.body==='quadruped')return;
  const hero=library(),metrics={};
  const board=createCanvas(1300,640),c=board.getContext('2d');
  c.fillStyle='#223447';c.fillRect(0,0,1300,640);
  for(const [i,dir] of directions.entries()){
    const frame=still(dir,source[dir],views[dir],profile.body,hero.rigs[dir]);
    metrics[dir]=frame.metrics;
    for(const [scale,ground] of [[.4,445],[.15,620]]){
      c.save();c.translate(i*260+130,ground);c.scale(scale,scale);
      c.drawImage(frame.canvas,-576,-frame.metrics.bottom);c.restore();
    }
  }
  const issues=issuesFor(profile.body,metrics);
  const proof=join(out,'stance.png');
  writeFileSync(proof,board.toBuffer('image/png'));
  writeFileSync(join(out,'stance.json'),JSON.stringify({target:targetHeads(profile.body),metrics,issues},null,2));
  if(issues.length)throw Object.assign(Error('静态比例异常 '+issues.join('；')+' '+proof),{
    binding:!issues.some(issue=>issue.includes('headStretch'))
  });
  return {proof,metrics};
}
