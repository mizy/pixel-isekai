import {type FramePose,assembleStory,type StoryFrame} from '../../animation';
import type { ActorSheets } from '../../assets';
import type { WorldSprite } from '../../graphics';
import type { SceneActorSnapshot } from './snapshot';

const activities:Readonly<Record<string,string>>=Object.freeze({
  roland:'guard_question',bain:'stand_guard',mira:'ledger_turn',luna:'read_explain',ranger:'watch',
  farmer:'hoe_soil',town_child:'ball_bounce',forest_hunter:'crouch_watch',ruins_scholar:'read_book',
  lily:'arrange_goods',balo:'count_goods',rosa:'wipe_table',vera:'gather',nico:'gather',
  tom:'talk',pip:'seated_chat',lake_watcher:'wait_line',aila:'rewrite_ready',
});
export function chapterActivity(id:string,moving:boolean,dir:string,dx:number,dy:number){
  const action=moving?(id==='tom'||id==='pip'?'walk_stroll':'walk'):activities[id];
  const near=!moving&&Math.hypot(dx,dy)<48;
  const view=near?['right','se','down','sw','left','nw','up','ne'][(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8]:dir;
  return {view,action};
}
export function appendResident(sheets:ActorSheets,actor:SceneActorSnapshot,id:string,time:number,
  hero:SceneActorSnapshot,layers:WorldSprite[],scale:number,expression?:FramePose['expression']){
  const anim=actor.animation;
  if(!sheets.chapter||anim.customClip||anim.flashT>0)return false;
  const {view,action}=chapterActivity(id,anim.moving,actor.facing,hero.x-actor.x,hero.y-actor.y);
  if(!action)return false;
  const take=sheets.chapter.motion(id,view,action,time+anim.phase);
  return appendMotion(assembleStory(sheets,take,expression),actor.id,actor.x,actor.y,layers,scale);
}
type Take=StoryFrame|undefined;
export function appendMotion(take:Take,id:string,px:number,py:number,layers:WorldSprite[],scale:number){
  if(!take?.frame?.length)return false;
  for(const [order,[index,a,b,c,d,u,v,alpha]] of take.frame.entries()){
    const [x,y,width,height]=take.cuts[index];
    const flip=a*d-b*c<0;
    const face=take.faces?.[index];
    layers.push({id:id+':motion:'+order, actorPart:face?undefined:true,texture:face?{source:face}:{source:take.sources?.[index]??take.image,frame:{x,y,width,height}},
      x:px+u*scale,y:py+v*scale,width:width*Math.hypot(a,b)*scale,height:height*Math.hypot(c,d)*scale,
      anchorX:0,anchorY:0,rotation:Math.atan2(flip?-b:b,flip?-a:a),mirrorX:flip,alpha,
      sortY:py-.0005+order*.00001});
  }
  return true;
}
