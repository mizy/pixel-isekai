import { ST, PLACES, TILE, MAIN_QUEST } from '../../src/data/index.ts';
import { createWorldQuery } from '../../src/world/index.ts';
import { defaultSave } from '../../src/saves/index.ts';

const opening = [
  ['room', '现代房间', '探索房间，调查画布'],
  ['canvas', '吸入画布', '从穿越转场开始，连续体验整段落镇演出'],
  ['fall', '坠落广场', '居民围观，卫兵上前'],
  ['awaken', '主角苏醒', '发现身体变成了像素'],
  ['recognize', '认出童年的画', '看到熟悉的建筑和断桥'],
  ['bridge', '补绘断桥', '按 E 或点击补绘，亲手完成这一笔'],
  ['after', '居民惊讶', '看居民反应和米拉出场'],
  ['escort', '跟随米拉', '用方向键移动，或按 E 跟随'],
  ['guild', '公会问路', '询问回家的办法，接续米拉的登记对话'],
];
const main = [
  ['wake', ST.WAKE, '公会登记', '到公会找米拉'],
  ['gear', ST.GEAR, '置办行头', '领取预支后，买剑、换装、学火球'],
  ['report', ST.REPORT, '接清剿委托', '回公会向米拉交谈'],
  ['clear', ST.CLEAR, '清剿魔物', '从镇东农田开始'],
  ['door', ST.DUNGEON_DOOR, '调查地牢', '靠近地牢石门'],
  ['aila', ST.AILA, '拜访艾拉', '在西北遗迹学习改写'],
  ['seal', ST.ANCHORS, '补全封条', '在地牢石门使用改写'],
  ['dungeon', ST.DUNGEON, '地牢深处', '从开启的地牢入口出发'],
  ['finale', ST.FINALE, '第 0 笔', '在世界北缘触碰裂隙'],
  ['epilogue', ST.EPILOGUE, '后日谈', '从晨星镇继续探索'],
];
export const stages = [
  ...opening.map(([id, name, hint]) => ({ id, name, hint, group: '序章演出' })),
  ...main.map(([id, stage, name, hint]) => ({ id, name, hint, stage, group: '主线任务' })),
];
export function prepare(id) {
  const entry = stages.find((r) => r.id === id);
  if (!entry) throw Error('未知验收起点 ' + id);
  const s = defaultSave(0);
  s.savedAt = 1700000000000;
  const stage = entry.stage;
  let cue;
  if (entry.group === '序章演出') {
    if (['canvas', 'awaken', 'recognize'].includes(id)) cue = id;
    if (!['room', 'canvas'].includes(id)) s.arrival = cue ? 'fall' : id;
    if (['after', 'escort', 'guild'].includes(id)) s.pages = ['wet_bridge', 'learn_bridge'];
  } else {
    if (!Number.isInteger(stage)) throw Error('当前版本未提供此阶段');
    s.prologueSeen = true;
    s.prologueMode = 'watched';
    s.hours = 8;
    s.quest.stage = stage;
    s.pages = ['wet_bridge', 'learn_bridge'];
    const at = (x, y) => Object.assign(s.player, { x, y, dir: 'up' });
    const near = ({ tx, tz }, offset = 1) => at(tx * TILE + 8, (tz + offset) * TILE + 8);
    if (stage <= ST.REPORT) at(2489, 2502);
    if (stage === ST.GEAR) s.items.coin = 20;
    if (stage >= ST.REPORT) {
      Object.assign(s.flags, { swordBought: true, outfitBought: true, fireLearned: true });
      Object.assign(s.equipment, {
        sword: true,
        cloak: true,
        weapon: 'apprentice_sword',
        outfit: 'adventurer',
      });
      s.ownedWeapons = ['apprentice_sword'];
      s.skills.fire = 1;
    }
    if (stage >= ST.CLEAR) s.items.potion = 3;
    if (stage === ST.CLEAR) near({ tx: 196, tz: 161 });
    if (stage >= ST.DUNGEON_DOOR) {
      s.quest.kills = s.quest.totalKills = MAIN_QUEST.kills;
      s.flags.firstKill = true;
      s.items.ink = 8;
    }
    if ([ST.DUNGEON_DOOR, ST.ANCHORS, ST.DUNGEON].includes(stage)) near(PLACES.dungeonDoor);
    if (stage === ST.AILA) near(createWorldQuery().npcSpawns.find((n) => n.id === 'aila'));
    if (stage === ST.FINALE) near(PLACES.edgeNorth);
    if (stage >= ST.ANCHORS) {
      s.flags.rewriteUnlocked = true;
      s.skills.rewrite = 1;
    }
    if (stage >= ST.FINALE) {
      s.flags.bossDefeated = true;
      s.flags.firstPageFinalized = true;
    }
    if (stage === ST.EPILOGUE) {
      s.flags.endingSeen = true;
      s.flags.epilogue = true;
    }
  }
  return { text: JSON.stringify(s), cue };
}
