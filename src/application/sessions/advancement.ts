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
    const plan = session.progression.prepareExperience(amount);
    if (plan.levels && !session.vitals.levelUp(plan.levels)) return;
    plan.commit();
    for (let level = previous + 1; level <= previous + plan.levels; level++) {
      const extra = level === 2 ? ' · 被动「星辉护体」觉醒' : '';
      defer(() => session.addToast(`觉醒度提升！Lv.${level} · 获得 1 技能点（行囊「技能」页加点）${extra}`, COLOR.gold));
      defer(() => session.burst(p.x, p.y - 14, '#ffec9a', 20));
      defer(() => session.audio.play('levelup'));
    }
  }

  return { gainExp };
}
