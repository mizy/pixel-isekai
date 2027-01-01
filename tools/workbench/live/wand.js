import { ACTIVE_SKILL_BY_ID, ACTION_SAMPLING, FROST_RADIUS, heavyPower } from '../../../src/data/index.ts';
import { sampleActorRig, sampleHeroCast, drawSkin } from '../../../src/animation/index.ts';
import { sigil } from '../../../src/effects/index.ts';
import { heroSheets,resident } from './actors.js';
import { chargeLight } from '../../../src/animation/index.ts';
import { lightOrb } from './light-orb.js';
import { fireball,rangedGroup } from './finishers.js';
import { timeline } from './controls.js';
import { sparringPartner } from './pursuit.js';
import { sparring } from './sparring.js';
import { formName } from './sword-templates.js';
import { weaponBranch } from './weapon-branches.js';
import { target } from '../../art/one-hand/feedback.js';

const heading=dir=>['right','se','down','sw','left','nw','up','ne'].indexOf(dir)*Math.PI/4;
export function staffClip(id,stage=0){
  const neutral=id==='neutral',skill=neutral?{windup:.14,presentation:'neutral',color:'#a6deff'}:ACTIVE_SKILL_BY_ID[id],ice=id==='frost',last=ice||stage===2;
  const hitAt=ice?skill.windup:[skill.windup,.11,.24][stage];
  const flight=ice?0:[.16,.17,.27][stage];
  const dur=hitAt+(ice?.52:flight+(last?.4:.15));
  const name=ice?formName(id):neutral?['光弹','双重光弹','魔力爆发'][stage]:['引火','追焰','爆炎火球'][stage];
  return {id:'cut'+stage,stage,kind:'wand',name,spell:skill.presentation,
    duration:dur,dur,hitAt,flight,reach:ice?FROST_RADIUS-6:114,
    radius:ice?FROST_RADIUS:last?65:0,distance:0,recoil:last&&!ice?24:0,trait:{hold:0},color:skill.color,
    reaction:last?3:2,tier:stage,last};
}
export function wandHeavy(id){
  const ice=id==='frost',step=staffClip(id,ice?0:2);
  const profile={seconds:ice?.7:.84,name:ice?'霜裂冰环':id==='neutral'?'天降光球':'烈日爆炎'};
  return {profile,
    prepare(elapsed){return {...step,charging:true,power:Math.min(1,elapsed/profile.seconds)}},
    release(elapsed){
      const power=heavyPower(profile,elapsed);
      if(!power)return;
      const sky=id==='neutral',flight=sky?.42:step.flight;
      const dur=step.dur-step.hitAt+.08+flight-step.flight;
      return {...step,sky,flight,chargeTime:elapsed,heavy:true,power,name:profile.name,tier:2,hitAt:.08,dur,duration:dur,
        radius:step.radius*(1+.42*power),recoil:step.recoil*(1+power)};
    }};
}
const chain=id=>id!=='frost'?[0,1,2].map(i=>staffClip(id,i)):[staffClip(id)];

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
    (clip.spell==='neutral'?lightOrb:fireball)(c,clip,age,angle,{x:tip.x/unit,y:tip.y/unit},light);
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
    return resident(a.cell);
  })]);
  function rig(dir,pose,scale){
    const i=Number(role.value)-1;
    const sheets=i<0?hero:others[i];
    return sampleActorRig(sheets,row.cast[i]?.cell??0,{dir:'down',phase:0,time:0,aimAngle:heading(dir),
      starStaff:pick.value==='neutral'?'neutral':ACTIVE_SKILL_BY_ID[pick.value].presentation,...pose},{x:0,y:0},scale).live;
  }
  const player=timeline(ui,chain(pick.value),(ctx,clip,t,solo)=>{
    const seconds=t*clip.dur,age=seconds-clip.hitAt;
    const start=clip.heavy?.88*clip.power:0;
    const cast=clip.charging?ACTION_SAMPLING.castWindup*(.88+.035*Math.sin(clip.clock*7))*clip.power:
      age<0?sampleHeroCast(0,-age*(1-start),clip.hitAt):sampleHeroCast(ACTION_SAMPLING.releaseSeconds-age);
    const hit=solo?clip.hit:result.value==='0';
    render(ctx,(dir,size)=>{
      const angle=clip.heading??heading(dir),duel=!solo&&size===2&&Math.abs(Math.sin(angle))<.01;
      const scale=solo?2.35:duel?3.8:size===1?1.45:3.1;
      const unit=scale/2.6;
      ctx.save();
      if(!solo&&size===1){
        ctx.beginPath();ctx.rect(-67,-133,134,148);ctx.clip();
      }
      if(!solo)ctx.translate(duel?-Math.cos(angle)*clip.reach*unit*.5:0,size===1?-28:-70);
      if(duel){
        ctx.save();ctx.scale(Math.cos(angle)*unit,unit);
        const part={clip,distance:0,contact:0,release:0},elapsed=(age-clip.flight)*1000;
        if(clip.flight)rangedGroup(ctx,part,elapsed,skin,hit,seconds*1000);
        else target(ctx,part,elapsed,true,skin,hit,seconds*1000);
        ctx.restore();
      }
      const live=rig(dir,{cast,aimAngle:angle},scale);
      if(enabled()&&age<0)sigil(ctx,live.tip.x,live.tip.y,unit*(7+13*cast),clip.charging?(clip.clock*.43)%1:cast*.6,clip.color);
      drawSkin(ctx,live);
      if(clip.charging&&enabled())chargeLight(ctx,live.tip,unit,clip.power,clip.color,clip.clock,'wand',angle);
      if(clip.sky&&age<0)burst(ctx,clip,age,angle,live.tip,unit,hit,enabled());
      if(clip.charging&&clip.spell==='neutral'){
        burst(ctx,{...clip,sky:true,radius:clip.radius*(1+.42*clip.power)},0,angle,live.tip,unit,hit,enabled());
      }else if(clip.shot?!clip.shot.paint:age>=0){
        const release=rig(dir,{cast:ACTION_SAMPLING.castWindup,aimAngle:angle},scale);
        const paint=(pen,elapsed,fx)=>burst(pen,clip,elapsed,angle,release.cast,unit,hit,fx);
        if(clip.shot)clip.shot.paint=paint;
        else paint(ctx,age,enabled());
      }
      ctx.restore();
    },solo);
  });
  player.drawBase=(ctx,dir,pose)=>drawSkin(ctx,rig(dir,pose,2.35));
  player.canGuard=false;
  player.source='星辉法杖 · 实时渲染';
  player.heavy=()=>wandHeavy(pick.value);
  Object.defineProperty(player,'summary',{get:()=>player.clips.map(c=>c.name).join(' → ')+' · 左右放大查看对练 · 自动索敌 · 长按 J 松手重击'});
  player.createTarget=()=>sparring(skin,player.clips,player.clips,()=>true,enabled);
  pick.addEventListener('input',()=>player.setClips(chain(pick.value)));
  return player;
}
