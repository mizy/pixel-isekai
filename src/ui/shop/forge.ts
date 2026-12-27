import type { PanelInput } from '../components/input';
import { RESOURCE, SOURCE } from '../../economy';
import type { Assets } from '../../assets';
import { COLOR, H, W } from '../../data';
import { drawInnerBox, drawPanel, drawText } from '../components/paint';

export const FORGE_UI = Object.freeze({ x: 34, y: 44, step: 28, w: 146, okX: 202, okY: 210, okW: 236, closeX: 382 } as const);
const rowStep = (count: number) => Math.min(FORGE_UI.step, Math.floor(196 / Math.max(1, count)));
export interface ForgeView {
  labels: readonly string[];
  sel: number;
  rows: readonly { name: string; need: number; have: number; source: string }[];
  tip: string;
  details: readonly string[];
  footer: string;
  error: string;
  msg: string;
  touch: boolean;
}

type Material = keyof typeof RESOURCE;
type WeaponStats = Readonly<{ name: string; atkBonus: number; speed: number; crit: number }>;
export type ForgeFacts = Readonly<Omit<ForgeView, 'rows' | 'details' | 'footer'> & {
  cost: Readonly<Partial<Record<Material, number>>>;
  items: Readonly<Record<Material, number>>;
  weapon: WeaponStats | null;
  preview: Readonly<{ next: WeaponStats; upgrade?: Readonly<{ before: WeaponStats | null; capped: boolean; equipped: boolean }> } | { goal: string; reward: string } | { potions: number }>;
}>;

function compare(w: WeaponStats | null): string {
  return w ? `${w.name}  攻+${w.atkBonus}  速×${w.speed}  暴${Math.round(w.crit * 100)}%` : '无武器';
}

export function forgePreview({ cost, items, weapon, preview, ...view }: ForgeFacts): ForgeView {
  const upgrade = 'next' in preview ? preview.upgrade : undefined;
  const rows = upgrade?.capped ? [] : (Object.keys(cost) as Material[]).map((key) => ({
    name: RESOURCE[key], need: cost[key]!, have: items[key], source: SOURCE[key],
  }));
  const details = 'goal' in preview
    ? [preview.reward, '守住池岸夜潮后领取 · 名钉唯一，不可改铸']
    : 'next' in preview && upgrade
      ? [upgrade.before ? '当前目标：' + compare(upgrade.before) : '当前目标：未持有',
        !upgrade.before ? '先取得该武器' : upgrade.capped ? '已满级 · 无下一等级' : '强化后：' + compare(preview.next)]
      : [compare(weapon), 'next' in preview ? '→ ' + compare(preview.next) : `药水库存 ${preview.potions} → ${preview.potions + 1}`];
  const footer = 'goal' in preview
    ? `${preview.goal || '接到清剿后，找格伦'} · 预览不消耗材料`
    : upgrade?.capped ? '已满级 · 不会消耗材料'
    : upgrade && !upgrade.before ? '先取得目标武器 · 预览不消耗材料'
    : upgrade && !upgrade.equipped && weapon
      ? `现装备：${weapon.name} · 成功后切换至目标武器 · 预览不消耗材料`
      : '锻造和强化后自动装备 · 离开预览不消耗材料';
  return { ...view, rows, details, footer };
}

