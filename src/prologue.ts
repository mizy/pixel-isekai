// 第一幕 · 现代｜《没画完的稿》——独立可玩的现代小场景（租屋画桌 / 屏幕 / 手机 / 窗）
// v1.2：以豆包高清 key art（public/assets/ai/modern/keyart.png）为底，叠热点描边与清晰文字；
// 旧程序化出租屋保留为缺图回退。现代用词仅限本场景与终章裂隙闪回。
import type { Assets } from './assets';
import { COLOR, FONT_STACK, H, W } from './config';
import type { Input } from './input';
import { drawFade, drawGlitch, drawPanel, drawText, wrapText } from './ui';

const FLOOR_Y = 218;
export const SKIP_RECT = { x: 382, y: 8, w: 90, h: 20 } as const;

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
export const HOTSPOTS: Hotspot[] = [
  { id: 'phone', label: '手机消息', x: 44, y: 178, w: 50, h: 52, lx: 69, ly: 156, inset: 'phone' },
  { id: 'note', label: '画桌便签', x: 396, y: 196, w: 70, h: 54, lx: 431, ly: 178 },
  { id: 'window', label: '窗外的夜色', x: 24, y: 6, w: 196, h: 132, lx: 122, ly: 34 },
  { id: 'canvas', label: '画布 / 屏幕', x: 338, y: 46, w: 136, h: 142, lx: 406, ly: 32, inset: 'canvas' },
];

