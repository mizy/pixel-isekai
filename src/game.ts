// 游戏核心：状态机、玩家、NPC、魔物、任务、据点/夜潮、地牢、序章、终章、存档、对话、交易与渲染调度
import { drawEntitySprite, drawMonsterSprite, type Assets } from './assets';
import { AudioEngine } from './audio';
import { COLOR, DIR_VEC, H, TILE, W, WORLD } from './config';
import { createDungeon, type DungeonData } from './dungeon';
import type { Input } from './input';
import { drawModernInset, PrologueScene, SKIP_RECT } from './prologue';
import {
  capturedCount,
  defaultSave,
  deleteSlot,
  formatPlayTime,
  listSlots,
  normalizeSave,
  parseSaveJson,
  readSlot,
  summarizeSave,
  writeSlot,
  type SaveData,
  type SaveFlags,
  type StrongholdSave,
} from './save';
import {
  FORTIFY_COST,
  INK_CAPTURE_COST,
  REPAIR_COST,
  STABILITY_MAX,
  STRONGHOLDS,
  STRONGHOLD_BY_ID,
  SUPPLY_COOLDOWN_HOURS,
  SUPPRESS_RADIUS,
  TIDE_DURATION,
  TIDE_HOURS,
  YIELD_AMOUNT,
  YIELD_INTERVAL_HOURS,
  strongholdAnchorPos,
  type StrongholdDef,
  type StrongholdId,
} from './strongholds';
import type { TouchButtonId } from './touch';
import type {
  BossMove,
  DialogueLine,
  DialogueState,
  Dir,
  FloatingText,
  Interactable,
  Monster,
  MonsterKind,
  MonsterRole,
  Npc,
  Particle,
  Pickup,
  Projectile,
  Toast,
} from './types';
import * as UI from './ui';
import type {
  AnchorView,
  DungeonHudView,
  EndingView,
  HudData,
  InventoryView,
  PauseView,
  QuestGuide,
  ShopView,
  SlotsView,
  TitleMenuView,
} from './ui';
import { drawAnchorPanel, drawDungeonDeadOverlay, drawDungeonHud, drawEndingScreen, drawSlotsPanel } from './ui-extra';
import { createWorld, T, type World } from './world';

type Mode =
  | 'title'
  | 'prologue'
  | 'slots'
  | 'play'
  | 'dialogue'
  | 'panel'
  | 'pause'
  | 'help'
  | 'dead'
  | 'shop'
  | 'anchor'
  | 'ending';

type PrologueMode = 'none' | 'watched' | 'skipped';

interface TideState {
  active: boolean;
  strongholdId: StrongholdId | null;
  timeLeft: number;
  waveTotal: number;
  waveLeft: number;
  damaged: boolean;
}

interface DungeonState {
  data: DungeonData;
  monsters: Monster[];
  boss: Monster | null;
  bossStarted: boolean;
  bossDefeatedHere: boolean;
  entered: boolean;
}

// 装备真实加成（目标：行囊/装备页描述、属性栏、HUD 与实战数值一致）
const SWORD_BASE_DMG = 4;
const SWORD_EQUIP_BONUS = 2;
const CLOAK_HP_BONUS = 10;
const AMULET_MP_REGEN = 0.4;
const BASE_MP_REGEN = 1.6;
const BOOTS_SPEED_BONUS = 0.1;
const POTION_PRICE = 10;
const SELL_PRICES = { gel: 4, ear: 6, herb: 5 } as const;
// 觉醒与技能
const SKILL_MAX_RANK = 3;
const REWRITE_MP_COST = 6;
const REWRITE_CD = 6;
const TIDE_WAVE_HP = 20;
const RECAPTURE_STAGE = 4;
// 技能索引
export type SkillKey = 'slash' | 'fire' | 'ward' | 'step' | 'rewrite';
const SKILL_KEYS: SkillKey[] = ['slash', 'fire', 'ward', 'step', 'rewrite'];

interface Landmark {
  name: string;
  x: number;
  y: number;
  r: number;
}

