import { sessionPort } from './ports';
import { present } from './battleFeedback';
import { COLOR } from '../../data';

export const advancementPort = sessionPort(
  ['player', 'progression', 'audio', 'addToast', 'vitals', 'burst'],
  [],
);

export function createAdvancement(
  session: ReturnType<typeof advancementPort>,
) {
  function gainExp(amount: number, defer = present): void {
    const p = session.player;
    const previous = p.level;
    const before = p.growth;
    const plan = session.progression.prepareExperience(amount);
    if (plan.levels && !session.vitals.levelUp(plan.levels)) return;
    plan.commit();
    if (!plan.levels) return;
    // One award can cross several levels. Its actual change in practice is shown just once.
    const after = p.growth;
    const changes = before && after ? (['weapon','spell','guard'] as const).map((key,i) => {
      const delta = after[key] - before[key];
      if (!delta) return '';
      return ' · ' + ['武技','施法','防守'][i] + (delta > 0 ? ' +' : ' ') + delta;
    }).join('') : '';
    for (let level = previous + 1; level <= previous + plan.levels; level++) {
      const growth = level === previous + plan.levels ? changes : '';
      const extra = level === 2 ? ' · 格伦与露娜可教新招 · 星辉护体等' : level === 3 ? ' · 找露娜学习冰环' : '';
      defer(() => session.addToast('Lv.' + level + ' · 技能点 +1' + growth + extra, COLOR.gold));
      defer(() => session.burst(p.x, p.y - 14, '#ffec9a', 20));
      defer(() => session.audio.play('levelup'));
    }
  }

  return { gainExp };
}
