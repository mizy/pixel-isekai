import {dotFrames} from '../../assets';
import type {ActorSheets} from '../../assets';
import {drawActor} from './actors';
import {paintChapter} from './chapter-one';

// Background visitors never own quests, block the player or impersonate the receptionist.
const groups=Object.freeze([
  // Readers face the notices, leaving the centre of the board accessible.
  [48,121,11,'up'],[78,117,8,'up'],
  // A conversation beside the west table and a short queue beside the carpet.
  [89,199,12,'right'],[114,180,9,'down'],[136,200,10,'left'],
  [174,181,15,'up'],[174,212,14,'up'],[174,243,11,'up'],
  // Participants look across the map, with a separate pair by the rack.
  [258,160,3,'right'],[299,140,7,'down'],[339,164,12,'left'],[299,197,8,'up'],
  [355,211,13,'right'],[388,212,9,'left'],
  // Side tables, archive and the bench by the east wall.
  [84,258,7,'down'],[112,283,15,'left'],[65,307,12,'right'],[94,310,6,'up'],
  [338,275,14,'left'],[307,272,10,'right'],[452,153,11,'up'],[526,145,3,'up'],
  [418,237,9,'right'],[448,213,12,'down'],[448,265,13,'up'],[520,294,8,'right'],[551,294,15,'left'],
] as const);
type Point={x:number;y:number};
export function guildVisitors(sheets:ActorSheets|null,time:number,player?:Point,guests?:HTMLImageElement|null){
  return groups.map(([x,y,cell,dir],i)=>({
    x,y,paint(ctx:CanvasRenderingContext2D){
      ctx.save();
      if(player&&Math.abs(player.x-x)<17&&Math.abs(player.y-y)<32)ctx.globalAlpha*=.32;
      // Keep feet planted. Only speakers occasionally play a slow idle gesture.
      const cycle=(time+i*3.71)%13;
      const gesture=dir!=='up'&&cycle<3?1-Math.cos(cycle*Math.PI*2/3):0;
      if (guests && x===299 && y===140) {
        const dx=(player?.x??x)-x,dy=(player?.y??y)-y;
        const angle=Math.hypot(dx,dy)<64?Math.atan2(Math.abs(dx),dy):0;
        const key=(['norin-down','norin-se','norin-right','norin-ne','norin-up'] as const)[Math.round(angle*4/Math.PI)];
        const [u,v,w,h]=dotFrames[key].frame;
        ctx.translate(x,y);ctx.scale(dx<0?-1:1,1);
        ctx.drawImage(guests,u,v,w,h,-12,-35.7,24,38.4);
      }else drawActor(ctx,cell,x,y,{sheets,dir,time:i*.43+gesture*.28,phase:i*.43,stride:0,moving:false},.76+i%4*.028);
      ctx.restore();
    },
  }));
}

const work:Readonly<Record<string,string>>=Object.freeze({
  geln:'forge_strike',mira:'ledger_turn',luna:'read_explain',rosa:'wipe_table',pip:'seated_drink',
});
export function roomActivity(id:string,focus=false){
  return focus?({geln:'forge_cancel',rosa:'serve_tray',mira:'ledger_cancel',luna:'read_cancel'} as Record<string,string>)[id]??work[id]:work[id];
}
export function paintRoomActor(ctx:CanvasRenderingContext2D,sheets:ActorSheets|null,id:string,action:string,time:number,x:number,y:number){
  // SW strike contact on the existing anvil. The room owns the furniture and light.
  const smith=id==='geln';
  return !!action&&paintChapter(ctx,sheets,id,smith?'sw':id==='pip'?'left':'down',action,time,x,y,smith?.51:.425);
}