export function drawForge(ctx: CanvasRenderingContext2D, assets: Assets, v: ForgeView): void {
  const f = FORGE_UI;
  ctx.fillStyle = 'rgba(6,8,24,.76)';
  ctx.fillRect(0, 0, W, H);
  drawPanel(ctx, assets.panel, 20, 8, 440, 254);
  drawText(ctx, '格伦的熔炉', f.x, 17, 15, COLOR.gold, 'left', 800);
  drawText(ctx, v.touch ? '点配方预览，再点确认' : `1–${Math.min(9,v.labels.length)} / W S 预览 · Enter 确认`, 250, 20, 10, COLOR.textDim, 'center', 600);
  drawInnerBox(ctx, f.closeX, 12, 64, 26);
  drawText(ctx, v.touch ? '关闭' : 'Esc 离开', f.closeX + 32, 19, 11, COLOR.text, 'center', 700);
  const step = rowStep(v.labels.length);
  v.labels.forEach((label, i) => {
    const y = f.y + i * step;
    drawInnerBox(ctx, f.x, y, f.w, step - 2, i === v.sel ? 0.95 : 0.45);
    if (i === v.sel) {
      ctx.fillStyle = COLOR.gold;
      ctx.fillRect(f.x, y, 3, step - 2);
    }
    drawText(ctx, String(i + 1), f.x + 11, y + 6, 11, (i === 5 || i === 6) ? '#ddaaff' : COLOR.cyan);
    drawText(ctx, label, f.x + 28, y + 6, 11, i === v.sel ? COLOR.gold : COLOR.text);
  });
  drawInnerBox(ctx, 188, 44, 258, 162, 0.6);
  drawText(ctx, v.tip, 200, 51, 11, COLOR.gold);
  v.details.forEach((line, i) => drawText(ctx, line, 200, 69 + 15 * i, 10, i ? COLOR.cyan : COLOR.text));
  ctx.fillStyle = '#494969';
  ctx.fillRect(200, 103, 234, 1);
  drawText(ctx, '材料', 200, 110, 10, COLOR.textDim);
  drawText(ctx, '持有 / 所需', 295, 110, 10, COLOR.textDim, 'center');
  drawText(ctx, '来源', 356, 110, 10, COLOR.textDim);
  if (!v.rows.length) drawText(ctx, '无进一步强化材料', 200, 128, 11, COLOR.textDim);
  v.rows.forEach((r, i) => {
    const y = 128 + i * 18;
    drawText(ctx, r.name, 200, y, 11, COLOR.text);
    drawText(ctx, `${r.have} / ${r.need}`, 295, y, 11, r.have < r.need ? '#ff9480' : COLOR.green, 'center');
    drawText(ctx, r.source, 356, y, 10, COLOR.textDim);
  });
  drawText(ctx, v.error || '材料齐全', 200, 187, 10, v.error ? '#ffb29a' : COLOR.green);
  drawInnerBox(ctx, f.okX, f.okY, f.okW, 28, 0.85);
  ctx.strokeStyle = v.error ? '#68667e' : COLOR.gold;
  ctx.strokeRect(f.okX + 0.5, f.okY + 0.5, f.okW - 1, 27);
  drawText(ctx, v.error ? '暂不可制作' : '确认 · ' + v.labels[v.sel], 320, 217, 12, v.error ? COLOR.textDim : COLOR.gold, 'center', 700);
  drawText(ctx, v.msg || v.footer, W / 2, 244, 10, v.msg ? COLOR.cyan : COLOR.textDim, 'center');
}

export function forgeIntent(
  sel: number, count: number, { click, pressed }: PanelInput,
): 'close' | 'confirm' | number | null {
  const f = FORGE_UI;
  const hit = (x: number, y: number, w: number, h: number) =>
    click && click.x >= x && click.x < x + w && click.y >= y && click.y < y + h;
  if (pressed('escape') || pressed('e') || hit(f.closeX, 12, 64, 26)) return 'close';
  for (let i = 0; i < count; i++) {
    if (pressed(String(i + 1)) || hit(f.x, f.y + i * rowStep(count), f.w, rowStep(count))) return i;
  }
  if (count <= 0) return null;
  if (pressed('w') || pressed('arrowup')) return (sel + count - 1) % count;
  if (pressed('s') || pressed('arrowdown')) return (sel + 1) % count;
  if (sel >= 0 && sel < count && (pressed('enter') || hit(f.okX, f.okY, f.okW, 28))) return 'confirm';
  return null;
}
