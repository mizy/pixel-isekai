import { teachers } from '../../../src/data/index.ts';
import { groundCue, paintPhysicalBodies, paintSkillCue, skillCharge, skillContact, terrainCue } from '../../../src/effects/index.ts';
import { cameraImpulse } from '../../../src/graphics/index.ts';
import { loadCreatureSheets, creatureSkin } from '../../../src/assets/index.ts';
import { paintCreature, sampleActorRig, sampleHeroCast, drawSkin } from '../../../src/animation/index.ts';
import { runSkillTrial } from './skill-trial.js';
import { image, label } from './controls.js';

function ground(ctx,tiles,night,x,y){
  for(let i=-8;i<=8;i++)for(let j=-6;j<=6;j++){
    const k=Math.abs(i*47+j*73+i*j)%13;
    const tile=night?7:k===3?2:1;
    ctx.drawImage(tiles,48*tile,0,48,48,x+i*24,y+j*24,24,24);
  }
  ctx.fillStyle=night?'#050f26a0':'#1023366b';
  ctx.fillRect(x-192,y-144,408,312);
}

function reviewFrames(trial,def){
  const {frames,x,y,hz,hits,terrain,release,target}=trial;
  const pulse=def.action.kind==='pulse';
  const cues=[];
  const push=(tick,cue,shake)=>{if(cue)cues.push({tick,cue,shake});};
  if(release)push(release,trial.releaseCue);
  for(const {tick,event} of terrain)push(tick,terrainCue(event));
  for(const hit of hits){
    const contact=skillContact(target,pulse?'ice':'physical',hit.physical,hit.stun);
    if(contact)push(hit.tick,contact.cue,contact.shake);
  }
  for(const f of frames){
    f.cues=[];
    if(f.pending){
      const charge=skillCharge({x,y},pulse,def.windup-(f.tick-1)/hz,def.windup);
      if(charge)f.cues.push(charge);
    }
    for(const {tick,cue,shake} of cues){
      const age=(f.tick-tick)/hz;
      if(age<0||age>=cue.maxT)continue;
      f.cues.push({...cue,t:cue.maxT-age});
      if(shake)f.camera=cameraImpulse(shake.angle,shake.magnitude,shake.seconds,age);
    }
  }
  return trial;
}

