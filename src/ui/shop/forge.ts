import type { PanelInput } from '../components/input';
import { RESOURCE, SOURCE, type Cost } from '../../economy';
import type { Assets } from '../../assets';
import { isWeave, clothingPatterns, patterns, weaves, COLOR, H, W, MAX_REFINE, type FORGE_ODDS } from '../../data';
import { drawInnerBox, drawPanel, drawText } from '../components/paint';

export const FORGE_UI = Object.freeze({ x: 34, y: 44, step: 28, w: 146, okX: 202, okY: 210, okW: 236, closeX: 382 } as const);
const pageSize = 9;
const pageButton = Object.freeze({ x: 190, y: 10, w: 174, h: 32 });
// The original nine shortcuts stay on page one. Keep pairs together on later pages.
function forgePage(sel:number,count:number){
  const pairsPerPage=3, size=pairsPerPage*2;
  const page=sel<pageSize?0:1+Math.floor((sel-pageSize)/size);
  const start=page===0?0:pageSize+(page-1)*size;
  const visible=Math.min(count-start,page===0?pageSize:size);
  const step=page===0?rowStep(visible):32;
  const pages=1+Math.ceil(Math.max(0,count-pageSize)/size);
  return {start,visible,step,page,pages,next:start+visible<count?start+visible:0};
}
const rowStep = (count: number) => count === 2 ? 44 : Math.min(FORGE_UI.step, Math.floor(196 / Math.max(1, count)));
export interface ForgeView {
  labels: readonly string[];
  sel: number;
  rows: readonly { name: string; need: number; have: number; source: string }[];
  tip: string;
  details: readonly string[];
  footer: string;
  error: string;
  reselect?: boolean;
  msg: string;
  touch: boolean;
}

type Material = keyof typeof RESOURCE;
type WeaponStats = Readonly<{ name: string; atkBonus: number; speed: number; crit: number }>;
export type ForgeFacts = Readonly<Omit<ForgeView, 'rows' | 'details' | 'footer'> & {
  budget?: Readonly<{ total: Readonly<Cost>; missing: Readonly<Cost> }>;
  cost: Readonly<Partial<Record<Material, number>>>;
  items: Readonly<Record<Material, number>>;
  weapon: WeaponStats | null;
  preview: Readonly<{ weave: import('../../data').ClothingPattern } | { next: WeaponStats; upgrade?: Readonly<{ before: WeaponStats | null; capped: boolean; equipped: boolean }> } | { goal: string; reward: string } | { odds: typeof FORGE_ODDS } | { temper: true } | { potions: number }>;
}>;

function compare(w: WeaponStats | null): string {
  return w ? `${w.name}  攻+${w.atkBonus}  速×${w.speed}  暴${Math.round(w.crit * 100)}%` : '无武器';
}

function budgetLine(budget: NonNullable<ForgeFacts['budget']>, temper: boolean) {
  const labels = { coin: '金', gel: '凝胶', ear: RESOURCE.ear, herb: RESOURCE.herb };
  const list = (cost: Readonly<Cost>) => (Object.keys(labels) as Material[])
    .filter(k => cost[k]).map(k => cost[k] + labels[k]).join(' ');
  const missing = list(budget.missing);
  return (temper ? '打造并升' : '升') + '至 +' + MAX_REFINE + ' 共需 ' + list(budget.total) +
    (missing ? ' · 缺 ' + missing : ' · 材料足够');
}

