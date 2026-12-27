import { drawIcon, type Assets } from '../../assets';
import { COLOR } from '../../data';
import { drawInnerBox, drawText } from '../components/paint';
import { INV_UI, type InventoryView } from '../inventory/view';

export const equipmentRows = 5;
export const rowStep = 29;
export const rowHeight = 27;
export const targetWidth = 62;

export function drawEquipment(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  view: Readonly<Pick<InventoryView, 'equips' | 'skillSel' | 'stats'>>,
) {
  const { cx, cy, cw } = INV_UI;
  // 装备页 + 属性汇总（武器/时装可点击或 Enter 购买/切换）
  view.equips.slice(0, equipmentRows).forEach((eq, i) => {
    const iy = cy + i * rowStep;
    const selRow = view.skillSel === i;
    drawInnerBox(ctx, cx, iy, cw, rowHeight, eq.equipped ? 0.62 : selRow ? 0.58 : 0.44);
    if (selRow) {
      ctx.strokeStyle = 'rgba(240,199,90,0.65)';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx + 0.5, iy + 0.5, cw - 1, 26);
    }
    drawIcon(ctx, a.icons, eq.icon, cx + 10, iy + 6);
    drawText(ctx, eq.slot, cx + 32, iy + 8, 10, COLOR.gold, 'left', 700);
    drawText(
      ctx,
      eq.name,
      cx + 76,
      iy + 2,
      11,
      eq.equipped ? COLOR.text : 'rgba(222,226,240,0.92)',
      'left',
      700,
    );
    if (eq.slot === '武器' && eq.equipped) drawInnerBox(ctx, cx + cw - targetWidth, iy, targetWidth, rowHeight, 0.85);
    const status =
      eq.slot === '武器' && eq.equipped
        ? '换目标'
        : eq.equipped
          ? eq.slot === '时装'
            ? '着装'
            : '已装备'
          : eq.slot === '武器'
            ? '点击购买/切换'
            : eq.slot === '时装'
              ? '点击切换'
              : eq.slot === '已换下' || eq.slot === '已收纳'
                ? '收在行囊'
                : eq.slot === '未获得'
                  ? '未获得'
                  : '未持有';
    drawText(
      ctx,
      status,
      cx + cw - 10,
      iy + 4,
      10,
      eq.equipped
        ? COLOR.cyan
        : eq.slot === '武器' || eq.slot === '时装'
          ? '#ffe89a'
          : eq.slot === '已换下' || eq.slot === '已收纳'
            ? '#c9b8ff'
            : '#9aa2c4',
      'right',
      700,
    );
    drawText(ctx, eq.desc, cx + 76, iy + 15, 10, COLOR.textDim, 'left', 500, false);
  });
  const sy = 204;
  drawInnerBox(ctx, cx, sy, cw, 34, 0.58);
  view.stats.forEach((st, i) => {
    const sx = cx + 12 + i * 96;
    if (i === 2) drawInnerBox(ctx, sx-8, sy, 92, 34, 0.85);
    drawText(ctx, st.label, sx, sy + 3, 10, COLOR.textDim, 'left', 500, false);
    drawText(ctx, st.value, sx, sy + 16, 12, COLOR.text, 'left', 700, false);
  });
}
