// 第一幕 · 现代｜《没画完的稿》——独立可玩的现代小场景（租屋画桌 / 屏幕 / 手机 / 窗）
// v1.2：以豆包高清 key art（public/assets/ai/modern/keyart.png）为底，叠热点描边与清晰文字；
// 旧程序化出租屋保留为缺图回退。现代用词仅限本场景与终章裂隙闪回。
import { createArrival } from './arrival';
export { createArrival };
export { guildScene } from './guild';
import type { Assets } from '../../assets';
import { H, W } from '../../data';
import type { Input } from '../../input';
import { drawProloguePresentation, type DialogueView } from './panels';

export { drawModernInset } from './inset';
export const SKIP_RECT = { x: 382, y: 8, w: 90, h: 20 } as const;

const CHARS_PER_SECOND = 36;

interface Line {
  speaker: string;
  text: string;
}
interface MiniDialogue {
  lines: Line[];
  index: number;
  charT: number;
  onDone?: () => void;
}
type TargetId = 'phone' | 'note' | 'window' | 'canvas';
interface Hotspot {
  id: TargetId;
  label: string;
  /** 逻辑坐标热区（对齐 key art 画面元素） */
  x: number;
  y: number;
  w: number;
  h: number;
  /** 标签气泡位置 */
  lx: number;
  ly: number;
  /** 对话时展示的特写（keyart 裁切） */
  inset?: 'phone' | 'canvas';
}

/** 现代 key art 上的四处可交互热点（顺序即 A/D 选择顺序） */
export const HOTSPOTS: readonly Hotspot[] = Object.freeze([
  { id: 'phone', label: '手机消息', x: 44, y: 178, w: 50, h: 52, lx: 69, ly: 156, inset: 'phone' },
  { id: 'note', label: '画桌便签', x: 396, y: 196, w: 70, h: 54, lx: 431, ly: 178 },
  { id: 'window', label: '窗外的夜色', x: 24, y: 6, w: 196, h: 132, lx: 122, ly: 34 },
  { id: 'canvas', label: '画布 / 屏幕', x: 338, y: 46, w: 136, h: 142, lx: 406, ly: 32, inset: 'canvas' },
]);

function inRect(x: number, y: number, r: { x: number; y: number; w: number; h: number }): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function projection(height: number, index: number, centered: boolean) {
  const zoom = height / H;
  const selected = HOTSPOTS[index]!;
  const focus = centered ? W / 2 : selected.x + selected.w / 2;
  return { zoom, cropX: Math.max(0, Math.min(W - W / zoom, focus - W / (2 * zoom))) };
}