export function forgePreview({ cost, items, weapon, preview, budget, ...view }: ForgeFacts): ForgeView {
  const upgrade = 'next' in preview ? preview.upgrade : undefined;
  const rows = upgrade?.capped ? [] : (Object.keys(cost) as Material[]).map((key) => ({
    name: RESOURCE[key], need: cost[key]!, have: items[key], source: SOURCE[key],
  }));
  if('weave' in preview){
    if(!isWeave(preview.weave)){
      const item=clothingPatterns[preview.weave];
      return {...view,rows,details:[item.name,item.slot==='coat'?'上装':'下装'],footer:'随机词条 · 制成后到装备页穿戴'};
    }
    const item=weaves[preview.weave],p=patterns[item.skill];
    return {...view,rows,details:[p.name+' · '+item.effect,
      '配'+(item.slot==='coat'?p.legs:p.coat)+' · '+p.pair],
      footer:'随机词条 · 制成后到装备页穿戴 · 同款不叠加'};
  }
  const details = 'odds' in preview
    ? [Object.entries(preview.odds).map(([quality, chance]) => quality + chance + '%').join('  '),
      '依次 0 / 1 / 2 / 3 / 3 条 · 传奇固定满值']
    : 'temper' in preview
    ? ['Ⅰ、Ⅱ、Ⅲ 阶各占 1/3，可重复', '新枪 +0 放入行囊 · 保留当前装备']
    : 'goal' in preview
    ? [preview.reward, '在池岸安放后领取 · 名钉唯一，不可改铸']
    : 'next' in preview && upgrade
      ? [upgrade.before ? '当前目标：' + compare(upgrade.before) : '当前目标：未持有',
        !upgrade.before ? '先取得该武器' : upgrade.capped ? '已满级 · 无下一等级' : '强化后：' + compare(preview.next)]
      : [compare(weapon), 'next' in preview ? '→ ' + compare(preview.next) : `药水库存 ${preview.potions} → ${preview.potions + 1}`];
  const footer = 'odds' in preview
    ? '攻击 +1/2 · 攻速 +0.04/0.08（传奇 +0.10）· 暴击 +3%/6% · 强化保留词条'
    : budget && ('temper' in preview || upgrade?.equipped)
    ? budgetLine(budget, 'temper' in preview)
    : 'temper' in preview
    ? '打造后放入行囊，保留当前装备 · 在装备页比较'
    : 'goal' in preview
    ? `${preview.goal || '接到清剿后，找格伦'} · 预览不消耗材料`
    : upgrade?.capped ? '已满级 · 不会消耗材料'
    : upgrade && !upgrade.before ? '先取得目标武器 · 预览不消耗材料'
    : upgrade && !upgrade.equipped && weapon
      ? `现装备：${weapon.name} · 成功后切换至目标武器 · 预览不消耗材料`
      : 'next' in preview && !upgrade ? '购买后自动装备 · 预览不扣铜币'
      : upgrade ? '强化后自动装备 · 预览不消耗材料' : '确认后才消耗材料';
  return { ...view, rows, details, footer };
}

