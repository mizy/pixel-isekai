import {advanceIndoorLife} from './residentLife';
import type { FighterPort } from './fighterPort';
import { present } from './battleFeedback';
import { sessionPort } from './ports';
import { THROW_HOLD,moonlit,onLake,COLOR,interiorAtDoor, H, TILE, W, WORLD } from '../../data';
import { ST } from '../../story';
import { movementVector } from '../../input';
import { equipmentSpeed } from './playerCreation';
import { protectsStarterBridge } from './pages';

export const movementPort = sessionPort(
  ['life','speech','sceneGeneration','physics','canUseProp','simTick','activeMonsters','useProp','interactInn','actions','areas','valley','valleyExitPrompt','exitValley','interactValleyStory','updateValleyGuard','inDungeon','day','hours','pages','inventory','attention', 'questTargetPos', 'flight', 'quest', 'flags', 'jump', 'dash', 'camera', 'pendingSkill', 'motion', 'player', 'dungeon',
    'equipment', 'worldClock', 'toasts', 'pendingIncome', 'focus', 'pauseSel', 'resetScene',
    'audio', 'interactables', 'cam', 'input', 'addToast', 'pressed', 'saveNow', 'vitals',
    'updateWorldAmbient', 'burst', 'cooldowns', 'activeCollision', 'regionName', 'down',
    'stepBonus', 'mpRegenRate', 'onNewDay', 'tickPlayerTimers', 'updateStrongholdEconomy',
    'drinkPotion', 'nearbyInteractions', 'selectInteraction', 'updateCombat',
    'handleCombatInputs', 'movePlayer', 'guardWorldEdge', 'updateExploration', 'updateNpcs',
    'updateMonsters', 'updatePickups', 'updateProjectiles', 'debugCamPos', 'dungeonExitPrompt',
    'exitDungeon', 'updateDungeonMonsters'],
  ['pauseConfirm', 'bannerT', 'hintBarT', 'mode'],
);

