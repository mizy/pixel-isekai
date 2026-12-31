import { PAGE_TILES } from './places';

const tile = (tx: number, tz: number) => Object.freeze({ tx, tz });
export const VALLEY_BRIDGE_MARK = 'valley_bridge';
export const KNIGHT_MARK = 'valley_knight_defeated';
export const VALLEY_GUARD_MARK = 'valley_guard_defeated';
export const VALLEY_GUARD = Object.freeze({hp:42,damageBeforeElite:5,speed:22,aggroBeforeElite:52,leash:100,coin:5,ink:2});
// Optional pockets away from both crossings. Coordinates are local tiles.
export const VALLEY_HUNTS = Object.freeze([
  Object.freeze({kind:'ink_moth',tx:21,tz:36}),
  Object.freeze({kind:'chroma_leech',tx:37,tz:26}),
  Object.freeze({kind:'thread_soldier',tx:18,tz:14}),
  Object.freeze({kind:'brush_imp',tx:64,tz:17}),
  Object.freeze({kind:'hourglass',tx:82,tz:15}),
  Object.freeze({kind:'broken_mask',tx:77,tz:63}),
  // Eastern off-road excursion: existing familiar species, no new AI.
  Object.freeze({kind:'paper_crane',tx:79,tz:81}),
  Object.freeze({kind:'lantern_wisp',tx:88,tz:74}),
  // Optional north terrace, existing stone shelf; split ranged and close pressure.
  Object.freeze({kind:'ruin_acolyte',tx:71,tz:9}),
  Object.freeze({kind:'joint_puppet',tx:77,tz:10}),
] as const);
export type ValleyChoice = 'lamp' | 'memory';
export const isValleyChoice = (value:unknown): value is ValleyChoice => value==='lamp'||value==='memory';
const strip = (left: number, top: number, right: number, bottom: number) =>
  Object.freeze({ left, top, right, bottom });

/** Stable, region-local tile coordinates. No session state or scene activation. */
export const VALLEY = Object.freeze({
  id: 'faded-valley',
  name: '失色河谷',
  size: PAGE_TILES,
  entry: tile(15, 63),
  exit: tile(12, 63),
  destination: tile(78, 33),
  clue: tile(19, 63),
  watchNote: tile(23, 54), // existing west-village hearth; optional reading only
  pigmentLedger: tile(71, 45), // old workshop court, optional reading only
  studio: Object.freeze({x:1144,y:776}),
  knightBanner: tile(80,43),
  knight: tile(80,48),
  guard: tile(37, 49),
  lamp: tile(76, 31),
  memory: tile(80, 31),
  bridgeWest: tile(42, 49),
  bridgeEast: tile(53, 49),
  ridgeWest: tile(42, 79),
  ridgeEast: tile(53, 79),
  river: strip(44, 3, 51, 92),
  bridge: strip(44, 48, 51, 50),
  ridge: strip(44, 78, 51, 80),
  entryBasin: strip(9, 57, 20, 68),
  colorTerrace: strip(73, 28, 83, 38),
});

/** Display-only guidance from the existing bridge/choice state. Ground motif
 * locations and gameplay conditions remain owned by their original domains. */
export function valleyClueLines(bridgeRestored: boolean) {
  return Object.freeze([
    '这场雨冲去了河谷的颜色。东岸有人在等一盏灯。从西岸残稿往东走，到岔路先看地面的旧纹。',
    bridgeRestored
      ? '连起来的木板纹朝北，北桥已经补绘，可以直接通行。圆石纹指向南石道，可绕开北岸警戒魔物。'
      : '破损木板纹朝北，北桥可沿残线免费补绘，但有警戒魔物。圆石纹指向南石道，即使没有墨也能绕行。',
    '过河沿东岸旧路向北到摆渡人（金点）。回西岸可原路折返，出口就在残稿西边。真正的颜色还留在纸里，把最后一笔留给对岸的人。',
    '残稿东北方有间只剩地基的旧屋，炉灰里似乎夹着守桥人的信。若想了解北岸守卫的来历，可去看看；不调查也能过河。',
  ]);
}

