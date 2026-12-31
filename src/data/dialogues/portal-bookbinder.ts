import type { NpcSpawn } from '../characters/actors';
import { freezeData } from '../schemas/catalog';
import type { ValleyChoice } from '../maps/valley';

// Existing approach outside the portal radius. Shared portrait is temporary;
// the Animate 2D workbench owns any new character art and motions.
export const PORTAL_BOOKBINDER = freezeData({ id: 'portal_bookbinder', name: '装帧师·佑岚',
  sprite: 'villager', portrait: 19, tx: 181, tz: 145, wander: false, range: 0, speed: 0 } as const satisfies NpcSpawn);

export type BookbinderFacts = Readonly<{ opened: boolean; crossed: boolean; choice?: ValleyChoice;
  bridge: boolean; guard: boolean; knight: boolean; self: boolean; ending?: string }>;

/** The return conversation reads the original saved decisions, but has no
 * authority to choose an ending or write, pay, or unlock anything. */
export function bookbinderDialogue(f: BookbinderFacts): readonly string[] {
  const first = '我是佑岚，在这里替旅人修补画册。每张磨破的书脊上，都有一条曾经走过的路。';
  if (!f.opened) return [first, '门后的纸还合着。晨星镇还有没收笔的故事。先把手头的事做完，不必在门边等。'];
  if (!f.choice) return [first, f.crossed
    ? '你从河谷回来啦？不用急着决定。走南边圆石路，就算没有墨也能到渡口，再沿原路回来。'
    : '这一页已经收笔，身后的星界传送门能去另一页。若它也曾湿透，不妨先认清两岸。',
    '我把一根没穿孔的线留在册子里。有人想让旅途中仍有灯火，有人宁可留下不该被忘记的名字；到了渡口，由你决定。'];
  const echo = f.choice === 'lamp'
    ? '灯火是给仍在赶路的人留的。你带回来的这点暖色，让我想在每册画的背面留一条能回来的线。'
    : '名字是给曾经存在过的人留的。你带回来的这段记忆，让我想把所有掉页的名字缝回书脊。';
  if (f.ending === 'studio_home') return [first, echo, '你在画布选择了归乡。若有一天再翻开册子，愿这座小镇不只剩一个地名，而是你记得的那些人。'];
  if (f.ending === 'studio_stay') return [first, echo, '你在画布选择了留在画中。我不替你把后面的页码写好：从今天起，你可以亲手写下每个清晨。'];
  if (f.ending === 'studio_beyond') return [first, echo, '你在画布选择了画布之外。我把书脊留松一点，让每个被擦去的人都有机会越过边框，而不只是等人翻页。'];
  if (f.self) {
    const missing = !f.bridge && !f.guard ? '北桥的残线和守卫仍待处理。'
      : !f.bridge ? '北桥的残线仍待补绘。' : !f.guard ? '北岸的守卫仍待击败。' : '北桥已补绘，北岸也已安静。';
    return [first, echo, '听说画室最深处已经安静了。落笔前还可走回河谷，也可在终厅直接从已经开放的画布中选一种。',
      missing + (f.bridge && f.guard ? ' 若你想知道边框以外的事，终厅现在也有另一张可以选择的画布。' : ' 想看看边框以外的可能性，再去北岸；不做也能选择其他结局。')];
  }
  if (f.knight) return [first, echo, '曾经横在路上的断剑已经放下，画室首厅如今能通行。去之前可先回镇整顿，进了画室也可循南门退回。'];
  return [first, echo, '渡口南偏东的断剑仍在等一场挑战。若暂时不想打，就沿旧路探索，到时再回去；这里不收你的墨。'];
}