export function createMovement(
  session: ReturnType<typeof movementPort>,
) {
  /** 未登记的新人靠近世界边缘时，卫兵·罗兰会拦住并提醒先去找米拉（不是硬性空气墙） */
  function guardWorldEdge(): void {
    if (session.quest.stage !== ST.WAKE) return;
    const p = session.player;
    const margin = 7.2 * TILE;
    const nearEdge =
      p.x < margin ||
      p.y < margin ||
      p.x > WORLD - margin ||
      p.y > WORLD - margin ||
      session.regionName() === '世界边缘';
    if (!nearEdge) return;
    session.motion.relocate({
      x: Math.max(margin, Math.min(WORLD - margin, p.x)),
      y: Math.max(margin, Math.min(WORLD - margin, p.y)),
    });
    present(() => session.addToast(
      '卫兵·罗兰拦住你：「世界边缘不是新人该去的——先去西北边蓝顶的公会找米拉登记！」',
      COLOR.gold,
    ));
    present(() => session.addToast('你退了回来。……这地方连边缘都像没画完。', COLOR.textDim));
  }

  const {movePlayer, tickPlayerTimers: advanceTimers} = createFighterMovement(session);
  function tickPlayerTimers(dt:number):void {
    if (!advanceTimers(dt)) return;
    if (session.bannerT > 0) session.bannerT = Math.max(0, session.bannerT - dt);
    session.hintBarT = Math.max(0, session.hintBarT - dt);
    const anyKey =
      session.pressed('j') ||
      session.pressed('k') ||
      session.pressed('l') ||
      session.pressed('u') ||
      session.pressed('e') ||
      session.pressed('space') ||
      session.pressed('h') ||
      session.pressed('f') ||
      session.pressed('b') ||
      session.pressed('tab') ||
      session.pressed('escape') ||
      session.pressed('p') ||
      session.down('w') ||
      session.down('s') ||
      session.down('a') ||
      session.down('d') ||
      session.down('arrowup') ||
      session.down('arrowdown') ||
      session.down('arrowleft') ||
      session.down('arrowright') ||
      session.down('shift');
    if (anyKey) session.hintBarT = Math.min(1,session.hintBarT);
  }

  // One context-sensitive action. Tap on release, or throw as soon as
  // the hold threshold is reached. Only a continuous press may complete.
  let held: {target:number;scene:typeof session.physics; epoch:number; tick:number; seconds:number}|undefined;
  function propGesture(dt:number,pressed=false) {
    const epoch=session.input.cancelEpoch?.('e') ?? 0;
    if(!pressed&&!held)return;
    const target=session.physics?.propOptions(session.player,session.activeCollision().isSolidAt)?.body.id;
    if(pressed)held=target===undefined?undefined:{target,scene:session.physics,epoch,tick:session.simTick,seconds:0};
    if(!held)return;
    if(held.target!==target || held.scene!==session.physics || held.epoch!==epoch || session.simTick-held.tick>1 || !session.canUseProp?.()) {
      held=undefined;
      return;
    }
    held.tick=session.simTick;
    const down=session.down('e') || session.down('space');
    held.seconds+=dt;
    if(down && held.seconds<THROW_HOLD)return;
    held=undefined;
    session.useProp(down?'throw':'kick');
  }

  function advanceDay(dt:number){
    // L6：14 秒 / 游戏小时（约 5.6 分钟一天）；跨过 24:00 进入下一天
    if (session.worldClock.advance(dt)) {
      const protect = protectsStarterBridge(session.quest.stage, session.flags.firstKill);
      if (session.pages.midnight(protect)) present(() => session.addToast('午夜 · 未定稿的笔迹褪去了'));
      if(protect && session.pages.has('wet_bridge'))
        present(() => session.addToast('初次试笔的桥仍在 · 先完成首战', COLOR.textDim));
      session.onNewDay();
    }
  }
  function updatePlay(dt: number): void {
    session.updateWorldAmbient(dt);
    // 丢弃探索态里的画布点击，避免之后打开对话/交易时被误当成一次点击
    session.input.takeClick();
    advanceDay(dt);
    if(onLake(session.player.x,session.player.y)&&session.player.y<1088&&!moonlit(session.day,session.hours)){
      session.motion.teleport({x:3080,y:1096});
      session.pages.clear();
      present(() => session.addToast('月色褪去，浪花将你送回岸边。'));
    }
    session.pages.advance(dt,session.player);
    session.tickPlayerTimers(dt);
    const a = session.attention;
    const p = session.player;
    const target = session.inDungeon ? null : session.questTargetPos();
    const goal = session.quest.stage + (target?.label ?? '');
    const distance = target ? Math.hypot(p.x-target.x,p.y-target.y) : Infinity;
    if (goal !== a.goal || distance < a.best - 24 || session.hintBarT >= 9.8) {
      a.goal = goal;
      a.best = distance;
      a.idle = 0;
    } else a.idle += dt;
    const fighting = p.attackT > 0 || p.hurtT > 0 || p.castT > 0 || p.comboT > 0;
    a.combat = Math.max(0, Math.min(1, a.combat + dt * (fighting ? 6 : -0.35)));

    session.updateStrongholdEconomy();
    if (
      session.bannerT <= 0 &&
      !session.toasts.length &&
      session.pendingIncome.length
    ) {
      const { name, gained, count } = session.pendingIncome.shift()!;
      const detail = count > 1 ? ` ${count} 次\n每次 ${gained}` : `\n${gained}`;
      present(() => session.addToast(`${name} · 据点产出${detail}`, '#b9b2ff'));
    }

    // 按键：面板 / 暂停 / 药水
    if (session.pressed('b') || session.pressed('tab')) {
      session.mode = 'panel';
      present(() => session.audio.play('menu'));
      return;
    }
    if (session.pressed('escape') || session.pressed('p')) {
      session.saveNow();
      session.mode = 'pause';
      session.focus.select('pause', 0);
      session.pauseConfirm = null;
      present(() => session.audio.play('menu'));
      return;
    }
    if (session.pressed('h')) session.drinkPotion();

    if(undoWound())return;
    // 交互
    if (session.pressed('e') || session.pressed('space')) {
      const target = session.nearbyInteractions()[0];
      if (target) {
        if (!session.selectInteraction(target)) return;
        if(interiorAtDoor(target.id))return;
        if (session.mode !== 'play') return;
      } else propGesture(dt,true);
    } else propGesture(dt);
    session.updateCombat(dt);
    session.handleCombatInputs();
    session.movePlayer(dt);
    session.guardWorldEdge();
    session.updateExploration(dt);
    // 未置办齐行头就出镇：反复提醒回去补齐（不拦路，但与 J/K 拦截一致）
    if (
      (session.quest.stage === ST.GEAR || session.quest.stage === ST.REPORT) &&
      session.regionName() !== '晨星镇' &&
      session.regionName() !== '世界边缘'
    ) {
      present(() => session.addToast(
        '还没置办齐行头——回晨星镇找格伦（短剑）/莉莉（旧冒险装）/露娜（火球）补齐，米拉才给清剿委托。',
        COLOR.gold,
      ));
    }

    session.updateNpcs(dt);
    session.physics?.track(session.activeMonsters());
    session.updateMonsters(dt);
    session.updatePickups(dt);
    session.updateProjectiles(dt);

    // 月光草刷新
    for (const it of session.interactables) {
      if (it.kind === 'herb' && !it.herbActive) {
        it.herbTimer = (it.herbTimer ?? 0) - dt;
        if ((it.herbTimer ?? 0) <= 0) {
          it.herbActive = true;
          present(() => session.burst(it.x, it.y - 4, '#b8ffd0', 6));
        }
      }
    }

    // 相机
    const targetCamX = session.debugCamPos
      ? session.debugCamPos.x
      : Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    const targetCamY = session.debugCamPos
      ? session.debugCamPos.y
      : Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    if (session.debugCamPos) {
      session.camera.move(targetCamX, targetCamY);
    } else {
      const k = 1 - Math.exp(-dt * 8);
      session.camera.move(targetCamX, targetCamY, k);
    }
  }

  function undoWound(){
    if(session.pages.canUndo() && (session.pressed('e')||session.pressed('space'))){
      const frame=session.pages.undo(()=>session.inventory.spend({ink:1}));
      if(frame){
        session.motion.teleport(frame);
        session.vitals.heal(Math.max(0,frame.hp-session.player.hp));
        present(() => session.addToast('撤销 · 伤势与位置已恢复'));
        session.saveNow();
        return true;
      }
    }
    return false;
  }

  function updateDungeonPlay(dt: number): void {
    if (!session.dungeon) {
      session.areas.reset();
      session.flight.clear();
      session.resetScene();
      session.mode = 'play';
      return;
    }
    session.updateWorldAmbient(dt);
    session.input.takeClick();
    session.pages.advance(dt,session.player);
    session.tickPlayerTimers(dt);

    if (session.pressed('b') || session.pressed('tab')) {
      session.mode = 'panel';
      present(() => session.audio.play('menu'));
      return;
    }
    if (session.pressed('escape') || session.pressed('p')) {
      session.saveNow();
      session.mode = 'pause';
      session.focus.select('pause', 0);
      session.pauseConfirm = null;
      present(() => session.audio.play('menu'));
      return;
    }
    if (session.pressed('h')) session.drinkPotion();

    if(undoWound())return;
    if (session.pressed('e') || session.pressed('space')) {
      if(session.dungeonExitPrompt()) {session.exitDungeon(true);return;}
      propGesture(dt,true);
    } else propGesture(dt);
    session.updateCombat(dt);
    session.handleCombatInputs();
    session.movePlayer(dt);
    session.physics?.track(session.activeMonsters());
    session.updateDungeonMonsters(dt);
    session.updatePickups(dt);
    session.updateProjectiles(dt);

    const d = session.dungeon.data;
    const p = session.player;
    const maxX = Math.max(0, d.width - W);
    const maxY = Math.max(0, d.height - H);
    const k = 1 - Math.exp(-dt * 8);
    session.camera.move(Math.max(0, Math.min(maxX, p.x - W / 2)), Math.max(0, Math.min(maxY, p.y - H / 2)), k);
  }

  function updateInnPlay(dt:number):void {
    const visit=session.areas.inn();
    if(!visit)return;
    if(visit.district)advanceDay(dt);
    else if(session.life)advanceIndoorLife(session,visit.id,dt);
    visit.district?.advance(dt,session.player,session.hours);
    session.updateWorldAmbient(dt);
    session.input.takeClick();
    session.tickPlayerTimers(dt);
    if(session.pressed('escape')||session.pressed('p')){
      session.saveNow();session.mode='pause';session.focus.select('pause',0);
      session.pauseConfirm=null;session.audio.play('menu');return;
    }
    if(session.pressed('b')||session.pressed('tab')){
      session.mode='panel';session.audio.play('menu');return;
    }
    if(session.pressed('e')||session.pressed('space')){session.interactInn();return;}
    session.movePlayer(dt);
  }

  function updateValleyPlay(dt: number): void {
    if (!session.valley) return;
    session.updateWorldAmbient(dt);
    session.input.takeClick();
    // Home calendar, anchors, fog, NPCs and NPC routines are frozen during a valley visit.
    session.pages.advance(dt,session.player);
    session.tickPlayerTimers(dt);
    if (session.pressed('b') || session.pressed('tab')) {
      session.mode='panel'; session.audio.play('menu'); return;
    }
    if (session.pressed('escape') || session.pressed('p')) {
      session.saveNow(); session.mode='pause'; session.focus.select('pause',0);
      session.pauseConfirm=null; session.audio.play('menu'); return;
    }
    if (session.pressed('h')) session.drinkPotion();
    if (undoWound()) return;
    if (session.pressed('e') || session.pressed('space')) {
      if(session.valleyExitPrompt()){session.exitValley();return;}
      if(session.interactValleyStory())return;
      propGesture(dt,true);
    } else propGesture(dt);
    session.updateCombat(dt);
    session.handleCombatInputs();
    session.movePlayer(dt);
    session.physics?.track(session.activeMonsters());
    session.updateValleyGuard(dt);
    if(session.mode!=='play')return;
    session.updateProjectiles(dt);
    const {width,height}=session.areas.bounds(), p=session.player;
    session.camera.move(Math.max(0,Math.min(width-W,p.x-W/2)),Math.max(0,Math.min(height-H,p.y-H/2)),1-Math.exp(-dt*8));
  }

  function dungeonExitPrompt(): boolean {
    if (!session.dungeon) return false;
    return (
      Math.hypot(
        session.player.x - session.dungeon.data.exit.x,
        session.player.y - session.dungeon.data.exit.y,
      ) < 26
    );
  }
  return { guardWorldEdge, movePlayer, tickPlayerTimers, updatePlay, updateInnPlay, updateDungeonPlay, updateValleyPlay, dungeonExitPrompt };
}

