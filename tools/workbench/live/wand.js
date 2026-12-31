import { ACTIVE_SKILL_BY_ID, ACTION_SAMPLING, FROST_RADIUS } from '../../../src/data/index.ts';
import { sampleActorRig, sampleHeroCast, drawSkin } from '../../../src/animation/index.ts';
import { sigil, impact } from '../../../src/effects/index.ts';
import { heroSheets,resident } from './actors.js';
import { timeline } from './controls.js';
import { sparringPartner } from './pursuit.js';
import { sparring } from './sparring.js';
import { formName } from './sword-templates.js';
import { weaponBranch } from './weapon-branches.js';
import { target } from '../../art/one-hand/feedback.js';

const heading=dir=>['right','se','down','sw','left','nw','up','ne'].indexOf(dir)*Math.PI/4;
export function staffClip(id){
  const skill=ACTIVE_SKILL_BY_ID[id],ice=id==='frost';
  const dur=skill.windup+Math.max(.52,ACTION_SAMPLING.releaseSeconds);
  return {id:'cut0',stage:0,kind:'wand',name:formName(id),spell:skill.presentation,
    duration:dur,dur,hitAt:skill.windup,flight:ice?0:.34,reach:ice?FROST_RADIUS-6:114,
    radius:ice?FROST_RADIUS:0,distance:0,recoil:0,trait:{hold:0},color:skill.color,
    reaction:ice?3:2,tier:1,last:true};
}

function burst(c,clip,age,angle,tip,unit,hit,light){
  const color=clip.color;
  c.save();c.scale(unit,unit);
  if(clip.spell==='ice'){
    const u=Math.min(1,age/.44);
    c.save();c.scale(1,.51);
    const radius=clip.radius*Math.min(1,age/.08);
    if(light)sigil(c,0,0,radius,u,color);
    c.globalAlpha=1-u;c.lineWidth=2;c.strokeStyle=color;
    c.beginPath();c.arc(0,0,radius,0,2*Math.PI);c.stroke();c.restore();
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      const x=radius*Math.cos(a),y=radius*.51*Math.sin(a);
      const h=(12+i%3*6)*Math.sin(Math.PI*Math.sqrt(u));
      c.fillStyle=i%2?color:'#e3fcff';c.globalAlpha=1-u;
      c.beginPath();c.moveTo(x-3,y);c.lineTo(x+Math.cos(a)*h*.34,y-h);c.lineTo(x+3,y);c.fill();
    }
  }else{
    const x=tip.x/unit,y=tip.y/unit;
    const distance=hit?(clip.range??clip.reach):155;
    const vx=distance*Math.cos(angle)-x,vy=distance*Math.sin(angle)-38-y;
    const u=age/clip.flight;
    for(const a of [-.32,0,.32]){
      if(hit&&!a&&u>=1){
        if(light&&age-clip.flight<.14)impact(c,x+vx,y+vy,20,(age-clip.flight)/.14,color);
        continue;
      }
      for(let i=light?7:0;i>=0;i--){
        const f=u-i*.032;
        if(f<0)continue;
        const px=x+f*(vx*Math.cos(a)-vy*Math.sin(a)),py=y+f*(vy*Math.cos(a)+vx*Math.sin(a));
        c.globalAlpha=(1-i/8)*Math.max(0,Math.min(1,(1.42-u)*3));
        c.fillStyle=i?'#ff7635':color;
        c.beginPath();c.arc(px,py,(a?4:5.5)*(1-i*.09),0,2*Math.PI);c.fill();
        if(!i){c.fillStyle='#fff7c6';c.fillRect(px-2,py-2,4,4);}
      }
    }
  }
  c.restore();
}

export async function wandPlayer(row,ui,render){
  const forms=weaponBranch(row.value).forms;
  const pick=ui.select('攻击招式',Object.fromEntries(forms.map(id=>[id,formName(id)])),'comboTemplate');
  const role=ui.select('试用角色',['主角',...row.cast.map(a=>a.name)],'wielder');
  const result=ui.select('判定',['命中','挥空'],'pursuitHit');
  const fx=ui.select('特效',['开启','关闭']);
  const enabled=()=>fx.value==='0';
  const [skin,hero,...others]=await Promise.all([sparringPartner(),heroSheets(),...row.cast.map(async a=>{
    const {cast,castBack,skins}=await resident(a.cell);
    return {cast,castBack,skins};
  })]);
  function rig(dir,pose,scale){
    const i=Number(role.value)-1;
    const sheets=i<0?hero:others[i];
    return sampleActorRig(sheets,row.cast[i]?.cell??0,{dir:'down',phase:0,time:0,aimAngle:heading(dir),
      starStaff:ACTIVE_SKILL_BY_ID[pick.value].presentation,...pose},{x:0,y:0},scale).live;
  }
  const player=timeline(ui,[staffClip(pick.value)],(ctx,clip,t,solo)=>{
    const seconds=t*clip.dur,age=seconds-clip.hitAt;
    const cast=age<0?sampleHeroCast(0,-age,clip.hitAt):sampleHeroCast(ACTION_SAMPLING.releaseSeconds-age);
    const hit=solo?clip.hit:result.value==='0';
    render(ctx,(dir,size)=>{
      const angle=heading(dir),duel=!solo&&size===2&&Math.abs(Math.sin(angle))<.01;
      const scale=solo?2.35:duel?4.4:size===1?1.45:3.1;
      const unit=scale/2.6;
      ctx.save();
      if(!solo&&size===1){
        ctx.beginPath();ctx.rect(-67,-133,134,148);ctx.clip();
      }
      if(!solo)ctx.translate(duel?-Math.cos(angle)*clip.reach*unit*.5:0,size===1?-28:-70);
      if(duel){
        ctx.save();ctx.scale(Math.cos(angle)*unit,unit);
        target(ctx,{clip,distance:0,contact:0,release:0},(age-clip.flight)*1000,true,skin,hit,seconds*1000);
        ctx.restore();
      }
      const live=rig(dir,{cast},scale);
      if(enabled()&&age<0)sigil(ctx,live.tip.x,live.tip.y,unit*(7+13*cast),cast*.6,clip.color);
      drawSkin(ctx,live);
      if(age>=0){
        const release=rig(dir,{cast:ACTION_SAMPLING.castWindup},scale);
        burst(ctx,clip,age,angle,release.cast,unit,hit,enabled());
      }
      ctx.restore();
    },solo);
  });
  player.drawBase=(ctx,dir,pose)=>drawSkin(ctx,rig(dir,pose,2.35));
  player.canGuard=false;
  player.source='星辉法杖 · 实时渲染';
  player.summary='遗物施法 · 左右放大查看对练 · 动作试玩按 J 施放所选招式';
  player.createTarget=()=>sparring(skin,player.clips,player.clips,()=>true,enabled);
  pick.addEventListener('input',()=>player.setClips([staffClip(pick.value)]));
  return player;
}
