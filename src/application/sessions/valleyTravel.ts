import { COLOR, ST, VALLEY, VALLEY_BRIDGE_MARK } from '../../data';
import { createValleyWorld } from '../../world';
import type { SaveData, RegionSave } from '../../saves';
import { sessionPort } from './ports';
import { present } from './battleFeedback';
import type { ValleyVisit } from './activeArea';
import { valleyGateIntent } from '../../ui';

export const valleyTravelPort = sessionPort(
  ['areas','quest','quests','flags','input','pressed','enterValley','assets','pages','player','world','activeSlot','collectSave','persistSnapshot',
    'motion','camToPlayer','populateValleyEncounter','resetScene','flight','conversation','entities','audio','addToast'],
  ['mode','fadeIn','hintBarT','pickups','toasts','thought','bannerT','cutsceneFlash'],
);

export function createValleyTravel(session: ReturnType<typeof valleyTravelPort>) {
  function prepareValley(returnPos: Readonly<{x:number;y:number}>, bridgeRestored=session.pages.has(VALLEY_BRIDGE_MARK)): ValleyVisit {
    const data = createValleyWorld(session.assets.tileset, bridgeRestored, session.assets.paving ?? undefined);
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
    session.flight.clear();
    session.pickups = [];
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
  function valleyExitPrompt(): boolean {
    const visit = session.areas.valley();
    return !!visit && Math.hypot(session.player.x-visit.data.query.exit.x,session.player.y-visit.data.query.exit.y)<26;
  }
  function discardValley(): boolean {
    const visit = session.areas.valley();
    if (!visit) return false;
    for (const m of visit.monsters) session.entities.releaseMonster(m);
    session.areas.leave(VALLEY.id);
    session.resetScene();
    session.flight.clear();
    session.pickups = [];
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
    const local = visit.data.query.circleBlocked(region.x,region.y,6) ? visit.data.query.entry : region;
    return activate(visit,local);
  }
  return { openValleyGate,updateValleyGate,enterValley, exitValley, valleyExitPrompt, prepareValley, restoreValley, discardValley };
}
