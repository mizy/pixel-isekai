export type Dir = 'down' | 'up' | 'left' | 'right';
export type SpriteName = 'hero' | 'villager' | 'guard' | 'merchant' | 'mage' | 'innkeeper' | 'awakened' | 'slime' | 'goblin';

export interface AnimState {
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

export type MonsterKind = 'slime' | 'goblin';

export interface MonsterSpawn {
  kind: MonsterKind;
  tx: number;
  tz: number;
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
}

export type InteractKind = 'npc' | 'object' | 'herb';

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
}

export interface Toast {
  text: string;
  t: number;
  color: string;
}

export interface DialogueLine {
  speaker: string;
  portrait: number;
  text: string;
}

export interface DialogueState {
  lines: DialogueLine[];
  index: number;
  charT: number;
  onDone?: () => void;
}

export interface Pickup {
  x: number;
  y: number;
  kind: 'coin' | 'herb' | 'gel' | 'ear';
  amount: number;
  life: number;
  bob: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  trail: number;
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
}

export interface Lamp {
  x: number;
  y: number;
  r: number;
  color: [number, number, number];
  intensity: number;
  kind: 'lamp' | 'portal' | 'torch' | 'magic';
}

export type TileKind =
  | 'grass'
  | 'dirt'
  | 'cobble'
  | 'water'
  | 'void'
  | 'stone'
  | 'forest'
  | 'ruin'
  | 'sand'
  | 'bridge';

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
  kind: 'tree' | 'pillar' | 'fence' | 'barrel' | 'crate' | 'anvil' | 'fountain' | 'board' | 'sign' | 'well' | 'grave';
  x: number;
  y: number;
  r?: number;
  variant?: number;
  w?: number;
  h?: number;
}
