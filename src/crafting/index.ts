import { quoteAction, type Action, type Economy } from '../economy';
export const RECIPES: readonly { label: string; action: Action; tip: string }[] = Object.freeze([
  { label: '炼制 · 回复药水', action: { kind: 'brew' }, tip: '恢复 40 生命 · 可重复炼制' },
  { label: '锻造 · 铁剑', action: { kind: 'forge', id: 'iron_sword' }, tip: '重刃 · 击退强，第三击破阵' },
  {
    label: '锻造 · 疾风双刃',
    action: { kind: 'forge', id: 'gale_dualblade' },
    tip: '轻刃 · 连击快，暴击率高',
  },
  { label: '强化 · 铁剑', action: { kind: 'upgrade', id: 'iron_sword' }, tip: '每级攻击 +2 · 上限 +2 级' },
  {
    label: '强化 · 疾风双刃',
    action: { kind: 'upgrade', id: 'gale_dualblade' },
    tip: '每级暴击 +8% · 上限 +2 级',
  },
  {
    label: '渡口 · 引路灯',
    action: { kind: 'story', branch: 'light' },
    tip: '救旅人，失去名字 · 获旅人靴与药水',
  },
  {
    label: '渡口 · 刻名碑',
    action: { kind: 'story', branch: 'stone' },
    tip: '留名字，渡口无灯 · 获星辉护符与墨',
  },
]);

export function planCraft(economy: Economy, index: number) {
  const recipe = Number.isInteger(index) ? RECIPES[index] : undefined;
  if (!recipe) throw new RangeError('Unknown recipe');
  return { ...recipe, quote: quoteAction(economy, recipe.action) };
}
