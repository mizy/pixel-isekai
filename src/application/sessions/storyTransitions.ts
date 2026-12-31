import { validSlot } from '../../saves';
import { sessionPort } from './ports';
import { COLOR, TILE, isInteriorId } from '../../data';
import { createArrival, endingButton, endingKeys, PrologueScene } from '../../scenes';
import { beginPrologue, completePrologue, decideEnding, type PrologueProgress } from '../../story';


export const storyTransitionsPort = sessionPort(
  ['npcs','openNpcDialogue','camera','pages','resetScene','areas', 'discardValley', 'world', 'motion', 'player', 'inDungeon', 'worldClock', 'focus', 'quests', 'story',
    'endingSel', 'audio', 'input', 'screenH', 'addToast', 'titleSel', 'pressed', 'resetRun', 'saveNow',
    'finishPrologue', 'leaveDungeon', 'clampPlayerToSpawn', 'enterEpilogue', 'backToTitle'],
  ['pauseConfirm', 'hintBarT', 'glitchT', 'prologueSeen', 'prologueMode', 'prologue', 'mode',
    'fadeIn', 'activeSlot'],
);

export function createStoryTransitions(
  session: ReturnType<typeof storyTransitionsPort>,
) {
  function startNewGame(slot: number): void {
    if (!validSlot(slot)) return;
    if (session.resetRun() === false) {
      session.addToast('怪物容量不足，无法开始新游戏', COLOR.red);
      return;
    }
    session.activeSlot = slot;
    session.prologue = PrologueScene();
    applyPrologue(beginPrologue());
    session.audio.unlock();
    session.audio.setMusic(false);
    session.saveNow();
  }

  function applyPrologue(progress: PrologueProgress) {
    session.prologueSeen = progress.prologueSeen;
    session.prologueMode = progress.prologueMode;
    session.mode = progress.mode;
  }

  function finishPrologue(skipped: boolean): void {
    const progress = completePrologue(skipped);
    const arrived=!!session.prologue?.arrival;
    session.prologue = null;
    applyPrologue(progress);
    session.fadeIn = arrived?0:1;
    session.hintBarT = arrived?0:10;
    session.worldClock.set(progress.day, progress.hours);
    session.glitchT = 0;
    session.audio.unlock();
    session.audio.setMusic(true);
    if(arrived){
      session.motion.relocate({x:2489,y:2502});
      session.camera.move(2489-240,2502-135);
      session.saveNow();
      const mira=session.npcs.find(n=>n.id==='mira');
      if(mira)session.openNpcDialogue(mira);
      return;
    }
    session.addToast('童年的断桥还差一笔 · 交互补绘，再去西北公会', COLOR.gold);
    session.audio.play('reset');
    session.saveNow();
  }

  function updatePrologue(dt: number): void {
    if (!session.prologue) {
      session.finishPrologue(false);
      return;
    }
    const scene=session.prologue;
    if(scene.arrival){
      const event=scene.arrival.update(dt,session.input,session.screenH);
      if(event==='finish')session.finishPrologue(false);
      else if(event==='paint'){
        session.pages.paint('bridge',0,()=>false,true);
        if(session.pages.drawn('bridge')){
          scene.arrival.state.checkpoint='after';
          session.audio.play('scroll');
          session.saveNow();
        }
      }else if(event==='save')session.saveNow();
      else if(event)session.audio.play(event);
      return;
    }
    scene.update(dt,session.input,(skipped,enterPainting)=>{
      if(!enterPainting)return session.finishPrologue(skipped);
      session.worldClock.set(1,20);
      scene.arrival=createArrival(session.world);
      session.saveNow();
    },session.screenH);
  }

  function backToTitle(): void {
    // collectSave 已使用地牢出口坐标。写入成功前保留房间、战斗和确认框。
    if (!session.saveNow()) return;
    if (session.inDungeon) session.leaveDungeon();
    else if (session.areas.id()==='faded-valley') session.discardValley();
    else if(isInteriorId(session.areas.id())){
      const visit=session.areas.inn();
      session.areas.reset();
      session.resetScene();
      if(visit)session.motion.teleport(visit.returnPos);
    }
    session.pauseConfirm = null;
    session.prologue = null;
    session.clampPlayerToSpawn();
    session.mode = 'title';
    session.focus.select('title', 0);
    session.audio.setMusic(false);
    session.audio.play('menu');
  }

  function clampPlayerToSpawn(): void {
    const tx = Math.floor(session.player.x / TILE);
    const tz = Math.floor(session.player.y / TILE);
    const kind = session.world.tileKindAt(tx, tz);
    if (
      session.world.circleBlocked(session.player.x, session.player.y, 5) ||
      kind === 'void' ||
      kind === 'water'
    ) {
      session.motion.relocate(session.world.playerSpawn);
    }
  }

  function enterEpilogue(): void {
    const next = session.quests.enterEpilogue();
    if (!next) return;
    session.story.enterEpilogue();
    session.mode = next.mode;
    session.fadeIn = 1;
    session.hintBarT = 10;
    session.audio.play('quest');
    session.addToast('第二章 · 从晨星镇东北的星界传送门前往失色河谷', COLOR.gold);
    session.addToast('第一页收笔了，可画布还在长——未钉住的边角夜里仍会起毛。', COLOR.cyan);
    session.addToast('镇民们说起明天时，好像多了点盼头。', COLOR.cyan);
    session.saveNow();
  }

  function updateEnding(): void {
    const decision = decideEnding(session.endingSel, {
      ...endingKeys((key) => session.pressed(key)),
      clicked: endingButton(session.input.takeClick()),
    });
    if (decision.selection !== session.endingSel) {
      session.focus.select('ending', decision.selection);
      session.audio.play('menu');
    }
    if (decision.action === 'epilogue') session.enterEpilogue();
    else if (decision.action === 'title') session.backToTitle();
  }

  return {
    startNewGame,
    finishPrologue,
    updatePrologue,
    backToTitle,
    clampPlayerToSpawn,
    enterEpilogue,
    updateEnding,
  };
}