export function drawForge(ctx: CanvasRenderingContext2D, assets: Assets, v: ForgeView): void {
  const f = FORGE_UI;
  ctx.fillStyle = 'rgba(6,8,24,.76)';
  ctx.fillRect(0, 0, W, H);
  drawPanel(ctx, assets.panel, 20, 8, 440, 254);
  drawText(ctx, '格伦的熔炉', f.x, 17, 15, COLOR.gold, 'left', 800);
  const {start,visible:count,step,page,pages,next}=forgePage(v.sel,v.labels.length);
  const visible = v.labels.slice(start, start + count);
  if (v.labels.length > pageSize) {
    const b = pageButton;
    drawInnerBox(ctx,b.x,b.y,b.w,b.h,0.95);
    const title = (next?'共鸣衣裤':'返回常规')+' '+(page+1)+'/'+pages;
    drawText(ctx,title + (v.touch ? '  ›' : '  [D]'),b.x+b.w/2,19,12,COLOR.cyan,'center',700);
  } else drawText(ctx, v.touch ? '点配方预览，再点确认' : `1–${Math.min(9,v.labels.length)} / W S 预览 · Enter 确认`, 250, 20, 10, COLOR.textDim, 'center', 600);
  drawInnerBox(ctx, f.closeX, 12, 64, 26);
  drawText(ctx, v.touch ? '关闭' : 'Esc 离开', f.closeX + 32, 19, 11, COLOR.text, 'center', 700);

  visible.forEach((label, local) => {
    const i = start + local;
    const y = f.y + local * step;
    const textY = y + Math.max(6, Math.floor((step - 14) / 2));
    drawInnerBox(ctx, f.x, y, f.w, step - 2, i === v.sel ? 0.95 : 0.45);
    if (i === v.sel) {
      ctx.fillStyle = COLOR.gold;
      ctx.fillRect(f.x, y, 3, step - 2);
    }
    drawText(ctx, String(local + 1), f.x + 11, textY, 11, (i === 5 || i === 6) ? '#ddaaff' : COLOR.cyan);
    drawText(ctx, label, f.x + 28, textY, 11, i === v.sel ? COLOR.gold : COLOR.text);
  });
  drawInnerBox(ctx, 188, 44, 258, 162, 0.6);
  drawText(ctx, v.tip, 200, 51, 11, COLOR.gold);
  v.details.forEach((line, i) => drawText(ctx, line, 200, 69 + 15 * i, 10, i ? COLOR.cyan : COLOR.text));
  ctx.fillStyle = '#494969';
  ctx.fillRect(200, 103, 234, 1);
  drawText(ctx, '费用', 200, 110, 10, COLOR.textDim);
  drawText(ctx, '持有 / 本次', 295, 110, 10, COLOR.textDim, 'center');
  drawText(ctx, '来源', 356, 110, 10, COLOR.textDim);
  if (!v.rows.length) drawText(ctx, '无进一步强化材料', 200, 128, 11, COLOR.textDim);
  v.rows.forEach((r, i) => {
    const y = 128 + i * 18;
    drawText(ctx, r.name, 200, y, 11, COLOR.text);
    drawText(ctx, `${r.have} / ${r.need}`, 295, y, 11, r.have < r.need ? '#ff9480' : COLOR.green, 'center');
    drawText(ctx, r.source, 356, y, 10, COLOR.textDim);
  });
  drawText(ctx, v.error || (v.labels[v.sel]?.startsWith('购买') ? '铜币足够' : '本次材料齐全'), 200, 187, 10, v.error ? '#ffb29a' : COLOR.green);
  drawInnerBox(ctx, f.okX, f.okY, f.okW, 28, 0.85);
  const disabled = v.error || v.reselect;
  ctx.strokeStyle = disabled ? '#68667e' : COLOR.gold;
  ctx.strokeRect(f.okX + 0.5, f.okY + 0.5, f.okW - 1, 27);
  const confirm = v.reselect ? '再次打造请重选配方' : v.error ? '暂不可用' : '确认 · ' + v.labels[v.sel];
  drawText(ctx, confirm, 320, 217, 12, disabled ? COLOR.textDim : COLOR.gold, 'center', 700);
  drawText(ctx, v.msg || v.footer, W / 2, 244, 10, v.msg ? COLOR.cyan : COLOR.textDim, 'center');
}

export function forgeIntent(
  sel: number, count: number, { click, pressed }: PanelInput,
): 'close' | 'confirm' | number | null {
  const f = FORGE_UI;
  const hit = (x: number, y: number, w: number, h: number) =>
    click && click.x >= x && click.x < x + w && click.y >= y && click.y < y + h;
  if (pressed('escape') || pressed('e') || hit(f.closeX, 12, 64, 26)) return 'close';
  const {start,visible,step,next}=forgePage(sel,count);
  const b = pageButton;
  if (count > pageSize && (pressed('d') || hit(b.x,b.y,b.w,b.h)))
    return next;
  for (let i = 0; i < visible; i++) {
    if (pressed(String(i + 1)) || hit(f.x, f.y + i * step, f.w, step)) return start+i;
  }
  if (count <= 0) return null;
  if (pressed('w') || pressed('arrowup')) return (sel + count - 1) % count;
  if (pressed('s') || pressed('arrowdown')) return (sel + 1) % count;
  if (sel >= 0 && sel < count && (pressed('enter') || hit(f.okX, f.okY, f.okW, 28))) return 'confirm';
  return null;
}
