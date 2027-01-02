// Stateless presentation samples. All times are seconds, positions are world px.
const motifs=Object.freeze(['fireBurst','fireThrow','frostWave','iceLock','iceChip','rockHit','rockDust','rockLift','rockCharge','coldCharge'] as const);
export type SkillMotif=typeof motifs[number];
export function isSkillMotif(kind:string):kind is SkillMotif{return motifs.some(name=>name===kind);}
export function groundCue(kind:string){
  return kind==='frostWave'||kind==='rockLift'||kind==='rockDust'||kind==='coldCharge'||kind==='rockCharge';
}
type Point=Readonly<{x:number;y:number}>;
type Contact=Readonly<{
  point: Point & {z:number};
  velocity: Point & {z:number};
  normalSpeed:number;
  material:string;
  part:string;
}>;
function skillCue(kind:SkillMotif,at:Point,radius:number,maxT:number,angle=0){
  return {kind,x:at.x,y:at.y,angle,radius,maxT,t:maxT,sweep:0,color:'#b6faff',accent:'#ffffff',reverse:false};
}
export type SkillPlacement=Readonly<{anchorId?:number;boundary?:readonly number[]}>;
export type SkillCue=ReturnType<typeof skillCue> & SkillPlacement;

export function flameCue(at:Point,angle:number,impact:boolean){
  return impact ? skillCue('fireBurst',at,32,.56,angle) : skillCue('fireThrow',at,20,.17,angle);
}

export function skillCharge(at:Point,pulse:boolean,remaining:number,windup:number){
  if(!(remaining>0 && windup>0))return;
  return {...skillCue(pulse?'coldCharge':'rockCharge',at,24,windup),t:remaining};
}

// Sample once at release. The mask is cosmetic and cannot feed back into target selection.
export function skillRelease(at:Point,radius?:number,solid?:(x:number,y:number)=>boolean):SkillCue{
  if(radius===undefined)return skillCue('rockLift',at,24,.29);
  const cue=skillCue('frostWave',at,radius,.73);
  if(!solid)return cue;
  const boundary:number[]=[];
  let covered=false;
  for(let i=0;i<64;i++){
    const angle=i*Math.PI/32,dx=Math.cos(angle),dy=Math.sin(angle);
    let reach=radius+36;
    for(let d=2;d<=radius+6;d+=2){
      if(!solid(at.x+dx*d,at.y+dy*d))continue;
      reach=d-1;covered=true;break;
    }
    boundary.push(reach*dx,reach*dy);
  }
  return covered?{...cue,boundary:Object.freeze(boundary)}:cue;
}

export function skillContact(at:Point,source:string,physical?:Contact,freeze=0){
  if(physical?.material==='stone'){
    const {point,velocity,normalSpeed,part}=physical;
    const angle=Math.atan2(velocity.y-velocity.z,velocity.x);
    const power=Math.min(1.25,Math.max(.38,normalSpeed/180)*(part==='head'?1.15:1));
    return {cue:skillCue('rockHit',{x:point.x,y:point.y-point.z},Math.round(25*power),.47,angle),
      shake:{angle,magnitude:power*1.95,seconds:.145}};
  }
  if(source==='ice'){
    return {cue:freeze>0?skillCue('iceLock',at,21,freeze+.24):skillCue('iceChip',at,20,.35),
      shake:{angle:-Math.PI/2,magnitude:1.35,seconds:.13}};
  }
}

export function terrainCue(event:Readonly<{kind:string;body:Point & {appearance:string;z:number;trailAngle?:number};hit?:Contact}>){
  const {body,kind,hit}=event;
  if(body.appearance!=='stone')return;
  if(kind==='impact' && hit?.part==='surface')return skillContact(body,'physical',hit)?.cue;
  if(kind==='rest')return skillCue('rockDust',body,16,.32);
  if(kind==='destroyed' && body.trailAngle!==undefined)
    return skillCue('rockDust',{x:body.x,y:body.y-body.z},22,.32,body.trailAngle);
}

export function skillLight(cue:Readonly<{kind:string;x:number;y:number;radius:number;t:number;maxT:number}>){
  const {x,y,t,maxT,kind}=cue;
  if(kind==='fireBurst'||kind==='fireThrow'){
    const strength=Math.max(0,1-(maxT-t)/(kind==='fireBurst'?.32:.16));
    if(strength>0)return {x,y,radius:cue.radius*1.85,strength:strength*.9,color:0xff7426,emission:true};
    return;
  }
  if(kind!=='frostWave' && kind!=='rockHit')return;
  const cold=kind==='frostWave';
  const strength=Math.max(0,1-(maxT-t)/(cold ? .44 : .18));
  if(strength<=0)return;
  return {x,y,radius:cue.radius+18,strength:strength*.73,color:cold?0x61dbff:0xffaa43,emission:true};
}