export function valleyFerryLines(choice: ValleyChoice) {
  const optional = '渡口西南的旧染坊石地上还有画工的账页。想去寻纸鹤和提灯幽灵，可沿南石道东头的石路向东出草坡；并非必经。';
  const shared = '从渡口往南偏东走，残色台下的断剑可以挑战。沿同一岸路向北就能回来找我；返镇则循石路往西接过河路。';
  const terrace = '渡口以北的碎石台上还有遗迹石侍和木偶。石侍发出两道石弹，木偶转身横扫；只想回镇，不必靠近它们。';
  return Object.freeze(choice === 'lamp'
    ? ['灯亮了。它不必照亮整条河，只要有人走夜路时，知道前面有温暖。','我会守着它。累了就回来，落笔的人也需要休息。',shared,optional,terrace]
    : ['原来岸上等我的人，是小时候的我自己。我们从来没有真正告别。','这张渡口的记忆不再褪色。谢谢你，让我知道这条河曾有归途。',shared,optional,terrace]);
}

/** Read-only continuation of the existing north-bank encounter and choice.
 * This is a letter at the old hearth, not a new ending requirement or reward. */
export function valleyWatchNoteLines(bridgeRestored: boolean, guardDefeated: boolean, choice?: ValleyChoice) {
  return Object.freeze([
    '旧灶边压着一封未寄出的信。封口写着「守桥人·桑弥」，墨痕被雨擦掉了一半。',
    '「我在桥边守了三十年，记得每根桥板的响声。可雨过之后，我只记得要拦住所有人，连等谁回来都忘了。」',
    guardDefeated
      ? '北岸已经安静了。信末的笔迹像松开了手：「愿后来的人，不再把归途当作战场。」'
      : '如今北岸仍有残线守卫。它重击前会停一下；不想交战，循南面的圆石路绕行，别在北桥口硬扛。',
    bridgeRestored ? '桥已经补绘，旧路又能走通。' : '北桥仍有缺笔，沿桥头残线可以免费补绘；南石道一直可通行。',
    ...(choice === 'lamp' ? ['你想起渡口那盏灯：有人走过没有名字的长夜，也该能找到回家的路。']
      : choice === 'memory' ? ['你想起渡口拼回的记忆：即使桥还会坏，桑弥至少不该再从这封信里消失。'] : []),
  ]);
}

/** Optional ledger reads the permanent observation marks; a first-page sighting
 * counts as already familiar, never implies a defeat at this specific site. */
export function valleyPigmentLedgerLines(craneSeen: boolean, wispSeen: boolean, choice?: ValleyChoice) {
  return Object.freeze([
    '旧染坊的石地上摊着一页斑驳的账。画工阿澈写过：纸鹤把色料的名字带给对岸，提灯的人在落日时为它们照路。',
    '雨冲走颜色后，纸鹤只记得俯冲，提灯幽灵只记得射出慢光。从南石道东头再向东走的荒坡才找得到它们，这不是过河或进画室的必经路。',
    craneSeen && wispSeen ? '你已经认得这两种生灵。曾被你写进画册的名字，不会因来到下一页就消失。'
      : craneSeen ? '你认得纸鹤的收翼俯冲，提灯幽灵的慢光弹要横移避开。遇不遇见，都不必交还任何东西。'
      : wispSeen ? '你认得提灯幽灵的慢光弹；纸鹤俯冲前会收翼，及时侧闪。遇不遇见，都不必交还任何东西。'
      : '若你还不认识它们，先看清起手：纸鹤收翼时侧闪，提灯幽灵的光弹可以横移躲开。也可以直接回原石路。',
    ...(choice === 'lamp' ? ['灯火曾让一封信抵达；它并不要求每个路过的人都成为守灯人。']
      : choice === 'memory' ? ['账页里的阿澈和渡口的两面蓝旗一样，让被擦去的生活有个可以记住的名字。'] : []),
  ]);
}
