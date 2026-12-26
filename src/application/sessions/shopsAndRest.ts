import { replaceField, type Change } from '../settlements/settle';
import { RECIPES, planCraft } from '../../crafting';
import type { DialogueLine } from '../../data';
import {
  COLOR,
  H,
  MAX_REFINE,
  W,
  WORLD,
  resolveWeaponStats,
  type StrongholdId,
  type WeaponDef,
} from '../../data';
import { advanceDialogue } from '../../dialogue';
import { RESOURCE, SOURCE, quoteAction, type Action, type Economy } from '../../economy';
import { getQuestView } from '../../quests';
import { ST } from '../../story';
import * as UI from '../../ui';
import { OUTFIT_PRICE, SWORD_PRICE } from './rules';
import type { PlayState } from './state';

export function createShopsAndRest(
  session: Pick<
    PlayState,
    | 'input'
    | 'pauseConfirm'
    | 'pauseSel'
    | 'pressed'
    | 'audio'
    | 'backToTitle'
    | 'mode'
    | 'addToast'
    | 'quest'
    | 'equipment'
    | 'hasAdventurerOutfit'
    | 'items'
    | 'ownedWeapons'
    | 'levels'
    | 'side'
    | 'tide'
    | 'strongholds'
    | 'economy'
    | 'saveNow'
    | 'shopMsg'
    | 'transact'
    | 'forgeSel'
    | 'forgeMsg'
    | 'weaponDef'
    | 'sideGoal'
    | 'deathT'
    | 'updateWorldAmbient'
    | 'player'
    | 'projectiles'
    | 'deathInDungeon'
    | 'inDungeon'
    | 'dungeon'
    | 'resetDungeonMonsters'
    | 'camToPlayer'
    | 'fadeIn'
    | 'resetScene'
    | 'world'
    | 'reviveFxT'
    | 'flags'
    | 'setThought'
    | 'cam'
    | 'thought'
    | 'panelMsgT'
    | 'panelMsg'
    | 'toasts'
    | 'floaters'
    | 'particles'
    | 'arcFx'
    | 'shakeT'
    | 'shakeMag'
    | 'glitchT'
    | 'dialogue'
    | 'closeDialogue'
    | 'cutsceneFlash'
    | 'shopNpc'
  >,
  commit: (changes: readonly Change[]) => boolean,
) {
  function updatePause(): void {
    const click = session.input.takeClick();
    const choice = click && UI.pauseChoiceAt(click.x, click.y, session.pauseConfirm !== null);
    if (choice !== null) {
      if (session.pauseConfirm !== null) session.pauseConfirm = choice === 1 ? 1 : 0;
      else session.pauseSel = choice;
    }
    // 返回标题二次确认（M5）
    if (session.pauseConfirm !== null) {
      if (session.pressed('escape') || session.pressed('p')) {
        session.pauseConfirm = null;
        session.audio.play('menu');
        return;
      }
      if (
        session.pressed('w') ||
        session.pressed('arrowup') ||
        session.pressed('s') ||
        session.pressed('arrowdown') ||
        session.pressed('a') ||
        session.pressed('arrowleft') ||
        session.pressed('d') ||
        session.pressed('arrowright')
      ) {
        session.pauseConfirm = session.pauseConfirm === 0 ? 1 : 0;
        session.audio.play('menu');
        return;
      }
      if (choice !== null || session.pressed('enter') || session.pressed('space')) {
        if (session.pauseConfirm === 1) {
          session.backToTitle();
        } else {
          session.pauseConfirm = null;
          session.audio.play('menu');
        }
      }
      return;
    }
    if (session.pressed('escape') || session.pressed('p')) {
      session.mode = 'play';
      session.audio.play('menu');
      return;
    }
    if (session.pressed('w') || session.pressed('arrowup')) {
      session.pauseSel = (session.pauseSel + 3) % 4;
      session.audio.play('menu');
    }
    if (session.pressed('s') || session.pressed('arrowdown')) {
      session.pauseSel = (session.pauseSel + 1) % 4;
      session.audio.play('menu');
    }
    if (choice !== null || session.pressed('enter') || session.pressed('space')) {
      if (session.pauseSel === 0) {
        session.mode = 'play';
        session.audio.play('menu');
      } else if (session.pauseSel === 1) {
        session.mode = 'help';
        session.audio.play('menu');
      } else if (session.pauseSel === 2) {
        const on = session.audio.toggle();
        session.audio.play('menu');
        if (on) session.addToast('音效已开启', COLOR.cyan);
      } else {
        session.pauseConfirm = 0;
        session.audio.play('menu');
      }
    }
  }

  function economy(anchorId?: StrongholdId): Economy {
    const reserve =
      session.quest.stage === ST.GEAR
        ? (session.equipment.sword ? 0 : SWORD_PRICE) + (session.hasAdventurerOutfit() ? 0 : OUTFIT_PRICE)
        : 0;
    return {
      items: { ...session.items },
      ownedWeapons: [...session.ownedWeapons],
      levels: { ...session.levels },
      reserve,
      stage: session.quest.stage,
      side: session.side,
      pondUnderAttack: session.tide.active && session.tide.strongholdId === 'pond',
      anchor: anchorId ? { ...session.strongholds[anchorId] } : undefined,
    };
  }

  function transact(action: Action, anchorId?: StrongholdId): string {
    const { next, error, result } = quoteAction(session.economy(anchorId), action);
    if (!next) {
      session.audio.play('menu');
      return error;
    }
    const changes: Change[] = [
      replaceField(session, 'items', next.items),
      replaceField(session, 'levels', next.levels),
      replaceField(session, 'ownedWeapons', next.ownedWeapons),
      replaceField(session, 'side', next.side),
    ];
    if (next.equip) changes.push(replaceField(session.equipment, 'weapon', next.equip));
    if (anchorId && next.stability !== undefined)
      changes.push(replaceField(session.strongholds[anchorId], 'stability', next.stability));
    if (!commit(changes)) return '交易状态已变化，请重试';
    session.audio.play('trade');
    session.saveNow();
    return result;
  }

  function updateShop(): void {
    const click = session.input.takeClick();
    const S = UI.SHOP_UI;
    if (
      session.pressed('escape') ||
      session.pressed('p') ||
      session.pressed('e') ||
      (click && (click.x < S.px || click.x > S.px + S.pw || click.y < S.py || click.y > S.py + S.ph))
    ) {
      session.mode = 'play';
      session.audio.play('menu');
      return;
    }
    const actions: Action[] = [
      { kind: 'potion' },
      { kind: 'sell', item: 'gel' },
      { kind: 'sell', item: 'ear' },
      { kind: 'sell', item: 'herb' },
    ];
    for (const [i, action] of actions.entries()) {
      const y = S.rowY0 + i * S.rowStep;
      if (
        session.pressed(String(i + 1)) ||
        (click && click.x >= S.px + 14 && click.x <= S.px + S.pw - 14 && click.y >= y && click.y < y + S.rowH)
      ) {
        session.shopMsg = session.transact(action);
        return;
      }
    }
  }

  function openForge(): void {
    session.forgeSel = session.side === 'forge' ? 5 : 0;
    session.forgeMsg = '';
    session.mode = 'forge';
    session.audio.play('menu');
  }

  function sideGoal(): string {
    return getQuestView(session.side, session.quest.stage, session.strongholds.pond.captured);
  }

  function forgeView(): UI.ForgeView {
    const { tip, action, quote: q } = planCraft(session.economy(), session.forgeSel);
    const rows = (Object.keys(q.cost) as (keyof typeof RESOURCE)[]).map((key) => ({
      name: RESOURCE[key],
      need: q.cost[key]!,
      have: session.items[key],
      source: SOURCE[key],
    }));
    const compare = (w: WeaponDef | null) =>
      w ? `${w.name}  攻+${w.atkBonus}  速×${w.speed}  暴${Math.round(w.crit * 100)}%` : '无武器';
    const details = [compare(session.weaponDef())];
    if ('id' in action) {
      const levels = { ...session.levels };
      if (action.kind === 'upgrade' && levels[action.id] < MAX_REFINE) levels[action.id]++;
      details.push('→ ' + compare(resolveWeaponStats(action.id, levels)));
    } else if (action.kind === 'story') {
      details[0] = session.sideGoal() || '接到清剿后，找格伦';
      details.push('名钉仅一枚 · 选择后不能改铸');
    } else details.push(`药水库存 ${session.items.potion} → ${session.items.potion + 1}`);
    return {
      labels: RECIPES.map((r) => r.label),
      sel: session.forgeSel,
      rows,
      tip,
      details,
      error: q.error,
      msg: session.forgeMsg,
      touch: session.input.touchMode,
    };
  }

  function updateForge(): void {
    const click = session.input.takeClick();
    const f = UI.FORGE_UI;
    const hit = (x: number, y: number, w: number, h: number) =>
      click && click.x >= x && click.x < x + w && click.y >= y && click.y < y + h;
    if (session.pressed('escape') || session.pressed('e') || hit(f.closeX, 12, 64, 26)) {
      session.mode = 'play';
      session.audio.play('menu');
      return;
    }
    for (let i = 0; i < RECIPES.length; i++) {
      if (session.pressed(String(i + 1)) || hit(f.x, f.y + i * f.step, f.w, f.step)) {
        session.forgeSel = i;
        session.forgeMsg = '';
        return;
      }
    }
    const dir =
      session.pressed('w') || session.pressed('arrowup')
        ? -1
        : session.pressed('s') || session.pressed('arrowdown')
          ? 1
          : 0;
    if (dir) {
      session.forgeSel = (session.forgeSel + dir + RECIPES.length) % RECIPES.length;
      session.forgeMsg = '';
    } else if (session.pressed('enter') || hit(f.okX, f.okY, f.okW, 28)) {
      session.forgeMsg = session.transact(RECIPES[session.forgeSel]!.action);
    }
  }

  function updateDead(dt: number): void {
    session.deathT += dt;
    session.updateWorldAmbient(dt);
    if (session.deathT <= 2.0) return;
    const p = session.player;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.invulnT = 2;
    p.dir = 'down';
    p.moving = false;
    session.projectiles = [];
    if (session.deathInDungeon && session.inDungeon && session.dungeon) {
      p.x = session.dungeon.data.spawn.x;
      p.y = session.dungeon.data.spawn.y;
      session.resetDungeonMonsters();
      session.camToPlayer(true);
      session.mode = 'play';
      session.fadeIn = 1;
      session.audio.play('reset');
      session.addToast('墨迹重新拼合——你在地牢入口大厅苏醒', COLOR.cyan);
      session.saveNow();
      return;
    }
    // 主世界：第一次/每次死亡都在南街一格一格拼合复活
    session.inDungeon = false;
    session.dungeon = null;
    session.deathInDungeon = false;
    session.resetScene();
    p.x = session.world.playerSpawn.x;
    p.y = session.world.playerSpawn.y;
    session.camToPlayer(true);
    session.mode = 'play';
    session.fadeIn = 1;
    session.reviveFxT = 1.3;
    session.audio.play('reset');
    session.addToast('像素重新拼合——你在晨星镇南街苏醒', COLOR.cyan);
    if (!session.flags.firstDeathSeen) {
      session.flags.firstDeathSeen = true;
      session.setThought('一格一格……我又拼回来了。', 3.4);
      session.addToast('第一次死亡：世界把你「重置」回了南街', COLOR.text);
    }
    session.saveNow();
  }

  function camToPlayer(instant = false): void {
    const p = session.player;
    const tx = Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    const ty = Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    if (instant) {
      session.cam.x = tx;
      session.cam.y = ty;
    }
  }

  function setThought(text: string, t = 3): void {
    session.thought = { text, t };
  }

  function updateEffectsInMenus(dt: number): void {
    if (session.panelMsgT > 0) {
      session.panelMsgT -= dt;
      if (session.panelMsgT <= 0) session.panelMsg = null;
    }
    if (session.thought) {
      session.thought.t -= dt;
      if (session.thought.t <= 0) session.thought = null;
    }
    if (session.reviveFxT > 0) session.reviveFxT = Math.max(0, session.reviveFxT - dt);
    if (
      session.mode === 'pause' ||
      session.mode === 'help' ||
      session.mode === 'panel' ||
      session.mode === 'forge' ||
      session.mode === 'shop' ||
      session.mode === 'anchor'
    )
      return;
    session.toasts = session.toasts.filter((t) => {
      t.t -= dt;
      return t.t > 0;
    });
    session.floaters = session.floaters.filter((f) => {
      f.life -= dt;
      f.y -= 12 * dt;
      return f.life > 0;
    });
  }

  function updateWorldAmbient(dt: number): void {
    session.particles.advance(dt);
    for (const a of session.arcFx) a.t -= dt;
    session.arcFx = session.arcFx.filter((a) => a.t > 0);
    if (session.shakeT > 0) {
      session.shakeT = Math.max(0, session.shakeT - dt);
      if (session.shakeT <= 0) session.shakeMag = 0;
    }
    if (session.fadeIn > 0) session.fadeIn = Math.max(0, session.fadeIn - dt * 1.8);
    if (session.glitchT > 0) session.glitchT = Math.max(0, session.glitchT - dt * 1.1);
  }

  function updateDialogue(dt: number): void {
    session.updateWorldAmbient(dt);
    const dlg = session.dialogue;
    if (!dlg) {
      session.mode = 'play';
      return;
    }
    const advance =
      session.pressed('e') ||
      session.pressed('space') ||
      session.pressed('enter') ||
      !!session.input.takeClick();
    const next = advanceDialogue(dlg, dt, advance ? 'next' : session.pressed('escape') ? 'complete' : 'wait');
    dlg.index = next.index;
    dlg.charT = next.charT;
    if (next.sound) session.audio.play('dialog');
    if (next.closed) session.closeDialogue(true);
  }

  function openDialogue(lines: DialogueLine[], onDone?: () => void): void {
    session.dialogue = { lines, index: 0, charT: 0, onDone };
    session.mode = 'dialogue';
    session.player.moving = false;
    session.audio.play('dialog');
  }

  function closeDialogue(runDone: boolean): void {
    const dlg = session.dialogue;
    session.dialogue = null;
    session.mode = 'play';
    session.cutsceneFlash = false;
    // L7：对话结束给 2 秒免战缓冲，避免刚关闭对话框就被贴脸魔物偷袭
    session.player.invulnT = Math.max(session.player.invulnT, 2);
    session.audio.play('dialog');
    if (runDone && dlg?.onDone) dlg.onDone();
  }

  function openShop(npcId: string): void {
    session.shopNpc = npcId;
    session.shopMsg = '';
    session.mode = 'shop';
    session.player.moving = false;
    session.audio.play('dialog');
  }
  return {
    updatePause,
    economy,
    transact,
    updateShop,
    openForge,
    sideGoal,
    forgeView,
    updateForge,
    updateDead,
    camToPlayer,
    setThought,
    updateEffectsInMenus,
    updateWorldAmbient,
    updateDialogue,
    openDialogue,
    closeDialogue,
    openShop,
  };
}
