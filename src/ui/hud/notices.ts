import type { Assets } from '../../assets';
import type { Toast } from '../../data';
import { drawPanel, drawText, textWidth, wrapMeasuredText } from '../components/paint';

export interface BannerView {
  title: string;
  sub: string;
  alpha: number;
}

export type HudNoticeFacts = Readonly<{
  scene: 'map' | 'dungeon';
  touch: boolean;
  trackerVisible?: boolean;
  prompt?: string | null;
  portrait?: Readonly<{ height: number; hudTop: number }>;
  warning?: Readonly<Rect>;
  hero?: Readonly<{ x: number; y: number }>;
  banner?: Readonly<BannerView> | null;
  thought?: Readonly<{ text: string; t: number }> | null;
  toasts: readonly Readonly<Toast>[];
  visibleText?: readonly string[];
  boss?: Readonly<{ name: string; phase: number }> | null;
  time?: number;
}>;

type Measure = (text: string, size: number, weight: number) => number;
type Row = Readonly<{ text: string; size: number; weight: number; color: string }>;
type Rect = { x: number; y: number; w: number; h: number };
export type HudNotice = Readonly<Rect & {
  kind: 'banner' | 'thought' | 'toast';
  alpha: number;
  rows: readonly Row[];
}>;

// HUD 坐标。横屏中心 [166,338) × [94,180) 留给战斗，竖屏上限随实际视口变化。
function lanes(f: HudNoticeFacts): Rect[] {
  const topEnd = f.portrait ? Math.floor(f.portrait.height * 0.4 - f.portrait.hudTop) : 94;
  const dungeon = f.scene === 'dungeon';
  const x = f.touch ? 160 : 186;
  // 竖屏状态条下缘为 50 × 1.45，给提示留出间距。
  const tall = f.touch && f.portrait && !dungeon;
  const y = tall ? 78 : dungeon ? 52 : f.touch ? 50 : 36;
  const right = dungeon ? 474 : f.touch ? 374 : 338;
  const sideY = tall ? 78 : f.touch ? 48 : dungeon ? 70 : 118;
  const areas = [
    { x, y, w: right - x, h: topEnd - y },
    { x: 6, y: sideY, w: f.touch ? 150 : 156, h: (f.touch ? 116 : 180) - sideY },
  ];
  if (f.trackerVisible) areas.pop();
  if (!f.touch && !f.portrait && !f.prompt)
    areas.push({ x: 148, y: 184, w: right - 148, h: 58 });

  // 相机在地图边缘停止跟随时，保留角色脚点上下的空间。
  const hero = f.hero;
  if (hero) {
    for (const area of areas) {
      if (hero.x + 32 <= area.x || hero.x - 32 >= area.x + area.w) continue;
      const end = area.y + area.h;
      const above = Math.floor(hero.y - 40);
      const below = Math.ceil(hero.y + 24);
      if (above >= end || below <= area.y) continue;
      if (above - area.y >= end - below) area.h = above - area.y;
      else Object.assign(area, { y: below, h: end - below });
    }
  }
  const danger = f.warning;
  return areas.filter(a => a.h >= 20 && (!danger || a.x + a.w <= danger.x || danger.x + danger.w <= a.x ||
    a.y + a.h <= danger.y || danger.y + danger.h <= a.y));
}

export function bossLabels({ name, phase }: Readonly<{ name: string; phase: number }>) {
  return {
    title: `${name} · 第 ${phase} 阶段`,
    hint: phase === 1 ? '避开重砸' : phase === 2 ? '碎石弹幕 · 召唤亲卫' : '狂暴 · 蓄力冲锋',
  };
}

const key = (s: string) => s.replace(/\s+/gu, '');
function priority(s: string) {
  if (/首领|boss|阶段|狂暴|重砸|冲锋|弹幕/i.test(s)) return 2;
  return /剧情|主线|定稿|「|……/.test(s) ? 1 : 0;
}

function messages(f: HudNoticeFacts) {
  const seen = new Set([...(f.visibleText ?? []), f.prompt ?? ''].map(key));
  if (f.scene === 'dungeon' && f.boss) {
    const { title, hint } = bossLabels(f.boss);
    seen.add(key(title));
    seen.add(key(hint));
  }
  const result: Array<Pick<HudNotice, 'kind' | 'alpha' | 'rows'>> = [];
  function take(text: string) {
    const id = key(text);
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  }
  const banner = f.banner;
  if (banner && banner.alpha > 0.01) {
    const rows: Row[] = [];
    if (take(banner.title)) rows.push({ text: banner.title, size: 14, weight: 800, color: '#ffe89a' });
    if (take(banner.sub)) rows.push({ text: banner.sub, size: 10, weight: 600, color: '#f0ecfa' });
    if (rows.length) result.push({ kind: 'banner', alpha: Math.min(1, banner.alpha), rows });
  }
  const thought = f.thought;
  if (thought && thought.t > 0 && take(thought.text)) {
    result.push({
      kind: 'thought', alpha: Math.min(1, thought.t / 0.4),
      rows: [{ text: thought.text, size: 10, weight: 700, color: '#e6f5ff' }],
    });
  }
  const latest = [...f.toasts].reverse().filter((t) => t.t > 0 && take(t.text));
  latest.sort((a, b) => priority(b.text) - priority(a.text));
  for (const t of latest) {
    result.push({
      kind: 'toast', alpha: Math.min(1, t.t / 0.35),
      rows: [{ text: t.text, size: 10, weight: 600, color: t.color }],
    });
  }
  return result;
}

