import { COLOR, INTERIORS, type InteriorId } from '../../data';
import { INTERIOR_ART_LAYOUTS, createInteriorRoom } from '../../world';
import {atPassage} from './district';
import { sessionPort } from './ports';

export const innTravelPort=sessionPort([
  'quest','quests','say','saveNow','chronicle','areas','player','assets','motion','conversation','resetScene','camToPlayer','world','activeSlot',
  'collectSave','persistSnapshot','addToast','npcs','openNpcDialogue','exitInn','handleObject',
],['mode','bannerT','toasts','thought','fadeIn']);

type Point=Readonly<{x:number;y:number}>;

export function createInnTravel(s:ReturnType<typeof innTravelPort>) {
  const door=(id:InteriorId)=>s.world.objectInteractables.find(o=>o.id===INTERIORS[id].door);
  const art=(id:InteriorId)=>s.assets.roomArt?.[id]??(id==='moon-deer-tavern'?s.assets.innArt:undefined);
  function switchScene(point:Point) {
    s.resetScene();
    s.conversation.close();
    s.motion.teleport(point);
    s.camToPlayer(true);
    s.mode='play';
    s.toasts=[];
    s.thought=null;
    s.fadeIn=0;
    s.bannerT=0;
  }
  function validHome(p:Point,id:InteriorId) {
    const gate=door(id);
    return !!gate && Math.hypot(p.x-gate.x,p.y-gate.y)<=gate.r+4 && !s.world.circleBlocked(p.x,p.y,5);
  }
  function restoreInn(local:Point & {district?:string},home:Point,id:InteriorId='moon-deer-tavern'):boolean {
    if(!art(id))return false;
    const data=createInteriorRoom(id);
    const gate=door(id);
    if(!gate)return false;
    const returnPos=validHome(home,id)?{x:home.x,y:home.y}:{x:gate.x,y:gate.y};
    if(!validHome(returnPos,id) || !s.areas.enterInn({data,returnPos:Object.freeze(returnPos)},id))return false;
    if(id==='morningstar-guild'&&local.district&&s.assets.districtArt?.street&&s.assets.districtArt[local.district]){
      const district=s.chronicle.enter();
      if(district.set(local.district)){
        s.areas.changeRoom(district.data,district);
        switchScene(district.data.circleBlocked(local.x,local.y,5)?district.data.entry:local);
        return true;
      }
      district.dispose();
    }
    switchScene(data.circleBlocked(local.x,local.y,5)?data.entry:local);
    return true;
  }
  function saveTransition(enter:boolean,id:InteriorId) {
    if(s.activeSlot===null)return false;
    const {region:_,...snapshot}=s.collectSave(s.activeSlot);
    const [x,y]=INTERIOR_ART_LAYOUTS[id].entry;
    if(s.persistSnapshot(enter?{...snapshot,region:{id,x,y}}:snapshot))return true;
    s.addToast('保存失败 · 保留原地，请重试',COLOR.red);
    return false;
  }
  function enterInn(id:InteriorId='moon-deer-tavern'):boolean {
    if(s.mode!=='play'||s.areas.id()!=='world'||!validHome(s.player,id))return false;
    if(!art(id)){s.addToast(INTERIORS[id].name+'暂未开放 · 请重新加载',COLOR.red);return false;}
    if(!saveTransition(true,id))return false;
    const [x,y]=INTERIOR_ART_LAYOUTS[id].entry;
    return restoreInn({x,y},s.player,id);
  }
  function exitInn():boolean {
    const visit=s.areas.inn();
    if(s.mode!=='play'||!visit||visit.data.target(s.player)!=='exit'||!saveTransition(false,visit.id))return false;
    s.areas.leave(visit.id);
    switchScene(visit.returnPos);
    return true;
  }
  function interactInn(){
    const visit=s.areas.inn();
    if(!visit||s.mode!=='play')return;
    if(visit.district){
      const next=visit.district.door(s.player);
      if(!next){
        if(visit.district.aid(s.player))s.addToast('你驱走了史莱姆');
        return;
      }
      if(next.space==='hall')s.areas.changeRoom(createInteriorRoom(visit.id));
      else if(!s.assets.districtArt?.[next.space]||!visit.district.set(next.space)){
        s.addToast('街区资源未加载，请重试',COLOR.red);return;
      }
      switchScene(next);
      return;
    }
    if(visit.id==='morningstar-guild'&&atPassage(s.player)&&s.assets.districtArt?.street){
      const district=s.chronicle.enter();
      s.areas.changeRoom(district.data,district);
      switchScene(district.data.entry);
      return;
    }
    const target=visit.data.target(s.player);
    if(!target&&s.mode==='play'&&visit.id==='moon-deer-tavern'&&s.quest.errands?.tavern_lost_item==='ask_3'&&
      Math.hypot(s.player.x-36,s.player.y-215)<=21){
      s.say('旅人包',13,['在包带下面，露出一角月纹铜扣。'],()=>{
        if(s.quests.errands.event('tavern_lost_item','inspect_pack'))s.saveNow();
      });
      return;
    }
    if(!target || s.mode!=='play')return;
    if(target==='exit'){s.exitInn();return;}
    if(target==='board'||target==='anvil'){const original=s.world.objectInteractables.find(o=>o.id===target);if(original)s.handleObject(original);return;}
    const npc=s.npcs.find(n=>n.id===target);
    if(npc)s.openNpcDialogue(npc);
  }
  return {restoreInn,enterInn,exitInn,interactInn};
}
