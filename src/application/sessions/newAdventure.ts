import { sessionPort } from './ports';
import { present } from './battleFeedback';
import type { Monster, MonsterKind, MonsterRole } from '../../data';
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
import { spawnMonster } from '../../characters';

export const newAdventurePort = sessionPort(
  ['assets','chronicle','propHistory','life','speech','garden', 'areas', 'pages', 'jump', 'dash', 'actions', 'occupation', 'casting', 'flight', 'drops', 'camera', 'world', 'saveImport',
    'conversation', 'entities', 'particles', 'lockTarget', 'pendingSkill', 'jBuffered',
    'player', 'residents', 'projectiles', 'rng', 'gear', 'resetRandom', 'forgeSel',
    'resetPlayer', 'hitstopT', 'shakeT', 'shakeMag', 'lockT', 'comboHits', 'worldClock',
    'panelTab', 'focus', 'pauseSel', 'inventory', 'quests', 'progression', 'skillSel',
    'strongholds', 'freshStrongholds', 'story', 'endingSel', 'resetScene',
    'audio', 'openSpawnPos', 'createMonster', 'createGuard', 'cam'],
  ['arcFx', 'floaters', 'npcs', 'forgeMsg', 'weaponChoice',
    'saveFailed', 'playTime', 'toasts', 'pendingIncome', 'pauseConfirm', 'shopNpc',
    'shopMsg', 'bannerT', 'bannerTitle', 'bannerSub', 'hintBarT', 'glitchT', 'deathT',
    'prologueSeen', 'prologueMode', 'prologue', 'panelMsg', 'panelMsgT',
    'anchorId', 'anchorMsg', 'anchorTeleport', 'poiFound', 'exploredRows', 'seenRegions',
    'exploreT', 'thought', 'reviveFxT', 'cutsceneFlash', 'deathInDungeon', 'monsters',
    'interactables'],
);

export function createNewAdventure(
  session: ReturnType<typeof newAdventurePort>,
) {
  // Restored world enemies are newly instantiated, not mid-strike actors. A
  // brief initial cooldown lets the player see and react before their first hit.
  const restoredAttackDelay = 0.6;
  function resetRun(extraMonsters = 0, restoring = false, changes?:import('../../saves').SaveData['worldProps']): boolean {
    const count = STRONGHOLDS.reduce((n, def) => n + def.guardCount, session.world.monsterSpawns.length);
    if (!Number.isSafeInteger(extraMonsters) || extraMonsters < 0 ||
        !session.entities.canSpawnMonsters(count + extraMonsters, 'all')) return false;
    session.saveImport.cancel();
    session.entities.resetRun();
    session.resetRandom();
    session.propHistory.restore(changes);
    session.life?.restore();session.speech?.reset();
    session.garden.restore();
    session.pages.restore();
    session.gear.reset();
    session.progression.reset();
    session.forgeMsg = '';
    session.weaponChoice = 0;
    session.saveFailed = false;
    session.resetPlayer();
    session.actions.reset();
    session.camera.reset();
    session.casting.cancel();
    session.arcFx = [];
    session.worldClock.set(1,20);
    session.playTime = 0;
    session.drops.clear();
    session.flight.clear();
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
    session.glitchT = 0;
    session.deathT = 0;
    session.inventory.reset();
    session.quests.reset();
    session.prologueSeen = false;
    session.prologueMode = 'none';
    session.prologue = null;
    session.panelMsg = null;
    session.panelMsgT = 0;
    session.occupation.restore();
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
    session.areas.reset();
    session.chronicle.restore();
    session.deathInDungeon = false;
    session.resetScene();
    present(() => session.audio.setMusic(false));

    session.npcs = session.residents.reset(session.world.npcSpawns, session.rng);

    session.monsters = [];
    for (const m of session.world.monsterSpawns) {
      const pos = session.openSpawnPos(m.tx, m.tz);
      const over: Partial<Monster> = { attackCd: restoring && !m.elite ? restoredAttackDelay : 0 };
      if (m.elite) over.elite = true;
      if (m.fieldBoss) over.fieldBoss = m.fieldBoss;
      if (m.wolfKing) over.wolfKing = true;
      if (m.name) over.name = m.name;
      session.monsters.push(session.createMonster(m.kind, pos.x, pos.y, 'normal', over));
    }
    // 据点的守卫（清掉后才能落墨定稿）
    for (const def of STRONGHOLDS) {
      for (let i = 0; i < def.guardCount; i++) {
        const off = def.guardOffsets[i] ?? [0, 1.2];
        const pos = session.openSpawnPos(def.tx + off[0], def.tz + off[1]);
        session.monsters.push(session.createGuard(def, pos.x, pos.y, restoring ? restoredAttackDelay : 0));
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
      if(n.id==='mira'&&session.assets?.roomArt?.['morningstar-guild'])return;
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

    session.camera.move(Math.max(0, Math.min(WORLD - W, session.player.x - W / 2)), Math.max(0, Math.min(WORLD - H, session.player.y - H / 2)));
    return true;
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
  function createGuard(def: StrongholdDef, px: number, py: number, attackCd = 0): Monster {
    const isSlime = def.guardKind === 'slime';
    return session.createMonster(def.guardKind, px, py, 'guard', {
      name: `${def.name}守卫`,
      attackCd,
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