export function createFighterMovement(session: FighterPort<
    'actions' | 'activeCollision' | 'cooldowns' | 'dash' | 'down' | 'equipment'
    | 'input' | 'jump' | 'motion' | 'mpRegenRate' | 'pendingSkill' | 'player'
    | 'stepBonus' | 'vitals'
  >) {
  function movePlayer(dt: number): void {
    const p = session.player;
    if (session.pendingSkill || session.jump || session.dash) {
      session.motion.stop();
      return;
    }
    const { x: mx, y: my } = movementVector(k => session.down(k), session.input.axis());
    if (!mx && !my) {
      session.motion.stop();
      return;
    }
    session.motion.walk(session.activeCollision(), mx, my, {
      sprint: session.input.isSprinting(),
      boots: equipmentSpeed(session.equipment.boots, session.equipment.kit),
      stepBonus: session.stepBonus(),
      attacking: p.attackT > 0 || !!session.actions.charging || session.actions.shield === 'guard',
    }, dt);
  }

  function tickPlayerTimers(dt: number): boolean {
    if (!session.cooldowns.active() || !session.vitals.active() || !session.motion.advanceProtection(dt)) return false;
    session.cooldowns.advance(dt);
    session.motion.advanceTimers(dt);
    session.actions?.advanceKick?.(dt);
    session.vitals.regenerate(dt, session.mpRegenRate());
    return true;
  }
  return { movePlayer, tickPlayerTimers };
}
