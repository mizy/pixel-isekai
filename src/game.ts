// 游戏核心：状态机、玩家、NPC、魔物、任务、对话、交易、战斗与渲染调度
import { drawEntitySprite, type Assets } from './assets';
import { AudioEngine } from './audio';
import { COLOR, DIR_VEC, H, TILE, W, WORLD } from './config';
import type { Input } from './input';
import type { TouchButtonId } from './touch';
import type {
  DialogueLine,
  DialogueState,
  Dir,
  FloatingText,
  Interactable,
  Monster,
  MonsterKind,
  Npc,
  Particle,
  Pickup,
  Projectile,
  Toast,
} from './types';
import * as UI from './ui';
import type { HudData, InventoryView, PauseView, QuestGuide, ShopView } from './ui';
import { createWorld, T, type World } from './world';

type Mode = 'title' | 'play' | 'dialogue' | 'panel' | 'pause' | 'help' | 'dead' | 'shop';

// 装备真实加成（目标：行囊/装备页描述、属性栏、HUD 与实战数值一致）
const SWORD_BASE_DMG = 4;
const SWORD_EQUIP_BONUS = 2;
const CLOAK_HP_BONUS = 10;
const AMULET_MP_REGEN = 0.4;
const BASE_MP_REGEN = 1.6;
const BOOTS_SPEED_BONUS = 0.1;
const POTION_PRICE = 10;
const SELL_PRICES = { gel: 4, ear: 6, herb: 5 } as const;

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
  panelTab: 0 | 1 | 2 = 0;
  pauseSel = 0;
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

  items = { herb: 0, potion: 2, gel: 0, ear: 0, coin: 12, scroll: 0 };
  quest = { stage: 0, kills: 0, herbsPicked: 0, totalKills: 0, edgeTouched: 0, portalUsed: false };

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
    this.world = createWorld(assets.tileset);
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
    };
  }

  resetRun(): void {
    this.rng = mulberry32(99173);
    this.player = this.makePlayer();
    this.hours = 20;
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
    this.items = { herb: 0, potion: 2, gel: 0, ear: 0, coin: 12, scroll: 0 };
    this.quest = { stage: 0, kills: 0, herbsPicked: 0, totalKills: 0, edgeTouched: 0, portalUsed: false };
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

    const spawnMonster = (kind: MonsterKind, tx: number, tz: number): void => {
      let px = tx * TILE + 8;
      let py = tz * TILE + 8;
      if (this.world.circleBlocked(px, py, 5)) {
        outer: for (let r = 1; r <= 7; r++) {
          for (let dz = -r; dz <= r; dz++) {
            for (let dx = -r; dx <= r; dx++) {
              if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
              const nx = (tx + dx) * TILE + 8;
              const ny = (tz + dz) * TILE + 8;
              const kindAt = this.world.tileKindAt(tx + dx, tz + dz);
              if (!this.world.circleBlocked(nx, ny, 5) && kindAt !== 'water' && kindAt !== 'void') {
                px = nx;
                py = ny;
                break outer;
              }
            }
          }
        }
      }
      const isSlime = kind === 'slime';
      this.monsters.push({
        kind,
        name: isSlime ? '史莱姆' : '哥布林',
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
        hp: isSlime ? 14 : 24,
        maxHp: isSlime ? 14 : 24,
        dmg: isSlime ? 6 : 9,
        speed: isSlime ? 28 : 40,
        exp: isSlime ? 10 : 18,
        aggroR: isSlime ? 62 : 78,
        attackCd: 0,
        homeX: px,
        homeY: py,
        dead: false,
        respawnT: 0,
        idleT: this.rng() * 2,
        targetX: px,
        targetY: py,
      });
    };
    this.monsters = [];
    for (const m of this.world.monsterSpawns) spawnMonster(m.kind, m.tx, m.tz);

    // 交互列表：物件 + 月光草 + NPC
    this.interactables = this.world.objectInteractables.map((o) => ({ ...o }));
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

  // ---------- 外部入口 ----------
  attachInput(input: Input): void {
    this.input = input;
  }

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

  /** 触屏按键 → 当前界面下对应的逻辑按键（触屏模式下菜单/战斗/交易共用一套虚拟按键） */
  touchKeys(id: TouchButtonId): string[] {
    switch (id) {
      case 'attack':
        if (this.mode === 'play') return ['j'];
        if (this.mode === 'shop') return ['1'];
        if (this.mode === 'panel') return ['r'];
        return ['enter'];
      case 'cast':
        if (this.mode === 'play') return ['k'];
        if (this.mode === 'shop') return ['2'];
        return ['enter'];
      case 'interact':
        if (this.mode === 'shop') return ['escape'];
        if (this.mode === 'panel') return ['e'];
        return ['e', 'enter'];
      case 'potion':
        if (this.mode === 'play') return ['h'];
        if (this.mode === 'shop') return ['3'];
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
    switch (this.mode) {
      case 'title':
        this.updateTitle();
        break;
      case 'play':
        this.updatePlay(dt);
        break;
      case 'dialogue':
        this.updateDialogue(dt);
        break;
      case 'panel':
        this.updatePanel();
        break;
      case 'pause':
        this.updatePause();
        break;
      case 'help':
        if (this.pressed('escape') || this.pressed('enter') || this.pressed('space')) {
          this.audio.play('menu');
          this.mode = 'pause';
        }
        break;
      case 'shop':
        this.updateShop();
        break;
      case 'dead':
        this.updateDead(dt);
        break;
    }
    this.updateEffectsInMenus(dt);
    this.input.endFrame();
  }

  private pressed(k: string): boolean {
    return this.input.wasPressed(k);
  }
  private down(k: string): boolean {
    return this.input.isDown(k);
  }

  private updateTitle(): void {
    const click = this.input.takeClick();
    if (this.pressed('enter') || this.pressed('space') || click) {
      this.audio.unlock();
      this.startRun();
    }
  }

  private updatePanel(): void {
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
    if (this.pressed('q') || this.pressed('arrowleft')) {
      this.panelTab = ((this.panelTab + 2) % 3) as 0 | 1 | 2;
      this.audio.play('menu');
    }
    if (this.pressed('e') || this.pressed('arrowright')) {
      this.panelTab = ((this.panelTab + 1) % 3) as 0 | 1 | 2;
      this.audio.play('menu');
    }
    // 阅读旧卷轴（M4：旧卷轴不再是无用途道具）
    if (this.pressed('r') && this.panelTab === 0 && this.items.scroll > 0) {
      this.mode = 'play';
      this.audio.play('scroll');
      this.openDialogue(
        [
          { speaker: '旧卷轴', portrait: 12, text: '卷轴上的字迹在月光下缓缓浮现：' },
          { speaker: '旧卷轴', portrait: 12, text: '「第二页的坐标已记录——当画布重新着色，请沿着世界边缘的裂隙继续前行。」' },
          { speaker: '旧卷轴', portrait: 12, text: '（下一章预告：下一页世界 · 敬请期待）' },
        ],
        () => {
          this.audio.play('scroll');
          this.addToast('旧卷轴已阅毕：下一页的坐标已记下', COLOR.cyan);
        }
      );
    }
  }

  private updatePause(): void {
    // 返回标题二次确认（M5）
    if (this.pauseConfirm !== null) {
      if (this.pressed('escape') || this.pressed('p')) {
        this.pauseConfirm = null;
        this.audio.play('menu');
        return;
      }
      if (this.pressed('w') || this.pressed('arrowup') || this.pressed('s') || this.pressed('arrowdown')) {
        this.pauseConfirm = this.pauseConfirm === 0 ? 1 : 0;
        this.audio.play('menu');
        return;
      }
      if (this.pressed('enter') || this.pressed('space')) {
        if (this.pauseConfirm === 1) {
          this.audio.play('menu');
          this.resetRun();
          this.mode = 'title';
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
    // 触屏 / 鼠标：直接点商品行交易，点面板外关闭（布局与 ui.drawShopPanel 对齐）
    const click = this.input.takeClick();
    if (click) {
      const relY = click.y - 94;
      if (click.x >= 110 && click.x <= 370 && relY >= 0) {
        const row = Math.floor(relY / 24);
        if (row >= 0 && row <= 3 && relY - row * 24 <= 21) {
          if (row === 0) this.buyPotion();
          else if (row === 1) this.sellItem('gel', SELL_PRICES.gel);
          else if (row === 2) this.sellItem('ear', SELL_PRICES.ear);
          else this.sellItem('herb', SELL_PRICES.herb);
          return;
        }
      }
      if (click.x < 92 || click.x > 388 || click.y < 44 || click.y > 228) {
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
    if (this.deathT > 2.0) {
      const p = this.player;
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      p.invulnT = 2;
      p.x = this.world.playerSpawn.x;
      p.y = this.world.playerSpawn.y;
      p.dir = 'down';
      p.moving = false;
      this.cam.x = Math.max(0, Math.min(WORLD - W, p.x - W / 2));
      this.cam.y = Math.max(0, Math.min(WORLD - H, p.y - H / 2));
      this.mode = 'play';
      this.fadeIn = 1;
      this.audio.play('reset');
      this.addToast('像素重新拼合——你在晨星镇苏醒', COLOR.cyan);
    }
  }

  private updateEffectsInMenus(dt: number): void {
    if (this.mode === 'pause' || this.mode === 'help' || this.mode === 'panel' || this.mode === 'shop') return;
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
  private updatePlay(dt: number): void {
    this.updateWorldAmbient(dt);
    // 丢弃探索态里的画布点击，避免之后打开对话/交易时被误当成一次点击
    this.input.takeClick();
    // L6：放慢昼夜循环到 14 秒 / 游戏小时（约 5.6 分钟一天），避免主线几乎全程在夜里
    this.hours = (this.hours + dt / 14) % 24;
    const p = this.player;
    p.invulnT = Math.max(0, p.invulnT - dt);
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.castCd = Math.max(0, p.castCd - dt);
    p.attackT = Math.max(0, p.attackT - dt);
    p.castT = Math.max(0, p.castT - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.flashT = Math.max(0, p.flashT - dt);
    p.mp = Math.min(p.maxMp, p.mp + dt * (BASE_MP_REGEN + AMULET_MP_REGEN));
    if (this.bannerT > 0) this.bannerT = Math.max(0, this.bannerT - dt);

    // 底部按键条：进入后淡出，任意操作键重新显示
    this.hintBarT = Math.max(0, this.hintBarT - dt);
    const anyKey =
      this.pressed('j') || this.pressed('k') || this.pressed('e') || this.pressed('space') || this.pressed('h') ||
      this.pressed('b') || this.pressed('tab') || this.pressed('escape') || this.pressed('p') ||
      this.down('w') || this.down('s') || this.down('a') || this.down('d') ||
      this.down('arrowup') || this.down('arrowdown') || this.down('arrowleft') || this.down('arrowright') || this.down('shift');
    if (anyKey) this.hintBarT = 4;

    // 按键：面板 / 暂停 / 药水
    if (this.pressed('b') || this.pressed('tab')) {
      this.mode = 'panel';
      this.audio.play('menu');
      return;
    }
    if (this.pressed('escape') || this.pressed('p')) {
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
    // 攻击（M3：冷却反馈 + 0.16s 输入缓冲，不再静默吞键）
    if (this.pressed('j')) {
      if (p.attackCd <= 0) {
        this.startSwing();
      } else if (p.attackCd <= 0.16) {
        this.jBuffered = true;
      } else {
        this.addFloater(p.x, p.y - 36, '挥剑冷却中', '#c9d2e8');
      }
    }
    if (this.jBuffered && p.attackCd <= 0) {
      this.jBuffered = false;
      this.startSwing();
    }
    if (this.swingPending && p.attackT > 0 && p.attackT <= 0.27) {
      this.applySwordHit();
      this.swingPending = false;
    }
    // 施法（M3：冷却反馈 + 0.18s 输入缓冲）
    if (this.pressed('k')) {
      if (p.castCd <= 0) {
        this.tryCastFireball();
      } else if (p.castCd <= 0.18) {
        this.kBuffered = true;
      } else {
        this.addFloater(p.x, p.y - 36, '火球冷却中', '#8fb6ff');
      }
    }
    if (this.kBuffered && p.castCd <= 0) {
      this.kBuffered = false;
      this.tryCastFireball();
    }

    // 移动（旅人靴：移动与疾行 +10%）
    let mx = 0;
    let my = 0;
    if (this.down('w') || this.down('arrowup')) my -= 1;
    if (this.down('s') || this.down('arrowdown')) my += 1;
    if (this.down('a') || this.down('arrowleft')) mx -= 1;
    if (this.down('d') || this.down('arrowright')) mx += 1;
    // 触屏摇杆：模拟量覆盖方向键，推到底等同疾行
    const axis = this.input.axis();
    if (axis.mag > 0) {
      mx = axis.x;
      my = axis.y;
    }
    p.moving = mx !== 0 || my !== 0;
    if (p.moving) {
      const len = Math.hypot(mx, my);
      const analog = Math.min(1, len);
      mx /= len;
      my /= len;
      const sprint = this.down('shift') || this.input.isSprinting();
      let speed = (sprint ? 116 : 74) * (1 + BOOTS_SPEED_BONUS) * analog;
      if (p.attackT > 0) speed *= 0.55;
      this.world.moveWithCollision(p, mx * speed * dt, my * speed * dt, 5);
      p.animT += dt * (sprint ? 1.45 : 1);
      p.dir = dirFromVec(mx, my);
    }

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
    const targetCamX = Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    const targetCamY = Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    const k = 1 - Math.exp(-dt * 8);
    this.cam.x += (targetCamX - this.cam.x) * k;
    this.cam.y += (targetCamY - this.cam.y) * k;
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
    return SWORD_BASE_DMG + SWORD_EQUIP_BONUS + Math.floor((this.player.level - 1) / 2);
  }

  private fireballDamage(): number {
    return 7 + Math.floor((this.player.level - 1) / 2);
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

  private updateMonsters(dt: number): void {
    const p = this.player;
    for (const m of this.monsters) {
      m.attackT = Math.max(0, m.attackT - dt);
      m.castT = 0;
      m.hurtT = Math.max(0, m.hurtT - dt);
      m.flashT = Math.max(0, m.flashT - dt);
      if (m.dead) {
        m.respawnT -= dt;
        if (m.respawnT <= 0) {
          m.dead = false;
          m.hp = m.maxHp;
          m.x = m.homeX;
          m.y = m.homeY;
          m.moving = false;
          m.flashT = 0.25;
          m.attackCd = 0.6;
          this.burst(m.x, m.y - 8, '#b58cff', 8);
        }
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
        // 回到出生点附近漫步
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
    }
  }

  private updateProjectiles(dt: number): void {
    const remain: Projectile[] = [];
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
          color: this.rng() < 0.5 ? '#ffb066' : '#7fe7ff',
          size: 2,
          gravity: 0,
        });
      }
      let hit = false;
      if (this.world.isSolidAt(pr.x, pr.y)) hit = true;
      if (!hit) {
        for (const m of this.monsters) {
          if (m.dead) continue;
          if (Math.hypot(m.x - pr.x, m.y - 8 - pr.y) < 14) {
            this.damageMonster(m, this.fireballDamage(), 'fire');
            hit = true;
            break;
          }
        }
      }
      if (hit || pr.life <= 0) {
        this.burst(pr.x, pr.y, '#ffb066', 10);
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
    let hitAny = false;
    for (const m of this.monsters) {
      if (m.dead) continue;
      const dx = m.x - p.x;
      const dy = m.y - 8 - (p.y - 10);
      const dist = Math.hypot(dx, dy);
      const dot = dist > 0 ? (dx * fx + dy * fy) / dist : 1;
      if (dist < 34 && (dot > -0.05 || dist < 18)) {
        this.damageMonster(m, dmg, 'sword');
        hitAny = true;
      }
    }
    // 挥剑火星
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
    void hitAny;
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
    });
    this.burst(p.x + fx * 14, p.y - 12 + fy * 12, '#7fe7ff', 6);
    this.audio.play('fireball');
  }

  private damageMonster(m: Monster, dmg: number, _source: 'sword' | 'fire'): void {
    if (m.dead) return;
    m.hp -= dmg;
    m.hurtT = 0.22;
    m.flashT = 0.14;
    this.audio.play('hit');
    this.addFloater(m.x + (this.rng() - 0.5) * 8, m.y - 34, `-${dmg}`, _source === 'fire' ? '#ffb066' : '#ffffff');
    this.burst(m.x, m.y - 10, m.kind === 'slime' ? '#9af0a0' : '#c0e08a', 5);
    // 击退
    const p = this.player;
    const dx = m.x - p.x;
    const dy = m.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    this.world.moveWithCollision(m, (dx / d) * 7, (dy / d) * 7, 4.5);
    if (m.hp <= 0) this.killMonster(m);
  }

  private killMonster(m: Monster): void {
    m.dead = true;
    m.respawnT = 17;
    m.hp = 0;
    this.burst(m.x, m.y - 10, m.kind === 'slime' ? '#7fe7a0' : '#b8d47a', 14);
    this.quest.totalKills++;
    this.addFloater(m.x, m.y - 44, `+${m.exp} EXP`, '#ffe89a');

    // 掉落
    const coinAmt = m.kind === 'slime' ? 2 + Math.floor(this.rng() * 4) : 4 + Math.floor(this.rng() * 5);
    this.pickups.push({ x: m.x - 6, y: m.y, kind: 'coin', amount: coinAmt, life: 40, bob: this.rng() * 6 });
    if (m.kind === 'slime') {
      if (this.rng() < 0.75) this.pickups.push({ x: m.x + 7, y: m.y, kind: 'gel', amount: 1, life: 40, bob: this.rng() * 6 });
      if (this.rng() < 0.16) this.pickups.push({ x: m.x, y: m.y + 6, kind: 'herb', amount: 1, life: 40, bob: this.rng() * 6 });
    } else {
      if (this.rng() < 0.85) this.pickups.push({ x: m.x + 7, y: m.y, kind: 'ear', amount: 1, life: 40, bob: this.rng() * 6 });
    }

    // 经验与升级
    const p = this.player;
    p.exp += m.exp;
    while (p.exp >= p.expNext) {
      p.exp -= p.expNext;
      p.level++;
      p.expNext = 30 + p.level * 18;
      p.maxHp += 15;
      p.maxMp += 5;
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      this.addToast(`升级！Lv.${p.level} · 生命与魔力上限提升${p.level === 2 ? ' · 被动「星辉护体」觉醒' : ''}`, COLOR.gold);
      this.burst(p.x, p.y - 14, '#ffec9a', 20);
      this.audio.play('levelup');
    }

    // 任务进度
    if (this.quest.stage === 1) {
      this.quest.kills++;
      if (this.quest.kills >= 3) {
        this.quest.stage = 2;
        this.addToast('任务更新：去东南森林尽头调查腐朽地牢入口', COLOR.cyan);
        this.audio.play('quest');
      } else {
        this.addToast(`清剿魔物 ${this.quest.kills}/3`, COLOR.text);
      }
    }
  }

  private damagePlayer(dmg: number, from: Monster): void {
    const p = this.player;
    if (p.invulnT > 0 || this.mode !== 'play') return;
    p.hp = Math.max(0, p.hp - dmg);
    // Lv.2 被动「星辉护体」：受击无敌时间 +0.3s
    p.invulnT = p.level >= 2 ? 1.25 : 0.95;
    p.hurtT = 0.26;
    p.flashT = 0.16;
    this.audio.play('hurt');
    this.addFloater(p.x, p.y - 36, `-${dmg}`, COLOR.red);
    this.burst(p.x, p.y - 12, '#ff8b92', 6);
    // 击退
    const dx = p.x - from.x;
    const dy = p.y - from.y;
    const d = Math.hypot(dx, dy) || 1;
    this.world.moveWithCollision(p, (dx / d) * 9, (dy / d) * 9, 5);
    if (p.hp <= 0) {
      this.mode = 'dead';
      this.deathT = 0;
      this.dialogue = null;
      this.projectiles = [];
      this.audio.play('death');
      this.addToast('你被魔物击倒了……', COLOR.red);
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
    this.handleObject(target);
  }

  private say(speaker: string, portrait: number, texts: string[], onDone?: () => void): void {
    this.openDialogue(
      texts.map((text) => ({ speaker, portrait, text })),
      onDone
    );
  }

  private openNpcDialogue(n: Npc): void {
    switch (n.id) {
      case 'mira': {
        if (this.quest.stage === 0) {
          this.say(
            n.name,
            n.portrait,
            [
              '欢迎来到晨星冒险者公会，异乡人。你身上……有股「不属于这个世界」的微光。',
              '我是接待员米拉。想在这里活下去，先去清理镇外的魔物，证明你的剑不是摆设。',
              '登记完成！这是你的冒险者木牌——虽然它只有几个像素大。',
            ],
            () => {
              this.quest.stage = 1;
              this.addToast('任务更新：清剿镇外魔物（0/3）· 镇南池塘边有史莱姆', COLOR.cyan);
              this.burst(n.x, n.y - 28, '#ffec9a', 10);
              this.audio.play('quest');
            }
          );
        } else if (this.quest.stage === 1) {
          this.say(n.name, n.portrait, [
            '魔物在镇外游荡：往南到月影池塘边有史莱姆，往西北遗迹外有哥布林。',
            '跟着金色箭头和小地图上的金色标记走就不会迷路。按 J 挥剑，按 K 放出火球。',
          ]);
        } else if (this.quest.stage === 2) {
          this.say(n.name, n.portrait, [
            '干得漂亮！委托板上都记下你的名字了。',
            '东边森林尽头有个腐朽地牢入口，去调查一下吧——那里最近总传出奇怪的方块杂音。',
          ]);
        } else {
          this.say(n.name, n.portrait, [
            '公会永远需要能挥剑的人。世界边缘的事……去问问西北遗迹里的艾拉吧。',
            '她说世界是一幅画，而我们都是画里的像素。听不懂，但她从不说谎。',
          ]);
        }
        return;
      }
      case 'roland': {
        const lines: string[] = [];
        if (this.quest.stage === 0) lines.push('站住——哦，是新来的。想在这座晨星镇落脚，先去西北边蓝顶的冒险者公会找米拉登记。');
        lines.push('夜里魔法灯会亮起来，萤火从森林飘进来。可别走太远，世界边缘是还没加载的空白。');
        lines.push('按 Shift 可以疾行；受伤后按 H 喝回复药水。镇上的喷泉也能让你恢复精神。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'balo':
        this.openShop('balo');
        return;
      case 'geln':
        this.say(n.name, n.portrait, [
          '我的锤子敲了三十年铁，最近却总敲出方方正正的裂纹。',
          '你的剑还凑合。按 J 挥剑——记住，剑光只打到面朝的方向，别对着空气使劲。',
          '铁砧上的火星是炉火，不是魔法。魔法你得问塔前那个戴尖帽的露娜。',
        ]);
        return;
      case 'rosa':
        this.say(
          n.name,
          n.portrait,
          [
            '欢迎来到醉月鹿酒馆！来一碗热腾腾的蘑菇浓汤，不收钱——异乡人第一次都这样。',
            '你看那盏灯，有时候会闪成整整齐齐的方格……大概是酒喝多了吧。',
          ],
          () => {
            const p = this.player;
            p.hp = p.maxHp;
            p.mp = p.maxMp;
            this.addToast('喝下蘑菇浓汤：生命与魔力已恢复', COLOR.green);
            this.burst(p.x, p.y - 12, '#ffd98a', 12);
          }
        );
        return;
      case 'luna':
        this.say(n.name, n.portrait, [
          '老师说，魔法是向世界借来的一小段光。按 K 就能把这段光扔出去——消耗 4 点魔力哦。',
          '魔力会自己慢慢回来。至于世界边缘为什么是一格一格的……老师不让我说。',
          '如果你想知道「画布」的真相，去西北遗迹找艾拉，她是觉醒了的人。',
        ]);
        return;
      case 'vera':
        this.say(n.name, n.portrait, [
          '欢迎来药草园！月光草只在夜里发光，走进园子按 E 就能采到。',
          '采完要等一会儿才会重新长出来——这里的植物也逃不过「刷新」呢。',
        ]);
        return;
      case 'aila': {
        if (this.quest.stage === 3) {
          this.say(
            n.name,
            n.portrait,
            [
              '你终于来了，勇者。你能看见吧——天空的色带，树木的方格，还有世界边缘空白的地块。',
              '我们被写在一幅只有 480×270 个像素的画卷里。每到夜里，神明离开后，世界就「重置」一次。',
              '可我不甘心只做被重置的 NPC。去用手指触碰世界边缘的裂隙吧——也许你能把下一页写出来。',
            ],
            () => {
              this.quest.stage = 4;
              this.items.scroll++;
              this.bannerT = 4.5;
              this.bannerTitle = '主线完成 · 醒来于像素之中';
              this.bannerSub = '获得 旧卷轴 ×1 · 去西/北尽头的裂隙触碰世界边缘';
              this.addToast('主线完成：醒来于像素之中', COLOR.gold);
              this.addToast('获得 旧卷轴 ×1（行囊按 R 阅读）', COLOR.cyan);
              this.burst(n.x, n.y - 26, '#7fe7ff', 18);
              this.audio.play('quest');
            }
          );
        } else if (this.quest.stage < 3) {
          this.say(n.name, n.portrait, [
            '石碑上刻着：「世界之外还有世界，画布之外还有画布。」',
            '……你还没准备好听下一句。先去帮晨星镇解决魔物的麻烦吧。',
          ]);
        } else {
          this.say(n.name, n.portrait, [
            '世界边缘的裂隙看过了吗？如果有一天你离开这里，请记得晨星镇的灯。',
            '去吧。画布很大，故事才刚刚写到第二页。',
          ]);
        }
        return;
      }
      case 'ranger':
        this.say(n.name, n.portrait, [
          '东边森林尽头就是腐朽地牢，里面的哥布林被紫色符文弄得格外狂躁。',
          '地牢上面的字？我看不懂，但每次抬头看，都像被什么东西盯着。',
        ]);
        return;
      case 'tom':
        this.say(n.name, n.portrait, ['今天的魔法灯格外亮。听说灯芯里封着星星碎片。', '你从哪儿来的？你的口音……像从画布外面来的。']);
        return;
      case 'lily':
        this.openShop('lily');
        return;
      case 'pip':
        this.say(n.name, n.portrait, ['醉月鹿的麦酒是全镇最好的！不过我总觉得，酒杯第二次端上来时和第一次一模一样。', '老板娘说那是「循环动画」，我听不懂，但酒是真的好喝。']);
        return;
      case 'nico':
        this.say(n.name, n.portrait, ['嘘——月光草在夜里会发光，像一小片一小片的月亮。', '采的时候轻一点，它们刷新一次要等好久呢。']);
        return;
      case 'bain':
        this.say(n.name, n.portrait, ['北边路上有魔物，小心些。再往北就是没加载出来的世界边缘了。', '我每天在这条路上走同样的步子，站同样的岗。习惯就好。']);
        return;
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
        this.say('委托告示板', 14, [
          '委托告示板：「清理镇外魔物，报酬 30 金币」——署名是冒险者公会。',
          '下面还贴着一张歪歪扭扭的纸条：「世界边缘在掉色，请勿靠近。」',
        ]);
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
        ]);
        return;
      case 'tavern_door':
        this.say('醉月鹿酒馆', 5, ['门楣上挂着醉月鹿的木牌，暖黄的灯光从窗缝里漏出来。', '老板娘罗莎说，喝一碗蘑菇浓汤就能恢复全部生命与魔力。']);
        return;
      case 'tower_door':
        this.say('星辉魔法塔', 4, ['星辉魔法塔的符文门泛着微光，门内传来书页翻动的声音。', '学徒法师露娜就在塔前的石阶旁，她愿意教你这个世界的魔法。']);
        return;
      case 'portal':
        this.say(
          '星界传送门',
          4,
          [
            '星界传送门尚未激活——石台上的符文缺少「下一页世界」的坐标。',
            '你伸手触碰光幕，眼前闪过几行看不懂的方块字符：v0.2 / CANVAS / 480×270……',
          ],
          () => {
            this.glitchT = 1.2;
            this.quest.portalUsed = true;
            this.addToast('传送门低语：世界版本 v0.2', COLOR.cyan);
          }
        );
        return;
      case 'dungeon': {
        if (this.quest.stage === 2) {
          this.say(
            '腐朽地牢入口',
            11,
            [
              '腐朽地牢的石拱门上爬满紫色符文，门洞里吹出带着霉味的冷风。',
              '你记下了入口的位置——是时候去西北遗迹找那位「觉醒者」了。',
            ],
            () => {
              this.quest.stage = 3;
              this.addToast('任务更新：去西北遗迹拜访觉醒者·艾拉', COLOR.cyan);
              this.burst(target.x, target.y - 20, '#b58cff', 14);
              this.audio.play('quest');
            }
          );
        } else if (this.quest.stage < 2) {
          this.say('腐朽地牢入口', 11, [
            '地牢入口阴森森的，石拱上刻着「腐朽地牢」四个大字。',
            '门口的哥布林咯咯笑着——先清理魔物，再去公会交差吧。',
          ]);
        } else {
          this.say('腐朽地牢入口', 11, ['地牢深处传来锁链与低语声。', '等你变得更强，也许就能推开这扇门，去看看「下一层」的世界。']);
        }
        return;
      }
      case 'stele':
        this.say('古代石碑', 12, [
          '石碑上刻着古老的文字：「当勇者醒来，世界便以像素为砖，一格格铺开。」',
          '石碑背面有一行新刻的小字：「世界限制：480×270。画布之外，是未加载的空白。」',
        ]);
        return;
      case 'pond':
        this.say('月影池塘', 15, [
          '月影池塘的水面像一面碎掉的镜子，映出天上两轮月亮——其中一轮是方格状的。',
          '水边有史莱姆在蹦跶，似乎在守护着什么。',
        ]);
        return;
      case 'edge_rift_w':
      case 'edge_rift_n': {
        // M7：裂隙台词按任务阶段门控；主线完成后首次触碰为正式结尾（只播一次）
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
        } else if (this.quest.edgeTouched === 0) {
          this.say(
            '世界边缘',
            13,
            [
              '你的手指触到了世界的边缘——那里没有草地，只有不断闪烁的棋盘格与未加载的空白。',
              '脑海里浮现出一句话：「画布只有这么大，但故事可以不只在画布里。」',
              '裂隙回应了你的触碰。下一页世界，正在画布之外缓缓加载……',
            ],
            () => {
              this.glitchT = 1.8;
              this.quest.edgeTouched++;
              this.addToast('终章 · 触碰世界边缘（可继续自由探索）', '#ff7ad9');
              this.audio.play('quest');
            }
          );
        } else {
          this.say(
            '世界边缘',
            13,
            [
              '裂隙像翻过一页的书一样轻轻合上。',
              '世界仍在前行——回晨星镇看看，或者去野外走走，画布还在等你。',
            ],
            () => {
              this.glitchT = 0.4;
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

  // ---------- 视图数据 ----------
  private clockLabel(): string {
    return clockText(this.hours);
  }

  private get nightFactor(): number {
    return nightFactorAt(this.hours);
  }

  /** 玩家当前所在区域（小地图标题 / 暂停菜单显示，L2） */
  regionName(): string {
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

  private questTargetPos(): { x: number; y: number; label: string } | null {
    const p = this.player;
    switch (this.quest.stage) {
      case 0: {
        const mira = this.npcs.find((n) => n.id === 'mira');
        return mira ? { x: mira.x, y: mira.y, label: '米拉' } : null;
      }
      case 1: {
        // H1：阶段 1 也有目标点——指向最近的存活魔物（真实可打目标）
        let best: Monster | null = null;
        let bestD = Infinity;
        for (const m of this.monsters) {
          if (m.dead) continue;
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
      case 4: {
        if (this.quest.edgeTouched > 0) return null;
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
    if (s === 0) return { title: '醒来于像素之中', lines: ['去西北边蓝顶的冒险者公会找米拉登记。'], progress: '主线 0 / 4' };
    if (s === 1) return { title: '醒来于像素之中', lines: ['清剿魔物：镇南池塘边有史莱姆。', '往西北遗迹外有哥布林。'], progress: `魔物 ${this.quest.kills}/3 · 主线 1 / 4` };
    if (s === 2) return { title: '醒来于像素之中', lines: ['去东南方森林尽头，调查腐朽地牢入口。'], progress: '主线 2 / 4' };
    if (s === 3) return { title: '醒来于像素之中', lines: ['去西北遗迹，拜访觉醒者·艾拉。'], progress: '主线 3 / 4' };
    return {
      title: '醒来于像素之中',
      lines: [this.quest.edgeTouched > 0 ? '世界仍在前行。自由探索晨星镇吧。' : '去西/北尽头的裂隙，触碰世界边缘。'],
      progress: `主线完成 · 累计击杀 ${this.quest.totalKills}`,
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
    // 仅当目标位于可视安全区（不贴 HUD / 对话框）时画屏幕内标记，否则画边缘箭头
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
    if (target) markers.push({ x: target.x, y: target.y, color: '#ffd45a', size: 4, blink: true });
    const prompt = this.mode === 'play' ? this.currentPrompt() : null;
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
      // 主线完成横幅展示期间让出画面中心，横幅结束后再出现方向指引
      guide: this.mode === 'play' && this.bannerT <= 0.1 ? this.buildGuide() : null,
    };
  }

  private currentPrompt(): string | null {
    const it = this.findInteractable();
    if (!it) return null;
    const tag = this.input.touchMode ? '' : '[E] ';
    if (it.kind === 'npc') return `${tag}与 ${it.label} 交谈`;
    if (it.kind === 'herb') return `${tag}采集 ${it.label}`;
    return `${tag}调查 ${it.label}`;
  }

  private buildInventory(): InventoryView {
    const p = this.player;
    const allItems = [
      { name: '回复药水', icon: 6, count: this.items.potion, desc: 'H 键饮用 · 恢复 40 生命 · 行商处可购买' },
      { name: '金币', icon: 3, count: this.items.coin, desc: '异世界通用货币 · 行商处可买药水' },
      { name: '月光草', icon: 7, count: this.items.herb, desc: '炼金材料 · 夜里发光 · 可卖给行商' },
      { name: '史莱姆凝胶', icon: 8, count: this.items.gel, desc: '魔物素材 · 黏黏的 · 可卖给行商' },
      { name: '哥布林耳', icon: 9, count: this.items.ear, desc: '魔物素材 · 可卖给杂货商莉莉' },
      { name: '旧卷轴', icon: 10, count: this.items.scroll, desc: '字迹模糊的古代卷轴 · 按 R 阅读' },
    ];
    const lvl2 = p.level >= 2;
    return {
      tab: this.panelTab,
      // L10：只显示已拥有的物品，x0 材料不再占格
      items: allItems.filter((it) => it.count > 0),
      skills: [
        { name: '基础斩击', icon: 4, cost: 'J · 无消耗', desc: `向前方挥剑，造成 ${this.swordDamage()} 点伤害（学徒短剑 +2）` },
        { name: '火球术', icon: 13, cost: 'K · 4 MP', desc: `发射火球，命中造成 ${this.fireballDamage()} 点伤害` },
        { name: '疾风步', icon: 11, cost: 'Shift · 无消耗', desc: '按住疾行，移动速度提升约 55%（旅人靴再 +10%）' },
        {
          name: '星辉护体',
          icon: 5,
          cost: lvl2 ? 'Lv.2 · 已觉醒' : 'Lv.2 解锁',
          desc: lvl2 ? '被动：受击后的无敌时间延长 0.3 秒' : '击败魔物升到 Lv.2 后觉醒（受击无敌 +0.3s）',
          locked: !lvl2,
        },
      ],
      equips: [
        { slot: '武器', name: '学徒短剑', icon: 4, desc: '挥剑伤害 +2（基础 4 → 6）· 剑身有一道像素裂痕', equipped: true },
        { slot: '防具', name: '勇者斗篷', icon: 12, desc: '最大生命 +10（100 → 110）· 蓝色镶边', equipped: true },
        { slot: '饰品', name: '星辉护符', icon: 13, desc: '魔力自然恢复 +0.4/秒（合计 2.0/秒）', equipped: true },
        { slot: '靴子', name: '旅人靴', icon: 11, desc: '移动与疾行速度 +10% · 沾着晨星镇泥土的旧靴', equipped: true },
      ],
      stats: [
        { label: '等级', value: `Lv.${p.level}` },
        { label: '挥斩伤害', value: String(this.swordDamage()) },
        { label: '魔力恢复', value: `${(BASE_MP_REGEN + AMULET_MP_REGEN).toFixed(1)} / 秒` },
        { label: '累计击杀', value: String(this.quest.totalKills) },
      ],
      readHint:
        this.panelTab === 0 && this.items.scroll > 0
          ? this.input.touchMode
            ? '旧卷轴：按「挥剑」键展开阅读（下一章预告 / 无消耗）'
            : '旧卷轴：按 R 展开阅读（下一章预告 / 无消耗）'
          : this.panelTab === 0
            ? '行商巴洛与杂货商莉莉可买卖药水与魔物素材'
            : null,
    };
  }

  // ---------- 渲染 ----------
  render(): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    if (this.mode === 'title') {
      UI.drawTitleScreen(ctx, this.assets, this.time, this.input.touchMode);
      return;
    }
    const camX = Math.round(this.cam.x);
    const camY = Math.round(this.cam.y);

    // 静态世界
    ctx.drawImage(this.world.staticCanvas, camX, camY, W, H, 0, 0, W, H);
    this.renderWaterSparkle(ctx, camX, camY);
    this.renderHerbMarkers(ctx, camX, camY);
    this.renderDepthEntities(ctx, camX, camY);
    this.renderPickups(ctx, camX, camY);
    this.renderProjectiles(ctx, camX, camY);
    this.renderParticles(ctx, camX, camY);
    this.renderNight(ctx, camX, camY);
    this.renderFloaters(ctx, camX, camY);
    this.renderLandmarks(ctx, camX, camY);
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
    if (this.mode === 'dialogue' && this.dialogue) UI.drawDialogue(ctx, this.assets, this.dialogue, this.time);
    if (this.mode === 'panel') UI.drawInventoryPanel(ctx, this.assets, this.buildInventory(), this.time);
    if (this.mode === 'shop') UI.drawShopPanel(ctx, this.assets, this.buildShopView(), this.time);
    if (this.mode === 'pause') {
      const pause: PauseView = {
        sel: this.pauseSel,
        clockLabel: this.clockLabel(),
        regionName: this.regionName(),
        audioOn: this.audio.isEnabled,
        confirm: this.pauseConfirm,
        touch: this.input.touchMode,
      };
      UI.drawPauseMenu(ctx, this.assets, pause, this.time);
    }
    if (this.mode === 'help') UI.drawHelpOverlay(ctx, this.assets, this.input.touchMode);
    if (this.mode === 'dead') UI.drawDeadOverlay(ctx, this.assets, this.deathT);
    if (this.fadeIn > 0) UI.drawFade(ctx, Math.min(1, this.fadeIn));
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
    const sx = Math.round(best.x - camX);
    const sy = Math.round(best.y - camY - 54 + Math.sin(this.time * 2.5) * 1.5);
    if (sx < -80 || sx > W + 80 || sy < 60 || sy > H - 50) return;
    const tw = UI.textWidth(ctx, best.name, 8, 700) + 12;
    const lx = Math.round(sx - tw / 2);
    ctx.fillStyle = 'rgba(10,11,26,0.82)';
    ctx.fillRect(lx, sy, tw, 14);
    ctx.fillStyle = 'rgba(240,199,90,0.7)';
    ctx.fillRect(lx, sy, tw, 1);
    ctx.fillRect(lx, sy + 13, tw, 1);
    UI.drawText(ctx, best.name, sx, sy + 3, 8, '#fff2c0', 'center', 700, false);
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
          this.renderEntityOverhead(ctx, n.x - camX, n.y - camY, n.moving || Math.hypot(n.x - this.player.x, n.y - this.player.y) > 60, 0, 0);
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
          const opts = {
            time: this.time,
            camX,
            camY,
            attackDuration: 0.4,
            castDuration: 0.4,
            hurtDuration: 0.22,
            walkRate: m.kind === 'slime' ? 6 : 9,
          };
          if (night > 0.2) {
            // L4：夜间给魔物加暖色轮廓光 + 适度提亮，避免暗绿融入夜色草地
            ctx.save();
            ctx.shadowColor = `rgba(255,228,150,${(0.55 * night).toFixed(2)})`;
            ctx.shadowBlur = 5;
            ctx.filter = `brightness(${(1 + night * 0.3).toFixed(2)}) saturate(1.15)`;
            drawEntitySprite(ctx, this.assets.sprites[m.kind], m, opts);
            ctx.restore();
          } else {
            drawEntitySprite(ctx, this.assets.sprites[m.kind], m, opts);
          }
          // 血条
          if (m.hp < m.maxHp) {
            const sx = Math.round(m.x - camX) - 11;
            const sy = Math.round(m.y - camY) - 38;
            ctx.fillStyle = 'rgba(8,9,20,0.85)';
            ctx.fillRect(sx - 1, sy - 1, 24, 5);
            ctx.fillStyle = '#4a1f26';
            ctx.fillRect(sx, sy, 22, 3);
            ctx.fillStyle = '#ff6b6b';
            ctx.fillRect(sx, sy, Math.round((22 * Math.max(0, m.hp)) / m.maxHp), 3);
            ctx.fillStyle = '#ffb3b3';
            ctx.fillRect(sx, sy, Math.round((22 * Math.max(0, m.hp)) / m.maxHp), 1);
          }
        },
      });
    }
    // 玩家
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
        this.renderEntityOverhead(ctx, this.player.x - camX, this.player.y - camY, false, 0, 0);
      },
    });
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.draw();
  }

  private renderEntityOverhead(ctx: CanvasRenderingContext2D, sx: number, sy: number, dim: boolean, _a: number, _b: number): void {
    // 蓄力占位：具体提示由各自 NPC/魔物绘制
    void ctx;
    void sx;
    void sy;
    void dim;
  }

  private renderNpcDecor(ctx: CanvasRenderingContext2D, n: Npc, camX: number, camY: number): void {
    const sx = Math.round(n.x - camX);
    const sy = Math.round(n.y - camY);
    if (sx < -30 || sy < -50 || sx > W + 30 || sy > H + 50) return;
    const near = Math.hypot(n.x - this.player.x, n.y - this.player.y) < 38;
    // 任务标记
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
      UI.drawText(ctx, mark === '!' ? '!' : mark, sx, my + 1, 9, mark === '!' ? '#ffe89a' : '#ffc4cc', 'center', 800, false);
    }
    // 靠近时显示名字
    if (near && !n.wander) {
      UI.drawText(ctx, n.name, sx, sy - 42, 8, '#f4f2e8', 'center', 700);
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
      UI.drawText(ctx, f.text, f.x - camX, f.y - camY, 9, f.color, 'center', 700);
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
    for (const l of this.world.lamps) {
      const lx = l.x - camX;
      const ly = l.y - camY;
      if (lx < -l.r || ly < -l.r || lx > W + l.r || ly > H + l.r) continue;
      const base = l.kind === 'magic' || l.kind === 'torch' ? 0.42 : night;
      const strength = Math.max(night, base) * l.intensity * (0.92 + 0.08 * Math.sin(this.time * 3 + l.x * 0.05));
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
    // 萤火虫（夜里从森林/草地飘出）
    if (night > 0.12) {
      for (let i = 0; i < 34; i++) {
        const sp = 0.3 + (i % 5) * 0.09;
        const fx = (Math.sin(i * 17.3 + this.time * sp) * 0.5 + 0.5) * W;
        const fy = (Math.cos(i * 9.7 + this.time * sp * 0.8) * 0.5 + 0.5) * H;
        const a = night * (0.3 + 0.45 * Math.abs(Math.sin(this.time * 2 + i * 1.7)));
        ctx.fillStyle = i % 3 === 0 ? `rgba(255,240,160,${a.toFixed(2)})` : `rgba(150,245,215,${a.toFixed(2)})`;
        ctx.fillRect(Math.round(fx), Math.round(fy), i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
      }
    }
    ctx.globalCompositeOperation = 'source-over';

    // 夜晚窗口暖光点（魔法灯玻璃高光）
    void camX;
  }

  // ---------- 自动化测试辅助 ----------
  debugStart(): void {
    if (this.mode === 'title') this.startRun();
  }
  debugWarp(tx: number, tz: number): void {
    this.player.x = tx * TILE + 8;
    this.player.y = tz * TILE + 8;
    this.cam.x = Math.max(0, Math.min(WORLD - W, this.player.x - W / 2));
    this.cam.y = Math.max(0, Math.min(WORLD - H, this.player.y - H / 2));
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
  debugPanel(tab: 0 | 1 | 2): void {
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
    this.quest.stage = Math.max(0, Math.min(4, stage));
  }
  debugPlay(): void {
    this.mode = 'play';
    this.dialogue = null;
  }
}
