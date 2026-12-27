import { INK_CAPTURE_COST, STRONGHOLDS, TIDE_HOURS } from '../buildings/anchors';
import { WEAPON_BY_ID } from '../equipment/weapons';

const kills = 3;
const anchors = 2;
const watches = 1;
const schedule = TIDE_HOURS.map((hour) => String(hour).padStart(2, '0')).join('/');
const sites = STRONGHOLDS.length;
const swordPrice = WEAPON_BY_ID.apprentice_sword.price;

export const MAIN_QUEST = Object.freeze({
  anchors,
  watches,
  kills,
  guide: Object.freeze({
    minDistance: 26,
    margin: 20,
    portraitTopRatio: 0.225,
    portraitBottom: 130,
    landscapeTop: 72,
    landscapeBottom: 80,
    landscapeRight: 142, // leave the right-hand quest tracker clear
  }),
  gear: Object.freeze({
    sword: Object.freeze({ id: 'geln', label: '铁匠·格伦', hint: `短剑→格伦（${swordPrice} 金）` }),
    outfit: Object.freeze({ id: 'lily', label: '杂货商·莉莉', hint: '旧装→莉莉（8 金）' }),
    fireball: Object.freeze({ id: 'luna', label: '学徒·露娜', hint: '火球→露娜（免费）' }),
  }),
  targets: Object.freeze({
    guild: Object.freeze({ id: 'mira', label: '米拉' }),
    awakened: Object.freeze({ id: 'aila', label: '艾拉' }),
    pond: '月影池塘',
    entrance: '地牢入口',
    watch: '守夜',
    dungeon: '地牢深处',
    edge: '世界边缘',
  }),
  wake: Object.freeze({
    title: '醒来于像素之中',
    lines: Object.freeze(['去西北边蓝顶的冒险者公会找米拉登记。', '只穿着冲锋衣，没剑、没魔法、没金币。']),
    progress: '主线 0 / 9',
  }),
  prepare: Object.freeze({
    title: '置办行头',
    ready: '行头齐了，回公会找米拉。',
    progress: (coin: number) => `主线 1 / 9 · 金币 ${coin}`,
  }),
  report: Object.freeze({
    title: '接清剿委托',
    lines: Object.freeze([`回冒险者公会找米拉，接「清剿魔物 ${kills} 只」。`, '米拉会给你 1 瓶回复药试用品（按 H 喝）。']),
    progress: '主线 2 / 9',
  }),
  clear: Object.freeze({
    title: '清剿魔物',
    lines: Object.freeze(['跟随金箭头找魔物。镇东农田有史莱姆。', 'J 挥剑 · K 火球 · H 喝药\n魔物 17 秒后刷新。']),
    progress: (count: number) => `魔物 ${count}/${kills} · 主线 3 / 9`,
  }),
  door: Object.freeze({
    title: '调查腐朽地牢',
    lines: Object.freeze(['去东边森林深处，调查腐朽地牢入口。']),
    progress: '主线 4 / 9',
  }),
  aila: Object.freeze({
    title: '拜访觉醒者',
    lines: Object.freeze(['去西北遗迹，拜访觉醒者·艾拉。']),
    progress: '主线 5 / 9',
  }),
  capture: Object.freeze({
    title: '落墨定稿',
    cost: (ink: number) => `清掉据点守卫，在墨锚处落墨（墨 ${ink}/${INK_CAPTURE_COST}）。`,
    goal: (caps: number) => `已占 ${caps}/${sites} · 需占至少 ${anchors} 处据点。`,
    progress: (caps: number) => `据点 ${caps}/${sites} · 主线 6 / 9`,
  }),
  watch: Object.freeze({
    schedule: `夜潮 ${schedule} 时\n守在墨锚旁清完擦除团。`,
    defend: (name: string) => `去${name}\n清完擦除团，守住墨锚。`,
    warning: '无人守夜时稳定度 -1。',
    progress: (caps: number, tides: number) => `据点 ${caps}/${sites} · 守夜 ${tides}/${watches} · 7 / 9`,
  }),
  relearn: Object.freeze({
    title: '重温画术', lines: Object.freeze(['回西北遗迹，找艾拉重温「像素改写」。']), progress: '主线 6 / 9',
  }),
  seal: Object.freeze({
    title: '补全封条', lines: Object.freeze(['到东边森林尽头，调查地牢石门。', '用「像素改写」补上缺笔，无需守夜。']), progress: '主线 7 / 9',
  }),
  openDoor: Object.freeze({
    title: '地牢深处', lines: Object.freeze(['石门已开，进入腐朽地牢击败哥布林王。']), progress: '主线 8 / 9',
  }),
  dungeon: Object.freeze({
    recapture: `地牢封印需要 ${anchors} 处已落墨据点——先去重新落墨。`,
    count: (caps: number) => `当前据点 ${caps}/${sites}。`,
    defend: '封印还差一次守夜——夜里清完擦除团。',
    defended: (caps: number, tides: number) => `已占 ${caps}/${sites} · 守夜成功 ${tides}/${watches}。`,
    fight: '去森林尽头的腐朽地牢，击败哥布林王。',
    unlocked: (tides: number) => `封印已解 · 守夜 ${tides} 次。`,
    progress: (caps: number) => `据点 ${caps}/${sites} · 主线 8 / 9`,
  }),
  finale: Object.freeze({
    title: '第 0 笔',
    lines: Object.freeze(['去西或北边的世界裂隙，写下第 0 笔。', '旧卷轴背面写着「第 0 笔：把它画完。」']),
    progress: '终章 · 尚未收笔',
  }),
  epilogue: Object.freeze({
    title: '后日谈 · 把这页继续养着',
    lines: Object.freeze(['自由占点、守夜、刷怪。夜里仍有擦除潮。', '星界传送门可前往失色河谷。']),
    progress: (caps: number, tides: number, lost: number) =>
      `已占 ${caps}/${sites} · 守夜成功 ${tides}\n丢失据点 ${lost}`,
  }),
});

/** 主线阶段（v1.2 · 11 阶段）：与 save.ts 的 STAGE_LABELS 一一对应 */
export const ST = Object.freeze({
  WAKE: 0,
  GEAR: 1,
  REPORT: 2,
  CLEAR: 3,
  DUNGEON_DOOR: 4,
  AILA: 5,
  ANCHORS: 6,
  WATCH: 7,
  DUNGEON: 8,
  FINALE: 9,
  EPILOGUE: 10,
} as const);

export const NEXT_CANVAS_LINE = 'NEXT CANVAS: ? / 96×96 GRID · 1536×1536 / UNTITLED';
