import type { Monster, MonsterKind, MonsterRole, Npc } from '../../data';
import {
  EXPLORE_GRID,
  H,
  STRONGHOLDS,
  TILE,
  W,
  WORLD,
  strongholdAnchorPos,
  type StrongholdDef,
} from '../../data';
import { createRandomStreams } from '../random-streams/random';
import { spawnMonster } from '../../characters';
import type { PlayState } from './state';

export function createNewAdventure(
  session: Pick<
    PlayState,
    | 'saveImport'
    | 'entities'
    | 'rng'
    | 'gear'
    | 'side'
    | 'forgeSel'
    | 'forgeMsg'
    | 'alternateWeapon'
    | 'saveFailed'
    | 'player'
    | 'resetPlayer'
    | 'hitstopT'
    | 'shakeT'
    | 'shakeMag'
    | 'lockTarget'
    | 'lockT'
    | 'pendingSkill'
    | 'jump'
    | 'dash'
    | 'arcFx'
    | 'comboHits'
    | 'worldClock'
    | 'playTime'
    | 'pickups'
    | 'projectiles'
    | 'particles'
    | 'floaters'
    | 'toasts'
    | 'pendingIncome'
    | 'conversation'
    | 'panelTab'
    | 'focus'
    | 'pauseSel'
    | 'pauseConfirm'
    | 'shopNpc'
    | 'shopMsg'
    | 'bannerT'
    | 'bannerTitle'
    | 'bannerSub'
    | 'hintBarT'
    | 'jBuffered'
    | 'glitchT'
    | 'deathT'
    | 'inventory'
    | 'quests'
    | 'prologueSeen'
    | 'prologueMode'
    | 'prologue'
    | 'progression'
    | 'skillSel'
    | 'panelMsg'
    | 'panelMsgT'
    | 'strongholds'
    | 'freshStrongholds'
    | 'nightTide'
    | 'nextTideAbs'
    | 'story'
    | 'anchorId'
    | 'anchorMsg'
    | 'anchorTeleport'
    | 'poiFound'
    | 'exploredRows'
    | 'seenRegions'
    | 'exploreT'
    | 'thought'
    | 'reviveFxT'
    | 'endingSel'
    | 'cutsceneFlash'
    | 'inDungeon'
    | 'dungeon'
    | 'deathInDungeon'
    | 'resetScene'
    | 'audio'
    | 'npcs'
    | 'world'
    | 'monsters'
    | 'openSpawnPos'
    | 'createMonster'
    | 'createGuard'
    | 'interactables'
    | 'cam'
  >,
) {
  function resetRun(): void {
    session.saveImport.cancel();
    session.entities.sync([], []);
    session.rng = createRandomStreams(99173);
    session.gear.reset();
    session.progression.reset();
    session.side = 'idle';
    session.forgeMsg = '';
    session.alternateWeapon = false;
    session.saveFailed = false;
    session.resetPlayer();
    session.hitstopT = 0;
    session.shakeT = 0;
    session.shakeMag = 0;
    session.lockTarget = null;
    session.lockT = 0;
    session.pendingSkill = null;
    session.jump = null;
    session.dash = null;
    session.arcFx = [];
    session.comboHits = 0;
    session.worldClock.set(1,20);
    session.playTime = 0;
    session.pickups = [];
    session.projectiles = [];
    session.particles.clear();
    session.floaters = [];
    session.toasts = [];
    session.pendingIncome = [];
    session.conversation.close();
    session.focus.reset();
    session.pauseConfirm = null;
    session.shopNpc = '';
    session.shopMsg = '';
    session.bannerT = 0;
    session.bannerTitle = '';
    session.bannerSub = '';
    session.hintBarT = 10;
    session.jBuffered = false;
    session.glitchT = 0;
    session.deathT = 0;
    session.inventory.reset();
    session.quests.reset();
    session.prologueSeen = false;
    session.prologueMode = 'none';
    session.prologue = null;
    session.panelMsg = null;
    session.panelMsgT = 0;
    session.strongholds = session.freshStrongholds();
    session.nightTide.reset();
    session.nextTideAbs = 21;
    session.story.reset();
    session.anchorId = null;
    session.anchorMsg = '';
    session.anchorTeleport = false;
    session.poiFound = {};
    session.exploredRows = Array.from({ length: EXPLORE_GRID }, () => 0);
    session.seenRegions = [];
    session.exploreT = 0;
    session.thought = null;
    session.reviveFxT = 0;
    session.cutsceneFlash = false;
    session.inDungeon = false;
    session.dungeon = null;
    session.deathInDungeon = false;
    session.resetScene();
    session.audio.setMusic(false);

    session.npcs = session.world.npcSpawns.map((s) => {
      const x = s.tx * TILE + 8;
      const y = s.tz * TILE + 8;
      return {
        id: s.id,
        name: s.name,
        sprite: s.sprite,
        portrait: s.portrait,
        x,
        y,
        homeX: x,
        homeY: y,
        targetX: x,
        targetY: y,
        dir: 'down',
        moving: false,
        animT: session.rng.effects() * 3,
        attackT: 0,
        castT: 0,
        hurtT: 0,
        flashT: 0,
        phase: session.rng.effects() * 4,
        waitT: session.rng.behavior() * 2.5,
        wander: s.wander,
        range: s.range,
        speed: s.speed,
      } satisfies Npc;
    });

    session.monsters = [];
    for (const m of session.world.monsterSpawns) {
      const pos = session.openSpawnPos(m.tx, m.tz);
      const over: Partial<Monster> = {};
      if (m.elite) over.elite = true;
      if (m.name) over.name = m.name;
      session.monsters.push(session.createMonster(m.kind, pos.x, pos.y, 'normal', over));
    }
    // 据点的守卫（清掉后才能落墨定稿）
    for (const def of STRONGHOLDS) {
      for (let i = 0; i < def.guardCount; i++) {
        const off = def.guardOffsets[i] ?? [0, 1.2];
        const pos = session.openSpawnPos(def.tx + off[0], def.tz + off[1]);
        session.monsters.push(session.createGuard(def, pos.x, pos.y));
      }
    }

    // 交互列表：物件 + 墨锚 + 月光草 + NPC
    session.interactables = session.world.objectInteractables.map((o) => ({ ...o }));
    for (const def of STRONGHOLDS) {
      const pos = strongholdAnchorPos(def);
      session.interactables.push({
        id: `anchor_${def.id}`,
        kind: 'anchor',
        x: pos.x,
        y: pos.y,
        r: 28,
        label: `墨锚·${def.name}`,
        strongholdId: def.id,
      });
    }
    session.npcs.forEach((n, i) => {
      session.interactables.push({
        id: `npc_${n.id}`,
        kind: 'npc',
        get x() {
          return n.x;
        },
        get y() {
          return n.y;
        },
        r: 24,
        label: n.name,
        npcIndex: i,
      });
    });

    session.cam.x = Math.max(0, Math.min(WORLD - W, session.player.x - W / 2));
    session.cam.y = Math.max(0, Math.min(WORLD - H, session.player.y - H / 2));
  }

  /** 在 (tx,tz) 附近找一个不被阻挡的落点（水/未加载格除外） */
  function openSpawnPos(tx: number, tz: number): { x: number; y: number } {
    let px = tx * TILE + 8;
    let py = tz * TILE + 8;
    const ok = (x: number, y: number, cx: number, cz: number): boolean => {
      const kindAt = session.world.tileKindAt(cx, cz);
      return !session.world.circleBlocked(x, y, 5) && kindAt !== 'water' && kindAt !== 'void';
    };
    if (ok(px, py, tx, tz)) return { x: px, y: py };
    const itx = Math.floor(tx);
    const itz = Math.floor(tz);
    for (let r = 1; r <= 8; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const nx = (itx + dx) * TILE + 8;
          const ny = (itz + dz) * TILE + 8;
          if (ok(nx, ny, itx + dx, itz + dz)) return { x: nx, y: ny };
        }
      }
    }
    return { x: px, y: py };
  }

  function createMonster(
    kind: MonsterKind,
    px: number,
    py: number,
    role: MonsterRole = 'normal',
    over: Partial<Monster> = {},
  ): Monster {
    return session.entities.monster(spawnMonster(session.rng, kind, px, py, role, over));
  }
  function createGuard(def: StrongholdDef, px: number, py: number): Monster {
    const isSlime = def.guardKind === 'slime';
    return session.createMonster(def.guardKind, px, py, 'guard', {
      name: `${def.name}守卫`,
      hp: isSlime ? 20 : 30,
      dmg: isSlime ? 7 : 9,
      exp: isSlime ? 13 : 19,
      inkDrop: 3,
      strongholdId: def.id,
      aggroR: isSlime ? 72 : 86,
    });
  }
  return { resetRun, openSpawnPos, createMonster, createGuard };
}