interface PlayerState {
  x: number;
  y: number;
  dir: Dir;
  moving: boolean;
  animT: number;
  attackT: number;
  castT: number;
  hurtT: number;
  flashT: number;
  phase: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  level: number;
  exp: number;
  expNext: number;
  invulnT: number;
  attackCd: number;
  castCd: number;
  /** 像素改写冷却与屏障剩余时间 */
  rewriteCd: number;
  barrierT: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dirFromVec(dx: number, dy: number): Dir {
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

function clockText(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  const period = h >= 19 || h < 5 ? '夜' : h < 7 ? '晨' : h < 17 ? '昼' : '黄昏';
  return `${period} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function nightFactorAt(hours: number): number {
  const h = ((hours % 24) + 24) % 24;
  if (h >= 21 || h < 5) return 1;
  if (h >= 18) return (h - 18) / 3;
  if (h < 7) return 1 - (h - 5) / 2;
  return 0;
}

export class Game {
  readonly assets: Assets;
  readonly ctx: CanvasRenderingContext2D;
  readonly world: World;
  readonly audio = new AudioEngine();
  input!: Input;

  mode: Mode = 'title';
  time = 0;
  hours = 20;
  /** 游戏内第几天（1 起）与累计游玩秒数 */
  day = 1;
  playTime = 0;
  fadeIn = 0;
  glitchT = 0;
  deathT = 0;

  player: PlayerState;
  npcs: Npc[] = [];
  monsters: Monster[] = [];
  pickups: Pickup[] = [];
  projectiles: Projectile[] = [];
  particles: Particle[] = [];
  floaters: FloatingText[] = [];
  toasts: Toast[] = [];
  interactables: Interactable[] = [];

  dialogue: DialogueState | null = null;
  /** 行囊页签：0 背包 / 1 技能 / 2 装备 / 3 角色（高清立绘 + 属性摘要） */
  panelTab: 0 | 1 | 2 | 3 = 0;
  pauseSel = 0;
  /** 当前 canvas backing / 逻辑坐标倍率（由 main.ts 按 CSS 显示尺寸 × DPR 动态设置） */
  renderScale = 3;
  pauseConfirm: number | null = null;
  shopNpc = '';
  shopMsg = '';
  bannerT = 0;
  bannerTitle = '';
  bannerSub = '';
  /** 底部按键条剩余可见时间（秒）；任何操作键都会刷新 */
  hintBarT = 10;
  private jBuffered = false;
  private kBuffered = false;

  cam = { x: 0, y: 0 };
  private swingPending = false;
  private rng = mulberry32(99173);

  items = { herb: 0, potion: 2, gel: 0, ear: 0, coin: 12, ink: 0, scroll: 0, crown: 0 };
  quest = { stage: 0, kills: 0, herbsPicked: 0, totalKills: 0, edgeTouched: 0, portalUsed: false };

  // ---------- 第一幕 / 存档 ----------
  prologueSeen = false;
  prologueMode: PrologueMode = 'none';
  prologue: PrologueScene | null = null;
  activeSlot: number | null = null;
  titleSel = 0;
  slotSel = 0;
  slotMode: 'new' | 'manage' = 'manage';
  slotConfirm: { kind: 'delete' | 'overwrite'; slot: number; sel: number } | null = null;
  slotMsg = '';
  private saveTimer = 9;
  private importInput: HTMLInputElement | null = null;

  // ---------- 第三幕：觉醒 / 据点 / 夜潮 ----------
  skills: Record<SkillKey, number> = { slash: 0, fire: 0, ward: 0, step: 0, rewrite: 0 };
  skillPoints = 0;
  skillSel = 0;
  panelMsg: string | null = null;
  panelMsgT = 0;
  strongholds: Record<StrongholdId, StrongholdSave> = this.freshStrongholds();
  tide: TideState = { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false };
  nextTideAbs = 21;
  flags: SaveFlags = this.freshFlags();
  anchorId: StrongholdId | null = null;
  anchorMsg = '';
  thought: { text: string; t: number } | null = null;
  reviveFxT = 0;
  private dungeonReturnPos = { x: 84 * TILE + 8, y: 41.6 * TILE };

  // ---------- 终章 / 地牢 ----------
  endingSel = 0;
  cutsceneFlash = false;
  inDungeon = false;
  dungeon: DungeonState | null = null;
  deathInDungeon = false;
  /** 仅验收截图用的镜头锁定（null = 正常跟随玩家） */
  private debugCamPos: { x: number; y: number } | null = null;

  /** 靠近时显示名称浮层的关键地点（H1：建筑/区域可读） */
  private readonly landmarks: Landmark[] = [
    { name: '冒险者公会', x: 24 * TILE, y: 37.5 * TILE, r: 100 },
    { name: '铁匠铺', x: 52.5 * TILE, y: 34.5 * TILE, r: 84 },
    { name: '醉月鹿酒馆', x: 52.5 * TILE, y: 61 * TILE, r: 90 },
    { name: '星辉魔法塔', x: 27 * TILE, y: 59 * TILE, r: 92 },
    { name: '药草园', x: 18 * TILE, y: 67 * TILE, r: 112 },
    { name: '月影池塘', x: 60 * TILE, y: 69 * TILE, r: 92 },
    { name: '腐朽地牢', x: 84 * TILE, y: 40.5 * TILE, r: 100 },
    { name: '西北遗迹', x: 14 * TILE, y: 15.5 * TILE, r: 112 },
    { name: '星界传送门', x: 63 * TILE, y: 30.5 * TILE, r: 84 },
    { name: '世界边缘 · 西', x: 4.6 * TILE, y: 46 * TILE, r: 74 },
    { name: '世界边缘 · 北', x: 38 * TILE, y: 6.4 * TILE, r: 74 },
  ];

  constructor(assets: Assets, ctx: CanvasRenderingContext2D) {
    this.assets = assets;
    this.ctx = ctx;
    this.world = createWorld(assets.tileset, assets.env);
    this.player = this.makePlayer();
    this.resetRun();
  }

  private makePlayer(): PlayerState {
    const maxHp = 100 + CLOAK_HP_BONUS;
    return {
      x: this.world.playerSpawn.x,
      y: this.world.playerSpawn.y,
      dir: 'down',
      moving: false,
      animT: 0,
      attackT: 0,
      castT: 0,
      hurtT: 0,
      flashT: 0,
      phase: 0,
      hp: maxHp,
      maxHp,
      mp: 30,
      maxMp: 30,
      level: 1,
      exp: 0,
      expNext: 40,
      invulnT: 0,
      attackCd: 0,
      castCd: 0,
      rewriteCd: 0,
      barrierT: 0,
    };
  }

  private freshStrongholds(): Record<StrongholdId, StrongholdSave> {
    const out = {} as Record<StrongholdId, StrongholdSave>;
    for (const s of STRONGHOLDS) {
      out[s.id] = { captured: false, stability: 0, anchorLevel: 1, nextYieldAbs: 0, lastTideAbs: -999, supplyReadyAbs: 0 };
    }
    return out;
  }

  private freshFlags(): SaveFlags {
    return {
      firstKill: false,
      firstRespawnSeen: false,
      firstDeathSeen: false,
      rewriteUnlocked: false,
      rewriteTried: false,
      bossDefeated: false,
      firstPageFinalized: false,
      endingSeen: false,
      epilogue: false,
      tidesDefended: 0,
      tidesFailed: 0,
      strongholdsLost: 0,
    };
  }

  resetRun(): void {
    this.rng = mulberry32(99173);
    this.player = this.makePlayer();
    this.hours = 20;
    this.day = 1;
    this.playTime = 0;
    this.pickups = [];
    this.projectiles = [];
    this.particles = [];
    this.floaters = [];
    this.toasts = [];
    this.dialogue = null;
    this.panelTab = 0;
    this.pauseSel = 0;
    this.pauseConfirm = null;
    this.shopNpc = '';
    this.shopMsg = '';
    this.bannerT = 0;
    this.bannerTitle = '';
    this.bannerSub = '';
    this.hintBarT = 10;
    this.jBuffered = false;
    this.kBuffered = false;
    this.glitchT = 0;
    this.deathT = 0;
    this.swingReset();
    this.items = { herb: 0, potion: 2, gel: 0, ear: 0, coin: 12, ink: 0, scroll: 0, crown: 0 };
    this.quest = { stage: 0, kills: 0, herbsPicked: 0, totalKills: 0, edgeTouched: 0, portalUsed: false };
    this.prologueSeen = false;
    this.prologueMode = 'none';
    this.prologue = null;
    this.skills = { slash: 0, fire: 0, ward: 0, step: 0, rewrite: 0 };
    this.skillPoints = 0;
    this.skillSel = 0;
    this.panelMsg = null;
    this.panelMsgT = 0;
    this.strongholds = this.freshStrongholds();
    this.tide = { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false };
    this.nextTideAbs = 21;
    this.flags = this.freshFlags();
    this.anchorId = null;
    this.anchorMsg = '';
    this.thought = null;
    this.reviveFxT = 0;
    this.endingSel = 0;
    this.cutsceneFlash = false;
    this.inDungeon = false;
    this.dungeon = null;
    this.deathInDungeon = false;
    this.audio.setMusic(false);

    this.npcs = this.world.npcSpawns.map((s) => {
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
        animT: this.rng() * 3,
        attackT: 0,
        castT: 0,
        hurtT: 0,
        flashT: 0,
        phase: this.rng() * 4,
        waitT: this.rng() * 2.5,
        wander: s.wander,
        range: s.range,
        speed: s.speed,
      } satisfies Npc;
    });

    this.monsters = [];
    for (const m of this.world.monsterSpawns) {
      const pos = this.openSpawnPos(m.tx, m.tz);
      this.monsters.push(this.createMonster(m.kind, pos.x, pos.y, 'normal'));
    }
    // 据点的守卫（清掉后才能落墨定稿）
    for (const def of STRONGHOLDS) {
      for (let i = 0; i < def.guardCount; i++) {
        const off = def.guardOffsets[i] ?? [0, 1.2];
        const pos = this.openSpawnPos(def.tx + off[0], def.tz + off[1]);
        this.monsters.push(this.createGuard(def, pos.x, pos.y));
      }
    }

    // 交互列表：物件 + 墨锚 + 月光草 + NPC
    this.interactables = this.world.objectInteractables.map((o) => ({ ...o }));
    for (const def of STRONGHOLDS) {
      const pos = strongholdAnchorPos(def);
      this.interactables.push({
        id: `anchor_${def.id}`,
        kind: 'anchor',
        x: pos.x,
        y: pos.y,
        r: 28,
        label: `墨锚·${def.name}`,
        strongholdId: def.id,
      });
    }
    this.npcs.forEach((n, i) => {
      this.interactables.push({
        id: `npc_${n.id}`,
        kind: 'npc',
        x: n.homeX,
        y: n.homeY,
        r: 24,
        label: n.name,
        npcIndex: i,
      });
    });

    this.cam.x = Math.max(0, Math.min(WORLD - W, this.player.x - W / 2));
    this.cam.y = Math.max(0, Math.min(WORLD - H, this.player.y - H / 2));
  }

  private swingReset(): void {
    this.swingPending = false;
  }

  /** 在 (tx,tz) 附近找一个不被阻挡的落点（水/未加载格除外） */
  private openSpawnPos(tx: number, tz: number): { x: number; y: number } {
    let px = tx * TILE + 8;
    let py = tz * TILE + 8;
    const ok = (x: number, y: number, cx: number, cz: number): boolean => {
      const kindAt = this.world.tileKindAt(cx, cz);
      return !this.world.circleBlocked(x, y, 5) && kindAt !== 'water' && kindAt !== 'void';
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

  createMonster(kind: MonsterKind, px: number, py: number, role: MonsterRole = 'normal', over: Partial<Monster> = {}): Monster {
    const stats: Record<MonsterKind, { name: string; hp: number; dmg: number; speed: number; exp: number; aggroR: number; ink: number }> = {
      slime: { name: '史莱姆', hp: 14, dmg: 6, speed: 28, exp: 10, aggroR: 62, ink: 1 },
      goblin: { name: '哥布林', hp: 24, dmg: 9, speed: 40, exp: 18, aggroR: 78, ink: 2 },
      eraser: { name: '擦除团', hp: TIDE_WAVE_HP, dmg: 6, speed: 36, exp: 6, aggroR: 64, ink: 1 },
      goblin_king: { name: '哥布林王', hp: 260, dmg: 16, speed: 44, exp: 120, aggroR: 220, ink: 15 },
    };
    const st = stats[kind];
    const m: Monster = {
      kind,
      name: st.name,
      x: px,
      y: py,
      dir: 'down',
      moving: false,
      animT: this.rng() * 3,
      attackT: 0,
      castT: 0,
      hurtT: 0,
      flashT: 0,
      phase: this.rng() * 4,
      hp: st.hp,
      maxHp: st.hp,
      dmg: st.dmg,
      speed: st.speed,
      exp: st.exp,
      aggroR: st.aggroR,
      attackCd: 0,
      homeX: px,
      homeY: py,
      dead: false,
      respawnT: 0,
      idleT: this.rng() * 2,
      targetX: px,
      targetY: py,
      role,
      stunT: 0,
      inkDrop: st.ink,
      ...over,
    };
    if (over.hp !== undefined) {
      m.hp = over.hp;
      m.maxHp = over.maxHp ?? over.hp;
    }
    if (kind === 'goblin_king') {
      m.bossPhase = 1;
      m.bossActT = 1.4;
      m.bossTelegraph = 0;
      m.bossMove = null;
      m.bossActive = false;
      m.bossSummoned = { p2: false, p3: false };
      m.bossChargeT = 0;
      m.attackCd = 0;
    }
    return m;
  }

  private createGuard(def: StrongholdDef, px: number, py: number): Monster {
    const isSlime = def.guardKind === 'slime';
    return this.createMonster(def.guardKind, px, py, 'guard', {
      name: `${def.name}守卫`,
      hp: isSlime ? 20 : 30,
      dmg: isSlime ? 7 : 9,
      exp: isSlime ? 13 : 19,
      inkDrop: 3,
      strongholdId: def.id,
      aggroR: isSlime ? 72 : 86,
    });
  }

  // ---------- 外部入口 ----------
  attachInput(input: Input): void {
    this.input = input;
  }

  /** 调试/继续：直接进入已加载的一轮（不重置进度） */
  startRun(): void {
    this.mode = 'play';
    this.fadeIn = 1;
    this.hintBarT = 10;
    this.audio.unlock();
    this.audio.setMusic(true);
    this.addToast(`欢迎来到晨星镇，异乡人（${this.clockLabel()}）`, COLOR.gold);
    this.addToast('先往西北走，到蓝顶的冒险者公会找米拉（小地图金色标记 / 金色箭头）', COLOR.text);
  }

  /** 由 main.ts 在首次按键/点击时调用，解锁 WebAudio（需用户手势） */
  unlockAudio(): void {
    this.audio.unlock();
  }

  // ---------- 存档 / 槽位 / 序章 ----------
  private buildTitleMenu(): { view: TitleMenuView; latest: number | null } {
    const slots = listSlots();
    let latest: number | null = null;
    let bestT = -1;
    slots.forEach((s, i) => {
      if (s && s.savedAt > bestT) {
        bestT = s.savedAt;
        latest = i;
      }
    });
    const items: TitleMenuView['items'] = [];
    if (latest !== null) {
      const d = slots[latest]!;
      items.push({
        label: '继续游戏',
        sub: `槽位 ${latest + 1} · 觉醒 Lv.${d.player.level} · 据点 ${capturedCount(d)}/4 · ${formatPlayTime(d.playTime)}`,
      });
    }
    items.push({ label: '新游戏', sub: '从第一幕 · 现代《没画完的稿》开始' });
    items.push({ label: '存档管理', sub: '读取 / 删除（二次确认）/ 导出与导入 JSON' });
    return { view: { sel: Math.min(this.titleSel, items.length - 1), items }, latest };
  }

  titleView(): TitleMenuView {
    return this.buildTitleMenu().view;
  }

  private openSlots(mode: 'new' | 'manage'): void {
    this.slotMode = mode;
    this.slotSel = 0;
    this.slotConfirm = null;
    this.slotMsg = '';
    this.mode = 'slots';
    this.audio.play('menu');
  }

  slotsView(): SlotsView {
    const slots = listSlots();
    return {
      mode: this.slotMode,
      slots: slots.map((s) => ({ summary: s ? summarizeSave(s) : null })),
      sel: this.slotSel,
      confirm: this.slotConfirm,
      msg: this.slotMsg,
      touch: this.input.touchMode,
    };
  }

  private slotOccupied(slot: number): boolean {
    return readSlot(slot) !== null;
  }

  private mainSlotAction(slot: number): void {
    const occupied = this.slotOccupied(slot);
    if (this.slotMode === 'new') {
      if (occupied) {
        this.slotConfirm = { kind: 'overwrite', slot, sel: 0 };
        this.audio.play('menu');
      } else {
        this.startNewGame(slot);
      }
      return;
    }
    if (occupied) {
      this.loadSlot(slot);
    } else {
      this.slotMsg = `槽位 ${slot + 1} 为空`;
      this.audio.play('menu');
    }
  }

  private confirmSlots(ok: boolean): void {
    const c = this.slotConfirm;
    if (!c) return;
    this.slotConfirm = null;
    if (!ok) {
      this.audio.play('menu');
      return;
    }
    if (c.kind === 'delete') {
      deleteSlot(c.slot);
      this.slotMsg = `已删除槽位 ${c.slot + 1}`;
      this.audio.play('menu');
    } else {
      this.audio.play('quest');
      this.startNewGame(c.slot);
    }
  }

  private updateSlots(): void {
    const click = this.input.takeClick();
    // 二次确认
    if (this.slotConfirm) {
      if (this.pressed('escape')) {
        this.confirmSlots(false);
        return;
      }
      if (
        this.pressed('a') || this.pressed('arrowleft') || this.pressed('d') || this.pressed('arrowright') ||
        this.pressed('w') || this.pressed('s') || this.pressed('arrowup') || this.pressed('arrowdown')
      ) {
        this.slotConfirm.sel = this.slotConfirm.sel === 0 ? 1 : 0;
        this.audio.play('menu');
        return;
      }
      if (click) {
        const x0 = W / 2 - UI.SLOTS_UI.confirmW / 2;
        const y0 = H / 2 - UI.SLOTS_UI.confirmH / 2;
        for (let i = 0; i < 2; i++) {
          const bx = x0 + UI.SLOTS_UI.confirmBtnX + i * (UI.SLOTS_UI.confirmBtnW + UI.SLOTS_UI.confirmBtnGap);
          const by = y0 + UI.SLOTS_UI.confirmBtnY;
          if (click.x >= bx && click.x <= bx + UI.SLOTS_UI.confirmBtnW && click.y >= by && click.y <= by + UI.SLOTS_UI.confirmBtnH) {
            this.confirmSlots(i === 1);
            return;
          }
        }
        this.confirmSlots(false);
        return;
      }
      if (this.pressed('enter') || this.pressed('space')) {
        this.confirmSlots(this.slotConfirm.sel === 1);
      }
      return;
    }
    if (this.pressed('escape')) {
      this.mode = 'title';
      this.titleSel = 0;
      this.audio.play('menu');
      return;
    }
    if (this.pressed('w') || this.pressed('arrowup')) {
      this.slotSel = (this.slotSel + 2) % 3;
      this.audio.play('menu');
    }
    if (this.pressed('s') || this.pressed('arrowdown')) {
      this.slotSel = (this.slotSel + 1) % 3;
      this.audio.play('menu');
    }
    if (this.pressed('d') || this.pressed('delete') || this.pressed('backspace')) {
      if (this.slotMode === 'manage' && this.slotOccupied(this.slotSel)) {
        this.slotConfirm = { kind: 'delete', slot: this.slotSel, sel: 0 };
        this.audio.play('menu');
      } else if (this.slotMode === 'manage') {
        this.slotMsg = `槽位 ${this.slotSel + 1} 为空，无需删除`;
      }
    }
    if (this.pressed('e') && this.slotMode === 'manage') this.exportSlot(this.slotSel);
    if (this.pressed('i') && this.slotMode === 'manage') this.triggerImport(this.slotSel);
    if (this.pressed('enter') || this.pressed('space')) {
      this.mainSlotAction(this.slotSel);
      return;
    }
    if (click) {
      const S = UI.SLOTS_UI;
      for (let i = 0; i < 3; i++) {
        const cy = S.cardY0 + i * S.cardStep;
        if (click.x >= S.mainBtnX && click.x <= S.mainBtnX + S.mainBtnW && click.y >= cy + S.btnOffY && click.y <= cy + S.btnOffY + S.btnH) {
          this.slotSel = i;
          this.mainSlotAction(i);
          return;
        }
        if (this.slotMode === 'manage' && click.x >= S.delBtnX && click.x <= S.delBtnX + S.delBtnW && click.y >= cy + S.btnOffY && click.y <= cy + S.btnOffY + S.btnH) {
          this.slotSel = i;
          if (this.slotOccupied(i)) {
            this.slotConfirm = { kind: 'delete', slot: i, sel: 0 };
            this.audio.play('menu');
          } else {
            this.slotMsg = `槽位 ${i + 1} 为空，无需删除`;
          }
          return;
        }
        if (click.x >= S.cardX && click.x <= S.cardX + S.cardW && click.y >= cy && click.y <= cy + S.cardH) {
          this.slotSel = i;
          this.audio.play('menu');
          return;
        }
      }
      for (let i = 0; i < 3; i++) {
        const bx = S.footX[i]!;
        if (click.x >= bx && click.x <= bx + S.footW && click.y >= S.footY && click.y <= S.footY + S.footH) {
          if (i === 2) {
            this.mode = 'title';
            this.titleSel = 0;
            this.audio.play('menu');
          } else if (this.slotMode === 'manage') {
            if (i === 0) this.exportSlot(this.slotSel);
            else this.triggerImport(this.slotSel);
          }
          return;
        }
      }
    }
  }

  private updateTitle(): void {
    const menu = this.buildTitleMenu();
    const n = menu.view.items.length;
    this.titleSel = Math.max(0, Math.min(n - 1, this.titleSel));
    if (this.pressed('w') || this.pressed('arrowup')) {
      this.titleSel = (this.titleSel + n - 1) % n;
      this.audio.play('menu');
    }
    if (this.pressed('s') || this.pressed('arrowdown')) {
      this.titleSel = (this.titleSel + 1) % n;
      this.audio.play('menu');
    }
    let activate = this.pressed('enter') || this.pressed('space');
    const click = this.input.takeClick();
    if (click) {
      for (let i = 0; i < n; i++) {
        const y = UI.TITLE_UI.y + i * (UI.TITLE_UI.h + UI.TITLE_UI.gap);
        if (click.x >= UI.TITLE_UI.x && click.x <= UI.TITLE_UI.x + UI.TITLE_UI.w && click.y >= y && click.y <= y + UI.TITLE_UI.h) {
          this.titleSel = i;
          activate = true;
        }
      }
    }
    if (!activate) return;
    this.audio.unlock();
    this.audio.play('menu');
    const label = menu.view.items[this.titleSel]?.label;
    if (label === '继续游戏' && menu.latest !== null) {
      this.loadSlot(menu.latest);
    } else if (label === '新游戏') {
      this.openSlots('new');
    } else if (label === '存档管理') {
      this.openSlots('manage');
    }
  }

  private startNewGame(slot: number): void {
    this.resetRun();
    this.activeSlot = Math.max(0, Math.min(2, slot));
    this.prologue = new PrologueScene();
    this.prologueSeen = false;
    this.prologueMode = 'none';
    this.mode = 'prologue';
    this.audio.unlock();
    this.audio.setMusic(false);
    this.saveNow();
  }

  private finishPrologue(skipped: boolean): void {
    this.prologue = null;
    this.prologueSeen = true;
    this.prologueMode = skipped ? 'skipped' : 'watched';
    this.mode = 'play';
    this.fadeIn = 1;
    this.hintBarT = 10;
    this.hours = 20;
    this.day = 1;
    this.glitchT = 0;
    this.audio.unlock();
    this.audio.setMusic(true);
    this.addToast(`欢迎来到晨星镇，异乡人（${this.clockLabel()}）`, COLOR.gold);
    this.addToast('先往西北走，到蓝顶的冒险者公会找米拉（小地图金色标记 / 金色箭头）', COLOR.text);
    this.audio.play('reset');
    this.saveNow();
  }

  private updatePrologue(dt: number): void {
    if (!this.prologue) {
      this.finishPrologue(false);
      return;
    }
    this.prologue.update(dt, this.input, (skipped) => this.finishPrologue(skipped));
  }

  backToTitle(): void {
    if (this.inDungeon) this.exitDungeon(false);
    this.saveNow();
    this.prologue = null;
    this.clampPlayerToSpawn();
    this.mode = 'title';
    this.titleSel = 0;
    this.audio.setMusic(false);
    this.audio.play('menu');
  }

  private clampPlayerToSpawn(): void {
    const tx = Math.floor(this.player.x / TILE);
    const tz = Math.floor(this.player.y / TILE);
    const kind = this.world.tileKindAt(tx, tz);
    if (this.world.circleBlocked(this.player.x, this.player.y, 5) || kind === 'void' || kind === 'water') {
      this.player.x = this.world.playerSpawn.x;
      this.player.y = this.world.playerSpawn.y;
    }
  }

  private enterEpilogue(): void {
    this.flags.epilogue = true;
    this.quest.stage = 8;
    this.mode = 'play';
    this.fadeIn = 1;
    this.hintBarT = 10;
    this.audio.play('quest');
    this.addToast('后日谈 · 你留在了画里（可自由占点、守夜、刷怪）', COLOR.gold);
    this.addToast('镇民们说起明天时，好像多了点盼头。', COLOR.cyan);
    this.saveNow();
  }

  private updateEnding(): void {
    if (this.pressed('a') || this.pressed('arrowleft') || this.pressed('d') || this.pressed('arrowright')) {
      this.endingSel = this.endingSel === 0 ? 1 : 0;
      this.audio.play('menu');
    }
    let act: number | null = null;
    if (this.pressed('enter') || this.pressed('space') || this.pressed('e')) act = this.endingSel;
    if (this.pressed('escape')) act = 1;
    const click = this.input.takeClick();
    if (click) {
      const totalW = UI.ENDING_UI.btnW * 2 + UI.ENDING_UI.btnGap;
      const bx0 = W / 2 - totalW / 2;
      for (let i = 0; i < 2; i++) {
        const bx = bx0 + i * (UI.ENDING_UI.btnW + UI.ENDING_UI.btnGap);
        if (click.x >= bx && click.x <= bx + UI.ENDING_UI.btnW && click.y >= UI.ENDING_UI.btnY && click.y <= UI.ENDING_UI.btnY + UI.ENDING_UI.btnH) {
          act = i;
        }
      }
    }
    if (act === 0) this.enterEpilogue();
    else if (act === 1) this.backToTitle();
  }

  // ---------- 存档读写 ----------
  collectSave(slot: number): SaveData {
    const p = this.player;
    const pos = this.inDungeon ? this.dungeonReturnPos : { x: p.x, y: p.y };
    return {
      version: 1,
      savedAt: Date.now(),
      slot,
      playTime: this.playTime,
      prologueSeen: this.prologueSeen,
      prologueMode: this.prologueMode,
      day: this.day,
      hours: this.hours,
      player: { x: pos.x, y: pos.y, dir: p.dir, level: p.level, exp: p.exp, hp: p.hp, mp: p.mp },
      skillPoints: this.skillPoints,
      skills: { ...this.skills },
      equipment: { sword: true, cloak: true, amulet: true, boots: true, crown: this.flags.bossDefeated },
      items: { ...this.items },
      quest: { ...this.quest },
      strongholds: JSON.parse(JSON.stringify(this.strongholds)) as Record<StrongholdId, StrongholdSave>,
      tide: { ...this.tide },
      nextTideAbs: this.nextTideAbs,
      flags: { ...this.flags },
    };
  }

  saveNow(): void {
    if (this.activeSlot === null) return;
    if (this.mode === 'title' || this.mode === 'slots') return;
    try {
      writeSlot(this.activeSlot, this.collectSave(this.activeSlot));
    } catch {
      /* localStorage 不可用时不影响游戏 */
    }
  }

  applySave(data: SaveData): void {
    this.resetRun();
    this.activeSlot = data.slot;
    const p = this.player;
    p.level = data.player.level;
    p.exp = data.player.exp;
    p.expNext = 30 + p.level * 18;
    p.maxHp = 100 + CLOAK_HP_BONUS + (p.level - 1) * 15;
    p.maxMp = 30 + (p.level - 1) * 5;
    p.hp = Math.max(1, Math.min(p.maxHp, data.player.hp));
    p.mp = Math.max(0, Math.min(p.maxMp, data.player.mp));
    p.dir = (['down', 'up', 'left', 'right'].includes(data.player.dir) ? data.player.dir : 'down') as Dir;
    const px = Math.max(24, Math.min(WORLD - 24, data.player.x));
    const py = Math.max(24, Math.min(WORLD - 24, data.player.y));
    if (!this.world.circleBlocked(px, py, 5)) {
      p.x = px;
      p.y = py;
    }
    this.day = Math.max(1, data.day);
    this.hours = data.hours;
    this.playTime = data.playTime;
    this.prologueSeen = data.prologueSeen;
    this.prologueMode = data.prologueMode;
    this.items = { ...data.items };
    this.quest = { ...data.quest };
    this.skills = { ...data.skills };
    this.skillPoints = data.skillPoints;
    this.strongholds = JSON.parse(JSON.stringify(data.strongholds)) as Record<StrongholdId, StrongholdSave>;
    this.tide = { ...data.tide };
    this.nextTideAbs = data.nextTideAbs;
    this.flags = { ...data.flags };
    this.applyStrongholdOccupation();
    if (this.tide.active && this.tide.strongholdId) {
      this.spawnTideWave(this.tide.strongholdId, this.tide.waveLeft, false);
    }
    this.cam.x = Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    this.cam.y = Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    this.reconcileProgress(true);
  }

  loadSlot(slot: number): boolean {
    let data: SaveData | null = null;
    try {
      data = readSlot(slot);
    } catch {
      data = null;
    }
    if (!data) {
      this.slotMsg = `槽位 ${slot + 1} 为空或存档损坏`;
      this.audio.play('menu');
      return false;
    }
    try {
      this.applySave(data);
    } catch (err) {
      this.slotMsg = `读取失败：${err instanceof Error ? err.message : String(err)}`;
      return false;
    }
    this.audio.unlock();
    this.audio.play('quest');
    this.slotMsg = '';
    if (!data.prologueSeen) {
      this.prologue = new PrologueScene();
      this.mode = 'prologue';
      this.audio.setMusic(false);
    } else if (data.flags.endingSeen && !data.flags.epilogue) {
      this.mode = 'ending';
      this.endingSel = 0;
      this.audio.setMusic(true);
    } else {
      this.mode = 'play';
      this.fadeIn = 1;
      this.hintBarT = 10;
      this.audio.setMusic(true);
      this.addToast(`继续冒险 · 第 ${this.day} 天 ${this.clockLabel()} · 据点 ${this.capturedStrongholds()}/4`, COLOR.gold);
      if (this.tide.active) this.addToast('夜潮仍在继续——快去据点守夜！', COLOR.red);
    }
    return true;
  }

  exportSlot(slot: number): boolean {
    const data = this.activeSlot === slot && this.mode !== 'title' && this.mode !== 'slots' ? this.collectSave(slot) : readSlot(slot);
    if (!data) {
      this.slotMsg = `槽位 ${slot + 1} 为空，无法导出`;
      this.audio.play('menu');
      return false;
    }
    try {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pixels-end-save-slot${slot + 1}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.slotMsg = `已导出槽位 ${slot + 1}（pixels-end-save-slot${slot + 1}.json）`;
      this.audio.play('trade');
      return true;
    } catch (err) {
      this.slotMsg = `导出失败：${err instanceof Error ? err.message : String(err)}`;
      return false;
    }
  }

  private triggerImport(slot: number): void {
    try {
      if (this.importInput) this.importInput.remove();
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.style.display = 'none';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) {
          input.remove();
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          this.importSaveText(String(reader.result ?? ''), slot);
          input.remove();
        };
        reader.onerror = () => {
          this.slotMsg = '导入失败：无法读取文件';
          input.remove();
        };
        reader.readAsText(file);
      };
      document.body.appendChild(input);
      this.importInput = input;
      input.click();
    } catch {
      this.slotMsg = '导入失败：当前环境不支持文件选择，请使用导出的 JSON 文本';
    }
  }

  importSaveText(text: string, slot: number): boolean {
    const res = parseSaveJson(text, slot);
    if (!res.ok) {
      this.slotMsg = res.error;
      this.audio.play('menu');
      return false;
    }
    if (!writeSlot(slot, res.data)) {
      this.slotMsg = '导入失败：浏览器无法写入本地存档（localStorage 不可用）';
      return false;
    }
    const saved = readSlot(slot) ?? res.data;
    this.slotMsg = `导入成功：槽位 ${slot + 1} · 觉醒 Lv.${saved.player.level} · 据点 ${capturedCount(saved)}/4`;
    this.audio.play('trade');
    return true;
  }

  /** 触屏按键 → 当前界面下对应的逻辑按键（触屏模式下菜单/战斗/交易共用一套虚拟按键） */
  touchKeys(id: TouchButtonId): string[] {
    if (this.mode === 'prologue') {
      return id === 'attack' || id === 'cast' || id === 'interact' ? ['e'] : [];
    }
    if (this.mode === 'slots') {
      if (id === 'attack') return ['enter'];
      if (id === 'interact' || id === 'pause' || id === 'bag') return ['escape'];
      return [];
    }
    if (this.mode === 'ending') {
      if (id === 'attack' || id === 'interact') return ['enter'];
      if (id === 'pause' || id === 'bag') return ['escape'];
      return [];
    }
    switch (id) {
      case 'attack':
        if (this.mode === 'play') return ['j'];
        if (this.mode === 'shop') return ['1'];
        if (this.mode === 'panel') return this.panelTab === 0 ? ['r'] : this.panelTab === 1 ? ['enter'] : [];
        if (this.mode === 'anchor') return ['1'];
        return ['enter'];
      case 'cast':
        if (this.mode === 'play') return ['k'];
        if (this.mode === 'shop') return ['2'];
        if (this.mode === 'panel') return ['q'];
        if (this.mode === 'anchor') return ['2'];
        return ['enter'];
      case 'interact':
        if (this.mode === 'shop' || this.mode === 'anchor') return ['escape'];
        if (this.mode === 'panel') return ['e'];
        return ['e', 'enter'];
      case 'potion':
        if (this.mode === 'play') return ['h'];
        if (this.mode === 'shop') return ['3'];
        if (this.mode === 'anchor') return ['3'];
        return [];
      case 'rewrite':
        if (this.mode === 'play') return ['l'];
        if (this.mode === 'shop') return ['4'];
        return [];
      case 'bag':
        if (this.mode === 'play' || this.mode === 'panel') return ['b'];
        return ['escape'];
      case 'pause':
        return ['escape'];
    }
  }

  // ---------- 主更新 ----------
  update(dt: number): void {
    this.time += dt;
    this.audio.updateMusic();
    const inRun = this.mode !== 'title' && this.mode !== 'slots' && this.mode !== 'prologue' && this.mode !== 'ending';
    if (inRun) this.playTime += dt;
    switch (this.mode) {
      case 'title':
        this.updateTitle();
        break;
      case 'prologue':
        this.updatePrologue(dt);
        break;
      case 'slots':
        this.updateSlots();
        break;
      case 'play':
        if (this.inDungeon) this.updateDungeonPlay(dt);
        else this.updatePlay(dt);
        break;
      case 'dialogue':
        this.updateDialogue(dt);
        break;
      case 'panel':
        this.updatePanel(dt);
        break;
      case 'pause':
        this.updatePause();
        break;
      case 'help':
        if (this.pressed('escape') || this.pressed('enter') || this.pressed('space') || this.input.takeClick()) {
          this.audio.play('menu');
          this.mode = 'pause';
        }
        break;
      case 'shop':
        this.updateShop();
        break;
      case 'anchor':
        this.updateAnchor();
        break;
      case 'ending':
        this.updateEnding();
        break;
      case 'dead':
        this.updateDead(dt);
        break;
    }
    this.updateEffectsInMenus(dt);
    if (inRun && this.mode !== 'dead') {
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 9;
        this.saveNow();
      }
    }
    this.input.endFrame();
  }

  private pressed(k: string): boolean {
    return this.input.wasPressed(k);
  }
  private down(k: string): boolean {
    return this.input.isDown(k);
  }

  private updatePanel(dt: number): void {
    void dt;
    const click = this.input.takeClick();
    const A = UI.INV_UI;
    const { px, py, pw, ph } = A;
    // 鼠标 / 触屏点击：页签 / 技能行 / 面板外关闭（与 ui.drawInventoryPanel 布局共用 INV_UI）
    if (click) {
      if (click.x < px || click.x > px + pw || click.y < py || click.y > py + ph) {
        this.mode = 'play';
        this.audio.play('menu');
        return;
      }
      // 触屏 / 鼠标：右上角「关闭」按钮
      if (click.x >= A.px + A.pw - 82 && click.x <= A.px + A.pw - 10 && click.y >= A.py && click.y <= A.py + 26) {
        this.mode = 'play';
        this.audio.play('menu');
        return;
      }
      if (click.y >= A.tabY && click.y <= A.tabY + A.tabH) {
        for (let i = 0; i < A.tabCount; i++) {
          const tx = A.tabX + i * A.tabStep;
          if (click.x >= tx && click.x <= tx + A.tabW) {
            this.panelTab = i as 0 | 1 | 2 | 3;
            this.skillSel = 0;
            this.audio.play('menu');
            return;
          }
        }
      }
      if (this.panelTab === 1) {
        for (let i = 0; i < 5; i++) {
          const iy = A.cy + i * A.skillStep;
          if (click.x >= A.cx && click.x <= A.cx + A.cw && click.y >= iy && click.y <= iy + A.skillH) {
            this.skillSel = i;
            this.tryUpgradeSkill(i);
            return;
          }
        }
      }
      // 背包页：点击旧卷轴提示条直接阅读（触屏无 R 键）
      if (this.panelTab === 0 && this.items.scroll > 0 && click.x >= A.cx && click.x <= A.cx + A.cw && click.y >= 218 && click.y <= 242) {
        this.openScrollReader();
        return;
      }
      return;
    }
    if (this.pressed('b') || this.pressed('tab') || this.pressed('escape')) {
      this.mode = 'play';
      this.audio.play('menu');
      return;
    }
    if (this.pressed('1')) {
      this.panelTab = 0;
      this.audio.play('menu');
    }
    if (this.pressed('2')) {
      this.panelTab = 1;
      this.audio.play('menu');
    }
    if (this.pressed('3')) {
      this.panelTab = 2;
      this.audio.play('menu');
    }
    if (this.pressed('4')) {
      this.panelTab = 3;
      this.skillSel = 0;
      this.audio.play('menu');
    }
    if (this.pressed('q') || this.pressed('arrowleft')) {
      this.panelTab = ((this.panelTab + 3) % 4) as 0 | 1 | 2 | 3;
      this.skillSel = 0;
      this.audio.play('menu');
    }
    if (this.pressed('e') || this.pressed('arrowright')) {
      this.panelTab = ((this.panelTab + 1) % 4) as 0 | 1 | 2 | 3;
      this.skillSel = 0;
      this.audio.play('menu');
    }
    if (this.panelTab === 1) {
      if (this.pressed('w') || this.pressed('arrowup')) {
        this.skillSel = (this.skillSel + 4) % 5;
        this.audio.play('menu');
      }
      if (this.pressed('s') || this.pressed('arrowdown')) {
        this.skillSel = (this.skillSel + 1) % 5;
        this.audio.play('menu');
      }
      if (this.pressed('enter') || this.pressed('space')) this.tryUpgradeSkill(this.skillSel);
    }
    // 阅读旧卷轴（第三幕起：写着落墨与第 0 笔的线索）
    if (this.pressed('r') && this.panelTab === 0 && this.items.scroll > 0) this.openScrollReader();
  }

  /** 展开旧卷轴对话（键盘 R / 触屏点击背包页提示条均可触发） */
  private openScrollReader(): void {
    this.mode = 'play';
    this.audio.play('scroll');
    const ended = this.flags.endingSeen || this.flags.epilogue;
    this.openDialogue(
      ended
        ? [
            { speaker: '旧卷轴', portrait: 12, text: '旧卷轴翻到背面，墨迹在月光下缓缓浮现：' },
            { speaker: '旧卷轴', portrait: 12, text: '「第 0 笔：把它画完。」' },
            { speaker: '旧卷轴', portrait: 12, text: '（第一页已经定稿。下一页的坐标：NEXT CANVAS: ? / 480×270 / UNTITLED）' },
          ]
        : [
            { speaker: '旧卷轴', portrait: 12, text: '卷轴上的字迹在月光下缓缓浮现：' },
            { speaker: '旧卷轴', portrait: 12, text: '「先去墨锚落墨定稿，占下两处据点，守过一夜擦除潮；地牢深处的封印自会松开。」' },
            { speaker: '旧卷轴', portrait: 12, text: '（背面似乎还有一行字，被墨迹盖住了。）' },
          ],
      () => {
        this.audio.play('scroll');
        this.addToast(ended ? '旧卷轴背面：第 0 笔 · 把它画完。' : '旧卷轴已阅毕：先去墨锚落墨定稿', COLOR.cyan);
      }
    );
  }

  private skillUnlocked(key: SkillKey): boolean {
    if (key === 'ward') return this.player.level >= 2;
    if (key === 'rewrite') return this.flags.rewriteUnlocked;
    return true;
  }

  tryUpgradeSkill(index: number): boolean {
    const key = SKILL_KEYS[index];
    if (!key) return false;
    this.skillSel = index;
    const names: Record<SkillKey, string> = { slash: '基础斩击', fire: '火球术', ward: '星辉护体', step: '疾风步', rewrite: '像素改写' };
    if (!this.skillUnlocked(key)) {
      this.setPanelMsg(key === 'ward' ? '星辉护体：觉醒度 Lv.2 后解锁（受击无敌 +0.25s / 点）' : '像素改写：在西北遗迹拜访艾拉后解锁');
      this.audio.play('menu');
      return false;
    }
    if (this.skills[key] >= SKILL_MAX_RANK) {
      this.setPanelMsg(`「${names[key]}」已达到最高等级 ${SKILL_MAX_RANK}`);
      this.audio.play('menu');
      return false;
    }
    if (this.skillPoints <= 0) {
      this.setPanelMsg('没有可用的技能点（升级觉醒度 / 首次落墨获得）');
      this.audio.play('menu');
      return false;
    }
    this.skillPoints--;
    this.skills[key]++;
    this.setPanelMsg(`「${names[key]}」提升至 ${this.skills[key]}/${SKILL_MAX_RANK}（剩余技能点 ${this.skillPoints}）`);
    this.addToast(`「${names[key]}」升级！Lv.${this.skills[key]}/${SKILL_MAX_RANK}`, '#ffe89a');
    this.audio.play('levelup');
    this.saveNow();
    return true;
  }

  private setPanelMsg(msg: string): void {
    this.panelMsg = msg;
    this.panelMsgT = 2.8;
  }

  // ---------- 墨锚面板（落墨 / 加固 / 修补 / 补给） ----------
  absTime(): number {
    return (this.day - 1) * 24 + this.hours;
  }

  private supplyWait(): number {
    const id = this.anchorId;
    if (!id) return 0;
    return Math.max(0, this.strongholds[id]!.supplyReadyAbs - this.absTime());
  }

  private openAnchor(id: StrongholdId): void {
    this.anchorId = id;
    this.anchorMsg = '';
    this.mode = 'anchor';
    this.player.moving = false;
    this.audio.play('dialog');
  }

  anchorView(): AnchorView {
    const id = this.anchorId ?? 'camp';
    const def = STRONGHOLD_BY_ID[id];
    const st = this.strongholds[id]!;
    const guardsLeft = this.monsters.filter((m) => !m.dead && m.role === 'guard' && m.strongholdId === id).length;
    const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
    const captured = st.captured;
    const wait = this.supplyWait();
    const rows = captured
      ? [
          {
            key: '1',
            label: st.anchorLevel >= 2 ? '加固墨锚（已满级）' : '加固墨锚',
            cost: st.anchorLevel >= 2 ? '—' : `${FORTIFY_COST.coin} 金币 + ${FORTIFY_COST.ink} 墨`,
            disabled: st.anchorLevel >= 2 || this.items.coin < FORTIFY_COST.coin || this.items.ink < FORTIFY_COST.ink,
          },
          {
            key: '2',
            label: '修补稳定度 +1',
            cost: `${REPAIR_COST} 金币`,
            disabled: st.stability >= maxStab || this.items.coin < REPAIR_COST,
          },
          {
            key: '3',
            label: '补给休整（回满生命与魔力）',
            cost: wait > 0 ? `约 ${Math.ceil(wait * 14)} 秒` : '免费',
            disabled: wait > 0,
          },
        ]
      : [
          { key: '1', label: '落墨定稿', cost: `墨 ×${INK_CAPTURE_COST}`, disabled: guardsLeft > 0 || this.items.ink < INK_CAPTURE_COST },
          { key: '2', label: '离开', cost: 'Esc', disabled: false },
        ];
    return {
      name: def.name,
      blurb: def.blurb,
      captured,
      ink: this.items.ink,
      guardsLeft,
      guardTotal: def.guardCount,
      cost: INK_CAPTURE_COST,
      stability: st.stability,
      maxStability: maxStab,
      anchorLevel: st.anchorLevel,
      canUpgrade: st.anchorLevel < 2,
      canRepair: st.stability < maxStab,
      supplyWaitSec: wait * 14,
      rows,
      msg: this.anchorMsg,
      touch: this.input.touchMode,
    };
  }

  private updateAnchor(): void {
    const id = this.anchorId;
    if (!id) {
      this.mode = 'play';
      return;
    }
    if (this.pressed('escape') || this.pressed('e') || this.pressed('p')) {
      this.mode = 'play';
      this.anchorMsg = '';
      this.audio.play('menu');
      return;
    }
    if (this.pressed('1')) this.anchorPrimary(id);
    else if (this.pressed('2')) {
      if (this.strongholds[id]!.captured) this.repairStronghold(id);
      else this.mode = 'play';
    } else if (this.pressed('3')) this.anchorSupply(id);
    const click = this.input.takeClick();
    if (!click) return;
    const A = UI.ANCHOR_UI;
    const rowCount = this.strongholds[id]!.captured ? 3 : 2;
    for (let i = 0; i < rowCount; i++) {
      const ry = A.rowY0 + i * A.rowStep;
      if (click.x >= A.rowX && click.x <= A.rowX + A.rowW && click.y >= ry && click.y <= ry + A.rowH) {
        if (i === 0) this.anchorPrimary(id);
        else if (i === 1) {
          if (this.strongholds[id]!.captured) this.repairStronghold(id);
          else {
            this.mode = 'play';
            this.anchorMsg = '';
            this.audio.play('menu');
          }
        } else this.anchorSupply(id);
        return;
      }
    }
    if (click.x < A.px || click.x > A.px + A.pw || click.y < A.py || click.y > A.py + A.ph) {
      this.mode = 'play';
      this.anchorMsg = '';
      this.audio.play('menu');
    }
  }

  private anchorPrimary(id: StrongholdId): void {
    if (this.strongholds[id]!.captured) this.fortifyStronghold(id);
    else this.captureStronghold(id);
  }

  private captureStronghold(id: StrongholdId): void {
    const def = STRONGHOLD_BY_ID[id];
    const st = this.strongholds[id]!;
    const guardsLeft = this.monsters.filter((m) => !m.dead && m.role === 'guard' && m.strongholdId === id).length;
    if (guardsLeft > 0) {
      this.anchorMsg = `附近还有 ${guardsLeft} 名守卫，先清掉它们再落墨。`;
      this.audio.play('menu');
      return;
    }
    if (this.items.ink < INK_CAPTURE_COST) {
      this.anchorMsg = `墨不足（需要 ${INK_CAPTURE_COST}，现有 ${this.items.ink}）——清怪、委托与守夜都能得到墨。`;
      this.audio.play('menu');
      return;
    }
    const firstEver = this.capturedStrongholds().length === 0;
    this.items.ink -= INK_CAPTURE_COST;
    st.captured = true;
    st.stability = STABILITY_MAX[st.anchorLevel as 1 | 2];
    st.nextYieldAbs = this.absTime() + YIELD_INTERVAL_HOURS;
    st.supplyReadyAbs = 0;
    if (firstEver) this.skillPoints += 1;
    this.suppressAroundStronghold(id);
    const pos = strongholdAnchorPos(def);
    this.burst(pos.x, pos.y - 8, '#7fe7ff', 26);
    this.burst(pos.x, pos.y - 8, '#b9b2ff', 16);
    this.anchorMsg = `落墨定稿！${def.name} 已成为据点。${firstEver ? '获得 1 技能点。' : ''}`;
    this.bannerT = 3.2;
    this.bannerTitle = `落墨定稿 · ${def.name}`;
    this.bannerSub = `稳定度 ${st.stability}/${STABILITY_MAX[st.anchorLevel as 1 | 2]} · 每 ${YIELD_INTERVAL_HOURS} 小时产出墨与金币`;
    this.addToast(`落墨定稿！${def.name} 已成为据点（已占 ${this.capturedStrongholds()}/4）`, COLOR.cyan);
    this.audio.play('quest');
    this.glitchT = 0.5;
    this.reconcileProgress();
    this.saveNow();
  }

  private fortifyStronghold(id: StrongholdId): void {
    const st = this.strongholds[id]!;
    const def = STRONGHOLD_BY_ID[id];
    if (st.anchorLevel >= 2) {
      this.anchorMsg = '墨锚已经加固到最高等级。';
      this.audio.play('menu');
      return;
    }
    if (this.items.coin < FORTIFY_COST.coin || this.items.ink < FORTIFY_COST.ink) {
      this.anchorMsg = `材料不足：加固需要 ${FORTIFY_COST.coin} 金币 + ${FORTIFY_COST.ink} 墨`;
      this.audio.play('menu');
      return;
    }
    this.items.coin -= FORTIFY_COST.coin;
    this.items.ink -= FORTIFY_COST.ink;
    st.anchorLevel = 2;
    st.stability = STABILITY_MAX[2];
    const pos = strongholdAnchorPos(def);
    this.burst(pos.x, pos.y - 6, '#ffe89a', 24);
    this.anchorMsg = '墨锚加固完成：稳定度上限 5、夜潮擦除团 3→2，并开启补给点。';
    this.addToast(`${def.name}：墨锚加固完成（补给点已开启）`, COLOR.gold);
    this.bannerT = 2.6;
    this.bannerTitle = `墨锚加固 · ${def.name}`;
    this.bannerSub = '稳定度上限 5 · 夜潮减弱 · 解锁补给休整';
    this.audio.play('levelup');
    this.saveNow();
  }

  private repairStronghold(id: StrongholdId): void {
    const st = this.strongholds[id]!;
    const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
    if (st.stability >= maxStab) {
      this.anchorMsg = '稳定度已满，无需修补。';
      this.audio.play('menu');
      return;
    }
    if (this.items.coin < REPAIR_COST) {
      this.anchorMsg = `金币不足：修补需要 ${REPAIR_COST} 金币`;
      this.audio.play('menu');
      return;
    }
    this.items.coin -= REPAIR_COST;
    st.stability = Math.min(maxStab, st.stability + 1);
    this.anchorMsg = `修补完成：稳定度 ${st.stability}/${maxStab}`;
    this.audio.play('trade');
    this.saveNow();
  }

  private anchorSupply(id: StrongholdId): void {
    const st = this.strongholds[id]!;
    if (!st.captured) return;
    if (st.anchorLevel < 2) {
      this.anchorMsg = '加固墨锚后才会开启补给点。';
      this.audio.play('menu');
      return;
    }
    if (this.absTime() < st.supplyReadyAbs) {
      this.anchorMsg = `补给点还在整理（约 ${Math.ceil((st.supplyReadyAbs - this.absTime()) * 14)} 秒）`;
      this.audio.play('menu');
      return;
    }
    const p = this.player;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    st.supplyReadyAbs = this.absTime() + SUPPLY_COOLDOWN_HOURS;
    this.anchorMsg = '在补给点休整：生命与魔力已回满。';
    this.audio.play('potion');
    this.burst(p.x, p.y - 12, '#ffe89a', 12);
    this.saveNow();
  }

  private updatePause(): void {
    // 返回标题二次确认（M5）
    if (this.pauseConfirm !== null) {
      if (this.pressed('escape') || this.pressed('p')) {
        this.pauseConfirm = null;
        this.audio.play('menu');
        return;
      }
      if (
        this.pressed('w') || this.pressed('arrowup') || this.pressed('s') || this.pressed('arrowdown') ||
        this.pressed('a') || this.pressed('arrowleft') || this.pressed('d') || this.pressed('arrowright')
      ) {
        this.pauseConfirm = this.pauseConfirm === 0 ? 1 : 0;
        this.audio.play('menu');
        return;
      }
      if (this.pressed('enter') || this.pressed('space')) {
        if (this.pauseConfirm === 1) {
          this.audio.play('menu');
          this.backToTitle();
        } else {
          this.pauseConfirm = null;
          this.audio.play('menu');
        }
      }
      return;
    }
    if (this.pressed('escape') || this.pressed('p')) {
      this.mode = 'play';
      this.audio.play('menu');
      return;
    }
    if (this.pressed('w') || this.pressed('arrowup')) {
      this.pauseSel = (this.pauseSel + 3) % 4;
      this.audio.play('menu');
    }
    if (this.pressed('s') || this.pressed('arrowdown')) {
      this.pauseSel = (this.pauseSel + 1) % 4;
      this.audio.play('menu');
    }
    if (this.pressed('enter') || this.pressed('space')) {
      if (this.pauseSel === 0) {
        this.mode = 'play';
        this.audio.play('menu');
      } else if (this.pauseSel === 1) {
        this.mode = 'help';
        this.audio.play('menu');
      } else if (this.pauseSel === 2) {
        const on = this.audio.toggle();
        this.audio.play('menu');
        if (on) this.addToast('音效已开启', COLOR.cyan);
      } else {
        this.pauseConfirm = 0;
        this.audio.play('menu');
      }
    }
  }

  private updateShop(): void {
    // 触屏 / 鼠标：直接点商品行交易，点面板外关闭（布局与 ui.drawShopPanel 共用 SHOP_UI）
    const click = this.input.takeClick();
    const S = UI.SHOP_UI;
    if (click) {
      if (click.x >= S.px + 14 && click.x <= S.px + S.pw - 14) {
        for (let row = 0; row < 4; row++) {
          const iy = S.rowY0 + row * S.rowStep;
          if (click.y >= iy && click.y <= iy + S.rowH) {
            if (row === 0) this.buyPotion();
            else if (row === 1) this.sellItem('gel', SELL_PRICES.gel);
            else if (row === 2) this.sellItem('ear', SELL_PRICES.ear);
            else this.sellItem('herb', SELL_PRICES.herb);
            return;
          }
        }
      }
      if (click.x < S.px || click.x > S.px + S.pw || click.y < S.py || click.y > S.py + S.ph) {
        this.mode = 'play';
        this.audio.play('menu');
        return;
      }
    }
    if (this.pressed('escape') || this.pressed('p') || this.pressed('e')) {
      this.mode = 'play';
      this.audio.play('menu');
      return;
    }
    if (this.pressed('1')) this.buyPotion();
    else if (this.pressed('2')) this.sellItem('gel', SELL_PRICES.gel);
    else if (this.pressed('3')) this.sellItem('ear', SELL_PRICES.ear);
    else if (this.pressed('4')) this.sellItem('herb', SELL_PRICES.herb);
  }

  private buyPotion(): void {
    if (this.items.coin < POTION_PRICE) {
      this.shopMsg = `金币不足：回复药水需要 ${POTION_PRICE} 金币`;
      this.audio.play('menu');
      return;
    }
    this.items.coin -= POTION_PRICE;
    this.items.potion++;
    this.shopMsg = `买入 回复药水 ×1（-${POTION_PRICE} 金币，现有 ×${this.items.potion}）`;
    this.audio.play('trade');
  }

  private sellItem(kind: 'gel' | 'ear' | 'herb', price: number): void {
    const names = { gel: '史莱姆凝胶', ear: '哥布林耳', herb: '月光草' } as const;
    if (this.items[kind] <= 0) {
      this.shopMsg = `没有可出售的${names[kind]}`;
      this.audio.play('menu');
      return;
    }
    this.items[kind]--;
    this.items.coin += price;
    this.shopMsg = `卖出 ${names[kind]} ×1（+${price} 金币，现有 ×${this.items[kind]}）`;
    this.audio.play('trade');
  }

  private updateDead(dt: number): void {
    this.deathT += dt;
    this.updateWorldAmbient(dt);
    if (this.deathT <= 2.0) return;
    const p = this.player;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.invulnT = 2;
    p.dir = 'down';
    p.moving = false;
    this.projectiles = [];
    if (this.deathInDungeon && this.inDungeon && this.dungeon) {
      p.x = this.dungeon.data.spawn.x;
      p.y = this.dungeon.data.spawn.y;
      this.resetDungeonMonsters();
      this.camToPlayer(true);
      this.mode = 'play';
      this.fadeIn = 1;
      this.audio.play('reset');
      this.addToast('墨迹重新拼合——你在地牢入口大厅苏醒', COLOR.cyan);
      this.saveNow();
      return;
    }
    // 主世界：第一次/每次死亡都在广场喷泉旁一格一格拼合复活
    this.inDungeon = false;
    this.dungeon = null;
    this.deathInDungeon = false;
    p.x = this.world.playerSpawn.x;
    p.y = this.world.playerSpawn.y;
    this.camToPlayer(true);
    this.mode = 'play';
    this.fadeIn = 1;
    this.reviveFxT = 1.3;
    this.audio.play('reset');
    this.addToast('像素重新拼合——你在晨星镇喷泉旁苏醒', COLOR.cyan);
    if (!this.flags.firstDeathSeen) {
      this.flags.firstDeathSeen = true;
      this.setThought('一格一格……我又拼回来了。', 3.4);
      this.addToast('第一次死亡：世界把你「重置」回了喷泉旁', COLOR.text);
    }
    this.saveNow();
  }

  private camToPlayer(instant = false): void {
    const p = this.player;
    const tx = Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    const ty = Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    if (instant) {
      this.cam.x = tx;
      this.cam.y = ty;
    }
  }

  setThought(text: string, t = 3): void {
    this.thought = { text, t };
  }

  private updateEffectsInMenus(dt: number): void {
    if (this.panelMsgT > 0) {
      this.panelMsgT -= dt;
      if (this.panelMsgT <= 0) this.panelMsg = null;
    }
    if (this.thought) {
      this.thought.t -= dt;
      if (this.thought.t <= 0) this.thought = null;
    }
    if (this.reviveFxT > 0) this.reviveFxT = Math.max(0, this.reviveFxT - dt);
    if (this.mode === 'pause' || this.mode === 'help' || this.mode === 'panel' || this.mode === 'shop' || this.mode === 'anchor') return;
    this.toasts = this.toasts.filter((t) => {
      t.t -= dt;
      return t.t > 0;
    });
    this.floaters = this.floaters.filter((f) => {
      f.life -= dt;
      f.y -= 12 * dt;
      return f.life > 0;
    });
  }

  private updateWorldAmbient(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    if (this.fadeIn > 0) this.fadeIn = Math.max(0, this.fadeIn - dt * 1.8);
    if (this.glitchT > 0) this.glitchT = Math.max(0, this.glitchT - dt * 1.1);
  }

  private updateDialogue(dt: number): void {
    this.updateWorldAmbient(dt);
    const dlg = this.dialogue;
    if (!dlg) {
      this.mode = 'play';
      return;
    }
    dlg.charT += dt;
    const line = dlg.lines[dlg.index]!;
    const total = line.text.length / 36;
    const advance = this.pressed('e') || this.pressed('space') || this.pressed('enter') || !!this.input.takeClick();
    if (!advance) {
      // L9：对话中 Esc 不再跳过整段并触发 onDone，只补全当前句
      if (this.pressed('escape') && dlg.charT < total) {
        dlg.charT = total;
        this.audio.play('dialog');
      }
      return;
    }
    if (dlg.charT < total) {
      dlg.charT = total;
      this.audio.play('dialog');
      return;
    }
    if (dlg.index < dlg.lines.length - 1) {
      dlg.index++;
      dlg.charT = 0;
      this.audio.play('dialog');
    } else {
      this.closeDialogue(true);
    }
  }

  private openDialogue(lines: DialogueLine[], onDone?: () => void): void {
    this.dialogue = { lines, index: 0, charT: 0, onDone };
    this.mode = 'dialogue';
    this.player.moving = false;
    this.audio.play('dialog');
  }

  private closeDialogue(runDone: boolean): void {
    const dlg = this.dialogue;
    this.dialogue = null;
    this.mode = 'play';
    this.cutsceneFlash = false;
    // L7：对话结束给 2 秒免战缓冲，避免刚关闭对话框就被贴脸魔物偷袭
    this.player.invulnT = Math.max(this.player.invulnT, 2);
    this.audio.play('dialog');
    if (runDone && dlg?.onDone) dlg.onDone();
  }

  private openShop(npcId: string): void {
    this.shopNpc = npcId;
    this.shopMsg = '';
    this.mode = 'shop';
    this.player.moving = false;
    this.audio.play('dialog');
  }

  // ---------- 探索 / 战斗 ----------
  private activeMonsters(): Monster[] {
    return this.inDungeon && this.dungeon ? this.dungeon.monsters : this.monsters;
  }

  private activeCollision(): { moveWithCollision: (e: { x: number; y: number }, dx: number, dy: number, r: number) => void; isSolidAt: (x: number, y: number) => boolean } {
    return this.inDungeon && this.dungeon ? this.dungeon.data : this.world;
  }

  private stepBonus(): number {
    return this.skills.step * 0.06;
  }

  private rewriteStunDur(): number {
    return 2.2 + this.skills.rewrite * 0.4;
  }

  private rewriteBarrierDur(): number {
    return 4 + this.skills.rewrite * 0.4;
  }

  private rewriteCdDur(): number {
    return Math.max(3, REWRITE_CD - this.skills.rewrite * 0.6);
  }

  /** J 挥剑 / K 火球 / L 像素改写 的输入、冷却反馈与缓冲（主世界与地牢共用） */
  private handleCombatInputs(): void {
    const p = this.player;
    if (this.pressed('j')) {
      if (p.attackCd <= 0) this.startSwing();
      else if (p.attackCd <= 0.16) this.jBuffered = true;
      else this.addFloater(p.x, p.y - 36, '挥剑冷却中', '#c9d2e8');
    }
    if (this.jBuffered && p.attackCd <= 0) {
      this.jBuffered = false;
      this.startSwing();
    }
    if (this.swingPending && p.attackT > 0 && p.attackT <= 0.27) {
      this.applySwordHit();
      this.swingPending = false;
    }
    if (this.pressed('k')) {
      if (p.castCd <= 0) this.tryCastFireball();
      else if (p.castCd <= 0.18) this.kBuffered = true;
      else this.addFloater(p.x, p.y - 36, '火球冷却中', '#8fb6ff');
    }
    if (this.kBuffered && p.castCd <= 0) {
      this.kBuffered = false;
      this.tryCastFireball();
    }
    if (this.pressed('l')) this.tryRewrite();
  }

  /** 像素改写（L · 6 MP）：一格像素屏障挡下一次伤害 + 定身附近小怪 + 清除附近敌方弹道 */
  private tryRewrite(): void {
    const p = this.player;
    if (!this.flags.rewriteUnlocked) {
      this.addFloater(p.x, p.y - 36, '尚未领悟像素改写（找艾拉）', '#c9b8ff');
      this.audio.play('menu');
      return;
    }
    if (p.rewriteCd > 0) {
      this.addFloater(p.x, p.y - 36, '像素改写冷却中', '#c9b8ff');
      this.audio.play('menu');
      return;
    }
    if (p.mp < REWRITE_MP_COST) {
      this.addFloater(p.x, p.y - 36, '魔力不足', '#8fb6ff');
      this.audio.play('menu');
      return;
    }
    p.mp -= REWRITE_MP_COST;
    p.rewriteCd = this.rewriteCdDur();
    p.barrierT = this.rewriteBarrierDur();
    const stun = this.rewriteStunDur();
    let stunned = 0;
    for (const m of this.activeMonsters()) {
      if (m.dead) continue;
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (m.kind === 'goblin_king') {
        if (d < 120) {
          m.stunT = Math.max(m.stunT ?? 0, 0.9 + this.skills.rewrite * 0.2);
          m.bossTelegraph = 0;
          m.bossMove = null;
          stunned++;
        }
      } else if (d < 68 + this.skills.rewrite * 6) {
        m.stunT = Math.max(m.stunT ?? 0, stun);
        stunned++;
      }
    }
    let cleared = 0;
    this.projectiles = this.projectiles.filter((pr) => {
      if (pr.owner === 'enemy' && Math.hypot(pr.x - p.x, pr.y - (p.y - 10)) < 90) {
        cleared++;
        return false;
      }
      return true;
    });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      this.particles.push({
        x: p.x + Math.cos(a) * 22,
        y: p.y - 10 + Math.sin(a) * 16,
        vx: Math.cos(a) * 30,
        vy: Math.sin(a) * 22 - 8,
        life: 0.5,
        maxLife: 0.5,
        color: i % 2 === 0 ? '#c9b8ff' : '#7fe7ff',
        size: 3,
        gravity: 0,
      });
    }
    this.addFloater(p.x, p.y - 44, '像素改写！', '#e0d4ff');
    this.addToast(
      `像素改写：屏障就绪${stunned > 0 ? ` · 定身 ${stunned} 个目标` : ''}${cleared > 0 ? ` · 清除 ${cleared} 发弹道` : ''}`,
      '#c9b8ff'
    );
    this.flags.rewriteTried = true;
    this.audio.play('scroll');
    this.audio.play('fireball');
  }

  private movePlayer(dt: number): void {
    const p = this.player;
    let mx = 0;
    let my = 0;
    if (this.down('w') || this.down('arrowup')) my -= 1;
    if (this.down('s') || this.down('arrowdown')) my += 1;
    if (this.down('a') || this.down('arrowleft')) mx -= 1;
    if (this.down('d') || this.down('arrowright')) mx += 1;
    const axis = this.input.axis();
    if (axis.mag > 0) {
      mx = axis.x;
      my = axis.y;
    }
    p.moving = mx !== 0 || my !== 0;
    if (!p.moving) return;
    const len = Math.hypot(mx, my);
    const analog = Math.min(1, len);
    mx /= len;
    my /= len;
    const sprint = this.down('shift') || this.input.isSprinting();
    let speed = (sprint ? 116 : 74) * (1 + BOOTS_SPEED_BONUS + this.stepBonus()) * analog;
    if (p.attackT > 0) speed *= 0.55;
    this.activeCollision().moveWithCollision(p, mx * speed * dt, my * speed * dt, 5);
    p.animT += dt * (sprint ? 1.45 : 1);
    p.dir = dirFromVec(mx, my);
  }

  private tickPlayerTimers(dt: number): void {
    const p = this.player;
    p.invulnT = Math.max(0, p.invulnT - dt);
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.castCd = Math.max(0, p.castCd - dt);
    p.rewriteCd = Math.max(0, p.rewriteCd - dt);
    p.barrierT = Math.max(0, p.barrierT - dt);
    p.attackT = Math.max(0, p.attackT - dt);
    p.castT = Math.max(0, p.castT - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.flashT = Math.max(0, p.flashT - dt);
    p.mp = Math.min(p.maxMp, p.mp + dt * (BASE_MP_REGEN + AMULET_MP_REGEN));
    if (this.bannerT > 0) this.bannerT = Math.max(0, this.bannerT - dt);
    this.hintBarT = Math.max(0, this.hintBarT - dt);
    const anyKey =
      this.pressed('j') || this.pressed('k') || this.pressed('l') || this.pressed('e') || this.pressed('space') || this.pressed('h') ||
      this.pressed('b') || this.pressed('tab') || this.pressed('escape') || this.pressed('p') ||
      this.down('w') || this.down('s') || this.down('a') || this.down('d') ||
      this.down('arrowup') || this.down('arrowdown') || this.down('arrowleft') || this.down('arrowright') || this.down('shift');
    if (anyKey) this.hintBarT = 4;
  }

  private updatePlay(dt: number): void {
    this.updateWorldAmbient(dt);
    // 丢弃探索态里的画布点击，避免之后打开对话/交易时被误当成一次点击
    this.input.takeClick();
    // L6：14 秒 / 游戏小时（约 5.6 分钟一天）；跨过 24:00 进入下一天
    this.hours += dt / 14;
    if (this.hours >= 24) {
      this.hours -= 24;
      this.day++;
      this.onNewDay();
    }
    this.tickPlayerTimers(dt);
    this.updateStrongholdEconomy();
    this.updateTides(dt);

    // 按键：面板 / 暂停 / 药水
    if (this.pressed('b') || this.pressed('tab')) {
      this.mode = 'panel';
      this.audio.play('menu');
      return;
    }
    if (this.pressed('escape') || this.pressed('p')) {
      this.saveNow();
      this.mode = 'pause';
      this.pauseSel = 0;
      this.pauseConfirm = null;
      this.audio.play('menu');
      return;
    }
    if (this.pressed('h')) this.drinkPotion();

    // 交互
    if (this.pressed('e') || this.pressed('space')) {
      const target = this.findInteractable();
      if (target) {
        this.interact(target);
        if (this.mode !== 'play') return;
      }
    }
    this.handleCombatInputs();
    this.movePlayer(dt);

    this.updateNpcs(dt);
    this.updateMonsters(dt);
    this.updatePickups(dt);
    this.updateProjectiles(dt);

    // 月光草刷新
    for (const it of this.interactables) {
      if (it.kind === 'herb' && !it.herbActive) {
        it.herbTimer = (it.herbTimer ?? 0) - dt;
        if ((it.herbTimer ?? 0) <= 0) {
          it.herbActive = true;
          this.burst(it.x, it.y - 4, '#b8ffd0', 6);
        }
      }
    }

    // 相机
    const p = this.player;
    const targetCamX = this.debugCamPos ? this.debugCamPos.x : Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    const targetCamY = this.debugCamPos ? this.debugCamPos.y : Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    if (this.debugCamPos) {
      this.cam.x = targetCamX;
      this.cam.y = targetCamY;
    } else {
      const k = 1 - Math.exp(-dt * 8);
      this.cam.x += (targetCamX - this.cam.x) * k;
      this.cam.y += (targetCamY - this.cam.y) * k;
    }
  }

  private updateDungeonPlay(dt: number): void {
    if (!this.dungeon) {
      this.inDungeon = false;
      this.mode = 'play';
      return;
    }
    this.updateWorldAmbient(dt);
    this.input.takeClick();
    this.tickPlayerTimers(dt);

    if (this.pressed('b') || this.pressed('tab')) {
      this.mode = 'panel';
      this.audio.play('menu');
      return;
    }
    if (this.pressed('escape') || this.pressed('p')) {
      this.saveNow();
      this.mode = 'pause';
      this.pauseSel = 0;
      this.pauseConfirm = null;
      this.audio.play('menu');
      return;
    }
    if (this.pressed('h')) this.drinkPotion();

    if ((this.pressed('e') || this.pressed('space')) && this.dungeonExitPrompt()) {
      this.exitDungeon(true);
      return;
    }
    this.handleCombatInputs();
    this.movePlayer(dt);
    this.updateDungeonMonsters(dt);
    this.updatePickups(dt);
    this.updateProjectiles(dt);

    const d = this.dungeon.data;
    const p = this.player;
    const maxX = Math.max(0, d.width - W);
    const maxY = Math.max(0, d.height - H);
    const k = 1 - Math.exp(-dt * 8);
    this.cam.x += (Math.max(0, Math.min(maxX, p.x - W / 2)) - this.cam.x) * k;
    this.cam.y += (Math.max(0, Math.min(maxY, p.y - H / 2)) - this.cam.y) * k;
  }

  private dungeonExitPrompt(): boolean {
    if (!this.dungeon) return false;
    return Math.hypot(this.player.x - this.dungeon.data.exit.x, this.player.y - this.dungeon.data.exit.y) < 26;
  }

  private startSwing(): void {
    const p = this.player;
    p.attackT = 0.36;
    p.attackCd = 0.42;
    this.swingPending = true;
    this.audio.play('slash');
  }

  private tryCastFireball(): void {
    const p = this.player;
    if (p.mp >= 4) {
      p.mp -= 4;
      p.castT = 0.36;
      p.castCd = 0.55;
      this.castFireball();
    } else {
      this.addFloater(p.x, p.y - 36, '魔力不足', '#8fb6ff');
    }
  }

  private swordDamage(): number {
    return SWORD_BASE_DMG + SWORD_EQUIP_BONUS + Math.floor((this.player.level - 1) / 2) + this.skills.slash * 2;
  }

  private fireballDamage(): number {
    return 7 + Math.floor((this.player.level - 1) / 2) + this.skills.fire * 2;
  }

  private drinkPotion(): void {
    const p = this.player;
    if (this.items.potion <= 0) {
      this.addToast('行囊里没有回复药水了', COLOR.textDim);
      return;
    }
    if (p.hp >= p.maxHp) {
      this.addToast('生命已满，不需要喝药', COLOR.textDim);
      return;
    }
    this.items.potion--;
    p.hp = Math.min(p.maxHp, p.hp + 40);
    this.addFloater(p.x, p.y - 34, '+40', COLOR.green);
    this.addToast('饮下回复药水：生命 +40', COLOR.green);
    this.burst(p.x, p.y - 14, '#ff9aa6', 8);
    this.audio.play('potion');
  }

  private gainExp(amount: number): void {
    const p = this.player;
    p.exp += amount;
    while (p.exp >= p.expNext) {
      p.exp -= p.expNext;
      p.level++;
      p.expNext = 30 + p.level * 18;
      p.maxHp += 15;
      p.maxMp += 5;
      this.skillPoints += 1;
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      const extra = p.level === 2 ? ' · 被动「星辉护体」觉醒' : '';
      this.addToast(`觉醒度提升！Lv.${p.level} · 获得 1 技能点（行囊「技能」页加点）${extra}`, COLOR.gold);
      this.burst(p.x, p.y - 14, '#ffec9a', 20);
      this.audio.play('levelup');
    }
  }

  private findInteractable(): Interactable | null {
    const p = this.player;
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const it of this.interactables) {
      if (it.kind === 'herb' && !it.herbActive) continue;
      const d = Math.hypot(it.x - p.x, it.y - p.y);
      if (d <= it.r + 4 && d < bestD) {
        best = it;
        bestD = d;
      }
    }
    return best;
  }

  private updateNpcs(dt: number): void {
    const p = this.player;
    for (const n of this.npcs) {
      n.attackT = 0;
      n.castT = 0;
      n.hurtT = Math.max(0, n.hurtT - dt);
      n.flashT = Math.max(0, n.flashT - dt);
      const near = Math.hypot(p.x - n.x, p.y - n.y) < 48;
      if (!n.wander) {
        n.moving = false;
        n.animT = 0;
        if (near) n.dir = dirFromVec(p.x - n.x, p.y - n.y);
        continue;
      }
      if (near && Math.hypot(p.x - n.x, p.y - n.y) < 26) {
        n.moving = false;
        n.dir = dirFromVec(p.x - n.x, p.y - n.y);
        continue;
      }
      if (n.waitT > 0) {
        n.waitT -= dt;
        n.moving = false;
        continue;
      }
      const tdx = n.targetX - n.x;
      const tdy = n.targetY - n.y;
      const dist = Math.hypot(tdx, tdy);
      if (dist < 3) {
        n.waitT = 1.2 + this.rng() * 2.6;
        this.pickNpcTarget(n);
        continue;
      }
      const vx = (tdx / dist) * n.speed * dt;
      const vy = (tdy / dist) * n.speed * dt;
      const bx = n.x;
      const by = n.y;
      this.world.moveWithCollision(n, vx, vy, 4);
      const moved = Math.hypot(n.x - bx, n.y - by);
      if (moved < 0.01) {
        this.pickNpcTarget(n);
        n.waitT = 0.4;
        continue;
      }
      n.moving = true;
      n.animT += dt;
      n.dir = dirFromVec(vx, vy);
    }
  }

  private pickNpcTarget(n: Npc): void {
    for (let i = 0; i < 10; i++) {
      const ang = this.rng() * Math.PI * 2;
      const dist = 10 + this.rng() * n.range;
      const tx = n.homeX + Math.cos(ang) * dist;
      const ty = n.homeY + Math.sin(ang) * dist;
      if (!this.world.circleBlocked(tx, ty, 5)) {
        n.targetX = tx;
        n.targetY = ty;
        return;
      }
    }
    n.targetX = n.homeX;
    n.targetY = n.homeY;
  }

  // ---------- 主世界魔物 ----------
  private monsterSuppressed(m: Monster): boolean {
    if (m.strongholdId) {
      const ss = this.strongholds[m.strongholdId as StrongholdId];
      if (ss?.captured) return true;
    }
    for (const def of STRONGHOLDS) {
      if (!this.strongholds[def.id]!.captured) continue;
      const pos = strongholdAnchorPos(def);
      if (Math.hypot(m.homeX - pos.x, m.homeY - pos.y) < SUPPRESS_RADIUS) return true;
    }
    return false;
  }

  private updateMonsters(dt: number): void {
    const p = this.player;
    for (const m of this.monsters) {
      m.attackT = Math.max(0, m.attackT - dt);
      m.castT = 0;
      m.hurtT = Math.max(0, m.hurtT - dt);
      m.flashT = Math.max(0, m.flashT - dt);
      if (m.role === 'tide') {
        if (!m.dead) this.updateEraser(m, dt);
        continue;
      }
      if (m.dead) {
        if (m.respawnT === Infinity) continue;
        m.respawnT -= dt;
        if (m.respawnT <= 0) {
          if (this.monsterSuppressed(m)) {
            m.respawnT = Infinity;
            continue;
          }
          m.dead = false;
          m.hp = m.maxHp;
          m.x = m.homeX;
          m.y = m.homeY;
          m.moving = false;
          m.flashT = 0.25;
          m.attackCd = 0.6;
          m.stunT = 0;
          this.burst(m.x, m.y - 8, '#b58cff', 8);
          if (this.flags.firstKill && !this.flags.firstRespawnSeen && (m.role === 'normal' || m.role === 'guard')) {
            this.onFirstRespawn(m);
          }
        }
        continue;
      }
      if (m.role !== 'guard' && this.monsterSuppressed(m)) {
        m.dead = true;
        m.hp = 0;
        m.respawnT = Infinity;
        this.burst(m.x, m.y - 8, '#7fe7ff', 6);
        continue;
      }
      if ((m.stunT ?? 0) > 0) {
        m.stunT = Math.max(0, (m.stunT ?? 0) - dt);
        m.moving = false;
        continue;
      }
      m.attackCd = Math.max(0, m.attackCd - dt);
      m.idleT -= dt;
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);
      const busy = this.mode !== 'play';
      if (!busy && dist < m.aggroR && p.invulnT < 1.5) {
        if (dist > 17) {
          const vx = (dx / dist) * m.speed * dt;
          const vy = (dy / dist) * m.speed * dt;
          const bx = m.x;
          const by = m.y;
          this.world.moveWithCollision(m, vx, vy, 4.5);
          m.moving = Math.hypot(m.x - bx, m.y - by) > 0.01;
          if (m.moving) {
            m.animT += dt * 1.2;
            m.dir = dirFromVec(vx, vy);
          }
        } else {
          m.moving = false;
          m.dir = dirFromVec(dx, dy);
          if (m.attackCd <= 0) {
            m.attackT = 0.4;
            m.attackCd = 1.15;
            this.damagePlayer(m.dmg, m);
          }
        }
      } else {
        if (m.idleT <= 0) {
          m.idleT = 1.6 + this.rng() * 2.4;
          const ang = this.rng() * Math.PI * 2;
          const r = this.rng() * 26;
          const tx = m.homeX + Math.cos(ang) * r;
          const ty = m.homeY + Math.sin(ang) * r;
          if (!this.world.circleBlocked(tx, ty, 5)) {
            m.targetX = tx;
            m.targetY = ty;
          }
        }
        const tdx = m.targetX - m.x;
        const tdy = m.targetY - m.y;
        const td = Math.hypot(tdx, tdy);
        if (td > 3) {
          const vx = (tdx / td) * m.speed * 0.4 * dt;
          const vy = (tdy / td) * m.speed * 0.4 * dt;
          const bx = m.x;
          const by = m.y;
          this.world.moveWithCollision(m, vx, vy, 4.5);
          m.moving = Math.hypot(m.x - bx, m.y - by) > 0.01;
          if (m.moving) {
            m.animT += dt;
            m.dir = dirFromVec(vx, vy);
          }
        } else {
          m.moving = false;
        }
      }
    }
  }

  /** 夜潮擦除团：无视玩家，直奔墨锚；贴身时才会擦到玩家 */
  private updateEraser(m: Monster, dt: number): void {
    const p = this.player;
    const id = m.strongholdId as StrongholdId | undefined;
    const st = id ? this.strongholds[id] : null;
    const def = id ? STRONGHOLD_BY_ID[id] : null;
    if (!st || !def || !st.captured) {
      m.dead = true;
      m.respawnT = Infinity;
      return;
    }
    if ((m.stunT ?? 0) > 0) {
      m.stunT = Math.max(0, (m.stunT ?? 0) - dt);
      m.moving = false;
      return;
    }
    m.attackCd = Math.max(0, m.attackCd - dt);
    const anchor = strongholdAnchorPos(def);
    const dx = anchor.x - m.x;
    const dy = anchor.y - m.y;
    const dist = Math.hypot(dx, dy);
    if (Math.hypot(p.x - m.x, p.y - m.y) < 15 && m.attackCd <= 0) {
      m.attackT = 0.35;
      m.attackCd = 1.3;
      this.damagePlayer(m.dmg, m);
    }
    if (dist > 22) {
      const vx = (dx / dist) * m.speed * dt;
      const vy = (dy / dist) * m.speed * dt;
      const bx = m.x;
      const by = m.y;
      this.world.moveWithCollision(m, vx, vy, 4.5);
      m.moving = Math.hypot(m.x - bx, m.y - by) > 0.01;
      if (m.moving) {
        m.animT += dt * 1.4;
        m.dir = dirFromVec(vx, vy);
      }
    } else {
      m.moving = false;
      m.dir = dirFromVec(dx, dy);
      if (m.attackCd <= 0) {
        m.attackT = 0.4;
        m.attackCd = 1.25;
        this.damageAnchor(m);
      }
    }
  }

  private onFirstRespawn(m: Monster): void {
    this.flags.firstRespawnSeen = true;
    this.setThought('我怎么没被刷回去？', 3.6);
    this.addToast('镇民见怪不怪：「魔物嘛，过一会儿就刷新了。」', COLOR.text);
    this.burst(m.x, m.y - 8, '#b58cff', 12);
    this.saveNow();
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    for (const pk of this.pickups) {
      pk.life -= dt;
      pk.bob += dt * 4;
      if (Math.hypot(pk.x - p.x, pk.y - p.y) < 18) {
        pk.life = 0;
        this.collectPickup(pk);
      }
    }
    this.pickups = this.pickups.filter((pk) => pk.life > 0);
  }

  private collectPickup(pk: Pickup): void {
    switch (pk.kind) {
      case 'coin':
        this.items.coin += pk.amount;
        this.addFloater(pk.x, pk.y - 4, `+${pk.amount} 金币`, COLOR.gold);
        this.audio.play('coin');
        break;
      case 'herb':
        this.items.herb += pk.amount;
        this.quest.herbsPicked += pk.amount;
        this.addToast(`获得 月光草 ×${pk.amount}`, COLOR.green);
        this.audio.play('pickup');
        break;
      case 'gel':
        this.items.gel += pk.amount;
        this.addToast(`获得 史莱姆凝胶 ×${pk.amount}`, '#9af0a0');
        this.audio.play('pickup');
        break;
      case 'ear':
        this.items.ear += pk.amount;
        this.addToast(`获得 哥布林耳 ×${pk.amount}`, '#a6d474');
        this.audio.play('pickup');
        break;
      case 'ink':
        this.items.ink += pk.amount;
        this.addFloater(pk.x, pk.y - 4, `+${pk.amount} 墨`, '#b9b2ff');
        this.audio.play('pickup');
        break;
    }
  }

  private updateProjectiles(dt: number): void {
    const remain: Projectile[] = [];
    const monsters = this.activeMonsters();
    const solid = this.activeCollision().isSolidAt;
    const p = this.player;
    for (const pr of this.projectiles) {
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.trail -= dt;
      if (pr.trail <= 0) {
        pr.trail = 0.03;
        this.particles.push({
          x: pr.x + (this.rng() - 0.5) * 4,
          y: pr.y + (this.rng() - 0.5) * 4,
          vx: -pr.vx * 0.06,
          vy: -pr.vy * 0.06 - 4,
          life: 0.28,
          maxLife: 0.28,
          color: pr.owner === 'enemy' ? (this.rng() < 0.5 ? '#ff5fd2' : '#b58cff') : this.rng() < 0.5 ? '#ffb066' : '#7fe7ff',
          size: 2,
          gravity: 0,
        });
      }
      let hit = solid(pr.x, pr.y);
      if (!hit && pr.owner === 'enemy') {
        if (Math.hypot(pr.x - p.x, pr.y - (p.y - 10)) < 13) {
          hit = true;
          if (p.barrierT > 0) {
            p.barrierT = 0;
            p.invulnT = Math.max(p.invulnT, 0.7);
            this.addFloater(p.x, p.y - 38, '屏障抵消！', '#c9b8ff');
            this.burst(pr.x, pr.y, '#c9b8ff', 10);
            this.audio.play('explode');
          } else {
            this.damagePlayer(pr.dmg ?? 8, null);
            this.burst(pr.x, pr.y, '#ff8b92', 8);
          }
        }
      } else if (!hit) {
        for (const m of monsters) {
          if (m.dead) continue;
          const isBoss = m.kind === 'goblin_king';
          const my = m.y - (isBoss ? 20 : 8);
          const r = isBoss ? 24 : 14;
          if (Math.hypot(m.x - pr.x, my - pr.y) < r) {
            this.damageMonster(m, this.fireballDamage(), 'fire');
            hit = true;
            break;
          }
        }
      }
      if (hit || pr.life <= 0) {
        this.burst(pr.x, pr.y, pr.owner === 'enemy' ? '#c9b8ff' : '#ffb066', 10);
        this.audio.play('explode');
        continue;
      }
      remain.push(pr);
    }
    this.projectiles = remain;
  }

  private applySwordHit(): void {
    const p = this.player;
    const [fx, fy] = DIR_VEC[p.dir];
    const dmg = this.swordDamage();
    for (const m of this.activeMonsters()) {
      if (m.dead) continue;
      const dx = m.x - p.x;
      const isBoss = m.kind === 'goblin_king';
      const dy = (isBoss ? m.y - 20 : m.y - 8) - (p.y - 10);
      const dist = Math.hypot(dx, dy);
      const dot = dist > 0 ? (dx * fx + dy * fy) / dist : 1;
      const range = isBoss ? 48 : 34;
      if (dist < range && (dot > -0.05 || dist < (isBoss ? 28 : 18))) {
        this.damageMonster(m, dmg, 'sword');
      }
    }
    const cx = p.x + fx * 20;
    const cy = p.y - 10 + fy * 16;
    for (let i = 0; i < 3; i++) {
      this.particles.push({
        x: cx + (this.rng() - 0.5) * 10,
        y: cy + (this.rng() - 0.5) * 10,
        vx: fx * 26 + (this.rng() - 0.5) * 24,
        vy: fy * 26 + (this.rng() - 0.5) * 24,
        life: 0.18,
        maxLife: 0.18,
        color: '#dffcff',
        size: 2,
        gravity: 0,
      });
    }
  }

  private castFireball(): void {
    const p = this.player;
    const [fx, fy] = DIR_VEC[p.dir];
    const speed = 195;
    this.projectiles.push({
      x: p.x + fx * 16,
      y: p.y - 12 + fy * 12,
      vx: fx * speed,
      vy: fy * speed,
      life: 1.05,
      trail: 0,
      owner: 'player',
      kind: 'fireball',
      dmg: this.fireballDamage(),
    });
    this.burst(p.x + fx * 14, p.y - 12 + fy * 12, '#7fe7ff', 6);
    this.audio.play('fireball');
  }

  private damageMonster(m: Monster, dmg: number, source: 'sword' | 'fire'): void {
    if (m.dead) return;
    m.hp -= dmg;
    m.hurtT = 0.22;
    m.flashT = 0.14;
    this.audio.play('hit');
    this.addFloater(
      m.x + (this.rng() - 0.5) * 8,
      m.y - (m.kind === 'goblin_king' ? 66 : 34),
      `-${dmg}`,
      source === 'fire' ? '#ffb066' : '#ffffff'
    );
    this.burst(m.x, m.y - 10, m.kind === 'slime' ? '#9af0a0' : m.kind === 'eraser' ? '#d9dcf0' : '#c0e08a', 5);
    if (m.kind !== 'goblin_king') {
      const p = this.player;
      const dx = m.x - p.x;
      const dy = m.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const kb = m.role === 'tide' ? 4 : 7;
      this.activeCollision().moveWithCollision(m, (dx / d) * kb, (dy / d) * kb, 4.5);
    }
    if (m.hp <= 0) {
      if (m.role === 'boss') this.onBossDefeated(m);
      else this.killMonster(m);
    }
  }

  private addInk(amount: number, x: number, y: number): void {
    this.items.ink += amount;
    this.addFloater(x, y - 28, `+${amount} 墨`, '#b9b2ff');
  }

  private killMonster(m: Monster): void {
    m.dead = true;
    m.hp = 0;
    this.burst(m.x, m.y - 10, m.kind === 'slime' ? '#7fe7a0' : m.kind === 'eraser' ? '#d9dcf0' : '#b8d47a', 14);
    const inDungeon = this.inDungeon;
    const role = m.role ?? 'normal';
    const p = this.player;

    if (role === 'tide') {
      m.respawnT = Infinity;
      this.tide.waveLeft = this.activeTideErasers();
      this.gainExp(m.exp);
      this.addInk(m.inkDrop ?? 1, m.x, m.y);
      if (this.tide.active && this.activeTideErasers() === 0) this.resolveTide(true);
      return;
    }

    this.quest.totalKills++;
    this.addFloater(m.x, m.y - 44, `+${m.exp} EXP`, '#ffe89a');
    this.gainExp(m.exp);
    this.addInk(m.inkDrop ?? (m.kind === 'slime' ? 1 : 2), m.x, m.y);

    // 掉落（金币 / 素材 / 地牢药水）
    const coinAmt = m.kind === 'slime' ? 2 + Math.floor(this.rng() * 4) : 4 + Math.floor(this.rng() * 5);
    this.pickups.push({ x: m.x - 6, y: m.y, kind: 'coin', amount: coinAmt, life: 40, bob: this.rng() * 6 });
    if (m.kind === 'slime') {
      if (this.rng() < 0.75) this.pickups.push({ x: m.x + 7, y: m.y, kind: 'gel', amount: 1, life: 40, bob: this.rng() * 6 });
      if (this.rng() < 0.16) this.pickups.push({ x: m.x, y: m.y + 6, kind: 'herb', amount: 1, life: 40, bob: this.rng() * 6 });
    } else if (m.kind === 'goblin') {
      if (this.rng() < 0.85) this.pickups.push({ x: m.x + 7, y: m.y, kind: 'ear', amount: 1, life: 40, bob: this.rng() * 6 });
    }
    if (inDungeon && this.rng() < 0.34) {
      this.items.potion++;
      this.addToast('拾得 回复药水 ×1', '#9af0a0');
    }

    // 重生规则：地牢不回、已占据点内不回、守卫 12s、普通 17s（一格一格拼合）
    if (inDungeon) {
      m.respawnT = Infinity;
    } else if (m.strongholdId && this.strongholds[m.strongholdId as StrongholdId]?.captured) {
      m.respawnT = Infinity;
    } else if (role === 'guard') {
      m.respawnT = 12;
    } else {
      m.respawnT = 17;
    }

    if (!inDungeon && !this.flags.firstKill && (role === 'normal' || role === 'guard')) {
      this.flags.firstKill = true;
      this.addToast('魔物倒下后会在 17 秒后，于原地一格一格重新拼合……', COLOR.text);
    }
    if (!inDungeon && role === 'guard' && m.strongholdId) {
      const id = m.strongholdId as StrongholdId;
      const left = this.monsters.filter((mm) => !mm.dead && mm.role === 'guard' && mm.strongholdId === id).length;
      if (left === 0) this.addToast(`「${STRONGHOLD_BY_ID[id].name}」的守卫已清除——去墨锚处落墨定稿`, COLOR.cyan);
    }

    // 主线：清剿 3 只（仅主世界普通/守卫魔物计入）
    if (!inDungeon && this.quest.stage === 1 && (role === 'normal' || role === 'guard')) {
      this.quest.kills++;
      if (this.quest.kills >= 3) {
        this.quest.stage = 2;
        this.items.coin += 20;
        this.items.ink += 10;
        this.addToast('委托报酬到账：+20 金币 +10 墨', COLOR.gold);
        this.addToast('任务更新：去东南森林尽头调查腐朽地牢入口', COLOR.cyan);
        this.audio.play('quest');
        this.saveNow();
      } else {
        this.addToast(`清剿魔物 ${this.quest.kills}/3`, COLOR.text);
      }
    }
    void p;
  }

  private damagePlayer(dmg: number, from: Monster | null): void {
    const p = this.player;
    if (p.invulnT > 0 || this.mode !== 'play') return;
    // 像素改写：一格像素屏障挡下这一次伤害
    if (p.barrierT > 0) {
      p.barrierT = 0;
      p.invulnT = Math.max(p.invulnT, 0.7);
      this.addFloater(p.x, p.y - 38, '屏障抵消！', '#c9b8ff');
      this.burst(p.x, p.y - 12, '#c9b8ff', 12);
      this.audio.play('explode');
      return;
    }
    p.hp = Math.max(0, p.hp - dmg);
    // Lv.2 被动「星辉护体」+0.3s；星辉护体技能每点再 +0.25s
    p.invulnT = (p.level >= 2 ? 1.25 : 0.95) + this.skills.ward * 0.25;
    p.hurtT = 0.26;
    p.flashT = 0.16;
    this.audio.play('hurt');
    this.addFloater(p.x, p.y - 36, `-${dmg}`, COLOR.red);
    this.burst(p.x, p.y - 12, '#ff8b92', 6);
    if (from) {
      const dx = p.x - from.x;
      const dy = p.y - from.y;
      const d = Math.hypot(dx, dy) || 1;
      this.activeCollision().moveWithCollision(p, (dx / d) * 9, (dy / d) * 9, 5);
    }
    if (p.hp <= 0) {
      this.mode = 'dead';
      this.deathT = 0;
      this.deathInDungeon = this.inDungeon;
      this.dialogue = null;
      this.projectiles = [];
      this.audio.play('death');
      this.addToast('你被击倒了……', COLOR.red);
    }
  }

  // ---------- 交互与对话内容 ----------
  private interact(target: Interactable): void {
    if (target.kind === 'npc') {
      const npc = this.npcs[target.npcIndex ?? -1];
      if (npc) this.openNpcDialogue(npc);
      return;
    }
    if (target.kind === 'herb') {
      target.herbActive = false;
      target.herbTimer = 24;
      this.items.herb++;
      this.quest.herbsPicked++;
      this.addToast('采得 月光草 ×1', COLOR.green);
      this.addFloater(target.x, target.y - 14, '+月光草', '#b8ffd0');
      this.burst(target.x, target.y - 6, '#c8ffe0', 8);
      this.audio.play('pickup');
      return;
    }
    if (target.kind === 'anchor') {
      this.handleAnchorInteract(target);
      return;
    }
    this.handleObject(target);
  }

  private handleAnchorInteract(target: Interactable): void {
    const id = target.strongholdId as StrongholdId;
    const def = STRONGHOLD_BY_ID[id];
    if (this.quest.stage < RECAPTURE_STAGE) {
      const text =
        this.quest.stage < 3
          ? '一枚沉睡的墨锚，石座上的纹路像没干透的墨。……先去西北遗迹找觉醒者·艾拉，问问它怎么用。'
          : '墨锚在你靠近时亮了一下。可封印的用法还没完全解开——先去西北遗迹找艾拉。';
      this.say(`墨锚·${def.name}`, 12, [text]);
      return;
    }
    const guardsLeft = this.monsters.filter((m) => !m.dead && m.role === 'guard' && m.strongholdId === id).length;
    const st = this.strongholds[id]!;
    if (!st.captured && guardsLeft > 0) {
      this.say(`墨锚·${def.name}`, 12, [`墨锚旁还有 ${guardsLeft} 名守卫在游荡。`, '清掉守卫后，再回到墨锚处按 E 落墨定稿。']);
      return;
    }
    this.openAnchor(id);
  }

  private say(speaker: string, portrait: number, texts: string[], onDone?: () => void): void {
    this.openDialogue(
      texts.map((text) => ({ speaker, portrait, text })),
      onDone
    );
  }

  private openNpcDialogue(n: Npc): void {
    const ep = this.flags.epilogue;
    switch (n.id) {
      case 'mira': {
        if (this.quest.stage === 0) {
          this.say(
            n.name,
            n.portrait,
            [
              '欢迎来到晨星冒险者公会，异乡人。你身上……有股「不属于这个世界」的微光，像一滴漏进来的墨。',
              '我是接待员米拉。想在这里活下去，先去清理镇外的魔物，证明你的剑不是摆设。',
              '登记完成！这是你的冒险者木牌——虽然它只有几个像素大。',
            ],
            () => {
              this.quest.stage = 1;
              this.addToast('任务更新：清剿镇外魔物（0/3）· 镇南池塘边有史莱姆', COLOR.cyan);
              this.burst(n.x, n.y - 28, '#ffec9a', 10);
              this.audio.play('quest');
              this.saveNow();
            }
          );
        } else if (this.quest.stage === 1) {
          this.say(n.name, n.portrait, [
            '魔物在镇外游荡：往南到月影池塘边有史莱姆，往西北遗迹外有哥布林。',
            '跟着金色箭头和小地图上的金色标记走就不会迷路。按 J 挥剑，按 K 放出火球。',
          ]);
        } else if (this.quest.stage === 2) {
          this.say(n.name, n.portrait, [
            '干得漂亮！三只魔物的委托已经结清：+20 金币 +10 墨，墨已经放进你的行囊。',
            '东边森林尽头有个腐朽地牢入口，去调查一下吧——那里最近总传出奇怪的方块杂音。',
          ]);
        } else if (this.quest.stage === 3) {
          this.say(n.name, n.portrait, [
            '艾拉在西北遗迹等你。她说世界是一幅画，而我们是画里的像素……最近镇上确实多了些「墨」。',
            '去听听她怎么说吧。',
          ]);
        } else if (this.quest.stage === 4) {
          this.say(n.name, n.portrait, [
            '艾拉说的墨锚，镇子周边一共有四枚：森林营地、月影池塘南岸、西北遗迹、腐朽地牢门前。',
            '清掉墨锚旁的守卫，再在墨锚处按 E 落墨定稿（每次消耗 8 墨）。先占下两处据点！',
            '墨不够就去清怪——魔物身上会凝出墨；已占据点也会定时产出。',
          ]);
        } else if (this.quest.stage === 5) {
          this.say(n.name, n.portrait, [
            '入夜后 21、23、01、03 时，擦除潮会扑向已经落墨的据点。',
            '守在墨锚旁把擦除团清干净，稳定度就能恢复；没人守就会掉 1 点，掉光就失守。',
            '至少占下两处据点、守住一夜夜潮，地牢深处的封印才会松开。',
          ]);
        } else if (this.quest.stage === 6) {
          this.say(n.name, n.portrait, [
            '地牢深处的封印松动了。去东南森林尽头的腐朽地牢入口，推开石门。',
            '哥布林王就在里面。多带几瓶药水；加固过的墨锚还能当补给点。',
          ]);
        } else if (this.quest.stage === 7) {
          this.say(n.name, n.portrait, [
            '地牢里的震动传遍了全镇。昨晚大家好像都没被「重置」……去西/北世界边缘的裂隙，把最后一笔落下吧。',
          ]);
        } else {
          const lines = [
            '画布没有合上，你也没有离开。晨星镇今晚的灯，比往常亮一点。',
            '附近的墨锚随时可以落墨、加固；夜潮也还会来。想守就守，想歇就歇。',
          ];
          if (ep) lines.push('……你听见了吗？镇上的钟，今天第一次走到了新的刻度。');
          this.say(n.name, n.portrait, lines);
        }
        return;
      }
      case 'roland': {
        const lines: string[] = [];
        if (this.quest.stage === 0) lines.push('站住——哦，是新来的。想在这座晨星镇落脚，先去西北边蓝顶的冒险者公会找米拉登记。');
        lines.push('夜里魔法灯会亮起来，萤火从森林飘进来。可别走太远，世界边缘是还没加载的空白。');
        lines.push('按 Shift 可以疾行；受伤后按 H 喝回复药水。镇上的喷泉也能让你恢复精神。');
        if (this.quest.stage >= 4) lines.push('墨锚的守卫我见过，块头不大但成群。清完再落墨，别硬闯夜潮。');
        if (ep) lines.push('昨晚我巡夜走了一条从没走过的路，居然没被什么拉回原地。……奇怪，但不坏。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'balo':
        this.openShop('balo');
        return;
      case 'geln': {
        const lines = [
          '我的锤子敲了三十年铁，最近却总敲出方方正正的裂纹。',
          '你的剑还凑合。按 J 挥剑——记住，剑光只打到面朝的方向，别对着空气使劲。',
          '铁砧上的火星是炉火，不是魔法。魔法你得问塔前那个戴尖帽的露娜。',
        ];
        if (this.quest.stage >= 4) lines.push('墨锚要加固？带 20 金币和 4 墨来找我打不了折——材料是实打实的。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'rosa': {
        const lines = [
          '欢迎来到醉月鹿酒馆！来一碗热腾腾的蘑菇浓汤，不收钱——异乡人第一次都这样。',
          '你看那盏灯，有时候会闪成整整齐齐的方格……大概是酒喝多了吧。',
        ];
        if (this.flags.firstPageFinalized) lines.push('昨晚我梦见酒馆的门第一次朝外开了。醒来时，锅里的汤还是热的。');
        if (ep) lines.push('汤的配方我今天多放了一撮盐——没人写过这个，是我自己想的。');
        this.say(n.name, n.portrait, lines, () => {
          const p = this.player;
          p.hp = p.maxHp;
          p.mp = p.maxMp;
          this.addToast('喝下蘑菇浓汤：生命与魔力已恢复', COLOR.green);
          this.burst(p.x, p.y - 12, '#ffd98a', 12);
        });
        return;
      }
      case 'luna': {
        const lines = [
          '老师说，魔法是向世界借来的一小段光。按 K 就能把这段光扔出去——消耗 4 点魔力哦。',
          '魔力会自己慢慢回来。至于世界边缘为什么是一格一格的……老师不让我说。',
          '如果你想知道「画布」的真相，去西北遗迹找艾拉，她是觉醒了的人。',
        ];
        if (this.flags.rewriteUnlocked) lines.push('艾拉教你的「像素改写」……按 L 释放，消耗 6 魔力。屏障能挡下一次伤害，还能定住附近的小怪。');
        if (ep) lines.push('老师今天没有拦我谈论画布。他说，也许画布可以多出一页。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'vera': {
        const lines = [
          '欢迎来药草园！月光草只在夜里发光，走进园子按 E 就能采到。',
          '采完要等一会儿才会重新长出来——这里的植物也逃不过「刷新」呢。',
        ];
        if (ep) lines.push('今早有一株月光草没有按老样子长回来，它换了个位置。我觉得是好事。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'aila': {
        if (this.quest.stage === 3) {
          this.say(
            n.name,
            n.portrait,
            [
              '你终于来了。你能看见吧——天空的色带，树木的方格，还有世界边缘空白的地块。',
              '我们被写在一幅只有 480×270 个像素的画卷里。每到夜里，住民与魔物都会「重置」：魔物刷新，镇民重复同样的话。',
              '而你不一样。你是「掉进画里的墨」，不在重置的名册里，所以你能记住、能变强、能改写。',
              '把墨落在锚点上，就能把一方土地「定稿」。我感应到四枚墨锚：森林营地、月影池塘南岸、西北遗迹、腐朽地牢门前。',
              '先占下两处据点，再守住一夜擦除潮。地牢深处的封印，需要两枚墨锚与一次守夜才能推开。',
              '这枚旧卷轴和 6 滴墨交给你。升级会得到技能点——按 B 打开行囊「技能」页；新招式「像素改写」按 L 释放。',
            ],
            () => {
              this.quest.stage = 4;
              this.items.scroll++;
              this.items.ink += 6;
              this.skillPoints += 1;
              this.flags.rewriteUnlocked = true;
              this.bannerT = 4.5;
              this.bannerTitle = '第一页 · 落墨定稿';
              this.bannerSub = '去 4 处墨锚落墨（需占 2 处）· 获得 1 技能点 + 6 墨';
              this.addToast('获得 旧卷轴 ×1 · 墨 ×6 · 技能点 ×1', COLOR.cyan);
              this.addToast('解锁「像素改写」（L）：6 MP · 屏障 + 定身周围小怪', '#c9b8ff');
              this.burst(n.x, n.y - 26, '#7fe7ff', 18);
              this.audio.play('quest');
              this.saveNow();
            }
          );
        } else if (this.quest.stage < 3) {
          this.say(n.name, n.portrait, [
            '石碑上刻着：「世界之外还有世界，画布之外还有画布。」',
            '……你还没准备好听下一句。先去帮晨星镇解决魔物的麻烦吧。',
          ]);
        } else if (this.quest.stage <= 6) {
          const lines: string[] = [];
          if (this.quest.stage === 4) lines.push('墨锚已经醒了。清掉守卫，在墨锚处落墨定稿，先占下两处据点。');
          if (this.quest.stage === 5) lines.push('擦除潮会在夜里扑向已落墨的据点。守住一次，稳定度就会恢复，地牢的封印也会松动。');
          if (this.quest.stage === 6) lines.push('封印已经松开。哥布林王在腐朽地牢深处等你——它倒下的时候，你会听见画布外传来一声轻响。');
          lines.push(`当前：已占据点 ${this.capturedStrongholds()}/4 · 守夜成功 ${this.flags.tidesDefended} 次。`);
          this.say(n.name, n.portrait, lines);
        } else if (this.quest.stage === 7) {
          this.say(n.name, n.portrait, [
            '你听见了吗？镇子今晚没有重置……画布在等最后一笔。',
            '去西/北世界边缘的裂隙，把「第 0 笔」落下去。',
          ]);
        } else {
          this.say(n.name, n.portrait, [
            '画布没有合上。你留了下来——那就把下一页，慢慢画吧。',
            ep ? '镇民们开始说一些「没被写过」的话。我想，那是好兆头。' : '裂隙之外没有新地图，只有还没被画出来的下一页。',
          ]);
        }
        return;
      }
      case 'ranger': {
        const lines = [
          '东边森林尽头就是腐朽地牢，里面的哥布林被紫色符文弄得格外狂躁。',
          '地牢上面的字？我看不懂，但每次抬头看，都像被什么东西盯着。',
        ];
        if (this.quest.stage >= 4) lines.push('森林营地那枚墨锚就在我的巡林路线上。落墨之后，夜里会有擦除团过来——记得回来守。');
        if (ep) lines.push('今天林子里多了一条我没走过的小径。我打算顺着它走到底看看。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'tom': {
        const lines = [
          '今天的魔法灯格外亮。听说灯芯里封着星星碎片。',
          '你从哪儿来的？你的口音……像从画布外面来的。',
        ];
        if (ep) lines.push('我昨天说了句从没说过的话——好像没人给我写台词了。嘿，感觉不错。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'lily':
        this.openShop('lily');
        return;
      case 'pip': {
        const lines = [
          '醉月鹿的麦酒是全镇最好的！不过我总觉得，酒杯第二次端上来时和第一次一模一样。',
          '老板娘说那是「循环动画」，我听不懂，但酒是真的好喝。',
        ];
        if (ep) lines.push('今天的第二杯酒……味道居然和第一杯不一样！伙计，这世界终于有点新鲜事了。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'nico': {
        const lines = ['嘘——月光草在夜里会发光，像一小片一小片的月亮。', '采的时候轻一点，它们刷新一次要等好久呢。'];
        if (ep) lines.push('我把月光草移栽了一株到新的花盆里——它真的活了！');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'bain': {
        const lines = ['北边路上有魔物，小心些。再往北就是没加载出来的世界边缘了。', '我每天在这条路上走同样的步子，站同样的岗。习惯就好。'];
        if (ep) lines.push('我今天换了条巡逻路线，没人把我拉回去。……看来画布真的翻页了。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      default:
        this.say(n.name, n.portrait, ['……（对方朝你点了点头）']);
    }
  }

  private handleObject(target: Interactable): void {
    switch (target.id) {
      case 'fountain':
        this.say(
          '晨星喷泉',
          0,
          [
            '晨星喷泉的泉水清澈见底，水面上映出的你却带着一圈细细的像素网格。',
            this.flags.firstPageFinalized
              ? '水晶剑上的光不再闪烁，而是稳稳地亮着，像是终于落定的一笔。'
              : '你掬起一捧泉水——生命与魔力都恢复了。',
            '你掬起一捧泉水——生命与魔力都恢复了。',
          ],
          () => {
            const p = this.player;
            p.hp = p.maxHp;
            p.mp = p.maxMp;
            this.addToast('泉水的祝福：生命与魔力已恢复', COLOR.cyan);
            this.burst(p.x, p.y - 12, '#9be6ff', 12);
          }
        );
        return;
      case 'board':
        if (this.quest.stage >= 2) {
          this.say('委托告示板', 14, [
            '委托告示板：「清理镇外魔物 3 只，报酬 20 金币 + 10 墨」——已结清，署名处写着你的名字。',
            this.quest.stage >= 4
              ? '旁边贴着新告示：「墨锚落墨指南：清守卫 → 带 8 墨 → 落墨定稿；每夜 21/23/01/03 时提防擦除潮。」'
              : '下面还贴着一张歪歪扭扭的纸条：「世界边缘在掉色，请勿靠近。」',
          ]);
        } else {
          this.say('委托告示板', 14, [
            '委托告示板：「清理镇外魔物 3 只，报酬 20 金币 + 10 墨」——署名是冒险者公会。',
            '下面还贴着一张歪歪扭扭的纸条：「世界边缘在掉色，请勿靠近。」',
          ]);
        }
        return;
      case 'guild_door':
        this.say('冒险者公会', 14, [
          '木门上挂着蓝金相间的公会徽记，门内传来翻动羊皮纸的声音。',
          this.quest.stage === 0 ? '接待员米拉就在门前的石阶旁——过去和她打个招呼吧。' : '米拉在门外忙着登记，她总能一眼看出谁是刚来这个世界的人。',
        ]);
        return;
      case 'anvil':
        this.say('铁匠铺熔炉', 1, [
          '铁匠铺的炉火劈啪作响，铁砧上还留着方方正正的锤印。',
          '格伦擦了把汗：「新装备得等矿石凑齐，你先把这身旧行头用顺手吧。行商巴洛和杂货商莉莉那边倒是有现成的药水卖。」',
          this.quest.stage >= 4 ? '「墨锚加固」在墨锚面板里就能做：20 金币 + 4 墨，稳定度上限 5、夜潮减弱，还带一个补给点。' : '铁砧上的火星落在石板上，烫出一个方方正正的小坑。',
        ]);
        return;
      case 'tavern_door':
        this.say('醉月鹿酒馆', 5, ['门楣上挂着醉月鹿的木牌，暖黄的灯光从窗缝里漏出来。', '老板娘罗莎说，喝一碗蘑菇浓汤就能恢复全部生命与魔力。']);
        return;
      case 'tower_door':
        this.say('星辉魔法塔', 4, ['星辉魔法塔的符文门泛着微光，门内传来书页翻动的声音。', '学徒法师露娜就在塔前的石阶旁，她愿意教你这个世界的魔法。']);
        return;
      case 'portal':
        if (this.flags.endingSeen || this.flags.epilogue) {
          this.say(
            '星界传送门',
            4,
            [
              '星界传送门的光幕上浮出一行清晰的方块字符：',
              'NEXT CANVAS: ? / 480×270 / UNTITLED',
              '……下一页还没有被画出来。但坐标已经留在了这里。',
            ],
            () => {
              this.glitchT = 1.0;
              this.quest.portalUsed = true;
              this.addToast('传送门低语：NEXT CANVAS: ? / 480×270 / UNTITLED', COLOR.cyan);
            }
          );
        } else {
          this.say(
            '星界传送门',
            4,
            [
              '星界传送门尚未激活——石台上的符文缺少「下一页世界」的坐标。',
              '你伸手触碰光幕，眼前闪过一行方块字符：v1.0 / CANVAS / 480×270 / UNTITLED……',
            ],
            () => {
              this.glitchT = 1.2;
              this.quest.portalUsed = true;
              this.addToast('传送门低语：第一页尚未定稿 · 480×270', COLOR.cyan);
            }
          );
        }
        return;
      case 'dungeon': {
        const caps = this.capturedStrongholds().length;
        if (this.quest.stage === 2) {
          this.say(
            '腐朽地牢入口',
            11,
            [
              '腐朽地牢的石拱门上爬满紫色符文，门洞里吹出带着霉味的冷风。',
              '你贴近石门，听见低语混在方块杂音里：「……觉醒者……墨锚……两枚……守夜……」',
              '你记下了入口的位置——是时候去西北遗迹找那位「觉醒者」了。',
            ],
            () => {
              this.quest.stage = 3;
              this.addToast('任务更新：去西北遗迹拜访觉醒者·艾拉', COLOR.cyan);
              this.burst(target.x, target.y - 20, '#b58cff', 14);
              this.audio.play('quest');
              this.saveNow();
            }
          );
        } else if (this.quest.stage < 2) {
          this.say('腐朽地牢入口', 11, [
            '地牢入口阴森森的，石拱上刻着「腐朽地牢」四个大字。',
            '门口的哥布林咯咯笑着——先清理魔物，再去公会交差吧。',
          ]);
        } else if (this.quest.stage === 3) {
          this.say('腐朽地牢入口', 11, [
            '石门的符文像被墨浸过一样发暗。',
            '门上的刻字：「两枚墨锚，一夜守夜，深处自开。」——先去西北遗迹找艾拉问清楚。',
          ]);
        } else if (this.quest.stage === 4 || this.quest.stage === 5) {
          this.say('腐朽地牢入口', 11, [
            '石门上刻着：「需两枚落墨据点与一夜守夜，深处封印方开。」',
            `当前：已占据点 ${caps}/4（需 2）· 守夜成功 ${this.flags.tidesDefended} 次（需 1）。`,
            this.quest.stage === 5
              ? '夜潮会在夜 21 / 23 / 01 / 03 时到来，守在墨锚旁清完擦除团即可。'
              : '先去落墨定稿，占下至少两处据点。',
          ]);
        } else if (caps < 2) {
          this.say('腐朽地牢入口', 11, [
            '石门的封印重新合拢了——至少需要 2 处已落墨的据点。',
            `当前已占据点 ${caps}/4。清掉守卫，重新落墨定稿后再来。`,
          ]);
        } else {
          this.say(
            '腐朽地牢入口',
            11,
            [
              this.quest.stage === 6
                ? '两枚墨锚的墨色在石门上流转，封印已经松开。'
                : '石阶下又传来了锁链声——哥布林王似乎又一次聚起了身形（可再次挑战刷取墨与金币）。',
              this.quest.stage === 6 ? '推开石门，腐朽地牢的深处就在脚下。' : '要再进去看看吗？',
            ],
            () => {
              this.enterDungeon();
            }
          );
        }
        return;
      }
      case 'stele':
        this.say('古代石碑', 12, [
          '石碑上刻着古老的文字：「当勇者醒来，世界便以像素为砖，一格格铺开。」',
          '石碑背面有一行新刻的小字：「世界限制：480×270。画布之外，是未加载的空白。」',
          this.flags.endingSeen || this.flags.epilogue
            ? '石碑脚下多了一行还带着湿墨的小字：「第 0 笔：把它画完。」'
            : '石碑旁的墨色淡淡发亮，像在等谁落下第 0 笔。',
        ]);
        return;
      case 'pond':
        this.say('月影池塘', 15, [
          '月影池塘的水面像一面碎掉的镜子，映出天上两轮月亮——其中一轮是方格状的。',
          '南岸的浅滩上有一枚墨锚，水边有史莱姆在蹦跶，似乎在守护着什么。',
        ]);
        return;
      case 'edge_rift_w':
      case 'edge_rift_n': {
        const caps = this.capturedStrongholds().length;
        if (this.quest.stage < 3) {
          this.say(
            '世界边缘',
            13,
            [
              '你的手指触到了世界的边缘——棋盘格像没加载完的画布一样闪烁。',
              '……但现在还不是细看它的时候。先去帮晨星镇解决魔物的麻烦吧。',
            ],
            () => {
              this.glitchT = 0.6;
            }
          );
        } else if (this.quest.stage === 3) {
          this.say(
            '世界边缘',
            13,
            [
              '裂隙在你指尖下轻轻颤动，像一页等待翻动的书。',
              '可你还有一件未了的事——去西北遗迹找觉醒者·艾拉。',
            ],
            () => {
              this.glitchT = 0.8;
            }
          );
        } else if (this.quest.stage >= 8 || this.flags.epilogue) {
          this.say(
            '世界边缘',
            13,
            [
              '裂隙安静地合着，像一本已经写完的书。',
              '棋盘格之外没有新的地图——只有「下一页」还没被画出来。',
              '你转身走回晨星镇。今晚的灯，还等着你去守。',
            ],
            () => {
              this.glitchT = 0.35;
            }
          );
        } else if (this.quest.stage === 7) {
          // 终章：故障光里闪回现代房间一角 → 真相反转 → 通关画面
          this.cutsceneFlash = true;
          this.glitchT = 2.2;
          this.say(
            '世界边缘',
            13,
            [
              '你的手指触到裂隙。那一瞬间，闪烁的棋盘格忽然拼成了一间熟悉的小屋——',
              '暖灯、数位板、还没画完的屏幕，还有一只停在画布前的手。',
              '你终于想起来了：这不是异世界。这是你亲手画下、却搁在最后一笔之前的稿子。',
              '晨星镇的一次次重置，不过是画停在结尾之前，一遍遍回到开头。',
              '回去的办法，不是打赢谁——是给这幅画一个结局。',
              '旧卷轴翻到背面，浮出一行墨迹：「第 0 笔：把它画完。」',
              '你抬起手，把那道缺席的线，落在了画布的尽头。',
            ],
            () => {
              this.glitchT = 2.4;
              this.cutsceneFlash = false;
              this.flags.endingSeen = true;
              this.flags.firstPageFinalized = true;
              this.quest.edgeTouched++;
              this.endingSel = 0;
              this.mode = 'ending';
              this.bannerT = 0;
              this.audio.play('quest');
              this.audio.play('levelup');
              this.saveNow();
            }
          );
        } else {
          this.say(
            '世界边缘',
            13,
            [
              '裂隙在你指尖下轻轻颤动，像一页等待翻动的书。',
              `可第一页还没定稿：已占据点 ${caps}/4（需 2）· 守夜成功 ${this.flags.tidesDefended} 次（需 1）· 哥布林王${this.flags.bossDefeated ? '已击败' : '尚未击败'}。`,
              '给这幅画一个结局——先去把该落的墨落完。',
            ],
            () => {
              this.glitchT = 0.7;
            }
          );
        }
        return;
      }
      case 'herb_garden':
        this.say('药草园', 1, ['整齐的药草畦里种着月光草，夜里会发出柔和的青白色微光。', '走近一株月光草，按 E 采集它。采完后它会在约 24 秒后重新长出来。']);
        return;
      default:
        this.say('调查', 0, ['这里似乎没有什么特别的东西。']);
    }
  }

  // ---------- 反馈工具 ----------
  addToast(text: string, color: string = COLOR.text): void {
    const last = this.toasts[this.toasts.length - 1];
    if (last && last.text === text && last.t > 1.6) return;
    this.toasts.push({ text, t: 2.8, color });
    if (this.toasts.length > 4) this.toasts.shift();
  }

  addFloater(x: number, y: number, text: string, color: string): void {
    this.floaters.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
    if (this.floaters.length > 24) this.floaters.shift();
  }

  burst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = this.rng() * Math.PI * 2;
      const sp = 16 + this.rng() * 44;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 12,
        life: 0.3 + this.rng() * 0.35,
        maxLife: 0.65,
        color,
        size: this.rng() < 0.3 ? 3 : 2,
        gravity: 40,
      });
    }
    if (this.particles.length > 140) this.particles.splice(0, this.particles.length - 140);
  }

  // ---------- 第三幕：据点 / 墨 / 夜潮系统 ----------
  private capturedStrongholds(): StrongholdId[] {
    return STRONGHOLDS.filter((s) => this.strongholds[s.id]!.captured).map((s) => s.id);
  }

  private activeTideErasers(): number {
    let n = 0;
    for (const m of this.monsters) if (!m.dead && m.role === 'tide') n++;
    return n;
  }

  /** 严格晚于当前时刻的下一个夜潮绝对时刻（每夜 21 / 23 / 01 / 03 时） */
  nextTideAbsTime(): number {
    const now = this.absTime();
    const base = (this.day - 1) * 24;
    let best = Infinity;
    for (let d = 0; d < 3; d++) {
      for (const h of TIDE_HOURS) {
        const t = base + d * 24 + h;
        if (t > now + 0.001 && t < best) best = t;
      }
    }
    return best === Infinity ? now + 2 : best;
  }

  private updateStrongholdEconomy(): void {
    const now = this.absTime();
    for (const def of STRONGHOLDS) {
      const st = this.strongholds[def.id]!;
      if (!st.captured) continue;
      if (st.nextYieldAbs <= 0) {
        st.nextYieldAbs = now + YIELD_INTERVAL_HOURS;
        continue;
      }
      if (now >= st.nextYieldAbs) {
        const y = YIELD_AMOUNT[st.anchorLevel as 1 | 2];
        this.items.ink += y.ink;
        this.items.coin += y.coin;
        st.nextYieldAbs = now + YIELD_INTERVAL_HOURS;
        this.addToast(`据点产出：${def.name} +${y.ink} 墨 +${y.coin} 金币`, '#b9b2ff');
        this.audio.play('coin');
      }
    }
  }

  private onNewDay(): void {
    this.addToast(`第 ${this.day} 天 · 画布翻开了新的一页`, COLOR.textDim);
  }

  private updateTides(dt: number): void {
    if (this.tide.active && this.tide.strongholdId) {
      const id = this.tide.strongholdId;
      const st = this.strongholds[id]!;
      if (!st.captured) {
        this.clearTideErasers();
        this.tide = { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false };
        this.nextTideAbs = this.nextTideAbsTime();
        return;
      }
      this.tide.timeLeft = Math.max(0, this.tide.timeLeft - dt);
      this.tide.waveLeft = this.activeTideErasers();
      if (this.tide.waveLeft <= 0) {
        this.resolveTide(true);
        return;
      }
      if (this.tide.timeLeft <= 0) {
        this.resolveTide(false);
      }
      return;
    }
    // 未进行夜潮：到点才触发（没有据点则直接跳过该时段；离线不结算）
    if (this.absTime() >= this.nextTideAbs - 0.0001) {
      if (this.capturedStrongholds().length > 0) this.startTide();
      else this.nextTideAbs = this.nextTideAbsTime();
    }
  }

  private startTide(): void {
    const ids = this.capturedStrongholds();
    if (!ids.length) return;
    ids.sort((a, b) => {
      const d = this.strongholds[a]!.lastTideAbs - this.strongholds[b]!.lastTideAbs;
      if (Math.abs(d) > 0.01) return d;
      return this.strongholds[a]!.stability - this.strongholds[b]!.stability;
    });
    const id = ids[0]!;
    const def = STRONGHOLD_BY_ID[id];
    const st = this.strongholds[id]!;
    const count = st.anchorLevel >= 2 ? 2 : 3;
    this.tide = { active: true, strongholdId: id, timeLeft: TIDE_DURATION, waveTotal: count, waveLeft: count, damaged: false };
    st.lastTideAbs = this.absTime();
    this.nextTideAbs = this.nextTideAbsTime();
    this.spawnTideWave(id, count, false);
    this.bannerT = 3.6;
    this.bannerTitle = `夜潮来袭 · ${def.name}`;
    this.bannerSub = `擦除团正在侵蚀墨锚！前往守夜（剩余 ${TIDE_DURATION} 秒）`;
    this.addToast(`夜潮来袭！擦除团扑向「${def.name}」——去墨锚旁清完它们`, COLOR.red);
    this.audio.play('quest');
    this.audio.play('hurt');
    this.saveNow();
  }

  private spawnTideWave(id: StrongholdId, count: number, _banner: boolean): void {
    if (count <= 0) return;
    const def = STRONGHOLD_BY_ID[id];
    const anchor = strongholdAnchorPos(def);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + 0.6;
      const pos = this.openNearWorld(anchor.x + Math.cos(ang) * 84, anchor.y + Math.sin(ang) * 78);
      const m = this.createMonster('eraser', pos.x, pos.y, 'tide', {
        strongholdId: id,
        hp: TIDE_WAVE_HP + (this.day - 1) * 2,
        inkDrop: 1,
        attackCd: 3.4,
      });
      m.homeX = anchor.x;
      m.homeY = anchor.y;
      this.monsters.push(m);
    }
  }

  private openNearWorld(x: number, y: number): { x: number; y: number } {
    for (let i = 0; i < 14; i++) {
      const a = i * 0.52;
      const r = i === 0 ? 0 : 12 + i * 5;
      const nx = Math.max(24, Math.min(WORLD - 24, x + Math.cos(a) * r));
      const ny = Math.max(24, Math.min(WORLD - 24, y + Math.sin(a) * r));
      const kind = this.world.tileKindAt(Math.floor(nx / TILE), Math.floor(ny / TILE));
      if (!this.world.circleBlocked(nx, ny, 5) && kind !== 'water' && kind !== 'void') return { x: nx, y: ny };
    }
    return { x: Math.max(24, Math.min(WORLD - 24, x)), y: Math.max(24, Math.min(WORLD - 24, y)) };
  }

  private damageAnchor(m: Monster): void {
    const id = m.strongholdId as StrongholdId | undefined;
    if (!id || !this.tide.active || this.tide.strongholdId !== id) return;
    const def = STRONGHOLD_BY_ID[id];
    const st = this.strongholds[id]!;
    const pos = strongholdAnchorPos(def);
    this.burst(pos.x, pos.y - 12, '#ff7ad9', 10);
    this.addFloater(pos.x, pos.y - 36, '墨锚受损！', '#ff9ab0');
    if (!this.tide.damaged) {
      this.tide.damaged = true;
      st.stability = Math.max(0, st.stability - 1);
      this.addToast(`墨锚受损！${def.name} 稳定度 -1（${st.stability}/${STABILITY_MAX[st.anchorLevel as 1 | 2]}）`, COLOR.red);
      this.audio.play('hurt');
      this.glitchT = Math.max(this.glitchT, 0.5);
      // 稳定度归零的失守判定放到夜潮结算时（守住并清完波次可恢复，不提前判负）
      this.saveNow();
    }
  }

  private clearTideErasers(): void {
    this.monsters = this.monsters.filter((m) => m.role !== 'tide');
  }

  private resolveTide(defended: boolean): void {
    const id = this.tide.strongholdId;
    if (!id) {
      this.tide = { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false };
      this.nextTideAbs = this.nextTideAbsTime();
      return;
    }
    const def = STRONGHOLD_BY_ID[id];
    const st = this.strongholds[id]!;
    const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
    const wasDamaged = this.tide.damaged;
    this.clearTideErasers();
    this.tide = { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false };
    this.nextTideAbs = this.nextTideAbsTime();
    if (!st.captured) {
      this.saveNow();
      return;
    }
    if (defended) {
      this.flags.tidesDefended++;
      if (wasDamaged) st.stability = Math.min(maxStab, st.stability + 1);
      const reward = st.anchorLevel >= 2 ? { ink: 4, coin: 8 } : { ink: 2, coin: 5 };
      this.items.ink += reward.ink;
      this.items.coin += reward.coin;
      this.bannerT = 3.0;
      this.bannerTitle = `守夜成功 · ${def.name}`;
      this.bannerSub = `稳定度 ${st.stability}/${maxStab} · 奖励 +${reward.ink} 墨 +${reward.coin} 金币`;
      this.addToast(`守夜成功！${def.name} 稳定度 ${st.stability}/${maxStab}（+${reward.ink} 墨 +${reward.coin} 金币）`, COLOR.cyan);
      this.audio.play('quest');
    } else {
      this.flags.tidesFailed++;
      if (!wasDamaged) st.stability = Math.max(0, st.stability - 1);
      this.bannerT = 3.2;
      this.bannerTitle = `夜潮未守 · ${def.name}`;
      this.bannerSub = `稳定度 -1（${st.stability}/${maxStab}）· 清完擦除团才能守住并恢复`;
      this.addToast(`夜潮未守：${def.name} 稳定度 -1（${st.stability}/${maxStab}）`, COLOR.red);
      this.audio.play('hurt');
      if (st.stability <= 0) this.loseStronghold(id);
    }
    this.reconcileProgress();
    this.saveNow();
  }

  /** 据点失守：回到未占领、可重新落墨；不丢等级 / 装备 / 主线进度 */
  private loseStronghold(id: StrongholdId): void {
    const st = this.strongholds[id]!;
    if (!st.captured) return;
    const def = STRONGHOLD_BY_ID[id];
    st.captured = false;
    st.stability = 0;
    st.nextYieldAbs = 0;
    this.flags.strongholdsLost++;
    this.clearTideErasers();
    if (this.tide.active && this.tide.strongholdId === id) {
      this.tide = { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false };
    }
    this.nextTideAbs = this.nextTideAbsTime();
    for (let i = 0; i < def.guardCount; i++) {
      const off = def.guardOffsets[i] ?? [0, 1.2];
      const pos = this.openSpawnPos(def.tx + off[0], def.tz + off[1]);
      this.monsters.push(this.createGuard(def, pos.x, pos.y));
    }
    const anchor = strongholdAnchorPos(def);
    for (const m of this.monsters) {
      if (m.dead && m.respawnT === Infinity && m.role === 'normal' && Math.hypot(m.homeX - anchor.x, m.homeY - anchor.y) < SUPPRESS_RADIUS) {
        m.respawnT = 2 + this.rng() * 3;
      }
    }
    this.burst(anchor.x, anchor.y - 8, '#ff7ad9', 22);
    this.glitchT = 1.2;
    this.bannerT = 3.4;
    this.bannerTitle = `${def.name} 失守`;
    this.bannerSub = '墨锚褪色 · 可重新落墨；等级、装备与主线进度不会丢失';
    this.addToast(`${def.name} 失守！稳定度归零——清掉守卫后可重新落墨`, COLOR.red);
    this.audio.play('death');
    this.reconcileProgress();
    this.saveNow();
  }

  private suppressAroundStronghold(id: StrongholdId): void {
    const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[id]);
    for (const m of this.monsters) {
      if (m.role === 'tide') continue;
      const near = m.role === 'normal' && Math.hypot(m.homeX - pos.x, m.homeY - pos.y) < SUPPRESS_RADIUS;
      if (m.strongholdId === id || near) {
        if (!m.dead) this.burst(m.x, m.y - 8, '#7fe7ff', 6);
        m.dead = true;
        m.hp = 0;
        m.respawnT = Infinity;
      }
    }
  }

  private applyStrongholdOccupation(): void {
    for (const def of STRONGHOLDS) {
      if (this.strongholds[def.id]!.captured) this.suppressAroundStronghold(def.id);
    }
  }

  reconcileProgress(silent = false): void {
    const caps = this.capturedStrongholds().length;
    if (this.quest.stage === 4 && caps >= 2) {
      this.quest.stage = 5;
      if (!silent) {
        this.addToast('任务更新：守住一次夜潮（夜 21 / 23 / 01 / 03 时）', COLOR.cyan);
        this.audio.play('quest');
      }
    }
    if (this.quest.stage === 5 && this.flags.tidesDefended >= 1) {
      this.quest.stage = 6;
      if (!silent) {
        this.addToast('任务更新：地牢封印已松动——去森林尽头进入腐朽地牢深处', COLOR.cyan);
        this.audio.play('quest');
      }
    }
    if (this.quest.stage === 6 && this.flags.bossDefeated) {
      this.quest.stage = 7;
    }
  }

  // ---------- 第四幕：腐朽地牢内部 / 哥布林王 ----------
  enterDungeon(): void {
    if (this.inDungeon) return;
    this.dungeonReturnPos = { x: 84 * TILE + 8, y: 41.6 * TILE };
    const data = createDungeon();
    this.dungeon = { data, monsters: [], boss: null, bossStarted: false, bossDefeatedHere: false, entered: false };
    this.inDungeon = true;
    this.mode = 'play';
    this.pickups = [];
    this.projectiles = [];
    this.dialogue = null;
    this.cutsceneFlash = false;
    this.resetDungeonMonsters();
    const p = this.player;
    p.x = data.spawn.x;
    p.y = data.spawn.y;
    p.dir = 'down';
    p.moving = false;
    p.invulnT = 2;
    this.bannerT = 0;
    this.fadeIn = 1;
    this.hintBarT = 10;
    this.cam.x = Math.max(0, Math.min(Math.max(0, data.width - W), p.x - W / 2));
    this.cam.y = Math.max(0, Math.min(Math.max(0, data.height - H), p.y - H / 2));
    this.addToast('腐朽地牢 · 入口大厅（走到入口石阶按 E 可离开）', COLOR.gold);
    this.addToast('深处传来锁链与低吼——哥布林王就在石廊尽头', COLOR.text);
    this.audio.play('quest');
    this.saveNow();
  }

  exitDungeon(showToast = true): void {
    this.inDungeon = false;
    this.dungeon = null;
    this.deathInDungeon = false;
    this.projectiles = [];
    this.pickups = [];
    this.dialogue = null;
    const p = this.player;
    p.x = this.dungeonReturnPos.x;
    p.y = this.dungeonReturnPos.y;
    p.dir = 'up';
    p.moving = false;
    p.invulnT = 2;
    this.camToPlayer(true);
    this.mode = 'play';
    this.fadeIn = 0.7;
    if (showToast) this.addToast('你沿着石阶回到了地面', COLOR.cyan);
    this.saveNow();
  }

  private resetDungeonMonsters(): void {
    const d = this.dungeon;
    if (!d) return;
    d.monsters = [];
    d.boss = null;
    d.bossStarted = false;
    d.bossDefeatedHere = false;
    d.entered = false;
    for (const sp of d.data.monsterSpawns) {
      const over: Partial<Monster> = { role: 'dungeon' };
      if (sp.name) over.name = sp.name;
      if (sp.hp !== undefined) over.hp = sp.hp;
      if (sp.dmg !== undefined) over.dmg = sp.dmg;
      if (sp.speed !== undefined) over.speed = sp.speed;
      if (sp.exp !== undefined) over.exp = sp.exp;
      if (sp.ink !== undefined) over.inkDrop = sp.ink;
      d.monsters.push(this.createMonster(sp.kind, sp.x, sp.y, 'dungeon', over));
    }
    const boss = this.createMonster('goblin_king', d.data.bossSpawn.x, d.data.bossSpawn.y, 'boss', {
      name: '哥布林王',
      hp: 260,
      dmg: 16,
      speed: 44,
      exp: 120,
      inkDrop: 15,
    });
    d.boss = boss;
    d.monsters.push(boss);
  }

  private updateDungeonMonsters(dt: number): void {
    const d = this.dungeon;
    if (!d) return;
    const p = this.player;
    const busy = this.mode !== 'play';
    for (const m of d.monsters) {
      if (m.dead) continue;
      m.attackT = Math.max(0, m.attackT - dt);
      m.hurtT = Math.max(0, m.hurtT - dt);
      m.flashT = Math.max(0, m.flashT - dt);
      if ((m.stunT ?? 0) > 0) {
        m.stunT = Math.max(0, (m.stunT ?? 0) - dt);
        m.moving = false;
        if (m.role === 'boss') {
          m.bossTelegraph = 0;
          m.bossMove = null;
        }
        continue;
      }
      if (m.role === 'boss') {
        this.updateBoss(m, dt, busy);
        continue;
      }
      m.attackCd = Math.max(0, m.attackCd - dt);
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);
      if (!busy && dist < m.aggroR && p.invulnT < 1.5) {
        if (dist > 17) {
          const vx = (dx / dist) * m.speed * dt;
          const vy = (dy / dist) * m.speed * dt;
          const bx = m.x;
          const by = m.y;
          d.data.moveWithCollision(m, vx, vy, 4.5);
          m.moving = Math.hypot(m.x - bx, m.y - by) > 0.01;
          if (m.moving) {
            m.animT += dt * 1.2;
            m.dir = dirFromVec(vx, vy);
          }
        } else {
          m.moving = false;
          m.dir = dirFromVec(dx, dy);
          if (m.attackCd <= 0) {
            m.attackT = 0.4;
            m.attackCd = 1.15;
            this.damagePlayer(m.dmg, m);
          }
        }
      } else {
        m.moving = false;
      }
    }
    d.monsters = d.monsters.filter((m) => !m.dead);
    if (d.boss && d.boss.dead) d.boss = null;
  }

  private updateBoss(m: Monster, dt: number, busy: boolean): void {
    const d = this.dungeon;
    if (!d) return;
    const p = this.player;
    const dist = Math.hypot(p.x - m.x, p.y - m.y);
    if (!m.bossActive) {
      if (!busy && p.x > d.data.rooms[2]!.x + 16 && dist < 340) {
        m.bossActive = true;
        d.bossStarted = true;
        d.entered = true;
        this.bannerT = 3.0;
        this.bannerTitle = '哥布林王';
        this.bannerSub = '腐朽地牢的主人 · 击败它，让第一页定稿';
        this.addToast('哥布林王从王座上站了起来！', COLOR.red);
        this.audio.play('hurt');
      } else {
        m.moving = false;
        return;
      }
    }
    const ratio = m.hp / m.maxHp;
    const phase = m.bossPhase ?? 1;
    if (phase === 1 && ratio <= 0.66) {
      m.bossPhase = 2;
      this.bossPhaseShift(m, 2);
    } else if (phase === 2 && ratio <= 0.33) {
      m.bossPhase = 3;
      this.bossPhaseShift(m, 3);
    }
    const nowPhase = m.bossPhase ?? 1;
    m.attackCd = Math.max(0, m.attackCd - dt);
    m.bossActT = Math.max(0, (m.bossActT ?? 0) - dt);
    // 蓄力中
    if ((m.bossTelegraph ?? 0) > 0) {
      m.bossTelegraph = Math.max(0, (m.bossTelegraph ?? 0) - dt);
      m.moving = false;
      if (m.bossTelegraph <= 0) this.execBossMove(m);
      return;
    }
    // 冲锋中
    if ((m.bossChargeT ?? 0) > 0) {
      m.bossChargeT = (m.bossChargeT ?? 0) - dt;
      m.x = Math.max(34, Math.min(d.data.width - 34, m.x + (m.bossChargeX ?? 0) * dt));
      m.y = Math.max(34, Math.min(d.data.height - 34, m.y + (m.bossChargeY ?? 0) * dt));
      if (!m.bossHitPlayer && Math.hypot(p.x - m.x, p.y - m.y) < 23) {
        m.bossHitPlayer = true;
        this.damagePlayer(14, m);
      }
      this.burst(m.x, m.y - 10, '#c9b8ff', 2);
      if (m.bossChargeT <= 0) {
        m.bossMove = null;
        m.bossActT = nowPhase >= 3 ? 0.7 : 1.0;
      }
      return;
    }
    if (busy) return;
    const dx = p.x - m.x;
    const dy = p.y - m.y;
    const dir = Math.hypot(dx, dy) || 1;
    m.dir = dirFromVec(dx, dy);
    if ((m.bossActT ?? 0) <= 0) {
      const roll = this.rng();
      if (dist < 54) {
        m.bossMove = 'slam';
        m.bossTelegraph = 0.62;
        m.bossActT = 1.2;
        m.moving = false;
        this.addFloater(m.x, m.y - 72, '重砸！', '#ffb0b0');
        return;
      }
      if (nowPhase >= 2 && dist >= 46 && roll < 0.45) {
        m.bossMove = 'volley';
        m.bossTelegraph = 0.5;
        m.bossActT = 1.5;
        m.moving = false;
        this.addFloater(m.x, m.y - 72, '碎石弹幕！', '#ffb0b0');
        return;
      }
      if (nowPhase >= 3 && dist >= 64 && roll < 0.72) {
        m.bossMove = 'charge';
        m.bossTelegraph = 0.45;
        m.bossActT = 1.6;
        m.moving = false;
        m.bossChargeX = (dx / dir) * 190;
        m.bossChargeY = (dy / dir) * 190;
        this.addFloater(m.x, m.y - 72, '冲锋！', '#ffb0b0');
        return;
      }
      if (nowPhase === 1 && dist < 92 && roll < 0.55) {
        m.bossMove = 'slam';
        m.bossTelegraph = 0.62;
        m.bossActT = 1.3;
        m.moving = false;
        this.addFloater(m.x, m.y - 72, '重砸！', '#ffb0b0');
        return;
      }
    }
    if (dist > 30) {
      const sp = m.speed + (nowPhase >= 3 ? 12 : nowPhase === 2 ? 5 : 0);
      const vx = (dx / dir) * sp * dt;
      const vy = (dy / dir) * sp * dt;
      d.data.moveWithCollision(m, vx, vy, 14);
      m.moving = true;
      m.animT += dt * 1.1;
    } else {
      m.moving = false;
      if (m.attackCd <= 0) {
        m.attackCd = 1.25;
        m.attackT = 0.4;
        this.damagePlayer(m.dmg, m);
      }
    }
  }

  private bossPhaseShift(m: Monster, phase: number): void {
    this.addToast(phase === 2 ? '哥布林王怒吼：小的们，上！' : '哥布林王狂暴了！', COLOR.red);
    this.bannerT = 2.2;
    this.bannerTitle = phase === 2 ? '哥布林王 · 第二阶段' : '哥布林王 · 第三阶段';
    this.bannerSub = phase === 2 ? '它会投掷碎石弹幕并召唤哥布林亲卫' : '更快、更狠，还会蓄力冲锋！';
    this.audio.play('hurt');
    this.burst(m.x, m.y - 20, '#ff7a5a', 22);
    this.glitchT = 0.5;
    const d = this.dungeon;
    if (d) {
      const adds = d.monsters.filter((mm) => !mm.dead && mm.role === 'summon').length;
      const want = Math.min(2, Math.max(0, 3 - adds));
      for (let i = 0; i < want; i++) {
        const sx = d.data.bossSpawn.x - 60 + i * 20 + Math.floor(this.rng() * 10);
        const sy = d.data.bossSpawn.y - 76 + i * 140;
        const add = this.createMonster('goblin', sx, sy, 'summon', {
          name: '哥布林亲卫',
          hp: 20,
          dmg: 8,
          exp: 12,
          inkDrop: 1,
        });
        d.monsters.push(add);
        this.burst(sx, sy - 8, '#b58cff', 8);
      }
    }
    m.bossActT = 1.0;
    m.bossTelegraph = 0;
    m.bossMove = null;
  }

  private execBossMove(m: Monster): void {
    const d = this.dungeon;
    if (!d) return;
    const p = this.player;
    const phase = m.bossPhase ?? 1;
    const move: BossMove = m.bossMove ?? null;
    if (move === 'slam') {
      const r = phase >= 3 ? 50 : 44;
      this.burst(m.x, m.y - 8, '#ff9a5a', 18);
      this.glitchT = Math.max(this.glitchT, 0.35);
      this.audio.play('explode');
      if (Math.hypot(p.x - m.x, p.y - m.y) < r + 4) this.damagePlayer(phase >= 3 ? 18 : 15, m);
    } else if (move === 'volley') {
      const n = phase >= 3 ? 12 : 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + this.rng() * 0.2;
        this.projectiles.push({
          x: m.x + Math.cos(a) * 16,
          y: m.y - 16 + Math.sin(a) * 16,
          vx: Math.cos(a) * 98,
          vy: Math.sin(a) * 98,
          life: 2.2,
          trail: 0,
          owner: 'enemy',
          kind: 'orb',
          dmg: 8,
        });
      }
      this.audio.play('fireball');
    } else if (move === 'charge') {
      m.bossChargeT = 0.42;
      m.bossHitPlayer = false;
      this.audio.play('slash');
    }
    m.bossMove = null;
    m.bossTelegraph = 0;
  }

  private onBossDefeated(m: Monster): void {
    if (m.dead) return;
    m.dead = true;
    m.hp = 0;
    const d = this.dungeon;
    const first = !this.flags.bossDefeated;
    this.projectiles = [];
    if (d) {
      d.boss = null;
      d.bossDefeatedHere = true;
      d.monsters = [];
    }
    this.burst(m.x, m.y - 20, '#ffd27a', 36);
    this.burst(m.x, m.y - 20, '#7fe7ff', 24);
    this.audio.play('levelup');
    this.glitchT = 2.0;
    this.quest.totalKills++;
    this.gainExp(m.exp);
    if (first) {
      this.flags.bossDefeated = true;
      this.items.coin += 60;
      this.items.ink += 20;
      this.items.potion += 2;
      this.items.crown += 1;
      this.addToast('击败哥布林王！奖励：+60 金币 +20 墨 +2 药水 +哥布林王冠', COLOR.gold);
      this.bannerT = 0;
      this.say(
        '第一页',
        12,
        [
          '哥布林王轰然倒下。地牢深处的紫色符文，一块接一块地熄灭了。',
          '你听见画布外传来轻轻的一声——像是有人终于落下了一笔。',
          '同一时刻，晨星镇的灯不再闪烁，森林里的魔物也停在了原地，仿佛在等一个结局。',
          '【第一页 · 定稿】镇子与森林，不再一遍遍回到开头。',
          '去西/北尽头的世界边缘裂隙，给这幅画写下「第 0 笔」。',
        ],
        () => {
          this.flags.firstPageFinalized = true;
          this.exitDungeon(false);
          this.quest.stage = 7;
          this.bannerT = 4.2;
          this.bannerTitle = '第一页定稿 · 去写下第 0 笔';
          this.bannerSub = '去西/北世界边缘裂隙，给这幅画一个结局';
          this.addToast('第一页 · 定稿！世界边缘的裂隙在等你（西 / 北尽头）', COLOR.gold);
          this.audio.play('quest');
          this.saveNow();
        }
      );
    } else {
      this.items.coin += 20;
      this.items.ink += 5;
      this.addToast('哥布林王再次倒下（第一页早已定稿）：+20 金币 +5 墨', COLOR.gold);
      this.saveNow();
    }
  }

  // ---------- 视图数据 ----------
  private clockLabel(): string {
    return clockText(this.hours);
  }

  private get nightFactor(): number {
    return nightFactorAt(this.hours);
  }

  /** 玩家当前所在区域（小地图标题 / 暂停菜单显示） */
  regionName(): string {
    if (this.inDungeon) return '腐朽地牢';
    const tx = this.player.x / TILE;
    const tz = this.player.y / TILE;
    if (tx <= 6.2 || tz <= 6.4 || tx >= 90.4 || tz >= 90.4) return '世界边缘';
    if (tx >= 80 && tx <= 89.5 && tz >= 32 && tz <= 43.5) return '腐朽地牢';
    if (tx <= 23.5 && tz <= 23) return '西北遗迹';
    if (Math.hypot(tx - 63, tz - 29) < 5.5) return '星界传送门';
    if (tx >= 51 && tx <= 70 && tz >= 63 && tz <= 79) return '月影池塘';
    if (tx >= 12 && tx <= 24.5 && tz >= 61 && tz <= 73.5) return '药草园';
    if (tx >= 11.5 && tx <= 63 && tz >= 19 && tz <= 70.5) return '晨星镇';
    if (tx >= 64) return '东部森林';
    if (tz >= 72) return '月影河畔';
    if (tx <= 30 && tz <= 27) return '西北遗迹';
    return '镇外荒野';
  }

  private nearestAnchorPos(onlyUncaptured: boolean): { x: number; y: number; label: string } | null {
    const p = this.player;
    let best: { x: number; y: number; label: string } | null = null;
    let bestD = Infinity;
    for (const def of STRONGHOLDS) {
      const st = this.strongholds[def.id]!;
      if (onlyUncaptured && st.captured) continue;
      if (!onlyUncaptured && !st.captured) continue;
      const pos = strongholdAnchorPos(def);
      const d = Math.hypot(pos.x - p.x, pos.y - p.y);
      if (d < bestD) {
        bestD = d;
        best = { x: pos.x, y: pos.y, label: def.name };
      }
    }
    return best;
  }

  private questTargetPos(): { x: number; y: number; label: string } | null {
    const p = this.player;
    const caps = this.capturedStrongholds();
    switch (this.quest.stage) {
      case 0: {
        const mira = this.npcs.find((n) => n.id === 'mira');
        return mira ? { x: mira.x, y: mira.y, label: '米拉' } : null;
      }
      case 1: {
        let best: Monster | null = null;
        let bestD = Infinity;
        for (const m of this.monsters) {
          if (m.dead || m.role === 'tide') continue;
          const d = Math.hypot(m.x - p.x, m.y - p.y);
          if (d < bestD) {
            bestD = d;
            best = m;
          }
        }
        if (best) return { x: best.x, y: best.y, label: '魔物' };
        return { x: 60 * TILE, y: 67 * TILE, label: '月影池塘' };
      }
      case 2:
        return { x: 84 * TILE + 8, y: 39 * TILE + 8, label: '地牢' };
      case 3: {
        const aila = this.npcs.find((n) => n.id === 'aila');
        return aila ? { x: aila.x, y: aila.y, label: '艾拉' } : null;
      }
      case 4:
        return this.nearestAnchorPos(true);
      case 5: {
        if (this.tide.active && this.tide.strongholdId) {
          const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[this.tide.strongholdId]);
          return { ...pos, label: '守夜' };
        }
        // 下一次夜潮最可能光顾的已占据点
        let pick: StrongholdId | null = null;
        for (const id of caps) {
          if (!pick || this.strongholds[id]!.lastTideAbs < this.strongholds[pick]!.lastTideAbs) pick = id;
        }
        if (pick) {
          const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[pick]);
          return { ...pos, label: '守夜' };
        }
        return this.nearestAnchorPos(true);
      }
      case 6: {
        if (caps.length < 2) return this.nearestAnchorPos(true);
        return { x: 84 * TILE + 8, y: 39 * TILE + 8, label: '地牢深处' };
      }
      case 7: {
        const west = { x: 4 * TILE, y: 46 * TILE };
        const north = { x: 38 * TILE, y: 5.5 * TILE };
        const pick = Math.hypot(west.x - p.x, west.y - p.y) <= Math.hypot(north.x - p.x, north.y - p.y) ? west : north;
        return { x: pick.x, y: pick.y, label: '世界边缘' };
      }
      default:
        return null;
    }
  }

  private questView(): { title: string; lines: string[]; progress: string } {
    const s = this.quest.stage;
    const caps = this.capturedStrongholds().length;
    if (s === 0) return { title: '醒来于像素之中', lines: ['去西北边蓝顶的冒险者公会找米拉登记。'], progress: '主线 0 / 7' };
    if (s === 1) {
      return { title: '醒来于像素之中', lines: ['清剿魔物：镇南池塘边有史莱姆。', '往西北遗迹外有哥布林。'], progress: `魔物 ${this.quest.kills}/3 · 主线 1 / 7` };
    }
    if (s === 2) return { title: '醒来于像素之中', lines: ['去东南方森林尽头，调查腐朽地牢入口。'], progress: '主线 2 / 7' };
    if (s === 3) return { title: '醒来于像素之中', lines: ['去西北遗迹，拜访觉醒者·艾拉。'], progress: '主线 3 / 7' };
    if (s === 4) {
      return {
        title: '落墨定稿',
        lines: [`清掉据点守卫，在墨锚处落墨（墨 ${this.items.ink}/${INK_CAPTURE_COST}）。`, `已占 ${caps}/4 · 需占至少 2 处据点。`],
        progress: `据点 ${caps}/4 · 主线 4 / 7`,
      };
    }
    if (s === 5) {
      let line1 = '夜里 21/23/01/03 时有擦除潮：守在墨锚旁清完擦除团。';
      if (this.tide.active && this.tide.strongholdId) {
        const def = STRONGHOLD_BY_ID[this.tide.strongholdId];
        line1 = `夜潮来袭！去「${def.name}」墨锚旁守夜（${Math.ceil(this.tide.timeLeft)} 秒）。`;
      }
      return {
        title: '守夜',
        lines: [line1, `已占 ${caps}/4 · 守夜成功 ${this.flags.tidesDefended}/1（无人守则稳定 -1）。`],
        progress: `据点 ${caps}/4 · 守夜成功 ${this.flags.tidesDefended}/1 · 5 / 7`,
      };
    }
    if (s === 6) {
      if (caps < 2) {
        return {
          title: '地牢深处',
          lines: ['地牢封印需要 2 处已落墨据点——先去重新落墨。', `当前据点 ${caps}/4。`],
          progress: `据点 ${caps}/4 · 主线 6 / 7`,
        };
      }
      return {
        title: '地牢深处',
        lines: ['去森林尽头的腐朽地牢入口，进入深处击败哥布林王。', `门控已满足：据点 ${caps}/4 · 守夜 ${this.flags.tidesDefended} 次。`],
        progress: `据点 ${caps}/4 · 主线 6 / 7`,
      };
    }
    if (s === 7) {
      return {
        title: '第 0 笔',
        lines: ['去西/北尽头的世界边缘裂隙，给这幅画写下第 0 笔。', '旧卷轴背面写着：「第 0 笔：把它画完。」'],
        progress: '第一页已定稿 · 7 / 7',
      };
    }
    return {
      title: '后日谈 · 留在画里',
      lines: ['自由占点、守夜、刷怪。镇民偶尔会说起画布外的传闻。', '「下一页」还在画布之外等着。'],
      progress: `已占 ${caps}/4 · 守夜成功 ${this.flags.tidesDefended} · 失守 ${this.flags.strongholdsLost}`,
    };
  }

  private buildGuide(): QuestGuide | null {
    const target = this.questTargetPos();
    if (!target) return null;
    const p = this.player;
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    if (Math.hypot(dx, dy) < 26) return null;
    const sx = target.x - this.cam.x;
    const sy = target.y - this.cam.y;
    const onScreen = sx >= 20 && sx <= W - 120 && sy >= 72 && sy <= H - 80;
    return {
      sx,
      sy,
      angle: Math.atan2(dy, dx),
      distTiles: Math.max(1, Math.round(Math.hypot(dx, dy) / TILE)),
      onScreen,
      color: '#ffd45a',
    };
  }

  private buildHud(): HudData {
    const p = this.player;
    const q = this.questView();
    const target = this.questTargetPos();
    const markers: UI.UiMarker[] = [
      { x: this.world.portal.x, y: this.world.portal.y, color: '#7fe7ff', size: 2, blink: true },
      { x: 84 * TILE + 8, y: 39 * TILE + 8, color: '#a06bff', size: 3 },
    ];
    for (const def of STRONGHOLDS) {
      const pos = strongholdAnchorPos(def);
      const st = this.strongholds[def.id]!;
      markers.push({ x: pos.x, y: pos.y, color: st.captured ? '#7fe7ff' : '#8a7fd0', size: st.captured ? 3 : 2 });
    }
    if (this.tide.active && this.tide.strongholdId) {
      const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[this.tide.strongholdId]);
      markers.push({ x: pos.x, y: pos.y, color: '#ff5a6e', size: 4, blink: true });
    }
    if (target) markers.push({ x: target.x, y: target.y, color: '#ffd45a', size: 4, blink: true });
    const prompt = this.mode === 'play' ? this.currentPrompt() : null;
    const caps = this.capturedStrongholds();
    const nextIn = Math.max(0, (this.nextTideAbs - this.absTime()) * 14);
    const nh = Math.floor((((this.nextTideAbs % 24) + 24) % 24) + 0.0001);
    const nextLabel = `${String(nh).padStart(2, '0')}:00`;
    let tideLine = `下一夜潮 ${nextLabel} · ${Math.ceil(nextIn)}秒`;
    let tideAlert = false;
    let strongholdLine = '暂无据点 · 落墨定稿可定住一方';
    if (this.tide.active && this.tide.strongholdId) {
      const def = STRONGHOLD_BY_ID[this.tide.strongholdId];
      const st = this.strongholds[this.tide.strongholdId]!;
      const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
      tideAlert = true;
      tideLine = `夜潮！${def.name} · ${Math.ceil(this.tide.timeLeft)}秒`;
      strongholdLine = `稳定 ${st.stability}/${maxStab} · 清完擦除团即可守住`;
    } else if (caps.length > 0) {
      let pick = caps[0]!;
      for (const id of caps) {
        const a = this.strongholds[id]!;
        const b = this.strongholds[pick]!;
        const ra = a.stability / STABILITY_MAX[a.anchorLevel as 1 | 2];
        const rb = b.stability / STABILITY_MAX[b.anchorLevel as 1 | 2];
        if (ra < rb || (ra === rb && a.lastTideAbs < b.lastTideAbs)) pick = id;
      }
      const st = this.strongholds[pick]!;
      strongholdLine = `${STRONGHOLD_BY_ID[pick].name} 稳定 ${st.stability}/${STABILITY_MAX[st.anchorLevel as 1 | 2]}`;
    }
    return {
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      mp: Math.floor(p.mp),
      maxMp: p.maxMp,
      exp: p.exp,
      expNext: p.expNext,
      level: p.level,
      clockLabel: this.clockLabel(),
      regionName: this.regionName(),
      questTitle: q.title,
      questLines: q.lines,
      questProgress: q.progress,
      herbs: this.items.herb,
      prompt,
      minimap: this.world.miniCanvas,
      playerX: p.x,
      playerY: p.y,
      worldSize: WORLD,
      markers,
      showKeybar: this.mode === 'play' && !this.input.touchMode,
      keybarAlpha: Math.min(1, this.hintBarT / 0.5),
      guide: this.mode === 'play' && this.bannerT <= 0.1 ? this.buildGuide() : null,
      ink: this.items.ink,
      captured: caps.length,
      strongholdTotal: STRONGHOLDS.length,
      territoryLine: `据点 ${caps.length}/${STRONGHOLDS.length} · 墨 ${this.items.ink} · 守夜 ${this.flags.tidesDefended}`,
      tideLine,
      tideAlert,
      strongholdLine,
      touch: this.input.touchMode,
    };
  }

  private currentPrompt(): string | null {
    const it = this.findInteractable();
    if (!it) return null;
    const tag = this.input.touchMode ? '' : '[E] ';
    if (it.kind === 'npc') return `${tag}与 ${it.label} 交谈`;
    if (it.kind === 'herb') return `${tag}采集 ${it.label}`;
    if (it.kind === 'anchor') {
      const id = it.strongholdId as StrongholdId;
      const def = STRONGHOLD_BY_ID[id];
      const st = this.strongholds[id]!;
      if (this.quest.stage < RECAPTURE_STAGE) return `${tag}调查 墨锚·${def.name}`;
      if (st.captured) return `${tag}查看墨锚·${def.name}（稳定 ${st.stability}/${STABILITY_MAX[st.anchorLevel as 1 | 2]}）`;
      const guards = this.monsters.filter((m) => !m.dead && m.role === 'guard' && m.strongholdId === id).length;
      if (guards > 0) return `${tag}墨锚·${def.name}（守卫 ${guards}）`;
      return `${tag}落墨定稿·${def.name}（墨 ${this.items.ink}/${INK_CAPTURE_COST}）`;
    }
    return `${tag}调查 ${it.label}`;
  }

  private skillRow(key: SkillKey, name: string, icon: number, cost: string, desc: string): InventoryView['skills'][number] {
    const rank = this.skills[key];
    const locked = !this.skillUnlocked(key);
    return { name, icon, cost, desc, locked, rank, maxRank: SKILL_MAX_RANK, canUpgrade: !locked && this.skillPoints > 0 && rank < SKILL_MAX_RANK };
  }

  private buildInventory(): InventoryView {
    const p = this.player;
    const allItems = [
      { name: '回复药水', icon: 6, count: this.items.potion, desc: 'H 饮用 · 恢复 40 生命' },
      { name: '金币', icon: 3, count: this.items.coin, desc: '通用货币 · 行商买药水' },
      { name: '墨', icon: 100, count: this.items.ink, desc: '落墨 / 加固 / 委托与守夜所得' },
      { name: '月光草', icon: 7, count: this.items.herb, desc: '炼金材料 · 可卖给行商' },
      { name: '史莱姆凝胶', icon: 8, count: this.items.gel, desc: '魔物素材 · 可卖给行商' },
      { name: '哥布林耳', icon: 9, count: this.items.ear, desc: '魔物素材 · 可卖给莉莉' },
      { name: '旧卷轴', icon: 10, count: this.items.scroll, desc: '按 R 阅读 · 第 0 笔的线索' },
      { name: '哥布林王冠', icon: 14, count: this.items.crown, desc: '击败哥布林王的证明' },
    ];
    const wardUnlocked = p.level >= 2;
    const wardBonus = (0.3 + this.skills.ward * 0.25).toFixed(2);
    const skills: InventoryView['skills'] = [
      this.skillRow('slash', '基础斩击', 4, 'J · 无消耗', `${this.swordDamage()} 伤害（每点 +2 · 等级每 2 级 +1）`),
      this.skillRow('fire', '火球术', 13, 'K · 4 MP', `命中 ${this.fireballDamage()} 伤害（每点 +2）`),
      this.skillRow(
        'ward',
        '星辉护体',
        5,
        wardUnlocked ? '被动 · 已觉醒' : '觉醒 Lv.2 解锁',
        wardUnlocked ? `受击无敌 +${wardBonus}s（每点 +0.25s）` : '觉醒度 Lv.2 解锁（受击无敌 +0.3s）'
      ),
      this.skillRow(
        'step',
        '疾风步',
        11,
        'Shift · 无消耗',
        `移动/疾行 +${Math.round((55 + this.skills.step * 6))}%（每点 +6%）`
      ),
      this.skillRow(
        'rewrite',
        '像素改写',
        14,
        this.flags.rewriteUnlocked ? `L · ${REWRITE_MP_COST} MP · 冷却 ${this.rewriteCdDur().toFixed(1)}s` : '拜访艾拉后解锁',
        this.flags.rewriteUnlocked
          ? `像素屏障 ${this.rewriteBarrierDur().toFixed(1)}s 挡一次伤害 · 定身 ${this.rewriteStunDur().toFixed(1)}s`
          : '在西北遗迹拜访觉醒者·艾拉后解锁'
      ),
    ];
    const readHint =
      this.panelTab === 0 && this.items.scroll > 0
        ? this.input.touchMode
          ? '旧卷轴：点击此提示条展开阅读（无消耗）'
          : '旧卷轴：按 R 展开阅读（第 0 笔的线索 · 无消耗）'
        : this.panelTab === 0
          ? '行商可买卖药水与素材 · 墨用于落墨定稿与加固墨锚'
          : null;
    return {
      tab: this.panelTab,
      items: allItems.filter((it) => it.count > 0),
      skills,
      equips: [
        { slot: '武器', name: '学徒短剑', icon: 4, desc: '挥剑伤害 +2（基础 4 → 6）· 剑身有一道像素裂痕', equipped: true },
        { slot: '防具', name: '勇者斗篷', icon: 12, desc: '最大生命 +10（100 → 110）· 蓝色镶边', equipped: true },
        { slot: '饰品', name: '星辉护符', icon: 13, desc: '魔力自然恢复 +0.4/秒（合计 2.0/秒）', equipped: true },
        { slot: '靴子', name: '旅人靴', icon: 11, desc: '移动与疾行速度 +10% · 沾着晨星镇泥土的旧靴', equipped: true },
      ],
      stats: [
        { label: '觉醒度', value: `Lv.${p.level}` },
        { label: '挥斩伤害', value: String(this.swordDamage()) },
        { label: '魔力恢复', value: `${(BASE_MP_REGEN + AMULET_MP_REGEN).toFixed(1)} / 秒` },
        { label: '累计击杀', value: String(this.quest.totalKills) },
      ],
      readHint,
      skillPoints: this.skillPoints,
      skillSel: this.skillSel,
      skillMsg: this.panelMsg,
      touch: this.input.touchMode,
      hero: {
        level: p.level,
        hp: Math.ceil(p.hp),
        maxHp: p.maxHp,
        mp: Math.floor(p.mp),
        maxMp: p.maxMp,
        swordDmg: this.swordDamage(),
        fireDmg: this.fireballDamage(),
        kills: this.quest.totalKills,
        ink: this.items.ink,
        captured: this.capturedStrongholds().length,
        skillPoints: this.skillPoints,
        fullbody: this.assets.heroFullbody,
      },
    };
  }

  /** 主画布 backing 改变时由 main.ts 调用：逻辑坐标仍 480×270，文字按物理像素原生栅格化 */
  setRenderScale(scale: number): void {
    this.renderScale = Math.max(1, Math.min(6, scale));
  }

  // ---------- 渲染 ----------
  render(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    if (this.mode === 'title') {
      UI.drawTitleScreen(ctx, this.assets, this.time, this.input.touchMode, this.titleView());
      return;
    }
    if (this.mode === 'slots') {
      UI.drawTitleScreen(ctx, this.assets, this.time, this.input.touchMode, this.titleView());
      drawSlotsPanel(ctx, this.assets, this.slotsView(), this.time);
      return;
    }
    if (this.mode === 'prologue') {
      if (this.prologue) this.prologue.render(ctx, this.assets, this.input.touchMode);
      if (this.fadeIn > 0) UI.drawFade(ctx, Math.min(1, this.fadeIn));
      return;
    }
    if (this.mode === 'ending') {
      const view: EndingView = {
        level: this.player.level,
        captured: this.capturedStrongholds().length,
        totalKills: this.quest.totalKills,
        tidesDefended: this.flags.tidesDefended,
        tidesFailed: this.flags.tidesFailed,
        playTime: formatPlayTime(this.playTime),
        sel: this.endingSel,
        touch: this.input.touchMode,
      };
      drawEndingScreen(ctx, this.assets, view, this.time);
      return;
    }
    if (this.inDungeon) {
      this.renderDungeon(ctx);
      return;
    }
    const camX = Math.round(this.cam.x);
    const camY = Math.round(this.cam.y);

    // 静态世界（3× HD 分块预渲染，按需绘制可见块）
    this.world.drawStatic(ctx, camX, camY);
    this.renderWaterSparkle(ctx, camX, camY);
    this.renderHerbMarkers(ctx, camX, camY);
    this.renderStrongholdAnchors(ctx, camX, camY);
    this.renderDepthEntities(ctx, camX, camY);
    this.renderRespawnFx(ctx, camX, camY);
    this.renderPickups(ctx, camX, camY);
    this.renderProjectiles(ctx, camX, camY);
    this.renderParticles(ctx, camX, camY);
    this.renderNight(ctx, camX, camY);
    this.renderFinaleOmen(ctx, camX, camY);
    this.renderFloaters(ctx, camX, camY);
    this.renderThought(ctx, camX, camY);
    this.renderLandmarks(ctx, camX, camY);
    if (this.reviveFxT > 0) this.renderReviveFx(ctx, camX, camY);
    if (this.bannerT > 0 && this.mode === 'play') {
      UI.drawBanner(ctx, this.assets, {
        title: this.bannerTitle,
        sub: this.bannerSub,
        alpha: Math.min(1, this.bannerT * 2),
      });
    }
    if (this.glitchT > 0) UI.drawGlitch(ctx, Math.min(1, this.glitchT) * 0.9, this.time);

    // UI
    const hud = this.buildHud();
    if (hud.guide) UI.drawQuestGuide(ctx, hud.guide, this.time);
    UI.drawHud(ctx, this.assets, hud, this.time);
    UI.drawToasts(ctx, this.toasts);
    if (this.mode === 'dialogue' && this.dialogue) {
      if (this.cutsceneFlash) {
        drawModernInset(ctx, 100, 54, 280, 128, this.time);
        UI.drawGlitch(ctx, 0.45, this.time * 2);
      }
      UI.drawDialogue(ctx, this.assets, this.dialogue, this.time, this.input.touchMode);
    }
    if (this.mode === 'panel') UI.drawInventoryPanel(ctx, this.assets, this.buildInventory(), this.time);
    if (this.mode === 'shop') UI.drawShopPanel(ctx, this.assets, this.buildShopView(), this.time);
    if (this.mode === 'anchor') drawAnchorPanel(ctx, this.assets, this.anchorView(), this.time);
    if (this.mode === 'pause') this.renderPause(ctx);
    if (this.mode === 'help') UI.drawHelpOverlay(ctx, this.assets, this.input.touchMode);
    if (this.mode === 'dead') UI.drawDeadOverlay(ctx, this.assets, this.deathT);
    if (this.fadeIn > 0) UI.drawFade(ctx, Math.min(1, this.fadeIn));
  }

  private renderPause(ctx: CanvasRenderingContext2D): void {
    const pause: PauseView = {
      sel: this.pauseSel,
      clockLabel: this.clockLabel(),
      regionName: this.inDungeon ? '腐朽地牢' : this.regionName(),
      audioOn: this.audio.isEnabled,
      confirm: this.pauseConfirm,
      touch: this.input.touchMode,
    };
    UI.drawPauseMenu(ctx, this.assets, pause, this.time);
  }

  private buildShopView(): ShopView {
    const lines: Record<string, string> = {
      balo: '「用金币来换，童叟无欺！」',
      lily: '「药水管够，素材按个儿收！」',
    };
    const names: Record<string, string> = { balo: '行商·巴洛', lily: '杂货商·莉莉' };
    return {
      npcName: names[this.shopNpc] ?? '行商',
      line: lines[this.shopNpc] ?? '「来看看有什么需要的吧。」',
      coin: this.items.coin,
      potion: this.items.potion,
      gel: this.items.gel,
      ear: this.items.ear,
      herb: this.items.herb,
      msg: this.shopMsg,
      touch: this.input.touchMode,
    };
  }

  // ---------- 地牢渲染 ----------
  private renderDungeon(ctx: CanvasRenderingContext2D): void {
    const d = this.dungeon;
    if (!d) {
      ctx.fillStyle = '#05060d';
      ctx.fillRect(0, 0, W, H);
      return;
    }
    const camX = Math.round(this.cam.x);
    const camY = Math.round(this.cam.y);
    ctx.drawImage(d.data.staticCanvas, camX, camY, W, H, 0, 0, W, H);
    ctx.fillStyle = 'rgba(4,6,18,0.34)';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    for (const l of d.data.lamps) {
      const lx = l.x - camX;
      const ly = l.y - camY;
      if (lx < -l.r || ly < -l.r || lx > W + l.r || ly > H + l.r) continue;
      const flick = 0.86 + 0.14 * Math.sin(this.time * 9 + l.x * 0.13);
      const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, l.r);
      const [cr, cg, cb] = l.color;
      g.addColorStop(0, `rgba(${cr},${cg},${cb},${(0.34 * l.intensity * flick).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(${cr},${cg},${cb},${(0.13 * l.intensity * flick).toFixed(3)})`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(lx - l.r, ly - l.r, l.r * 2, l.r * 2);
    }
    {
      const px = Math.round(this.player.x - camX);
      const py = Math.round(this.player.y - camY - 12);
      const g = ctx.createRadialGradient(px, py, 1, px, py, 36);
      g.addColorStop(0, 'rgba(120,225,255,0.2)');
      g.addColorStop(1, 'rgba(100,180,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - 36, py - 36, 72, 72);
    }
    ctx.globalCompositeOperation = 'source-over';

    // Boss 蓄力预警
    if (d.boss && !d.boss.dead && (d.boss.bossTelegraph ?? 0) > 0) {
      const b = d.boss;
      const bx = b.x - camX;
      const by = b.y - camY;
      const ph = b.bossPhase ?? 1;
      const pulse = 0.3 + 0.22 * Math.sin(this.time * 20);
      if (b.bossMove === 'slam') {
        const r = ph >= 3 ? 50 : 44;
        ctx.fillStyle = `rgba(255,80,80,${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(bx, by, r, r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,170,120,0.9)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (b.bossMove === 'volley') {
        ctx.strokeStyle = `rgba(255,122,217,${(0.45 + pulse).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(bx, by, 32 + pulse * 24, 24 + pulse * 16, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.bossMove === 'charge') {
        const cxm = b.x + (b.bossChargeX ?? 0) * 0.42 - camX;
        const cym = b.y + (b.bossChargeY ?? 0) * 0.42 - camY;
        ctx.strokeStyle = `rgba(255,150,90,${(0.4 + pulse).toFixed(2)})`;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(cxm, cym);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,190,120,0.85)';
        ctx.fillRect(Math.round(cxm) - 4, Math.round(cym) - 4, 8, 8);
      }
    }
    // 像素改写屏障（玩家周围方格）
    if (this.player.barrierT > 0) {
      const sx = Math.round(this.player.x - camX);
      const sy = Math.round(this.player.y - camY);
      const blink = 0.5 + 0.35 * Math.sin(this.time * 12);
      ctx.strokeStyle = `rgba(201,184,255,${blink.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(sx - 15.5, sy - 43.5, 31, 45);
      ctx.setLineDash([]);
      ctx.fillStyle = `rgba(127,231,255,${(blink * 0.12).toFixed(2)})`;
      ctx.fillRect(sx - 14, sy - 42, 28, 42);
    }

    // 深度排序实体
    type Drawable = { y: number; draw: () => void };
    const list: Drawable[] = [];
    for (const m of d.monsters) {
      if (m.dead) continue;
      list.push({
        y: m.y,
        draw: () => {
          drawMonsterSprite(ctx, this.assets.sprites, m, { time: this.time, camX, camY, night: 0.25 });
          if (m.kind !== 'goblin_king' && m.hp < m.maxHp) {
            const sx = Math.round(m.x - camX) - 11;
            const sy = Math.round(m.y - camY) - 38;
            ctx.fillStyle = 'rgba(8,9,20,0.85)';
            ctx.fillRect(sx - 1, sy - 1, 24, 5);
            ctx.fillStyle = '#4a1f26';
            ctx.fillRect(sx, sy, 22, 3);
            ctx.fillStyle = m.role === 'summon' ? '#ff9a6a' : '#ff6b6b';
            ctx.fillRect(sx, sy, Math.round((22 * Math.max(0, m.hp)) / m.maxHp), 3);
          }
        },
      });
    }
    list.push({
      y: this.player.y,
      draw: () => {
        drawEntitySprite(ctx, this.assets.sprites.hero, this.player, {
          time: this.time,
          camX,
          camY,
          attackDuration: 0.36,
          castDuration: 0.36,
          hurtDuration: 0.26,
          walkRate: 9,
        });
        this.renderSlash(ctx, camX, camY);
      },
    });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) it.draw();
    this.renderPickups(ctx, camX, camY);
    this.renderProjectiles(ctx, camX, camY);
    this.renderParticles(ctx, camX, camY);
    this.renderFloaters(ctx, camX, camY);
    if (this.bannerT > 0 && this.mode === 'play') {
      UI.drawBanner(ctx, this.assets, { title: this.bannerTitle, sub: this.bannerSub, alpha: Math.min(1, this.bannerT * 2) });
    }
    if (this.glitchT > 0) UI.drawGlitch(ctx, Math.min(1, this.glitchT) * 0.9, this.time);

    const boss = d.boss && !d.boss.dead && d.boss.bossActive ? d.boss : null;
    const hud: DungeonHudView = {
      hp: Math.ceil(this.player.hp),
      maxHp: this.player.maxHp,
      mp: Math.floor(this.player.mp),
      maxMp: this.player.maxMp,
      exp: this.player.exp,
      expNext: this.player.expNext,
      level: this.player.level,
      regionName: '腐朽地牢',
      roomName: d.data.roomAt(this.player.x, this.player.y),
      prompt: this.mode === 'play' && this.dungeonExitPrompt() ? (this.input.touchMode ? '点击「交互」离开地牢' : '[E] 离开地牢') : null,
      showKeybar: this.mode === 'play' && !this.input.touchMode,
      keybarAlpha: Math.min(1, this.hintBarT / 0.5),
      boss: boss ? { name: '哥布林王', hp: boss.hp, maxHp: boss.maxHp, phase: boss.bossPhase ?? 1 } : null,
      touch: this.input.touchMode,
    };
    drawDungeonHud(ctx, this.assets, hud, this.time);
    UI.drawToasts(ctx, this.toasts);
    if (this.mode === 'dialogue' && this.dialogue) UI.drawDialogue(ctx, this.assets, this.dialogue, this.time, this.input.touchMode);
    if (this.mode === 'panel') UI.drawInventoryPanel(ctx, this.assets, this.buildInventory(), this.time);
    if (this.mode === 'pause') this.renderPause(ctx);
    if (this.mode === 'help') UI.drawHelpOverlay(ctx, this.assets, this.input.touchMode);
    if (this.mode === 'dead') drawDungeonDeadOverlay(ctx, this.assets, this.deathT);
    if (this.fadeIn > 0) UI.drawFade(ctx, Math.min(1, this.fadeIn));
  }

  // ---------- 主世界渲染辅助 ----------
  /** 据点墨锚（未落墨：灰紫；已落墨：墨蓝发光；加固：金环；夜潮：红圈警示） */
  private renderStrongholdAnchors(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const p = this.player;
    for (const def of STRONGHOLDS) {
      const pos = strongholdAnchorPos(def);
      const sx = Math.round(pos.x - camX);
      const sy = Math.round(pos.y - camY);
      if (sx < -44 || sy < -70 || sx > W + 44 || sy > H + 70) continue;
      const st = this.strongholds[def.id]!;
      const cap = st.captured;
      const lv2 = st.anchorLevel >= 2;
      const activeTide = this.tide.active && this.tide.strongholdId === def.id;
      ctx.fillStyle = 'rgba(4,6,16,0.4)';
      ctx.fillRect(sx - 14, sy + 1, 28, 6);
      ctx.fillStyle = '#3a3550';
      ctx.fillRect(sx - 13, sy - 4, 26, 8);
      ctx.fillStyle = '#5c567e';
      ctx.fillRect(sx - 11, sy - 8, 22, 6);
      ctx.fillStyle = '#8a84b0';
      ctx.fillRect(sx - 11, sy - 8, 22, 2);
      ctx.fillStyle = cap ? 'rgba(127,231,255,0.85)' : 'rgba(150,130,190,0.45)';
      ctx.fillRect(sx - 9, sy - 2, 4, 2);
      ctx.fillRect(sx + 5, sy - 2, 4, 2);
      ctx.fillRect(sx - 2, sy - 6, 4, 2);
      ctx.fillStyle = cap ? '#3b4a8c' : '#4a4568';
      ctx.fillRect(sx - 5, sy - 26, 10, 18);
      ctx.fillStyle = cap ? '#7fa0e8' : '#6a6490';
      ctx.fillRect(sx - 5, sy - 26, 3, 18);
      const bob = Math.round(Math.sin(this.time * 2.4 + def.tx) * 1.6);
      const oy = sy - 36 + bob;
      if (cap) {
        const pulse = 0.65 + 0.35 * Math.sin(this.time * 3 + def.tx);
        ctx.fillStyle = `rgba(127,231,255,${(0.2 * pulse).toFixed(2)})`;
        ctx.fillRect(sx - 14, oy - 10, 28, 26);
        ctx.fillStyle = '#1b1f4a';
        ctx.fillRect(sx - 4, oy - 6, 8, 4);
        ctx.fillRect(sx - 6, oy - 2, 12, 8);
        ctx.fillRect(sx - 4, oy + 6, 8, 4);
        ctx.fillRect(sx - 2, oy + 10, 4, 2);
        ctx.fillStyle = '#4a58c8';
        ctx.fillRect(sx - 4, oy - 2, 5, 4);
        ctx.fillStyle = '#9be6ff';
        ctx.fillRect(sx - 3, oy - 2, 3, 2);
        ctx.fillRect(sx - 1, oy - 4, 2, 2);
        ctx.fillStyle = '#e8fdff';
        ctx.fillRect(sx - 3, oy - 2, 1, 1);
        for (let i = 0; i < 3; i++) {
          const ph = (this.time * 0.5 + i * 0.33 + def.tz * 0.1) % 1;
          ctx.fillStyle = `rgba(255,236,160,${(0.8 * (1 - ph)).toFixed(2)})`;
          ctx.fillRect(sx - 10 + i * 9 + Math.round(Math.sin(this.time * 2 + i) * 3), oy - 10 - Math.round(ph * 16), 2, 2);
        }
      } else {
        ctx.fillStyle = 'rgba(10,11,26,0.8)';
        ctx.fillRect(sx - 5, oy - 5, 10, 4);
        ctx.fillRect(sx - 6, oy - 1, 12, 7);
        ctx.fillRect(sx - 3, oy + 6, 6, 3);
        ctx.fillStyle = '#6a6490';
        ctx.fillRect(sx - 3, oy, 4, 3);
        ctx.fillStyle = 'rgba(255,122,217,0.55)';
        ctx.fillRect(sx + 2, oy + 2, 2, 2);
      }
      if (cap && lv2) {
        ctx.fillStyle = '#f0c75a';
        ctx.fillRect(sx - 12, sy - 26, 3, 18);
        ctx.fillRect(sx + 9, sy - 26, 3, 18);
        ctx.fillRect(sx - 12, sy - 28, 24, 3);
        ctx.fillStyle = '#fff2b0';
        ctx.fillRect(sx - 12, sy - 28, 8, 1);
      }
      if (activeTide) {
        const rp = 0.5 + 0.5 * Math.sin(this.time * 7);
        ctx.strokeStyle = `rgba(255,90,110,${(0.55 + 0.4 * rp).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(sx, sy - 2, 26 + rp * 6, 14 + rp * 4, 0, 0, Math.PI * 2);
        ctx.stroke();
        UI.drawText(ctx, '!', sx, sy - 58, 14, '#ff8a8a', 'center', 800);
      }
      if (Math.hypot(p.x - pos.x, p.y - pos.y) < 78) {
        const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
        const label = `${def.name}${cap ? ` 稳定 ${st.stability}/${maxStab}${lv2 ? ' · 加固' : ''}` : ' · 未落墨'}`;
        UI.drawText(ctx, label, sx, sy - (activeTide ? 76 : 60), 10, cap ? '#dff6ff' : '#ffe0b0', 'center', 700);
      }
    }
  }

  /** 魔物 17 秒重生的「一格一格拼合」动画 */
  private renderRespawnFx(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const m of this.monsters) {
      if (!m.dead || m.respawnT === Infinity || m.respawnT > 1.15 || m.respawnT <= 0) continue;
      if (m.kind !== 'slime' && m.kind !== 'goblin') continue;
      const sx = Math.round(m.homeX - camX);
      const sy = Math.round(m.homeY - camY);
      if (sx < -30 || sy < -50 || sx > W + 30 || sy > H + 50) continue;
      const p = Math.max(0, Math.min(1, 1 - m.respawnT / 1.15));
      if (!this.fxCanvas) {
        this.fxCanvas = document.createElement('canvas');
        this.fxCanvas.width = 24;
        this.fxCanvas.height = 32;
      }
      const fctx = this.fxCanvas.getContext('2d')!;
      fctx.clearRect(0, 0, 24, 32);
      fctx.imageSmoothingEnabled = false;
      fctx.drawImage(this.assets.sprites[m.kind], 4 * 24, 0, 24, 32, 0, 0, 24, 32);
      const dx = sx - 12;
      const dy = sy - 28;
      const seed = Math.abs(Math.floor(m.homeX + m.homeY)) % 23;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 6; c++) {
          const order = ((c * 7 + r * 13 + seed) % 23) / 23;
          if (order <= p) ctx.drawImage(this.fxCanvas, c * 4, r * 4, 4, 4, dx + c * 4, dy + r * 4, 4, 4);
        }
      }
      ctx.fillStyle = `rgba(181,140,255,${(0.45 + 0.4 * Math.sin(this.time * 14)).toFixed(2)})`;
      ctx.fillRect(sx + ((Math.floor(this.time * 16) % 20) - 10), sy - 16, 2, 2);
      ctx.fillRect(sx - ((Math.floor(this.time * 11) % 16) - 8), sy - 24, 2, 2);
    }
  }

  private fxCanvas: HTMLCanvasElement | null = null;

  private renderReviveFx(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const sx = Math.round(this.player.x - camX);
    const sy = Math.round(this.player.y - camY);
    const prog = Math.min(1, 1 - this.reviveFxT / 1.3);
    for (let i = 0; i < 46; i++) {
      const order = ((i * 37) % 46) / 46;
      if (order > prog) continue;
      const col = i % 7;
      const row = Math.floor(i / 7);
      const px = sx - 14 + col * 4 + Math.round(((i * 13) % 5) - 2) * (1 - prog);
      const py = sy - 44 + row * 6 + Math.round(((i * 7) % 5) - 2) * (1 - prog);
      ctx.fillStyle = i % 3 === 0 ? '#7fe7ff' : i % 3 === 1 ? '#dff6ff' : '#b9d4ff';
      ctx.fillRect(px, py, 3, 3);
    }
  }

  private renderThought(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const th = this.thought;
    if (!th) return;
    const sx = Math.round(this.player.x - camX);
    const sy = Math.round(this.player.y - camY - 64);
    const tw = Math.min(320, UI.textWidth(ctx, th.text, 10, 700) + 24);
    const x = Math.max(8, Math.min(W - tw - 8, Math.round(sx - tw / 2)));
    const y = Math.max(114, sy);
    const a = Math.min(1, th.t / 0.4);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10,11,26,0.9)';
    ctx.fillRect(x, y, tw, 22);
    ctx.fillStyle = 'rgba(192,214,255,0.8)';
    ctx.fillRect(x, y, tw, 1);
    ctx.fillRect(x, y + 21, tw, 1);
    ctx.fillStyle = 'rgba(10,11,26,0.9)';
    ctx.fillRect(sx - 2, y + 22, 5, 4);
    UI.drawText(ctx, th.text, x + tw / 2, y + 6, 10, '#e6f5ff', 'center', 700, false);
    ctx.globalAlpha = 1;
  }

  /** 第一页定稿后：喷泉旁浮起金色光点（世界不再重置的兆头） */
  private renderFinaleOmen(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    if (!this.flags.firstPageFinalized) return;
    const fx = 38 * TILE + 8 - camX;
    const fy = 42 * TILE + 8 - camY;
    if (fx < -50 || fy < -50 || fx > W + 50 || fy > H + 50) return;
    const pulse = 0.6 + 0.4 * Math.sin(this.time * 2);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(fx, fy - 12, 2, fx, fy - 12, 64);
    g.addColorStop(0, `rgba(255,220,130,${(0.2 * pulse).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,220,130,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fx - 64, fy - 76, 128, 128);
    ctx.restore();
    for (let i = 0; i < 8; i++) {
      const ph = (this.time * 0.4 + i * 0.125) % 1;
      ctx.fillStyle = `rgba(255,232,154,${(0.85 * (1 - ph)).toFixed(2)})`;
      ctx.fillRect(fx - 26 + i * 7 + Math.round(Math.sin(this.time * 2 + i) * 4), fy - 24 - Math.round(ph * 30), 2, 2);
    }
  }

  /** H1：靠近关键地点时在场景中显示名称浮层（最靠近玩家的一个） */
  private renderLandmarks(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const p = this.player;
    let best: Landmark | null = null;
    let bestD = Infinity;
    for (const lm of this.landmarks) {
      const d = Math.hypot(lm.x - p.x, lm.y - p.y);
      if (d < lm.r && d < bestD) {
        best = lm;
        bestD = d;
      }
    }
    if (!best) return;
    if (best.name.startsWith('世界边缘') && this.quest.stage === 4) return;
    const sx = Math.round(best.x - camX);
    const sy = Math.round(best.y - camY - 54 + Math.sin(this.time * 2.5) * 1.5);
    if (sx < -80 || sx > W + 80 || sy < 60 || sy > H - 50) return;
    const tw = UI.textWidth(ctx, best.name, 10, 700) + 16;
    const lx = Math.round(sx - tw / 2);
    ctx.fillStyle = 'rgba(10,11,26,0.86)';
    ctx.fillRect(lx, sy, tw, 17);
    ctx.fillStyle = 'rgba(240,199,90,0.75)';
    ctx.fillRect(lx, sy, tw, 1);
    ctx.fillRect(lx, sy + 16, tw, 1);
    UI.drawText(ctx, best.name, sx, sy + 3, 10, '#fff2c0', 'center', 700, false);
  }

  private renderWaterSparkle(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const NS = this.world.ground.length ** 0.5;
    const tx0 = Math.max(0, Math.floor(camX / TILE));
    const tx1 = Math.min(NS - 1, Math.floor((camX + W) / TILE));
    const tz0 = Math.max(0, Math.floor(camY / TILE));
    const tz1 = Math.min(NS - 1, Math.floor((camY + H) / TILE));
    for (let tz = tz0; tz <= tz1; tz++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const g = this.world.ground[tz * NS + tx]!;
        if (g !== T.WATER && g !== T.WATER_DEEP) continue;
        const h = ((tx * 73 + tz * 37) % 97) / 97;
        const ph = (this.time * 0.55 + h) % 1;
        if (ph < 0.16) {
          ctx.fillStyle = ph < 0.08 ? 'rgba(200,240,255,0.55)' : 'rgba(140,210,250,0.35)';
          const sx = tx * TILE - camX + 3 + Math.floor(h * 9);
          const sy = tz * TILE - camY + 3 + Math.floor(((h * 11) % 1) * 9);
          ctx.fillRect(sx, sy, 4, 1);
        }
      }
    }
  }

  private renderHerbMarkers(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const it of this.interactables) {
      if (it.kind !== 'herb' || !it.herbActive) continue;
      const sx = Math.round(it.x - camX);
      const sy = Math.round(it.y - camY);
      if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) continue;
      const pulse = 0.6 + 0.4 * Math.sin(this.time * 3 + it.x);
      ctx.fillStyle = `rgba(180,255,220,${pulse.toFixed(2)})`;
      ctx.fillRect(sx - 1, sy - 10, 2, 2);
      ctx.fillRect(sx - 4, sy - 6, 2, 2);
      ctx.fillStyle = `rgba(127,231,255,${(pulse * 0.8).toFixed(2)})`;
      ctx.fillRect(sx + 3, sy - 7, 2, 2);
    }
  }

  private renderDepthEntities(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    type Drawable = { y: number; draw: () => void };
    const list: Drawable[] = [];
    for (const n of this.npcs) {
      list.push({
        y: n.y,
        draw: () => {
          drawEntitySprite(ctx, this.assets.sprites[n.sprite], n, {
            time: this.time,
            camX,
            camY,
            attackDuration: 0.36,
            castDuration: 0.36,
            hurtDuration: 0.24,
          });
          this.renderNpcDecor(ctx, n, camX, camY);
        },
      });
    }
    const night = this.nightFactor;
    for (const m of this.monsters) {
      if (m.dead) continue;
      list.push({
        y: m.y,
        draw: () => {
          drawMonsterSprite(ctx, this.assets.sprites, m, { time: this.time, camX, camY, night });
          if (m.kind !== 'goblin_king' && m.hp < m.maxHp) {
            const sx = Math.round(m.x - camX) - 11;
            const sy = Math.round(m.y - camY) - (m.kind === 'eraser' ? 40 : 38);
            ctx.fillStyle = 'rgba(8,9,20,0.85)';
            ctx.fillRect(sx - 1, sy - 1, 24, 5);
            ctx.fillStyle = '#4a1f26';
            ctx.fillRect(sx, sy, 22, 3);
            ctx.fillStyle = m.role === 'guard' ? '#ffb066' : '#ff6b6b';
            ctx.fillRect(sx, sy, Math.round((22 * Math.max(0, m.hp)) / m.maxHp), 3);
            ctx.fillStyle = '#ffb3b3';
            ctx.fillRect(sx, sy, Math.round((22 * Math.max(0, m.hp)) / m.maxHp), 1);
          }
        },
      });
    }
    list.push({
      y: this.player.y,
      draw: () => {
        drawEntitySprite(ctx, this.assets.sprites.hero, this.player, {
          time: this.time,
          camX,
          camY,
          attackDuration: 0.36,
          castDuration: 0.36,
          hurtDuration: 0.26,
          walkRate: 9,
        });
        this.renderSlash(ctx, camX, camY);
        // 像素屏障（主世界同样可见）
        if (this.player.barrierT > 0) {
          const sx = Math.round(this.player.x - camX);
          const sy = Math.round(this.player.y - camY);
          const blink = 0.5 + 0.35 * Math.sin(this.time * 12);
          ctx.strokeStyle = `rgba(201,184,255,${blink.toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 3]);
          ctx.strokeRect(sx - 15.5, sy - 43.5, 31, 45);
          ctx.setLineDash([]);
        }
      },
    });
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.draw();
  }

  private renderNpcDecor(ctx: CanvasRenderingContext2D, n: Npc, camX: number, camY: number): void {
    const sx = Math.round(n.x - camX);
    const sy = Math.round(n.y - camY);
    if (sx < -30 || sy < -50 || sx > W + 30 || sy > H + 50) return;
    const near = Math.hypot(n.x - this.player.x, n.y - this.player.y) < 38;
    let mark: string | null = null;
    if (n.id === 'mira' && this.quest.stage === 0) mark = '!';
    if (n.id === 'aila' && this.quest.stage === 3) mark = '!';
    if (n.id === 'rosa' && this.player.hp < this.player.maxHp && !mark) mark = '…';
    if (mark) {
      const bob = Math.round(Math.sin(this.time * 3 + n.x) * 1.5);
      const my = sy - 52 + bob;
      ctx.fillStyle = '#0b0c1a';
      ctx.fillRect(sx - 6, my - 1, 12, 14);
      ctx.fillStyle = '#f0c75a';
      ctx.fillRect(sx - 5, my, 10, 12);
      ctx.fillStyle = '#3a2a10';
      ctx.fillRect(sx - 4, my + 1, 8, 10);
      UI.drawText(ctx, mark === '!' ? '!' : mark, sx, my + 1, 10, mark === '!' ? '#ffe89a' : '#ffc4cc', 'center', 800, false);
    }
    if (near && !n.wander) {
      UI.drawText(ctx, n.name, sx, sy - 46, 10, '#f7f5ec', 'center', 700);
    }
  }

  private renderSlash(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const p = this.player;
    if (p.attackT <= 0) return;
    const prog = 1 - p.attackT / 0.36;
    if (prog < 0.18 || prog > 0.85) return;
    const baseAng: Record<Dir, number> = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
    const ang0 = baseAng[p.dir];
    const sweep = -1.1 + prog * 2.2;
    const cx = p.x - camX;
    const cy = p.y - 10 - camY;
    const alpha = Math.max(0.35, 1 - Math.abs(prog - 0.5) * 1.4);
    for (let i = 0; i < 12; i++) {
      const a = ang0 + sweep - 0.85 + (i / 11) * 1.7;
      const r = 25 - (i % 2);
      const x = Math.round(cx + Math.cos(a) * r);
      const y = Math.round(cy + Math.sin(a) * r * 0.85);
      ctx.fillStyle = `rgba(127,231,255,${(alpha * 0.85).toFixed(2)})`;
      ctx.fillRect(x - 2, y - 2, 5, 5);
      ctx.fillStyle = `rgba(236,254,255,${alpha.toFixed(2)})`;
      ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillStyle = `rgba(127,231,255,${(alpha * 0.5).toFixed(2)})`;
      ctx.fillRect(Math.round(cx + Math.cos(a) * (r - 6)), Math.round(cy + Math.sin(a) * (r - 6) * 0.85), 2, 2);
    }
  }

  private renderPickups(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const pk of this.pickups) {
      const sx = Math.round(pk.x - camX);
      const sy = Math.round(pk.y - camY) + Math.round(Math.sin(pk.bob) * 2);
      if (sx < -10 || sy < -10 || sx > W + 10 || sy > H + 10) continue;
      const fade = pk.life < 5 && Math.floor(pk.life * 6) % 2 === 0;
      if (fade) continue;
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(sx - 4, Math.round(pk.y - camY) + 1, 8, 2);
      if (pk.kind === 'coin') {
        ctx.fillStyle = '#8a6420';
        ctx.fillRect(sx - 3, sy - 5, 6, 6);
        ctx.fillStyle = '#f0c75a';
        ctx.fillRect(sx - 2, sy - 5, 4, 5);
        ctx.fillStyle = '#fff3b0';
        ctx.fillRect(sx - 1, sy - 4, 1, 2);
      } else if (pk.kind === 'herb') {
        ctx.fillStyle = '#2f6b45';
        ctx.fillRect(sx - 1, sy - 5, 2, 5);
        ctx.fillStyle = '#6fd38a';
        ctx.fillRect(sx - 4, sy - 7, 4, 3);
        ctx.fillRect(sx + 1, sy - 6, 4, 3);
        ctx.fillStyle = '#d8ffe0';
        ctx.fillRect(sx - 1, sy - 8, 2, 3);
      } else if (pk.kind === 'gel') {
        ctx.fillStyle = '#2f8a4c';
        ctx.fillRect(sx - 4, sy - 4, 8, 4);
        ctx.fillStyle = '#7fe7a0';
        ctx.fillRect(sx - 3, sy - 4, 6, 2);
        ctx.fillStyle = '#e0ffe8';
        ctx.fillRect(sx - 2, sy - 4, 2, 1);
      } else if (pk.kind === 'ink') {
        ctx.fillStyle = '#1b1f4a';
        ctx.fillRect(sx - 3, sy - 6, 6, 7);
        ctx.fillStyle = '#4a58c8';
        ctx.fillRect(sx - 2, sy - 6, 4, 4);
        ctx.fillStyle = '#9be6ff';
        ctx.fillRect(sx - 1, sy - 5, 2, 2);
      } else {
        ctx.fillStyle = '#4f7a30';
        ctx.fillRect(sx - 4, sy - 4, 8, 3);
        ctx.fillStyle = '#a6d474';
        ctx.fillRect(sx - 3, sy - 5, 5, 2);
        ctx.fillStyle = '#c9a25a';
        ctx.fillRect(sx + 2, sy - 3, 3, 3);
      }
    }
  }

  private renderProjectiles(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const pr of this.projectiles) {
      const sx = Math.round(pr.x - camX);
      const sy = Math.round(pr.y - camY);
      if (pr.owner === 'enemy') {
        ctx.fillStyle = 'rgba(181,140,255,0.25)';
        ctx.fillRect(sx - 6, sy - 6, 12, 12);
        ctx.fillStyle = '#6a3fc0';
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.fillStyle = '#c9b8ff';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#ff7ad9';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      } else {
        ctx.fillStyle = 'rgba(127,231,255,0.25)';
        ctx.fillRect(sx - 7, sy - 7, 14, 14);
        ctx.fillStyle = '#ff9a4a';
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.fillStyle = '#ffd27a';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#fff6d8';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      }
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const pt of this.particles) {
      const a = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x - camX - pt.size / 2), Math.round(pt.y - camY - pt.size / 2), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  private renderFloaters(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const f of this.floaters) {
      const a = Math.max(0, Math.min(1, f.life / 0.4));
      ctx.globalAlpha = a;
      UI.drawText(ctx, f.text, f.x - camX, f.y - camY, 10, f.color, 'center', 700);
      ctx.globalAlpha = 1;
    }
  }

  private renderNight(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const night = this.nightFactor;
    if (night > 0.02) {
      ctx.fillStyle = `rgba(6,10,40,${(night * 0.5).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    // 加色光晕
    ctx.globalCompositeOperation = 'lighter';
    const omen = this.flags.firstPageFinalized ? 0.12 : 0;
    for (const l of this.world.lamps) {
      const lx = l.x - camX;
      const ly = l.y - camY;
      if (lx < -l.r || ly < -l.r || lx > W + l.r || ly > H + l.r) continue;
      const base = l.kind === 'magic' || l.kind === 'torch' ? 0.42 : night;
      const strength = Math.max(night, base + omen) * l.intensity * (0.92 + 0.08 * Math.sin(this.time * 3 + l.x * 0.05));
      if (strength <= 0.03) continue;
      const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, l.r);
      const [cr, cg, cb] = l.color;
      g.addColorStop(0, `rgba(${cr},${cg},${cb},${(0.45 * strength).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(${cr},${cg},${cb},${(0.16 * strength).toFixed(3)})`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(lx - l.r, ly - l.r, l.r * 2, l.r * 2);
    }
    // 玩家魔法微光
    if (night > 0.08) {
      const px = Math.round(this.player.x - camX);
      const py = Math.round(this.player.y - camY - 12);
      const g = ctx.createRadialGradient(px, py, 1, px, py, 28);
      g.addColorStop(0, `rgba(110,225,255,${(0.26 * night).toFixed(3)})`);
      g.addColorStop(1, 'rgba(80,180,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - 28, py - 28, 56, 56);
    }
    // 传送门旋涡
    {
      const px = this.world.portal.x - camX;
      const py = this.world.portal.y - camY - 10;
      if (px > -60 && py > -60 && px < W + 60 && py < H + 60) {
        const pulse = 0.65 + 0.35 * Math.sin(this.time * 2.6);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + this.time * 1.6;
          const x = Math.round(px + Math.cos(a) * 17);
          const y = Math.round(py + Math.sin(a) * 11);
          ctx.fillStyle = i % 2 === 0 ? `rgba(127,231,255,${(0.85 * pulse).toFixed(2)})` : `rgba(255,122,217,${(0.85 * pulse).toFixed(2)})`;
          ctx.fillRect(x - 1, y - 1, 3, 3);
        }
        for (let i = 0; i < 8; i++) {
          const a = -(i / 8) * Math.PI * 2 - this.time * 2.2;
          const x = Math.round(px + Math.cos(a) * 9);
          const y = Math.round(py + Math.sin(a) * 6);
          ctx.fillStyle = `rgba(232,253,255,${(0.75 * pulse).toFixed(2)})`;
          ctx.fillRect(x, y, 2, 2);
        }
        const g = ctx.createRadialGradient(px, py, 2, px, py, 40);
        g.addColorStop(0, `rgba(127,231,255,${(0.3 * pulse).toFixed(3)})`);
        g.addColorStop(1, 'rgba(127,231,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(px - 40, py - 40, 80, 80);
      }
    }
    // 星界传送门上的 NEXT CANVAS 预告（终章后）
    if (this.flags.endingSeen || this.flags.epilogue) {
      const px = this.world.portal.x - camX;
      const py = this.world.portal.y - camY - 52;
      if (px > -120 && py > -20 && px < W + 120 && py < H + 20) {
        UI.drawText(ctx, 'NEXT CANVAS: ? / 480×270 / UNTITLED', px, py, 10, '#9be6ff', 'center', 700);
      }
    }
    // 萤火虫（夜里从森林/草地飘出）
    if (night > 0.12) {
      const count = this.flags.firstPageFinalized ? 44 : 34;
      for (let i = 0; i < count; i++) {
        const sp = 0.3 + (i % 5) * 0.09;
        const fx = (Math.sin(i * 17.3 + this.time * sp) * 0.5 + 0.5) * W;
        const fy = (Math.cos(i * 9.7 + this.time * sp * 0.8) * 0.5 + 0.5) * H;
        const a = night * (0.3 + 0.45 * Math.abs(Math.sin(this.time * 2 + i * 1.7)));
        ctx.fillStyle = i % 3 === 0 ? `rgba(255,240,160,${a.toFixed(2)})` : `rgba(150,245,215,${a.toFixed(2)})`;
        ctx.fillRect(Math.round(fx), Math.round(fy), i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---------- 自动化测试辅助（仅用于 headless 试玩，不影响正常玩法） ----------
  debugStart(): void {
    if (this.mode === 'title') this.startRun();
  }
  debugWarp(tx: number, tz: number): void {
    this.player.x = tx * TILE + 8;
    this.player.y = tz * TILE + 8;
    this.cam.x = Math.max(0, Math.min(WORLD - W, this.player.x - W / 2));
    this.cam.y = Math.max(0, Math.min(WORLD - H, this.player.y - H / 2));
  }
  /** 仅验收截图用：锁定镜头位置（不改变玩家/碰撞/玩法）；debugCameraClear 解除 */
  debugCamera(x: number, y: number): void {
    this.debugCamPos = { x: Math.max(0, Math.min(WORLD - W, x)), y: Math.max(0, Math.min(WORLD - H, y)) };
    this.cam.x = this.debugCamPos.x;
    this.cam.y = this.debugCamPos.y;
  }
  debugCameraClear(): void {
    this.debugCamPos = null;
  }
  debugTalk(id: string): void {
    const npc = this.npcs.find((n) => n.id === id);
    if (npc) {
      this.mode = 'play';
      this.openNpcDialogue(npc);
    }
  }
  debugObject(id: string): void {
    const it = this.interactables.find((o) => o.id === id);
    if (it) {
      this.mode = 'play';
      this.interact(it);
    }
  }
  debugPanel(tab: 0 | 1 | 2 | 3): void {
    this.panelTab = tab;
    this.mode = 'panel';
  }
  debugPause(sel = 0): void {
    this.pauseSel = sel;
    this.mode = 'pause';
  }
  debugClock(h: number): void {
    this.hours = ((h % 24) + 24) % 24;
  }
  debugSetStage(stage: number): void {
    this.quest.stage = Math.max(0, Math.min(8, stage));
  }
  debugPlay(): void {
    this.mode = 'play';
    this.dialogue = null;
  }
  debugNewGame(slot = 0, skipPrologue = false): void {
    this.startNewGame(slot);
    if (skipPrologue) this.finishPrologue(true);
  }
  debugFinishPrologue(skip = true): void {
    if (this.mode === 'prologue') this.finishPrologue(skip);
  }
  debugSkipPrologueRect(): { x: number; y: number; w: number; h: number } {
    return SKIP_RECT;
  }
  debugLoadSlot(slot: number): boolean {
    return this.loadSlot(slot);
  }
  debugOpenSlots(mode: 'new' | 'manage'): void {
    this.openSlots(mode);
  }
  debugSetDayHour(day: number, hour: number): void {
    this.day = Math.max(1, Math.floor(day));
    this.hours = ((hour % 24) + 24) % 24;
    this.nextTideAbs = this.nextTideAbsTime();
  }
  debugGrantInk(n: number): void {
    this.items.ink += n;
  }
  debugGrantPoints(n: number): void {
    this.skillPoints += n;
  }
  debugTideNow(): boolean {
    if (this.capturedStrongholds().length === 0) return false;
    if (this.tide.active) this.resolveTide(false);
    this.startTide();
    return this.tide.active;
  }
  debugResolveTide(defended = true): void {
    if (this.tide.active) this.resolveTide(defended);
  }
  debugCapture(id: StrongholdId): boolean {
    const st = this.strongholds[id];
    if (!st || this.quest.stage < RECAPTURE_STAGE) return false;
    this.items.ink = Math.max(this.items.ink, INK_CAPTURE_COST);
    for (const m of this.monsters) {
      if (m.role === 'guard' && m.strongholdId === id && !m.dead) {
        m.dead = true;
        m.respawnT = Infinity;
      }
    }
    this.anchorId = id;
    this.captureStronghold(id);
    this.anchorId = null;
    return st.captured;
  }
  debugEnterDungeon(): void {
    this.enterDungeon();
  }
  debugExitDungeon(): void {
    this.exitDungeon(false);
  }
  debugBossHp(hp: number): void {
    if (this.dungeon?.boss) this.dungeon.boss.hp = hp;
  }
  debugKillBoss(): void {
    const b = this.dungeon?.boss;
    if (b) {
      b.bossActive = true;
      this.onBossDefeated(b);
    }
  }
  debugImportSave(text: string, slot = 0): boolean {
    return this.importSaveText(text, slot);
  }
  debugExportText(slot: number): string | null {
    const d = readSlot(slot);
    return d ? JSON.stringify(d) : null;
  }
  debugCollectSave(): SaveData {
    return this.collectSave(this.activeSlot ?? 0);
  }
  debugDefaultSave(slot = 0): SaveData {
    return defaultSave(slot);
  }
  debugNormalizeSave(raw: unknown): SaveData {
    return normalizeSave(raw);
  }
  debugSetPlayerHp(hp: number, mp?: number): void {
    this.player.hp = Math.max(1, Math.min(this.player.maxHp, hp));
    if (mp !== undefined) this.player.mp = Math.max(0, Math.min(this.player.maxMp, mp));
  }
  debugSaveNow(): void {
    this.saveNow();
  }
}
