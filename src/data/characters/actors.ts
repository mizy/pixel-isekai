import type { WildKind } from '../monsters/wild';
import type { KingCue } from '../animations/frames';
export type Dir = 'down' | 'up' | 'left' | 'right';
export type SpriteName =
  | 'hero'
  | 'villager'
  | 'guard'
  | 'merchant'
  | 'mage'
  | 'innkeeper'
  | 'awakened'
  | 'mira'
  | 'balo'
  | 'lily'
  | 'slime'
  | 'goblin';

/** 据点存档状态（经济与存档共用协议） */
export interface StrongholdSave {
  captured: boolean;
  stability: number;
  anchorLevel: number;
  /** 下一次产出墨/金币的绝对游戏小时 */
  nextYieldAbs: number;
  /** 补给点可再次使用的绝对游戏小时 */
  supplyReadyAbs: number;
}

/** Immutable presentation time, independent of AI, collisions and save data. */
export type MotionTime = Readonly<{ id: string; seconds: number }>;

export interface AnimState {
  readonly customClip?: MotionTime;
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
}

export interface NpcSpawn {
  id: string;
  name: string;
  sprite: SpriteName;
  portrait: number;
  tx: number;
  tz: number;
  wander: boolean;
  range: number;
  speed: number;
}

export interface Npc extends AnimState {
  moveAngle?: number;
  routeIndex?: number;
  id: string;
  name: string;
  sprite: SpriteName;
  portrait: number;
  homeX: number;
  homeY: number;
  targetX: number;
  targetY: number;
  waitT: number;
  wander: boolean;
  range: number;
  speed: number;
}

export type MonsterKind = WildKind | 'forest_wolf' | 'slime' | 'goblin' | 'eraser' | 'goblin_king';
export type MonsterRole = 'normal' | 'guard' | 'dungeon' | 'summon' | 'boss';
export type BossMove = 'slam' | 'volley' | 'summon' | 'charge' | null;

export type FieldBoss = 'faceless_puppet' | 'chroma_devourer' | 'unfinished_self' | 'broken_thread_knight' | 'slime_king' | 'stone_guardian' | 'moon_water_demon';

export interface MonsterSpawn {
  kind: MonsterKind;
  tx: number;
  tz: number;
  /** 精英 / 头目（血量与伤害更高，掉落更多墨） */
  elite?: boolean;
  wolfKing?: boolean;
  fieldBoss?: FieldBoss;
  /** 覆盖默认名字（如「山贼头目」） */
  name?: string;
}

export interface Monster extends AnimState {
  kind: MonsterKind;
  name: string;
  hp: number;
  maxHp: number;
  dmg: number;
  speed: number;
  exp: number;
  aggroR: number;
  attackCd: number;
  homeX: number;
  homeY: number;
  dead: boolean;
  respawnT: number;
  idleT: number;
  targetX: number;
  targetY: number;
  /** 角色：普通魔物 / 据点守卫 / 地牢 / Boss 本体 / Boss 召唤 */
  role?: MonsterRole;
  /** 关联的据点 id（守卫） */
  strongholdId?: string;
  /** 精英 / 头目标记（渲染名牌与血条颜色） */
  elite?: boolean;
  wolfKing?: boolean;
  fieldBoss?: FieldBoss;
  /** Committed presentation facts on the simulation clock. Never AI or damage input. */
  wildReaction?:
    | 'pursuit' | 'settle' | 'first_landing' | 'missed' | 'held_shot' | 'emitted' | 'drained' | 'anchor_hit'
    | 'crash_stop' | 'side_return' | 'guard_tremble' | 'elite_attack'
    | 'front_guard' | 'rear_hit' | 'stagger' | KingCue;
  /** The paper double has a puppet skin but stays a non-attacking ordinary target. */
  echo?: true;
  reactionAge?: number;
  /** Elapsed seconds since a real interruption of an elite windup. */
  eliteCancelAge?: number;
  thrustResult?: 'miss'|'parried';
  imitation?: '拳'|'棍'|'剑'|'弓';
  /** 普通世界精英蓄力重击的剩余模拟秒。由怪物登记/行为命令维护。 */
  eliteWindup?: number;
  secondPounce?: boolean;
  /** 被「像素改写」定身的剩余时间 */
  stunT?: number;
  launchT?: number;
  /** v1.6：重击踉跄/击倒（剩余时间，暂停行动） */
  knockT?: number;
  /** v1.6：最近一次受击是否暴击（用于受击特效） */
  lastCrit?: boolean;
  /** 击杀时额外掉落的墨 */
  inkDrop?: number;
  /** Boss 专用状态 */
  bossPhase?: number;
  bossActT?: number;
  bossTelegraph?: number;
  bossMove?: BossMove;
  /** Visual follow-through only, independent of action cooldown and AI. */
  bossSlamT?: number;
  bossChargeT?: number;
  bossChargeX?: number;
  bossChargeY?: number;
  bossActive?: boolean;
  bossSummoned?: { p2: boolean; p3: boolean };
  bossHitPlayer?: boolean;
}