export type PrologueScene = ReturnType<typeof PrologueScene>;
export function PrologueScene() {
  const self = {
    x: 232,
    facing: 1 as 1 | -1,
    walkT: 0,
    moving: false,
    dlg: null as MiniDialogue | null,
    get dialogueReadout(): DialogueView | null {
      const dialogue = this.dlg;
      if (!dialogue) return null;
      const line = dialogue.lines[dialogue.index]!;
      const complete = dialogue.charT >= line.text.length / CHARS_PER_SECOND;
      return Object.freeze({
        speaker: line.speaker, text: line.text, complete,
        visibleText: complete ? line.text : line.text.slice(0, Math.floor(dialogue.charT * CHARS_PER_SECOND)),
      });
    },
    introT: 2.4,
    visited: { phone: false, note: false, window: false, canvas: false },
    canvasBeat: 0,
    strokeT: 0,
    figureT: 0,
    sel: 0,
    get selectedLabel(): string {
      const hp = HOTSPOTS[this.sel];
      return (this.visited[hp.id] ? '✓ ' : '') + hp.label;
    },
    phase: 'explore' as 'explore' | 'recap' | 'transition',
    transT: 0,
    transDur: 2.8,
    transSkipped: false,
    recapT: 0,
    recapDur: 5.2,
    time: 0,
    arrival: null as ReturnType<typeof createArrival> | null,
    finished: false,
    open(lines: Line[], onDone?: () => void): void {
      this.dlg = { lines, index: 0, charT: 0, onDone };
    },
    startRecap(): void {
      this.phase = 'recap';
      this.recapT = 0;
      this.dlg = null;
    },
    startTransition(skipped: boolean): void {
      this.phase = 'transition';
      this.transT = 0;
      this.transSkipped = skipped;
      this.transDur = skipped ? 1.6 : 2.9;
      this.dlg = null;
    },
    interact(id: TargetId): void {
      this.facing = id === 'canvas' ? 1 : -1;
      this.sel = Math.max(
        0,
        HOTSPOTS.findIndex((h) => h.id === id),
      );
      if (id === 'phone') {
        this.visited.phone = true;
        this.open([
          { speaker: '手机', text: '编辑：「这版再拖就只能换人了。明早 9 点前必须定稿，不然尾款结不了。」' },
          {
            speaker: '手机',
            text: '下面还压着房东的提醒：「房租这周五前转。」和妈妈发来的一句：「钱够不够用？别老熬夜。」',
          },
          { speaker: '你', text: '你回了四个字：「够用，别担心。」又补一句：「忙完就睡。」' },
          { speaker: '你', text: '……再补最后一笔就睡。真的，就一笔。' },
        ]);
        return;
      }
      if (id === 'note') {
        this.visited.note = true;
        this.open([
          {
            speaker: '画桌便签',
            text: '便签上写着：「明早 9:00 定稿。别再拖。」旁边压着这个月的账单和房租单。',
          },
          {
            speaker: '画桌便签',
            text: '便签背面是你自己很久以前写的字，墨都淡了：「答应过自己的事，别赖。」',
          },
          {
            speaker: '你',
            text: '从少年时起，这张草稿就一直压在桌角：晨星镇、星辉塔、蓝斗篷的小人。总差最后一笔。',
          },
          { speaker: '你', text: '等这单结了，就把它画完。……每次都这么说。' },
        ]);
        return;
      }
      if (id === 'window') {
        this.visited.window = true;
        this.open([
          { speaker: '窗外', text: '凌晨两点的城市还没睡。对面楼亮着零星几盏灯，像一格一格没关掉的像素。' },
          { speaker: '窗外', text: '雨雾把远处的高楼糊成一片冷蓝，楼下偶尔有车灯划过。' },
          { speaker: '你', text: '画里的晨星镇，也会有这样的灯吗？' },
          { speaker: '你', text: '……先不想那么远。九点。' },
        ]);
        return;
      }
      this.visited.canvas = true;
      if (this.canvasBeat === 0) this.canvasBeat = 1;
      this.open(
        [
          {
            speaker: '画布',
            text: '屏幕里是你画了一半的像素草稿：晨星镇的屋顶、远处的星辉塔，还有一个蓝斗篷的小人。',
          },
          { speaker: '你', text: '从少年时画到现在，永远停在这一笔之前。' },
          { speaker: '画布', text: '——画布忽然自己亮了一下。' },
          { speaker: '画布', text: '一道不属于你的墨，从星辉塔尖慢慢滑落。蓝斗篷的小人抬起头，动了一下。' },
          { speaker: '你', text: '……？' },
          { speaker: '你', text: '（你下意识伸出手，指尖碰上了屏幕——）' },
        ],
        () => {
          this.canvasBeat = 2;
          this.startTransition(false);
        },
      );
    },
    update(dt: number, input: Input, onFinish: (skipped: boolean, enterPainting?:boolean) => void, height: number = H): void {
      this.time += dt;
      const click = input.takeClick();
      const advanceKey = input.wasPressed('e') || input.wasPressed('space') || input.wasPressed('enter');
      const skipKey = input.wasPressed('s');

      if (this.phase === 'transition') {
        this.transT += dt;
        if (!this.finished && this.transT >= this.transDur) {
          this.finished = true;
          onFinish(this.transSkipped, !this.transSkipped);
        }
        return;
      }
      // 跳过后的「回放卡」：补上关键信息，再进入转场（不会剧情断片）
      if (this.phase === 'recap') {
        this.recapT += dt;
        if (
          !this.finished &&
          (this.recapT >= this.recapDur || (this.recapT > 0.45 && (advanceKey || click)))
        ) {
          this.finished = true;
          onFinish(true);
        }
        return;
      }
      if (this.finished) return;
      if (this.canvasBeat === 1) this.strokeT += dt;
      if (this.canvasBeat >= 1) this.figureT += dt * (this.canvasBeat >= 2 ? 1 : 0.6);

      // 跳过序章：S 键或点击右上角按钮（任何阶段都可用）→ 回放卡 → 转场
      if (skipKey || (height === H && click && inRect(click.x, click.y, SKIP_RECT))) {
        this.startRecap();
        return;
      }

      // 点击属于输入时的画面，关闭片头或同一步切换选择不能改变命中坐标。
      const hitView = click && projection(height, this.sel, this.introT > 0);
      if (this.introT > 0) {
        this.introT -= dt;
        if (this.introT <= 0) this.introT = 0;
        if ((advanceKey || click) && this.introT < 2.25) {
          this.introT = 0;
        } else {
          return;
        }
      }

      if (this.dlg) {
        const d = this.dlg;
        d.charT += dt;
        const line = d.lines[d.index]!;
        const total = line.text.length / CHARS_PER_SECOND;
        if (advanceKey || click) {
          if (d.charT < total) {
            d.charT = total;
          } else if (d.index < d.lines.length - 1) {
            d.index++;
            d.charT = 0;
          } else {
            this.dlg = null;
            d.onDone?.();
          }
        }
        return;
      }

      // A/D 或 ←/→ 选择热点；E / 空格 / Enter 或点击直接交互
      if (input.wasPressed('a') || input.wasPressed('arrowleft')) {
        this.sel = (this.sel + HOTSPOTS.length - 1) % HOTSPOTS.length;
      }
      if (input.wasPressed('d') || input.wasPressed('arrowright')) {
        this.sel = (this.sel + 1) % HOTSPOTS.length;
      }
      if (click && hitView) {
        const { zoom, cropX } = hitView;
        for (const hp of HOTSPOTS) {
          const x = cropX + click.x / zoom;
          const y = (click.y - H / 2) / zoom + H / 2;
          if (inRect(x, y, hp)) {
            this.sel = HOTSPOTS.indexOf(hp);
            this.interact(hp.id);
            return;
          }
        }
        return;
      }
      if (advanceKey) {
        const hp = HOTSPOTS[this.sel];
        if (hp) this.interact(hp.id);
      }
    },
    render(ctx: CanvasRenderingContext2D, a: Assets, touch: boolean, height: number = H): void {
      if(this.arrival)return this.arrival.render(ctx,a,touch,height);
      drawProloguePresentation(ctx, a, touch, height, {
        ...projection(height, this.sel, this.introT > 0 || this.phase !== 'explore'),
        selectedIndex: this.sel,
        hotspots: HOTSPOTS,
        visited: this.visited,
        skipRect: SKIP_RECT,
        phase: this.phase,
        dlg: this.dialogueReadout,
        time: this.time,
        introT: this.introT,
        canvasBeat: this.canvasBeat,
        strokeT: this.strokeT,
        figureT: this.figureT,
        transT: this.transT,
        transDur: this.transDur,
        transSkipped: this.transSkipped,
        recapT: this.recapT,
        recapDur: this.recapDur,
        x: this.x,
        facing: this.facing,
        walkT: this.walkT,
        moving: this.moving,
      });
    },
  };

  return Object.assign(self, {
    presentation: Object.freeze({ render: self.render.bind(self),
      get arrival(){
        const a=self.arrival;
        if(!a)return null;
        const {camera,stroke}=a.stage();
        return {camera,stroke,effects:a.effects};
      },
    }),
  });
}