export async function skillReview(s,ui,sheets,face,outcome){
  const [tiles,...skins]=await Promise.all([image('/assets/ai/env/tileset.png'),
    ...['goblin','goblin_king'].map(async kind=>creatureSkin(await loadCreatureSheets('/assets/',image,kind),kind))]);
  const pulse=s.action.kind==='pulse';
  let key,trial,seek;
  ui.button('上一帧',()=>seek?.(-1,replay().hz));
  ui.button('下一帧',()=>seek?.(1,replay().hz));
  ui.button('出手帧',()=>seek?.({tick:replay().release??1},trial.hz));
  ui.button('接触帧',()=>{
    const r=replay();
    seek?.({tick:r.hits[0]?.tick??r.terrain[0]?.tick??r.frames.length},r.hz);
  });
  const scene=ui.select('验收场景',['普通敌人','墙后','首领','未学习']);
  const backdrop=ui.select('地面',['夜间石地','草地']);
  const quality=ui.select('画质',['标准','低细节']);
  const sample=ui.select('样本',['基础','强化 +3','极限距离','超出范围']);
  function replay(){
    const angle=+face.value*Math.PI/4;
    const edge=pulse?s.action.radius:60;
    const distance=+outcome.value===1?160:+sample.value===3?(pulse?edge:160):
      +sample.value===2?(pulse?edge-1:76):pulse?Math.min(36,edge-2):60;
    const input={angle,distance,interrupt:+outcome.value===2,rank:+sample.value===1?3:0,
      blocked:+scene.value===1,boss:+scene.value===2,learned:+scene.value!==3,level:Math.max(3,s.level)};
    const k=JSON.stringify(input);
    if(key!==k){
      trial=reviewFrames(runSkillTrial(s.id,input),s);
      key=k;
    }
    return trial;
  }
  return {
    bindTransport(fn){seek=fn;},
    get duration(){return replay().frames.length/trial.hz;},
    paint(ctx,t){
      const {frames,release,hits,target,x,y,hz,result,spent}=replay();
      const index=Math.min(frames.length-1,Math.floor(t*frames.length+1e-6));
      const f=frames[index],hit=hits.find(h=>h.tick<=f.tick),low=+quality.value===1;
      const dx=target.x-x,dy=target.y-y;
      const scale=Math.min(2.25,306/Math.max(1,Math.abs(dx)),137/Math.max(1,Math.abs(dy)),pulse?145/(s.action.radius+22+Math.abs(dy)/2):3);
      const ox=270-(x+target.x)*scale/2,oy=(pulse?188:195)-(y+target.y)*scale/2;
      const age=f.tick/hz,angle=+face.value*Math.PI/4;
      const kick=!low&&f.camera;
      ctx.save();
      ctx.imageSmoothingEnabled=false;
      ctx.translate(ox-(kick?.x||0)*scale,oy-(kick?.y||0)*scale);ctx.scale(scale,scale);
      const mx=(x+target.x)/2,my=(y+target.y)/2;
      // Keep the ground fixed while the camera reacts.
      const ext=Math.max(1,1.6/scale);
      ctx.save();ctx.translate(mx,my);ctx.scale(ext,ext);ground(ctx,tiles,+backdrop.value===0,0,0);ctx.restore();
      if(+scene.value===1){
        ctx.save();ctx.translate(x,y);ctx.rotate(angle);
        for(let i=-2;i<=2;i++){
          ctx.fillStyle='#111928';ctx.fillRect(12,i*10-5,8,10);
          ctx.fillStyle='#52647a';ctx.fillRect(12,i*10-5,6,9);
          ctx.fillStyle='#9cacbd';ctx.fillRect(12,i*10-5,2,9);
        }
        ctx.restore();
      }
      for(const cue of f.cues)if(groundCue(cue.kind))paintSkillCue(ctx,cue,0,0,low);
      for(const p of [{x,y},target]){
        ctx.fillStyle='#03091a82';ctx.beginPath();ctx.ellipse(p.x,p.y,11,3,0,0,Math.PI*2);ctx.fill();
      }
      const pose={dir:['right','down','down','down','left','up','up','up'][+face.value],
        time:age,phase:0,stride:0,moving:false,aimAngle:angle};
      if(f.pending||(release&&f.tick-release<s.recover*hz))
        pose.cast=sampleHeroCast(release?Math.max(0,(release-f.tick)/hz+s.recover):0,
          f.pending?Math.max(0,s.windup-(f.tick-1)/hz):undefined,s.windup);
      const rig=sampleActorRig(sheets,0,pose,{x,y},1);
      if(rig?.live)drawSkin(ctx,rig.live);
      const elapsed=hit?(f.tick-hit.tick)/hz:Infinity;
      const hurt=elapsed<.24;
      const frozen=hit&&elapsed<hit.stun;
      paintCreature(ctx,skins[+scene.value===2?1:0],{clip:hurt?'hurt':'idle',
        frame:hurt?Math.max(0,elapsed-.043)*16:frozen?0:(age*16)%16,
        dir:target.x<x?'right':'left'},target.x,target.y,1,false,elapsed<.05);
      paintPhysicalBodies(ctx,f.props,0,0,age,low);
      for(const cue of f.cues)if(!groundCue(cue.kind))paintSkillCue(ctx,cue,0,0,low);
      ctx.restore();
      ctx.fillStyle='#071122ea';ctx.fillRect(0,0,540,36);ctx.fillRect(0,303,540,37);
      const status=result==='locked'?'尚未学习':f.pending?'前摇':(!release||f.tick<release)?'已中断':
        hit?'命中 '+hit.tick+' 帧 · 伤害 '+hit.damage:f.props.some(p=>p.z>3)?'飞行中':'未命中';
      label(ctx,s.name+'  ·  '+teachers[s.teacher]+' Lv.'+s.level+'  ·  '+Math.round(Math.hypot(dx,dy))+' px',270,24,15);
      label(ctx,'第 '+f.tick+' 帧  ·  '+status+'  ·  '+spent+' MP  ·  冷却 '+f.cooldown.toFixed(1)+' 秒',270,327,14,'#a6eddf');
    }
  };
}
