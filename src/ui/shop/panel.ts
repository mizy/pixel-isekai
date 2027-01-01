import type { PanelInput } from '../components/input';
import type { Assets } from '../../assets';
import { COLOR, CONTROL_ICONS, H, W } from '../../data';
import { drawInnerBox, drawPanel, drawText } from '../components/paint';
import { drawIcon } from '../../assets';
import { POTION_PRICE, SELL_PRICES } from '../../economy';

export const SHOP_UI = Object.freeze({ px: 70, py: 38, pw: 340, ph: 196, rowY0: 88, rowStep: 27, rowH: 25 } as const);

export interface ShopView {
  npcName: string;
  line: string;
  coin: number;
  potion: number;
  gel: number;
  ear: number;
  herb: number;
  msg: string;
  /** 触屏模式：隐藏数字键标记，提示改为点击行交易 */
  touch?: boolean;
}

const shopRows = [
  { key: '1', item: 'potion', icon: CONTROL_ICONS.potion, label: '购买 回复药水', price: `${POTION_PRICE} 铜币` },
  { key: '2', item: 'gel', icon: 8, label: '出售 史莱姆凝胶', price: `+${SELL_PRICES.gel} 铜币` },
  { key: '3', item: 'ear', icon: 9, label: '出售 哥布林耳', price: `+${SELL_PRICES.ear} 铜币` },
  { key: '4', item: 'herb', icon: 7, label: '出售 月光草', price: `+${SELL_PRICES.herb} 铜币` },
] as const;

// ---------- 行商交易面板 ----------
export function drawShopPanel(ctx: CanvasRenderingContext2D, a: Assets, view: ShopView, _time: number): void {
  ctx.fillStyle = 'rgba(5,7,18,0.78)';
  ctx.fillRect(0, 0, W, H);
  const { px, py, pw, ph, rowY0, rowStep, rowH } = SHOP_UI;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, `行商交易 · ${view.npcName}`, W / 2, py + 8, 15, COLOR.gold, 'center', 800);
  drawText(ctx, view.line, W / 2, py + 29, 10, '#f0ecfa', 'center', 500);
  drawText(ctx, `铜币 ${view.coin}`, px + pw - 16, py + 29, 10, COLOR.gold, 'right', 700);
  ctx.fillStyle = 'rgba(240,199,90,0.32)';
  ctx.fillRect(px + 16, py + 44, pw - 32, 1);
  shopRows.forEach((r, i) => {
    const iy = rowY0 + i * rowStep;
    drawInnerBox(ctx, px + 14, iy, pw - 28, rowH, 0.58);
    if (!view.touch) drawText(ctx, `[${r.key}]`, px + 20, iy + 7, 10, COLOR.cyan, 'left', 700);
    drawIcon(ctx, a.icons, r.icon, view.touch ? px + 24 : px + 46, iy + 4);
    drawText(ctx, r.label, px + 68, iy + 6, 11, COLOR.text, 'left', 700);
    drawText(ctx, `现有 ×${view[r.item]}`, px + pw - 86, iy + 8, 10, COLOR.textDim, 'right', 500);
    drawText(ctx, r.price, px + pw - 20, iy + 6, 11, COLOR.gold, 'right', 700);
  });
  const msg = view.msg || (view.touch ? '点商品行交易 · 点击面板外离开' : '按 1 买药水 · 2/3/4 出售素材 · E / Esc 离开');
  drawText(ctx, msg, W / 2, py + ph - 22, 10, view.msg ? '#fff2b0' : COLOR.textDim, 'center', view.msg ? 700 : 500);
}

export function shopIntent({ pressed, click }: PanelInput): 'close' | (typeof shopRows)[number]['item'] | null {
  const { px, py, pw, ph, rowY0, rowStep, rowH } = SHOP_UI;
  if (pressed('escape') || pressed('p') || pressed('e') ||
      (click && (click.x < px || click.x > px + pw || click.y < py || click.y > py + ph))) return 'close';
  for (const [i, row] of shopRows.entries()) {
    const y = rowY0 + i * rowStep;
    if (pressed(row.key) ||
        (click && click.x >= px + 14 && click.x <= px + pw - 14 && click.y >= y && click.y < y + rowH))
      return row.item;
  }
  return null;
}
