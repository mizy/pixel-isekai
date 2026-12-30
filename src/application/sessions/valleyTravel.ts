import { createPaperExit } from './paperExit';
import { STUDIO } from '../../data';
import { KNIGHT_MARK, COLOR, ST, VALLEY, VALLEY_BRIDGE_MARK } from '../../data';
import { createAtelierRoom, prepareAtelierArt, createValleyWorld } from '../../world';
import type { SaveData, RegionSave } from '../../saves';
import { sessionPort } from './ports';
import { present } from './battleFeedback';
import type { ValleyVisit } from './activeArea';
import { valleyGateIntent } from '../../ui';

export const valleyTravelPort = sessionPort(
  ['time','scratchCanvas','areas','quest','quests','flags','input','pressed','enterValley','assets','pages','player','world','activeSlot','collectSave','persistSnapshot',
    'motion','camToPlayer','populateValleyEncounter','resetScene','conversation','entities','audio','addToast'],
  ['mode','fadeIn','hintBarT','toasts','thought','bannerT','cutsceneFlash'],
);

export function createValleyTravel(session: ReturnType<typeof valleyTravelPort>) {
  function prepareValley(returnPos: Readonly<{x:number;y:number}>, bridgeRestored=session.pages.has(VALLEY_BRIDGE_MARK)): ValleyVisit {
    const data = createValleyWorld(session.assets.tileset, bridgeRestored, session.assets.paving ?? undefined,session.assets.env);
    // Region coordinates are never reinterpreted as first-page coordinates.
    if (data.query.circleBlocked(data.query.entry.x, data.query.entry.y, 6) ||
        data.query.circleBlocked(data.query.exit.x, data.query.exit.y, 6))
      throw new Error('失色河谷入口或出口不可通行');
    return { data, returnPos: Object.freeze({...returnPos}), monsters: [] };
  }
  function write(data: SaveData): boolean {
    if (session.activeSlot === null) return false;
    const saved=session.persistSnapshot(data);
    if (!saved) present(() => session.addToast('保存失败 · 保留原地，请重试', COLOR.red));
    return saved;
  }
  function activate(visit: ValleyVisit, local: Readonly<{x:number;y:number}>) {
    if (!session.areas.enterValley(visit)) return false;
    session.resetScene();
    session.conversation.close();
    session.motion.respawn(local);
    session.camToPlayer(true);
    session.mode = 'play';
    session.populateValleyEncounter();
    session.bannerT = 0;
    session.hintBarT = 10;
    session.fadeIn = 1;
    session.cutsceneFlash = false;
    session.thought = null;
    session.toasts = [];
    return true;
  }
  function canEnter(): boolean {
    const p=session.player;
    return session.areas.id()==='world' && session.quest.stage===ST.EPILOGUE && session.flags.epilogue &&
      session.activeSlot!==null && session.mode==='play' &&
      Math.hypot(p.x-session.world.portal.x,p.y-session.world.portal.y)<=50 &&
      !session.world.circleBlocked(p.x,p.y,6);
  }
  function openValleyGate(): boolean {
    if(!canEnter())return false;
    session.mode='valley_gate';
    return true;
  }
  function updateValleyGate(): void {
    const intent=valleyGateIntent(k=>session.pressed(k),session.input.takeClick());
    if(!intent)return;
    session.mode='play';
    if(intent==='enter')session.enterValley();
    else present(()=>session.audio.play('menu'));
  }
  function enterValley(): boolean {
    if (!canEnter() || session.activeSlot===null) return false;
    const point = { x: session.player.x, y: session.player.y };
    try {
      const visit = prepareValley(point);
      const local = visit.data.query.entry;
      const save = session.collectSave(session.activeSlot);
      const region: RegionSave = { id: VALLEY.id, x:local.x,y:local.y };
      // Prepare and persist the complete future snapshot BEFORE invalidating the current scene.
      if (!write({...save, quest:{...save.quest,portalUsed:true}, region})) return false;
      if (!activate(visit,local)) return false;
      session.quests.usePortal();
      present(() => session.addToast('失色河谷 · 先认清两岸与返程门', COLOR.gold));
      present(() => session.audio.play('quest'));
      return true;
    } catch {
      present(() => session.addToast('暂时无法打开失色河谷 · 原场景未改变', COLOR.red));
      return false;
    }
  }
  function prepareStudio(key:NonNullable<RegionSave['studio']>){
    const make=session.scratchCanvas;
    if(!session.assets.atelier||!make)return;
    const allocated:ReturnType<typeof make>[]=[];
    const dispose=()=>allocated.splice(0).forEach(c=>c.dispose());
    try{
      const room=createAtelierRoom(key);
      const art=prepareAtelierArt(room,session.assets.atelier,(w,h)=>{
        const surface=make(w,h);
        allocated.push(surface);
        const canvas=surface.get()?.canvas;
        if(!canvas)throw Error('画室画布不可用');
        return canvas;
      });
      const paper = key === 'gallery' ? createPaperExit(time =>
        session.areas.valley()?.studio?.room === room ? session.entities.paperAt(time - session.time) : undefined
      ) : undefined;
      return Object.freeze({room,art,paper,dispose});
    }catch{dispose();return;}
  }
  function crossStudio():boolean{
    const visit=session.areas.valley(),slot=session.activeSlot;
    if(!visit||slot===null||session.mode!=='play'||!session.quest.valleyChoice||!session.pages.has(KNIGHT_MARK))return false;
    const from=visit.studio?.room;
    const door=VALLEY.studio;
    if(!from&&Math.hypot(session.player.x-door.x,session.player.y-door.y)>=24)return false;
    const to=from?from.portalAt(session.player)?.to:'foyer';
    if(!to||to!=='valley'&&!session.pages.has(STUDIO[to].requires))return false;
    const studio=to==='valley'?undefined:prepareStudio(to);
    const point=to==='valley'?door:studio?.room.entryFrom(from?.key??'valley');
    if(!point||(studio?.room??visit.data.query).circleBlocked(point.x,point.y,6)){
      studio?.dispose();
      present(()=>session.addToast('画室暂不可用 · 仍在原地',COLOR.red));
      return false;
    }
    const region:RegionSave={id:VALLEY.id,x:point.x,y:point.y,...(to==='valley'?{}:{studio:to})};
    try{
      if(!write({...session.collectSave(slot),region})||!session.areas.changeStudio(visit,studio)){
        studio?.dispose();return false;
      }
    }catch{studio?.dispose();return false;}
    for(const monster of visit.monsters)session.entities.releaseMonster(monster);
    session.resetScene();
    session.motion.respawn(point);
    session.camToPlayer(true);
    session.fadeIn=.5;
    if(!studio)session.populateValleyEncounter();
    present(()=>session.addToast(to==='valley'?'失色河谷 · 东岸':'遗忘画室 · '+STUDIO[to].title,COLOR.cyan));
    return true;
  }
  function valleyExitPrompt(): boolean {
    const visit = session.areas.valley();
    return !!visit && !visit.studio && Math.hypot(session.player.x-visit.data.query.exit.x,session.player.y-visit.data.query.exit.y)<26;
  }
  function discardValley(): boolean {
    const visit = session.areas.valley();
    if (!visit) return false;
    for (const m of visit.monsters) session.entities.releaseMonster(m);
    session.areas.leave(VALLEY.id);
    session.resetScene();
    session.conversation.close();
    session.motion.respawn(visit.returnPos);
    session.camToPlayer(true);
    return true;
  }
  function exitValley(): boolean {
    const visit = session.areas.valley();
    if (!visit || session.activeSlot === null || session.mode !== 'play' || !valleyExitPrompt()) return false;
    try {
      const { region: _region, ...save } = session.collectSave(session.activeSlot);
      if (!write(save)) return false;
      discardValley();
      session.mode='play'; session.fadeIn=0.7; session.toasts=[];
      present(() => session.addToast('你回到了第一页的星界传送门', COLOR.cyan));
      return true;
    } catch {
      present(() => session.addToast('暂时无法返回 · 原场景未改变', COLOR.red));
      return false;
    }
  }
  // A load uses the same prepared geometry but does not debit, re-save or replay entrance dialogue.
  function restoreValley(visit: ValleyVisit, region: RegionSave): boolean {
    if(region.studio){
      const studio=session.pages.has(KNIGHT_MARK)&&prepareStudio(region.studio);
      if(studio){
        const point=studio.room.circleBlocked(region.x,region.y,6)?studio.room.entryFrom(STUDIO[region.studio].back):region;
        if(point)return activate({...visit,studio},point);
      }
      return activate(visit,VALLEY.studio);
    }
    const local = visit.data.query.circleBlocked(region.x,region.y,6) ? visit.data.query.entry : region;
    return activate(visit,local);
  }
  return { crossStudio,openValleyGate,updateValleyGate,enterValley, exitValley, valleyExitPrompt, prepareValley, restoreValley, discardValley };
}