function inRect(x: number, y: number, r: { x: number; y: number; w: number; h: number }): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export class PrologueScene {
  /** 兼容旧测试读数（现代场景不再走动） */
  x = 232;
  facing: 1 | -1 = 1;
  walkT = 0;
  moving = false;
  dlg: MiniDialogue | null = null;
  introT = 2.4;
  visited = { phone: false, note: false, window: false, canvas: false };
  canvasBeat = 0;
  strokeT = 0;
  figureT = 0;
  sel = 0;
  private zoom = 1;
  private cropX = 0;
  get selectedLabel(): string {
    const hp = HOTSPOTS[this.sel];
    return (this.visited[hp.id] ? '✓ ' : '') + hp.label;
  }
  phase: 'explore' | 'recap' | 'transition' = 'explore';
  transT = 0;
  transDur = 2.8;
  transSkipped = false;
  recapT = 0;
  recapDur = 5.2;
  private time = 0;
  private finished = false;

  private open(lines: Line[], onDone?: () => void): void {
    this.dlg = { lines, index: 0, charT: 0, onDone };
  }

  /** 跳过序章：不直接硬切，先给一张简短「回放卡」补上关键信息 */
  private startRecap(): void {
    this.phase = 'recap';
    this.recapT = 0;
    this.dlg = null;
  }

  private startTransition(skipped: boolean): void {
    this.phase = 'transition';
    this.transT = 0;
    this.transSkipped = skipped;
    this.transDur = skipped ? 1.6 : 2.9;
    this.dlg = null;
  }

  private interact(id: TargetId): void {
    this.facing = id === 'canvas' ? 1 : -1;
    this.sel = Math.max(0, HOTSPOTS.findIndex((h) => h.id === id));
    if (id === 'phone') {
      this.visited.phone = true;
      this.open([
        { speaker: '手机', text: '编辑：「这版再拖就只能换人了。明早 9 点前必须定稿，不然尾款结不了。」' },
        { speaker: '手机', text: '下面还压着房东的提醒：「房租这周五前转。」和妈妈发来的一句：「钱够不够用？别老熬夜。」' },
        { speaker: '你', text: '你回了四个字：「够用，别担心。」又补一句：「忙完就睡。」' },
        { speaker: '你', text: '……再补最后一笔就睡。真的，就一笔。' },
      ]);
      return;
    }
    if (id === 'note') {
      this.visited.note = true;
      this.open([
        { speaker: '画桌便签', text: '便签上写着：「明早 9:00 定稿。别再拖。」旁边压着这个月的账单和房租单。' },
        { speaker: '画桌便签', text: '便签背面是你自己很久以前写的字，墨都淡了：「答应过自己的事，别赖。」' },
        { speaker: '你', text: '从少年时起，这张草稿就一直压在桌角：晨星镇、星辉塔、蓝斗篷的小人。总差最后一笔。' },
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
        { speaker: '画布', text: '屏幕里是你画了一半的像素草稿：晨星镇的屋顶、远处的星辉塔，还有一个蓝斗篷的小人。' },
        { speaker: '你', text: '从少年时画到现在，永远停在这一笔之前。' },
        { speaker: '画布', text: '——画布忽然自己亮了一下。' },
        { speaker: '画布', text: '一道不属于你的墨，从星辉塔尖慢慢滑落。蓝斗篷的小人抬起头，动了一下。' },
        { speaker: '你', text: '……？' },
        { speaker: '你', text: '（你下意识伸出手，指尖碰上了屏幕——）' },
      ],
      () => {
        this.canvasBeat = 2;
        this.startTransition(false);
      }
    );
  }

  update(dt: number, input: Input, onFinish: (skipped: boolean) => void): void {
    this.time += dt;
    const click = input.takeClick();
    const advanceKey = input.wasPressed('e') || input.wasPressed('space') || input.wasPressed('enter');
    const skipKey = input.wasPressed('s');

    if (this.phase === 'transition') {
      this.transT += dt;
      if (!this.finished && this.transT >= this.transDur) {
        this.finished = true;
        onFinish(this.transSkipped);
      }
      return;
    }
    // 跳过后的「回放卡」：补上关键信息，再进入转场（不会剧情断片）
    if (this.phase === 'recap') {
      this.recapT += dt;
      if (!this.finished && (this.recapT >= this.recapDur || (this.recapT > 0.45 && (advanceKey || click)))) {
        this.finished = true;
        onFinish(true);
      }
      return;
    }
    if (this.finished) return;
    if (this.canvasBeat === 1) this.strokeT += dt;
    if (this.canvasBeat >= 1) this.figureT += dt * (this.canvasBeat >= 2 ? 1 : 0.6);

    // 跳过序章：S 键或点击右上角按钮（任何阶段都可用）→ 回放卡 → 转场
    if (skipKey || (this.zoom === 1 && click && inRect(click.x, click.y, SKIP_RECT))) {
      this.startRecap();
      return;
    }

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
      const total = line.text.length / 36;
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
    if (click) {
      for (const hp of HOTSPOTS) {
        const x = this.cropX + click.x / this.zoom;
        const y = (click.y - H / 2) / this.zoom + H / 2;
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
  }

  // ---------- 渲染 ----------
  render(ctx: CanvasRenderingContext2D, a: Assets, touch: boolean, height: number = H): void {
    this.zoom = height/H;
    const selected = HOTSPOTS[this.sel];
    const focus = this.introT > 0 || this.phase !== 'explore' ? W/2 : selected.x + selected.w/2;
    this.cropX = Math.max(0,Math.min(W-W/this.zoom, focus-W/(2*this.zoom)));
    ctx.save();
    ctx.translate(0,H/2);
    ctx.scale(this.zoom,this.zoom);
    ctx.translate(-this.cropX,-H/2);
    const art = a.modern?.keyart ?? null;
    if (art) this.renderModern(ctx, art);
    else this.renderRoom(ctx, a, touch);
    if (height>H && this.phase==='explore' && !this.dlg && this.introT<=0) {
      ctx.strokeStyle = '#ffde76';
      ctx.lineWidth = 2/this.zoom;
      ctx.strokeRect(selected.x, selected.y, selected.w, selected.h);
    }
    ctx.restore();
    if (this.phase === 'transition') {
      this.renderTransition(ctx);
      return;
    }
    if (this.phase === 'recap') {
      this.renderRecap(ctx, a, touch);
      return;
    }
    if (height>H) {
      if (this.introT>0) {
        ctx.fillStyle = 'rgba(4,6,18,.54)';
        ctx.fillRect(0,(H-height)/2,W,height);
        drawText(ctx,'没画完的稿',W/2,76,36,'#ffdf8b','center',800);
        drawText(ctx,'凌晨两点 · 出租屋',W/2,134,18,'#fff','center',600);
        drawText(ctx,'轻触画面开始',W/2,184,15,COLOR.cyan,'center',600);
      }
      return; // 物件名、对白与操作按钮交给竖屏触控层
    }
    // 热点描边 + 标签（A/D 切换、点击或 E 交互）
    if (!this.dlg && this.introT <= 0) this.renderHotspots(ctx, touch);
    // 跳过按钮
    drawPanel(ctx, a.panel, SKIP_RECT.x, SKIP_RECT.y, SKIP_RECT.w, SKIP_RECT.h, 0.94);
    drawText(ctx, touch ? '跳过序章 ▶' : '跳过序章 (S)', SKIP_RECT.x + SKIP_RECT.w / 2, SKIP_RECT.y + 5, 10, COLOR.gold, 'center', 700, false);
    // 章节角标
    if (this.introT <= 0) {
      ctx.fillStyle = 'rgba(8,9,22,0.72)';
      ctx.fillRect(8, 8, 206, 20);
      drawText(ctx, '第一幕 · 现代｜《没画完的稿》', 14, 13, 10, '#f2f4ff', 'left', 700, false);
    }
    // 底部提示条
    if (!this.dlg && this.introT <= 0) {
      ctx.fillStyle = 'rgba(8,9,22,0.88)';
      ctx.fillRect(0, 246, W, 24);
      ctx.fillStyle = 'rgba(240,199,90,0.35)';
      ctx.fillRect(0, 246, W, 1);
      drawText(
        ctx,
        touch ? '点击物件 · A/D 切换 · 交互键确认 · 右上角「跳过序章」' : 'A / D 或 ←/→ 选择 · E / 空格 / 点击 交互 · S 跳过序章',
        8,
        253,
        10,
        '#eef1ff',
        'left',
        600
      );
    }
    // 对话 + 可选特写（手机消息 / 屏幕里的画）
    if (this.dlg) {
      const cur = this.dlg.lines[this.dlg.index]!;
      const hp = HOTSPOTS.find((h) => (cur.speaker === '手机' && h.id === 'phone') || (cur.speaker === '画布' && h.id === 'canvas'));
      if (hp?.inset && a.modern) {
        const crop = hp.inset === 'phone' ? a.modern.phone : a.modern.canvas;
        if (crop) this.renderCloseup(ctx, a, crop, hp.inset === 'phone' ? '手机消息' : '屏幕里没画完的画');
      }
      this.renderDialogue(ctx, a, touch);
    }
    // 开场章节卡
    if (this.introT > 0) {
      const p = Math.min(1, (2.4 - this.introT) / 0.35) * Math.min(1, this.introT / 0.3);
      ctx.fillStyle = `rgba(5,6,16,${(0.8 * p).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = p;
      drawText(ctx, '第 一 幕 · 现 代', W / 2, 76, 16, COLOR.cyan, 'center', 700);
      drawText(ctx, '《没画完的稿》', W / 2, 100, 28, '#ffe89a', 'center', 800);
      drawText(ctx, '凌晨两点 · 出租屋 · 一稿未完成的像素画', W / 2, 140, 11, '#f0ecfa', 'center', 600);
      ctx.fillStyle = 'rgba(240,199,90,0.4)';
      ctx.fillRect(W / 2 - 90, 160, 180, 1);
      const pulse = 0.6 + 0.4 * Math.sin(this.time * 4);
      drawText(ctx, touch ? '点击屏幕开始 · 右上角可跳过序章' : '任意键开始 · S 可跳过序章', W / 2, 172, 10, `rgba(214,238,255,${pulse.toFixed(2)})`, 'center', 600);
      ctx.globalAlpha = 1;
    }
  }

  /** 高清 key art 铺满 480×270（高质量缩放，插画不用最近邻） */
  private renderModern(ctx: CanvasRenderingContext2D, art: HTMLImageElement): void {
    const nw = art.naturalWidth || 1920;
    const nh = art.naturalHeight || 1080;
    const scale = Math.max(W / nw, H / nh);
    const dw = nw * scale;
    const dh = nh * scale;
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(art, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.imageSmoothingEnabled = prevSmooth;
    // 轻微暗角 + 上下暗幕，保证清晰文字与热点标签可读
    const top = ctx.createLinearGradient(0, 0, 0, 40);
    top.addColorStop(0, 'rgba(4,6,18,0.55)');
    top.addColorStop(1, 'rgba(4,6,18,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, W, 40);
    const bot = ctx.createLinearGradient(0, 204, 0, H);
    bot.addColorStop(0, 'rgba(4,6,18,0)');
    bot.addColorStop(1, 'rgba(4,6,18,0.5)');
    ctx.fillStyle = bot;
    ctx.fillRect(0, 204, W, H - 204);
    // 暖灯呼吸光（画中台灯位置，随夜色微微闪烁）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const flick = 0.9 + 0.1 * Math.sin(this.time * 2.2);
    const g = ctx.createRadialGradient(300, 54, 4, 300, 54, 96);
    g.addColorStop(0, `rgba(255,196,110,${(0.14 * flick).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,196,110,0)');
    ctx.fillStyle = g;
    ctx.fillRect(200, 0, 200, 160);
    ctx.restore();
  }

  /** 热点描边 + 铭牌（选中项高亮跳动；已查看 ✓；未看脉冲） */
  private renderHotspots(ctx: CanvasRenderingContext2D, touch: boolean): void {
    HOTSPOTS.forEach((hp, i) => {
      const selected = i === this.sel;
      const done = this.visited[hp.id];
      const pulse = 0.55 + 0.45 * Math.sin(this.time * 4 + i * 1.3);
      const col = selected ? '255,224,120' : done ? '150,200,220' : '127,231,255';
      // 热点边框（双线，四角略突出）
      ctx.strokeStyle = `rgba(${col},${(selected ? 0.9 : done ? 0.35 : 0.5 + 0.3 * pulse).toFixed(2)})`;
      ctx.lineWidth = selected ? 2 : 1;
      ctx.strokeRect(hp.x + 0.5, hp.y + 0.5, hp.w - 1, hp.h - 1);
      ctx.strokeStyle = `rgba(${col},${(selected ? 0.5 : 0.22).toFixed(2)})`;
      ctx.strokeRect(hp.x - 2.5, hp.y - 2.5, hp.w + 5, hp.h + 5);
      // 角标菱形
      const mx = hp.x + hp.w - 5;
      const my = hp.y + 5;
      ctx.fillStyle = `rgba(${col},${(selected ? 1 : 0.6 + 0.3 * pulse).toFixed(2)})`;
      ctx.fillRect(mx - 2, my - 2, 4, 4);
      // 铭牌
      const label = `${selected && !touch ? '▶ ' : ''}${done ? '✓ ' : ''}${hp.label}`;
      ctx.font = FONT_STACK.font(10, 700);
      const tw = ctx.measureText(label).width + 16;
      const lx = Math.max(4, Math.min(W - tw - 4, hp.lx - tw / 2));
      const ly = Math.max(2, Math.min(H - 52, hp.ly));
      ctx.fillStyle = selected ? 'rgba(34,26,10,0.92)' : 'rgba(10,11,26,0.86)';
      ctx.fillRect(Math.round(lx), Math.round(ly), Math.round(tw), 17);
      ctx.fillStyle = `rgba(${col},${selected ? 0.9 : 0.5})`;
      ctx.fillRect(Math.round(lx), Math.round(ly), Math.round(tw), 1);
      ctx.fillRect(Math.round(lx), Math.round(ly) + 16, Math.round(tw), 1);
      drawText(ctx, label, lx + 8, ly + 3, 10, selected ? '#fff2c0' : '#e6ecff', 'left', 700, false);
    });
    // 当前选中物件的脉冲提示
    const hp = HOTSPOTS[this.sel];
    if (hp) {
      const a = 0.25 + 0.2 * Math.sin(this.time * 5);
      ctx.fillStyle = `rgba(255,224,120,${a.toFixed(2)})`;
      ctx.fillRect(hp.x + 2, hp.y - 4, hp.w - 4, 2);
      ctx.fillRect(hp.x + 2, hp.y + hp.h + 2, hp.w - 4, 2);
    }
  }

  /** 对话期间的特写插图（手机消息 / 屏幕里的像素画） */
  private renderCloseup(ctx: CanvasRenderingContext2D, a: Assets, img: HTMLImageElement, caption: string): void {
    const x = 304;
    const y = 26;
    const w = 166;
    const h = 140;
    drawPanel(ctx, a.panel, x, y, w, h, 1);
    const iw = img.naturalWidth || 1;
    const ih = img.naturalHeight || 1;
    const boxX = x + 6;
    const boxY = y + 18;
    const boxW = w - 12;
    const boxH = h - 24;
    const s = Math.min(boxW / iw, boxH / ih);
    const dw = iw * s;
    const dh = ih * s;
    ctx.fillStyle = 'rgba(6,8,20,0.9)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, boxX + (boxW - dw) / 2, boxY + (boxH - dh) / 2, dw, dh);
    ctx.imageSmoothingEnabled = false;
    ctx.strokeStyle = 'rgba(240,199,90,0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);
    drawText(ctx, caption, x + w / 2, y + 4, 10, COLOR.gold, 'center', 700, false);
  }

  /** 跳过序章后的简短回放卡（补回关键信息，不丢因果） */
  private renderRecap(ctx: CanvasRenderingContext2D, a: Assets, touch: boolean): void {
    ctx.fillStyle = 'rgba(5,6,16,0.8)';
    ctx.fillRect(0, 0, W, H);
    const x = 54;
    const y = 26;
    const w = 372;
    const h = 218;
    drawPanel(ctx, a.panel, x, y, w, h);
    drawText(ctx, '序 章 · 回 放 卡', W / 2, y + 8, 15, COLOR.gold, 'center', 800);
    ctx.fillStyle = 'rgba(240,199,90,0.35)';
    ctx.fillRect(x + 20, y + 30, w - 40, 1);
    drawText(ctx, '《没画完的稿》——你只记得：', x + 18, y + 36, 11, COLOR.cyan, 'left', 700);
    const lines = [
      '凌晨两点的出租屋。编辑催你 9 点前定稿，房东催房租；妈妈问你钱够不够，你回：「够用，别担心。」',
      '桌上是那幅从少年时画到现在的像素草稿：晨星镇、星辉塔、蓝斗篷的小人——总差最后一笔。',
      '2:07，一滴不属于你的墨从星辉塔尖滑落，小人动了一下。你伸手碰向屏幕……',
    ];
    let ly = y + 56;
    for (const text of lines) {
      for (const l of wrapText(ctx, text, w - 36, 10, 600).slice(0, 3)) {
        drawText(ctx, l, x + 18, ly, 10, COLOR.text, 'left', 600);
        ly += 14;
      }
      ly += 3;
    }
    drawText(ctx, '（那幅画，之后会一直等你把它画完）', W / 2, y + h - 52, 10, '#ffe89a', 'center', 600);
    // 进度条 + 继续提示
    const p = Math.min(1, this.recapT / this.recapDur);
    ctx.fillStyle = 'rgba(60,68,105,0.8)';
    ctx.fillRect(x + 24, y + h - 16, w - 48, 3);
    ctx.fillStyle = COLOR.gold;
    ctx.fillRect(x + 24, y + h - 16, (w - 48) * p, 3);
    drawText(ctx, touch ? '点击继续' : '任意键 / 点击继续', W / 2, y + h - 34, 10, COLOR.textDim, 'center', 500, false);
  }

  private renderRoom(ctx: CanvasRenderingContext2D, a: Assets, touch: boolean): void {
    const t = this.time;
    // 墙面
    ctx.fillStyle = '#221d33';
    ctx.fillRect(0, 0, W, 176);
    for (let x = 0; x < W; x += 28) {
      ctx.fillStyle = x % 56 === 0 ? '#262039' : '#201b30';
      ctx.fillRect(x, 0, 14, 168);
    }
    ctx.fillStyle = '#161226';
    ctx.fillRect(0, 0, W, 10);
    ctx.fillStyle = '#3a2f4a';
    ctx.fillRect(0, 168, W, 6);
    ctx.fillStyle = '#2a2238';
    ctx.fillRect(0, 174, W, 2);
    // 地板
    ctx.fillStyle = '#2c2231';
    ctx.fillRect(0, 176, W, H - 176);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#33283a' : '#2a2030';
      ctx.fillRect(0, 184 + i * 18, W, 1);
      for (let x = (i % 2) * 40; x < W; x += 96) {
        ctx.fillStyle = '#241b29';
        ctx.fillRect(x, 176 + i * 18, 1, 18);
      }
    }
    // 地毯
    ctx.fillStyle = '#3d2c46';
    ctx.fillRect(178, 238, 190, 22);
    ctx.fillStyle = '#57395a';
    ctx.fillRect(184, 242, 178, 14);
    ctx.fillStyle = '#7a4f78';
    ctx.fillRect(184, 242, 178, 2);
    for (let x = 194; x < 356; x += 14) {
      ctx.fillStyle = '#4a3152';
      ctx.fillRect(x, 247, 6, 6);
    }

    // 窗户（城市夜景）
    ctx.fillStyle = '#3c2c3a';
    ctx.fillRect(120, 30, 128, 108);
    ctx.fillStyle = '#4e3a4c';
    ctx.fillRect(120, 30, 128, 4);
    const sky = ['#0a0f2c', '#0d1434', '#111a3e', '#162249', '#1c2b54', '#23345f'];
    for (let i = 0; i < sky.length; i++) {
      ctx.fillStyle = sky[i]!;
      ctx.fillRect(128, 37 + i * 15, 112, 15);
    }
    for (let i = 0; i < 24; i++) {
      const sx = 130 + Math.floor((((Math.sin(i * 17.7) * 43758.5) % 1) + 1) % 1 * 106);
      const sy = 39 + Math.floor((((Math.sin(i * 53.3) * 12345.6) % 1) + 1) % 1 * 44);
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.5 + (i % 4) * 0.2) + i));
      ctx.fillStyle = `rgba(220,235,255,${(tw * 0.8).toFixed(2)})`;
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
    }
    // 月亮
    ctx.fillStyle = '#f2ecd0';
    ctx.fillRect(212, 48, 12, 14);
    ctx.fillRect(208, 52, 20, 7);
    ctx.fillStyle = '#d4cba8';
    ctx.fillRect(216, 54, 4, 3);
    // 城市天际线 + 零星亮窗
    const buildings: [number, number, number][] = [
      [128, 92, 14], [142, 82, 12], [154, 98, 16], [170, 76, 14], [184, 94, 12], [196, 86, 16], [212, 100, 14], [226, 88, 12],
    ];
    for (let i = 0; i < buildings.length; i++) {
      const [bx, by, bw] = buildings[i]!;
      ctx.fillStyle = i % 2 === 0 ? '#0b1024' : '#0e1430';
      ctx.fillRect(bx, by, bw, 130 - by);
      for (let wy = by + 5; wy < 126; wy += 9) {
        for (let wx = bx + 3; wx < bx + bw - 3; wx += 6) {
          const h = Math.sin(wx * 7.3 + wy * 3.1 + i) * 0.5 + 0.5;
          if (h > 0.62) {
            ctx.fillStyle = h > 0.86 ? '#7fe7ff' : '#ffd98a';
            ctx.fillRect(wx, wy, 3, 3);
          }
        }
      }
    }
    // 窗框十字 + 窗台 + 窗帘
    ctx.fillStyle = '#3c2c3a';
    ctx.fillRect(181, 36, 4, 96);
    ctx.fillRect(127, 81, 114, 4);
    ctx.fillStyle = '#5a4358';
    ctx.fillRect(116, 136, 136, 5);
    for (const [cx0, dir] of [[112, 1], [256, -1]] as [number, number][]) {
      ctx.fillStyle = '#472d4d';
      ctx.fillRect(dir > 0 ? cx0 : cx0 - 10, 30, 10, 106);
      ctx.fillStyle = '#5c3c63';
      ctx.fillRect(dir > 0 ? cx0 + 2 : cx0 - 8, 30, 3, 106);
      ctx.fillStyle = '#382440';
      ctx.fillRect(dir > 0 ? cx0 + 6 : cx0 - 4, 30, 2, 106);
    }

    // 床（左侧）
    ctx.fillStyle = '#2a1f2c';
    ctx.fillRect(16, 146, 8, 74);
    ctx.fillStyle = '#3d2f45';
    ctx.fillRect(22, 176, 84, 40);
    ctx.fillStyle = '#c9c0d8';
    ctx.fillRect(26, 160, 78, 30);
    ctx.fillStyle = '#e8e2f0';
    ctx.fillRect(30, 154, 28, 16);
    ctx.fillStyle = '#bdb3d0';
    ctx.fillRect(30, 166, 28, 3);
    ctx.fillStyle = '#4a3f78';
    ctx.fillRect(56, 166, 48, 30);
    ctx.fillStyle = '#5f52a0';
    ctx.fillRect(56, 166, 48, 4);
    ctx.fillStyle = '#3a3060';
    for (let x = 64; x < 104; x += 12) ctx.fillRect(x, 174, 2, 20);
    ctx.fillStyle = '#8a7fd0';
    ctx.fillRect(96, 196, 8, 18);

    // 床头柜 + 手机
    ctx.fillStyle = '#3a2a36';
    ctx.fillRect(88, 170, 34, 38);
    ctx.fillStyle = '#4e3948';
    ctx.fillRect(86, 166, 38, 5);
    ctx.fillStyle = '#2a1e28';
    ctx.fillRect(94, 182, 22, 2);
    ctx.fillStyle = '#2a1e28';
    ctx.fillRect(94, 194, 22, 2);
    // 手机（亮屏 / 已读）
    const unread = !this.visited.phone;
    ctx.fillStyle = '#121322';
    ctx.fillRect(98, 142, 14, 24);
    ctx.fillStyle = '#2c2e4a';
    ctx.fillRect(99, 143, 12, 22);
    ctx.fillStyle = unread ? '#7fe7ff' : '#3a4a7a';
    ctx.fillRect(100, 145, 10, 18);
    if (unread) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      ctx.fillStyle = `rgba(255,122,217,${(0.55 + 0.45 * pulse).toFixed(2)})`;
      ctx.fillRect(102, 150, 6, 2);
      ctx.fillRect(102, 154, 4, 2);
      // 通知气泡
      ctx.fillStyle = '#0b0c1a';
      ctx.fillRect(110, 128, 13, 13);
      ctx.fillStyle = COLOR.gold;
      ctx.fillRect(111, 129, 11, 11);
      drawText(ctx, '!', 116.5, 129, 9, '#3a2a10', 'center', 800, false);
    }

    // 书桌
    ctx.fillStyle = '#3a2a22';
    ctx.fillRect(256, 172, 6, 44);
    ctx.fillRect(424, 172, 6, 44);
    ctx.fillStyle = '#5a3d2c';
    ctx.fillRect(250, 158, 186, 12);
    ctx.fillStyle = '#7a5638';
    ctx.fillRect(250, 158, 186, 3);
    ctx.fillStyle = '#46301f';
    ctx.fillRect(250, 170, 186, 4);
    // 键盘 / 鼠标
    ctx.fillStyle = '#2c2b48';
    ctx.fillRect(288, 164, 48, 6);
    ctx.fillStyle = '#4a4a70';
    for (let x = 292; x < 332; x += 6) ctx.fillRect(x, 166, 4, 1);
    ctx.fillStyle = '#3a3a5c';
    ctx.fillRect(344, 164, 7, 5);

    // 显示器 + 画布
    ctx.fillStyle = '#14121f';
    ctx.fillRect(268, 82, 108, 76);
    ctx.fillStyle = '#2b2a44';
    ctx.fillRect(271, 85, 102, 70);
    ctx.fillStyle = '#0b0d20';
    ctx.fillRect(275, 89, 94, 62);
    ctx.fillStyle = '#1c1b2f';
    ctx.fillRect(312, 158, 16, 6);
    ctx.fillRect(298, 163, 44, 4);
    // 屏幕里的像素画：晨星镇 + 星辉塔
    const sx = 276;
    const sy = 90;
    const sw = 92;
    const sh = 60;
    ctx.fillStyle = '#101532';
    ctx.fillRect(sx, sy, sw, sh);
    for (let i = 0; i < 18; i++) {
      const px = sx + Math.floor((((Math.sin(i * 23.1) * 999) % 1) + 1) % 1 * sw);
      const py = sy + Math.floor((((Math.sin(i * 41.7) * 999) % 1) + 1) % 1 * (sh * 0.55));
      ctx.fillStyle = i % 3 === 0 ? '#ffe89a' : '#cfe2ff';
      ctx.fillRect(px, py, 1, 1);
    }
    ctx.fillStyle = '#f2ecd0';
    ctx.fillRect(sx + 12, sy + 10, 6, 7);
    ctx.fillRect(sx + 10, sy + 12, 10, 3);
    // 远山 / 草地
    for (let x = 0; x < sw; x += 4) {
      const hh = 10 + Math.round(Math.sin((x + sx) * 0.08) * 4);
      ctx.fillStyle = '#17332d';
      ctx.fillRect(sx + x, sy + sh - 18 - hh, 4, hh + 18);
    }
    ctx.fillStyle = '#234a3c';
    ctx.fillRect(sx, sy + sh - 14, sw, 14);
    // 晨星镇屋顶
    const roofs: [number, number, number, number][] = [
      [sx + 6, sy + sh - 22, 16, 10], [sx + 26, sy + sh - 20, 14, 8], [sx + 44, sy + sh - 25, 18, 12], [sx + 66, sy + sh - 21, 16, 10],
    ];
    for (const [hx, hy, hw, hh] of roofs) {
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(hx, hy, hw, hh);
      ctx.fillStyle = '#3b4f86';
      ctx.fillRect(hx - 1, hy - 3, hw + 2, 4);
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(hx + 4, hy + 4, 3, 3);
    }
    // 星辉塔
    const tx = sx + 64;
    const ty = sy + sh - 44;
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(tx + 3, ty, 9, 24);
    for (let i = 0; i < 4; i++) {
      const rw = 15 - i * 3;
      ctx.fillStyle = i % 2 === 0 ? '#3b3078' : '#4e41a0';
      ctx.fillRect(tx + 7 - rw / 2, ty - 4 - (i + 1) * 3, rw, 3);
    }
    ctx.fillStyle = '#7fe7ff';
    ctx.fillRect(tx + 6, ty - 18, 3, 4);
    // 画里的蓝斗篷小人
    const figureShift = this.canvasBeat >= 1 ? Math.min(8, Math.round(this.figureT * 5)) : 0;
    const figBob = this.canvasBeat >= 1 ? Math.round(Math.abs(Math.sin(this.figureT * 6)) * 2) : 0;
    const fx = sx + 24 + figureShift;
    const figY = sy + sh - 30 - figBob;
    ctx.fillStyle = 'rgba(4,6,16,0.5)';
    ctx.fillRect(fx + 1, figY + 15, 8, 2);
    ctx.fillStyle = '#2b4a8c';
    ctx.fillRect(fx + 1, figY + 5, 7, 9);
    ctx.fillStyle = '#4a86e8';
    ctx.fillRect(fx + 2, figY + 5, 3, 9);
    ctx.fillStyle = '#7fe7ff';
    ctx.fillRect(fx + 1, figY + 13, 7, 2);
    ctx.fillStyle = '#f0c75a';
    ctx.fillRect(fx + 2, figY + 12, 5, 1);
    ctx.fillStyle = '#e8c2a0';
    ctx.fillRect(fx + 2, figY + 1, 5, 5);
    ctx.fillStyle = '#2c3f7a';
    ctx.fillRect(fx + 1, figY, 7, 3);
    ctx.fillRect(fx + 4, figY + 2, 5, 2);
    if (this.canvasBeat >= 1) {
      // 自己多出来的一笔：从塔尖滑向画布右上角
      const p = Math.min(1, this.strokeT / 1.6);
      ctx.strokeStyle = 'rgba(255,226,120,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx + 7, ty - 20);
      ctx.lineTo(tx + 7 + (sx + sw - 8 - tx - 7) * p, ty - 20 + (sy + 6 - (ty - 20)) * p);
      ctx.stroke();
      ctx.fillStyle = '#fff6d0';
      ctx.fillRect(Math.round(tx + 7 + (sx + sw - 8 - tx - 7) * p) - 1, Math.round(ty - 20 + (sy + 6 - (ty - 20)) * p) - 1, 3, 3);
      // 屏幕边缘溢出的像素
      const leak = 0.4 + 0.6 * Math.abs(Math.sin(t * 3));
      ctx.fillStyle = `rgba(127,231,255,${leak.toFixed(2)})`;
      ctx.fillRect(274, 96 + Math.floor((t * 22) % 40), 2, 2);
      ctx.fillStyle = `rgba(255,122,217,${(leak * 0.8).toFixed(2)})`;
      ctx.fillRect(370, 104 + Math.floor((t * 17) % 36), 2, 2);
    }
    // 屏幕反光
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(277, 91, 30, 3);
    ctx.fillRect(277, 91, 3, 22);

    // 书架与时钟
    ctx.fillStyle = '#3a2a36';
    ctx.fillRect(372, 54, 88, 5);
    ctx.fillRect(372, 88, 88, 5);
    const books: [number, string, number][] = [
      [376, '#c94a4a', 16], [382, '#3f68b8', 20], [390, '#d8b264', 14], [397, '#4a8f52', 18], [406, '#7a5aa8', 16],
    ];
    for (const [bx, c, bh] of books) {
      ctx.fillStyle = c;
      ctx.fillRect(bx, 54 - bh, 6, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(bx + 1, 54 - bh + 2, 2, 3);
    }
    ctx.fillStyle = '#4a3a30';
    ctx.fillRect(430, 40, 10, 14);
    ctx.fillStyle = '#e8dcc8';
    ctx.fillRect(446, 60, 10, 14);
    // 时钟（02:07）
    ctx.fillStyle = '#1a1730';
    ctx.fillRect(284, 40, 28, 16);
    ctx.fillStyle = '#2f2a52';
    ctx.fillRect(285, 41, 26, 14);
    drawText(ctx, '02:07', 298, 44, 10, '#ffc0c0', 'center', 700, false);

    // 台灯
    ctx.fillStyle = '#3b3550';
    ctx.fillRect(396, 154, 18, 5);
    ctx.fillRect(403, 122, 4, 33);
    ctx.fillStyle = '#c9a25a';
    ctx.fillRect(392, 106, 26, 17);
    ctx.fillStyle = '#f0c75a';
    ctx.fillRect(393, 106, 24, 5);
    ctx.fillStyle = '#ffe89a';
    ctx.fillRect(398, 111, 14, 4);
    ctx.fillStyle = '#8a6a3a';
    ctx.fillRect(391, 120, 28, 3);

    // 主角（现代：卫衣 + 乱发 + 拖鞋）
    const px = Math.round(this.x);
    const step = this.moving ? Math.sin(this.walkT * 11) : 0;
    const bob = this.moving ? (Math.abs(step) > 0.6 ? -1 : 0) : 0;
    const fy = FLOOR_Y;
    ctx.fillStyle = 'rgba(4,6,16,0.4)';
    ctx.fillRect(px - 12, fy - 1, 24, 4);
    // 腿
    ctx.fillStyle = '#3a4668';
    ctx.fillRect(px - 7, fy - 14 + bob + Math.round(step * 2), 6, 13);
    ctx.fillRect(px + 1, fy - 14 + bob - Math.round(step * 2), 6, 13);
    ctx.fillStyle = '#2c3652';
    ctx.fillRect(px - 7, fy - 14 + bob + Math.round(step * 2), 6, 2);
    ctx.fillRect(px + 1, fy - 14 + bob - Math.round(step * 2), 6, 2);
    // 拖鞋
    ctx.fillStyle = '#8a7fa8';
    ctx.fillRect(px - 9, fy - 2 + Math.round(step * 2), 9, 3);
    ctx.fillRect(px + 0, fy - 2 - Math.round(step * 2), 9, 3);
    // 卫衣
    ctx.fillStyle = '#4c5578';
    ctx.fillRect(px - 10, fy - 35 + bob, 20, 22);
    ctx.fillStyle = '#5e6a94';
    ctx.fillRect(px - 10, fy - 35 + bob, 20, 4);
    ctx.fillStyle = '#3a4160';
    ctx.fillRect(px - 10, fy - 17 + bob, 20, 3);
    ctx.fillRect(px - 5, fy - 24 + bob, 10, 2);
    // 连帽 / 领口
    ctx.fillStyle = '#3f4868';
    ctx.fillRect(px - 8, fy - 38 + bob, 16, 5);
    // 头
    ctx.fillStyle = '#e8c2a0';
    ctx.fillRect(px - 7, fy - 48 + bob, 14, 12);
    ctx.fillStyle = '#d4a785';
    ctx.fillRect(px + 2, fy - 46 + bob, 4, 9);
    // 乱发
    ctx.fillStyle = '#262033';
    ctx.fillRect(px - 8, fy - 51 + bob, 16, 6);
    ctx.fillRect(px - 9, fy - 47 + bob, 4, 8);
    ctx.fillRect(px + 5, fy - 47 + bob, 4, 6);
    ctx.fillRect(px - 4, fy - 53 + bob, 6, 3);
    // 眼睛（按朝向）
    ctx.fillStyle = '#1b1730';
    if (this.facing > 0) {
      ctx.fillRect(px + 1, fy - 44 + bob, 2, 2);
      ctx.fillRect(px + 5, fy - 44 + bob, 2, 2);
    } else {
      ctx.fillRect(px - 6, fy - 44 + bob, 2, 2);
      ctx.fillRect(px - 2, fy - 44 + bob, 2, 2);
    }
    // 手臂（靠近画布窗口时伸向屏幕）
    ctx.fillStyle = '#4c5578';
    if (this.facing > 0) ctx.fillRect(px + 9, fy - 31 + bob, 5, 14);
    else ctx.fillRect(px - 14, fy - 31 + bob, 5, 14);
    ctx.fillStyle = '#e8c2a0';
    if (this.facing > 0) ctx.fillRect(px + 10, fy - 19 + bob, 5, 4);
    else ctx.fillRect(px - 15, fy - 19 + bob, 5, 4);

    // 暖灯叠加光
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(406, 124, 4, 406, 124, 190);
    const flick = 0.92 + 0.08 * Math.sin(t * 5.5);
    g.addColorStop(0, `rgba(255,190,110,${(0.22 * flick).toFixed(3)})`);
    g.addColorStop(0.45, `rgba(255,160,90,${(0.09 * flick).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    // 屏幕冷光
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g2 = ctx.createRadialGradient(322, 118, 4, 322, 118, 92);
    g2.addColorStop(0, 'rgba(110,190,255,0.12)');
    g2.addColorStop(1, 'rgba(110,190,255,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(220, 30, 210, 180);
    ctx.restore();
    // 暗角
    ctx.fillStyle = 'rgba(4,5,14,0.25)';
    ctx.fillRect(0, 0, W, 6);
    ctx.fillRect(0, H - 6, W, 6);
    ctx.fillRect(0, 0, 6, H);
    ctx.fillRect(W - 6, 0, 6, H);
    void touch;
    void a;
  }

  private renderDialogue(ctx: CanvasRenderingContext2D, a: Assets, touch: boolean): void {
    const d = this.dlg!;
    const line = d.lines[d.index]!;
    const x = 12;
    const y = 174;
    const w = 456;
    const h = 90;
    drawPanel(ctx, a.panel, x, y, w, h);
    drawText(ctx, line.speaker, x + 16, y + 8, 12, COLOR.gold, 'left', 700);
    const visible = line.text.slice(0, Math.floor(d.charT * 36));
    const lines = wrapText(ctx, line.text, w - 32, 12, 600);
    let ly = y + 26;
    let remaining = visible.length;
    for (const l of lines.slice(0, 4)) {
      const show = l.slice(0, Math.max(0, remaining));
      remaining -= l.length;
      drawText(ctx, show, x + 16, ly, 12, COLOR.text, 'left', 600);
      ly += 15;
    }
    const done = visible.length >= line.text.length;
    if (done && Math.floor(this.time * 3) % 2 === 0) {
      drawText(ctx, '▼', x + w - 18, y + h - 20, 12, COLOR.gold, 'center', 700);
    }
    drawText(ctx, touch ? '点击屏幕 / 交互键 继续' : 'E / 空格 / 点击 继续', x + w - 12, y + 9, 10, COLOR.textDim, 'right', 500, false);
  }

  private renderTransition(ctx: CanvasRenderingContext2D): void {
    const p = this.transT / this.transDur;
    const t = this.transT;
    // 黑底 + 密集故障条纹
    ctx.fillStyle = '#06070f';
    ctx.fillRect(0, 0, W, H);
    const inten = Math.min(1, p * 2.2);
    drawGlitch(ctx, inten, t * 6);
    // 跳动的色块
    for (let i = 0; i < 26; i++) {
      const seed = Math.sin(i * 51.3 + Math.floor(t * 20) * 7.7);
      const bx = Math.floor((seed * 0.5 + 0.5) * W);
      const by = Math.floor(((Math.abs(seed * 3.3) % 1) * H + t * 140 * (i % 3 + 1)) % H);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,95,210,0.7)' : i % 3 === 1 ? 'rgba(127,231,255,0.7)' : 'rgba(255,255,255,0.5)';
      ctx.fillRect(bx, by, 3 + (i % 4) * 3, 2 + (i % 2) * 2);
    }
    // 480×270 是「取景框」：每页画布 96×96 格，世界是 4×4 页（384×384 格）
    const glitchOff = Math.floor(Math.sin(t * 47) * 4);
    const showBig = p < 0.72;
    if (showBig) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = FONT_STACK.font(40, 900);
      const flick = Math.floor(t * 14) % 5 === 0;
      ctx.fillStyle = 'rgba(255,95,210,0.85)';
      ctx.fillText('480×270', W / 2 + 3 + glitchOff, 82 + (flick ? 2 : 0));
      ctx.fillStyle = 'rgba(127,231,255,0.85)';
      ctx.fillText('480×270', W / 2 - 3 - glitchOff, 82);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('480×270', W / 2, 82 + (flick ? -2 : 0));
      ctx.restore();
      if (Math.floor(t * 9) % 2 === 0) {
        drawText(ctx, '取 景 框   ·   第 一 页   ·   晨 星 镇', W / 2, 134, 11, '#7fe7ff', 'center', 700);
      }
      drawText(ctx, '取景框 480×270 · 每页 96×96 格 · 4×4 页 = 384×384 格', W / 2, 152, 10, '#ffd98a', 'center', 600);
      drawText(ctx, this.transSkipped ? '（已跳过序章 · 回放卡已补全）' : '画布正在把你吸进去……', W / 2, 170, 10, 'rgba(236,240,255,0.9)', 'center', 600);
    }
    if (p > 0.58) {
      drawFade(ctx, Math.min(1, (p - 0.58) / 0.3), '#04050c');
    }
  }
}

/** 终章裂隙闪回：现代房间的一角（暖灯 / 显示器里的画 / 数位板与手）——供终章对话期间叠画 */
export function drawModernInset(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, time: number): void {
  ctx.save();
  // 外框 + 暗角
  ctx.fillStyle = 'rgba(6,7,18,0.92)';
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.fillStyle = '#221d33';
  ctx.fillRect(x, y, w, h);
  // 墙面
  for (let ix = 0; ix < w; ix += 22) {
    ctx.fillStyle = ix % 44 === 0 ? '#262039' : '#201b30';
    ctx.fillRect(x + ix, y, 11, Math.floor(h * 0.62));
  }
  // 桌面
  ctx.fillStyle = '#5a3d2c';
  ctx.fillRect(x, y + h - Math.floor(h * 0.36), w, 5);
  // 窗（左上）
  ctx.fillStyle = '#3c2c3a';
  ctx.fillRect(x + 10, y + 10, Math.floor(w * 0.3), Math.floor(h * 0.4));
  ctx.fillStyle = '#101a40';
  ctx.fillRect(x + 14, y + 14, Math.floor(w * 0.3) - 8, Math.floor(h * 0.4) - 8);
  ctx.fillStyle = '#0b1024';
  for (let i = 0; i < 6; i++) {
    const bh = 8 + ((i * 7) % 14);
    ctx.fillRect(x + 16 + i * 9, y + h * 0.4 + 6 - bh, 7, bh);
    ctx.fillStyle = (i + Math.floor(time * 2)) % 3 === 0 ? '#ffd98a' : '#22305a';
    ctx.fillRect(x + 18 + i * 9, y + h * 0.4 + 8 - bh, 2, 2);
    ctx.fillStyle = '#0b1024';
  }
  // 显示器里的画
  const mx = x + Math.floor(w * 0.44);
  const my = y + Math.floor(h * 0.2);
  const mw = Math.floor(w * 0.34);
  const mh = Math.floor(h * 0.52);
  ctx.fillStyle = '#14121f';
  ctx.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
  ctx.fillStyle = '#101532';
  ctx.fillRect(mx, my, mw, mh);
  ctx.fillStyle = '#234a3c';
  ctx.fillRect(mx, my + mh - 10, mw, 10);
  ctx.fillStyle = '#3b4f86';
  ctx.fillRect(mx + 5, my + mh - 18, 12, 8);
  ctx.fillStyle = '#4e41a0';
  ctx.fillRect(mx + mw - 18, my + 8, 8, mh - 20);
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(mx + mw - 16, my + 5, 4, 4);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(mx + 8, my + mh - 15, 3, 3);
  // 数位板 + 手
  const tx = x + Math.floor(w * 0.16);
  const ty = y + h - Math.floor(h * 0.3);
  ctx.fillStyle = '#16182c';
  ctx.fillRect(tx, ty, 46, 20);
  ctx.fillStyle = '#2a3050';
  ctx.fillRect(tx + 3, ty + 3, 40, 14);
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(tx + 8, ty + 7, 8, 2);
  ctx.fillStyle = '#4c5578';
  ctx.fillRect(tx + 28, ty - 4, 26, 10);
  ctx.fillStyle = '#e8c2a0';
  ctx.fillRect(tx + 48, ty - 2, 16, 8);
  ctx.fillRect(tx + 58, ty + 3, 8, 4);
  // 暖灯
  ctx.fillStyle = '#f0c75a';
  ctx.fillRect(x + w - 26, y + Math.floor(h * 0.42), 16, 10);
  ctx.fillStyle = '#3b3550';
  ctx.fillRect(x + w - 20, y + Math.floor(h * 0.42) + 10, 4, Math.floor(h * 0.24));
  const g = ctx.createRadialGradient(x + w - 18, y + Math.floor(h * 0.48), 2, x + w - 18, y + Math.floor(h * 0.48), w * 0.7);
  g.addColorStop(0, 'rgba(255,190,110,0.22)');
  g.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  // 故障扫线
  for (let i = 0; i < 4; i++) {
    const gy = y + Math.floor((((Math.sin(time * 9 + i * 3.7) * 0.5 + 0.5) * h) | 0));
    ctx.fillStyle = i % 2 === 0 ? 'rgba(127,231,255,0.35)' : 'rgba(255,95,210,0.35)';
    ctx.fillRect(x + ((i * 37) % Math.max(1, w - 40)), gy, 30 + i * 8, 2);
  }
  ctx.restore();
}