export type InteractKind = 'npc' | 'object' | 'herb' | 'anchor';

export interface Interactable {
  id: string;
  kind: InteractKind;
  x: number;
  y: number;
  r: number;
  label: string;
  npcIndex?: number;
  herbActive?: boolean;
  herbTimer?: number;
  strongholdId?: string;
}

export interface Toast {
  text: string;
  t: number;
  color: string;
}

export interface DialogueLine {
  readonly actorId?:string;
  readonly lesson?: Readonly<{
    title: string;
    duration: number;
    focus: 'master' | 'pupil' | 'both';
    cuts: readonly (readonly [who:'master'|'pupil', stage:0|1|2, start:number, duration:number, stumble?:boolean])[];
  }>;
  speaker: string;
  portrait: number;
  text: string;
}

export interface DialogueState {
  lines: readonly DialogueLine[];
  index: number;
  charT: number;
  onDone?: () => void;
}

export type PickupKind = 'coin' | 'herb' | 'gel' | 'ear' | 'ink';

export interface Pickup {
  x: number;
  y: number;
  kind: PickupKind;
  amount: number;
  life: number;
  bob: number;
}

import { LAUNCH_GRAVITY, LAUNCH_TIME, verticalTravel } from '../balance/physics';

// Relative body mass by silhouette and armour. Keep the existing stun/landing clock.
const launchMass:Readonly<Record<MonsterKind,number>>=Object.freeze({
  cave_bat:.55, ink_moth:.55, lantern_wisp:.55, paper_crane:.55,
  slime:.6, brush_imp:.65, chroma_leech:.7, broken_mask:.75,
  reed_serpent:.8, spore_mushroom:.9, goblin:1, thread_soldier:1,
  ruin_acolyte:1, hourglass:1.1, forest_wolf:1.2, cave_scorpion:1.3,
  marsh_crab:1.5, thorn_vine:1.6, joint_puppet:1.8, eraser:2,
  shell_beetle:2.25, bristle_boar:3, goblin_king:Infinity,
});
type Launched=Readonly<{launchT?:number;kind?:string;role?:string;fieldBoss?:string;wolfKing?:boolean}>;
// Continuous height for collision. The atlas rounds only at presentation time.
export function airborneHeight(m:Launched) {
  if (!m.launchT || m.role==='boss' || m.fieldBoss || m.wolfKing) return 0;
  const mass=m.kind && Object.hasOwn(launchMass,m.kind) ? launchMass[m.kind as MonsterKind] : 1;
  const time=LAUNCH_TIME-Math.min(LAUNCH_TIME,Math.max(0,m.launchT??0));
  return Math.max(0,verticalTravel(LAUNCH_GRAVITY*LAUNCH_TIME/2,LAUNCH_GRAVITY,time))/mass;
}
export function launchHeight(m:Launched) {
  return Math.round(airborneHeight(m));
}
export type ProjectileOwner = 'player' | 'enemy';
export type ProjectileKind = 'fireball' | 'orb' | 'shard' | 'arrow';

export interface Projectile {
  readonly element?: 'fire' | 'ice';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  trail: number;
  owner?: ProjectileOwner;
  dmg?: number;
  kind?: ProjectileKind;
  /** v1.6：自动锁定目标（玩家火球轻微追踪） */
  target?: Monster;
  /** v1.6：玩家弹道暴击标记 */
  crit?: boolean;
}

// Legacy shots may omit kind. Both scene extraction and overlay use this default.
export function projectileKind(shot: Readonly<Pick<Projectile, 'owner' | 'kind'>>): ProjectileKind {
  return shot.kind ?? (shot.owner === 'enemy' ? 'orb' : 'fireball');
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  gravity: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  /** v1.6：暴击/重击数字放大高亮 */
  crit?: boolean;
  scale?: number;
}

export interface Lamp {
  lightHeight?: number;
  x: number;
  y: number;
  r: number;
  color: [number, number, number];
  intensity: number;
  kind: 'lamp' | 'portal' | 'torch' | 'magic';
}

export type TileKind =
  'grass' | 'dirt' | 'cobble' | 'water' | 'void' | 'stone' | 'forest' | 'ruin' | 'sand' | 'bridge';

export interface Building {
  tx: number;
  tz: number;
  tw: number;
  th: number;
  kind: 'guild' | 'smithy' | 'tavern' | 'tower' | 'house' | 'dungeon';
  roof: string;
  roofLight: string;
  roofDark: string;
  wall: string;
  wallDark: string;
  accent: string;
  doorX: number;
  doorY: number;
}

export interface Stall {
  tx: number;
  tz: number;
  color: string;
  colorDark: string;
}

export interface WorldProp {
  kind:
    | 'tree'
    | 'pillar'
    | 'fence'
    | 'barrel'
    | 'crate'
    | 'anvil'
    | 'fountain'
    | 'board'
    | 'sign'
    | 'well'
    | 'grave';
  x: number;
  y: number;
  r?: number;
  variant?: number;
  w?: number;
  h?: number;
}