const rowHeight = (row: Row) => row.size + (row.size === 14 ? 6 : 3);

export function hudNotices(f: HudNoticeFacts, measure: Measure): readonly HudNotice[] {
  if (!f.banner && !f.thought && !f.toasts.length) return [];
  const areas = lanes(f);
  const notices: HudNotice[] = [];
  for (const message of messages(f)) {
    const padding = message.kind === 'banner' ? 12 : 7;
    let best: { area: Rect; pages: Row[][] } | undefined;
    for (const area of areas) {
      if (area.h < padding + rowHeight(message.rows[0]!)) continue;
      const rows = message.rows.flatMap((r) =>
        wrapMeasuredText(r.text, area.w - 20, (s) => measure(s, r.size, r.weight))
          .map((text) => ({ ...r, text })));
      const pages: Row[][] = [[]];
      let height = padding;
      for (const row of rows) {
        if (height + rowHeight(row) > area.h) {
          pages.push([]);
          height = padding;
        }
        pages[pages.length - 1]!.push(row);
        height += rowHeight(row);
      }
      if (!best || pages.length < best.pages.length) best = { area, pages };
      if (pages.length === 1) break;
    }
    if (!best) continue;
    const { area, pages } = best;
    const rows = pages[Math.floor((f.time ?? 0) / 1.2) % pages.length]!;
    const h = rows.reduce((sum, row) => sum + rowHeight(row), padding);
    const w = message.kind === 'banner' ? area.w :
      Math.ceil(Math.max(...rows.map((r) => measure(r.text, r.size, r.weight)))) + 20;
    notices.push({ ...message, rows, x: area.x + Math.floor((area.w - w) / 2), y: area.y, w, h });
    area.y += h + 3;
    area.h -= h + 3;
  }
  return notices;
}

export function drawHudNotices(ctx: CanvasRenderingContext2D, a: Pick<Assets, 'panel'>, facts: HudNoticeFacts) {
  const view = hudNotices(facts, (s, size, weight) => textWidth(ctx, s, size, weight));
  for (const notice of view) paintNotice(ctx, notice, a.panel);
}

function paintNotice(ctx: CanvasRenderingContext2D, notice: HudNotice, panel?: HTMLImageElement) {
  const { x, y, w, h, kind, rows } = notice;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * notice.alpha;
  if (kind === 'banner' && panel) {
    drawPanel(ctx, panel, x, y, w, h);
  } else {
    ctx.fillStyle = kind === 'thought' ? 'rgba(10,11,26,0.9)' : 'rgba(10,11,26,0.86)';
    ctx.fillRect(x, y, w, h);
    if (kind === 'thought') {
      ctx.fillStyle = 'rgba(192,214,255,0.8)';
      ctx.fillRect(x, y, w, 1);
      ctx.fillRect(x, y + h - 1, w, 1);
    } else {
      ctx.fillStyle = 'rgba(240,199,90,0.55)';
      ctx.fillRect(x, y, 2, h);
      ctx.fillRect(x + w - 2, y, 2, h);
    }
  }
  let lineY = y + (kind === 'banner' ? 6 : 4);
  for (const [i, row] of rows.entries()) {
    drawText(ctx, row.text, x + w / 2, lineY, row.size, row.color, 'center', row.weight, kind !== 'thought');
    lineY += rowHeight(row);
    if (row.size === 14 && rows[i + 1]?.size === 10) {
      ctx.fillStyle = 'rgba(240,199,90,0.38)';
      ctx.fillRect(x + 12, lineY - 3, w - 24, 1);
    }
  }
  ctx.globalAlpha = prev;
}

// 保留单独绘制入口，场景统一调用 drawHudNotices。
export function drawBanner(ctx: CanvasRenderingContext2D, a: Assets, banner: BannerView): void {
  drawHudNotices(ctx, a, { scene: 'map', touch: false, banner, toasts: [] });
}

export function drawToasts(ctx: CanvasRenderingContext2D, toasts: Toast[], combat = false): void {
  const view = hudNotices({ scene: 'map', touch: false, toasts: combat ? toasts.slice(-1) : toasts },
    (s, size, weight) => textWidth(ctx, s, size, weight));
  for (const notice of view) paintNotice(ctx, notice);
}
