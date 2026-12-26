// 程序化像素资产生成脚本（原创绘制，无外部素材）。
// 运行：node scripts/generate-assets.mjs
// 输出：public/assets/sprites/*.png, public/assets/ui/*.png, public/assets/tiles/tileset.png
//       以及 .shots/preview-*.png 放大预览用于逐帧检查。
// 注意：只写 public/assets/{sprites,monsters,ui,tiles} 与 src/asset-meta.json；不触碰 public/assets/ai/
//       （豆包生成的角色/环境 AI 成品，由 scripts/ai-art/* 管线维护，pnpm assets 不会冲掉 AI 美术）。
import fs from 'node:fs';
import { enemySheet } from './enemy-sprites.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  writePng,
  makeBuf,
  C,
  px,
  rect,
  ellipse,
  scaleNearest,
  blit,
  fillBuf,
} from './pixel-buffer.mjs';
import { ICON, buildIcons } from './asset-icons.mjs';
import { TILE, tileIdx, buildPanel, buildTileset } from './asset-terrain.mjs';
import { FRAME_W, FRAME_H, COLS, ROWS, ROWS_ORDER, COL } from './actor-sprite-parts.mjs';
import { makeHumanSheet, makeSlimeSheet } from './actor-sprites.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_SPRITES = path.join(ROOT, 'public/assets/sprites');
const OUT_UI = path.join(ROOT, 'public/assets/ui');
const OUT_TILES = path.join(ROOT, 'public/assets/tiles');
const OUT_SHOTS = path.join(ROOT, '.shots');
for (const d of [OUT_SPRITES, OUT_UI, OUT_TILES, OUT_SHOTS]) fs.mkdirSync(d, { recursive: true });


// ---------------- 角色配色 ----------------
const humans = {
  hero: {
    skin: C('#f3c9a0'), skinDark: C('#d09a72'), hair: C('#26243a'), hairLight: C('#484d78'), hairDark: C('#171524'),
    hairStyle: 'short', headband: C('#59d6f2'), eye: C('#1d2544'),
    body: C('#3350b8'), bodyDark: C('#22347c'), trim: C('#7fe7ff'), belt: C('#5b3a24'), buckle: C('#f0c75a'),
    legs: C('#2a2f52'), legsDark: C('#1e223d'), boots: C('#191826'), sole: C('#0e0d16'),
    cape: C('#2b3f95'), capeDark: C('#1d2c6d'), acc: 'sword',
  },
  villager: {
    skin: C('#eac39a'), skinDark: C('#c3926b'), hair: C('#6b4326'), hairLight: C('#94623a'), hairDark: C('#442a17'),
    hairStyle: 'short', eye: C('#221a16'),
    body: C('#4e7d4a'), bodyDark: C('#345a34'), trim: C('#d8c281'), belt: C('#5b3a24'), buckle: C('#c9a25a'),
    legs: C('#6a5637'), legsDark: C('#4c3d26'), boots: C('#3a2a1c'), sole: C('#20160e'), acc: null,
  },
  guard: {
    skin: C('#e8bd92'), skinDark: C('#bf9169'), hair: C('#463225'), hairLight: C('#6a4c37'), hairDark: C('#2c1e15'),
    hairStyle: 'helmet', helm: C('#9aa7c4'), helmLight: C('#d4dcf0'), eye: C('#1a1d2b'),
    body: C('#a5373d'), bodyDark: C('#752428'), trim: C('#f0c75a'), belt: C('#3a2a20'), buckle: C('#f0c75a'),
    legs: C('#4a4f66'), legsDark: C('#33374a'), boots: C('#2b2a35'), sole: C('#15141c'),
    armor: C('#aab5cf'), acc: 'spear', cape: C('#8a2b32'), capeDark: C('#5f1c22'),
  },
  merchant: {
    skin: C('#efc59c'), skinDark: C('#c49570'), hair: C('#3b2a20'), hairLight: C('#5e4532'), hairDark: C('#261a13'),
    hairStyle: 'cap', hat: C('#8b3a4c'), hatDark: C('#5c2533'), eye: C('#1c1614'), moustache: true,
    body: C('#7a4f9c'), bodyDark: C('#54336e'), trim: C('#f0c75a'), belt: C('#3a2a20'), buckle: C('#f0c75a'),
    legs: C('#4a3a52'), legsDark: C('#332738'), boots: C('#2a1e24'), sole: C('#140e12'), acc: null,
  },
  mage: {
    skin: C('#f0cba8'), skinDark: C('#c79d7a'), hair: C('#9fd8ea'), hairLight: C('#d5f4ff'), hairDark: C('#5f9ab4'),
    hairStyle: 'hat', hat: C('#4b3a8f'), hatDark: C('#2f2463'), eye: C('#2b3f86'),
    body: C('#5a48a8'), bodyDark: C('#3c2f7c'), trim: C('#f0c75a'), belt: C('#2c2350'), buckle: C('#7fe7ff'),
    legs: C('#3b3170'), legsDark: C('#28204f'), boots: C('#221a3d'), sole: C('#120e24'),
    cape: C('#6b5cc4'), capeDark: C('#453a8f'), acc: 'staff',
  },
  innkeeper: {
    skin: C('#f1c8a2'), skinDark: C('#c99a74'), hair: C('#8f4a2e'), hairLight: C('#b96a45'), hairDark: C('#5e2e1c'),
    hairStyle: 'bun', eye: C('#231814'),
    body: C('#b0483f'), bodyDark: C('#7f2f2a'), trim: C('#f3dfb3'), belt: C('#5b3a24'), buckle: C('#d8b25e'),
    apron: C('#e9dcc0'), apronDark: C('#c8b896'),
    legs: C('#7d2f2b'), legsDark: C('#59201d'), boots: C('#3a261c'), sole: C('#1e130d'), acc: null,
  },
  awakened: {
    skin: C('#e6ecf5'), skinDark: C('#b9c4d6'), hair: C('#dff6ff'), hairLight: C('#ffffff'), hairDark: C('#8fb4c9'),
    hairStyle: 'hood', hat: C('#2f3a6e'), hatDark: C('#1d2447'), eye: C('#7ff6ff'),
    body: C('#3b4a9c'), bodyDark: C('#27316b'), trim: C('#ff7ad9'), belt: C('#1d2140'), buckle: C('#7ff6ff'),
    legs: C('#2e376e'), legsDark: C('#1f254c'), boots: C('#1a1d33'), sole: C('#0d0e1c'),
    cape: C('#39488f'), capeDark: C('#242e63'), acc: 'staff',
  },
  goblin: {
    skin: C('#77a94c'), skinDark: C('#4f7a30'), hair: C('#3c5a24'), hairLight: C('#5c8036'), hairDark: C('#2a3d18'),
    hairStyle: 'wild', eye: C('#ff5a3c'),
    body: C('#5c3d2a'), bodyDark: C('#3f291b'), trim: C('#d8c281'), belt: C('#2e1e13'), buckle: C('#d8c281'),
    legs: C('#4a3324'), legsDark: C('#33231a'), boots: C('#2a1c14'), sole: C('#150d09'), acc: 'club',
  },
};

const slimeCfg = {
  body: C('#5ccf6e'), bodyLight: C('#86e88c'), bodyDark: C('#2f8a4c'), highlight: C('#d4ffd6'),
};

// ---------------- 生成角色精灵表 ----------------
const sheets = {};
for (const [name, cfg] of Object.entries(humans)) {
  const sheet = name === 'goblin' ? makeHumanSheet(cfg) : makeHumanSheet(cfg);
  sheets[name] = sheet;
  writePng(path.join(OUT_SPRITES, `${name}.png`), sheet);
}
const slimeSheet = makeSlimeSheet(slimeCfg);
writePng(path.join(OUT_SPRITES, 'slime.png'), slimeSheet);
sheets.slime = slimeSheet;
const enemies = path.join(ROOT, 'public/assets/monsters');
fs.mkdirSync(enemies, { recursive: true });
for (const name of ['slime', 'goblin']) writePng(path.join(enemies, name + '.png'), enemySheet(name));

// 预览：所有角色 第一列行走(下)放大 + 主角色整表
function previewSheet(name, buf, scale) {
  const big = scaleNearest(buf, scale);
  const bg = fillBuf(big.w + 16, big.h + 16, '#1a1c2c');
  blit(bg, big, 8, 8, 1);
  writePng(path.join(OUT_SHOTS, `preview-${name}.png`), bg);
}
previewSheet('hero', sheets.hero, 3);
previewSheet('slime', sheets.slime, 3);
{
  // 角色队列：每个角色 4 个方向行走帧，2 倍放大
  const names = ['hero', 'villager', 'guard', 'merchant', 'mage', 'innkeeper', 'awakened', 'goblin', 'slime'];
  const cell = 24 * 2, rowH = 32 * 2;
  const sheetW = 4 * cell, sheetH = names.length * rowH;
  const pv = fillBuf(sheetW + 16, sheetH + 16, '#1a1c2c');
  names.forEach((n, i) => {
    for (let d = 0; d < 4; d++) {
      const src = makeBuf(FRAME_W, FRAME_H);
      const sb = sheets[n];
      for (let y = 0; y < FRAME_H; y++) {
        for (let x = 0; x < FRAME_W; x++) {
          const si = ((d * FRAME_H + y) * sb.w + (1 * FRAME_W + x)) * 4;
          const di = (y * FRAME_W + x) * 4;
          for (let k = 0; k < 4; k++) src.data[di + k] = sb.data[si + k];
        }
      }
      blit(pv, src, 8 + d * cell, 8 + i * rowH, 2);
    }
  });
  writePng(path.join(OUT_SHOTS, 'preview-characters.png'), pv);
}

// ---------------- 头像生成 40x40 ----------------
const PORTRAIT = 40;
// 索引 0-7 沿用原角色；8-10 为三位商人的独立配色；11-15 为场景/地标专属头像
const portraitDefs = [
  ['hero', humans.hero],
  ['villager', humans.villager],
  ['guard', humans.guard],
  ['merchant', humans.merchant],
  ['mage', humans.mage],
  ['innkeeper', humans.innkeeper],
  ['awakened', humans.awakened],
  ['goblin', humans.goblin],
  ['mira', { ...humans.merchant, hat: C('#3f68b8'), hatDark: C('#28437a'), trim: C('#f0c75a'), body: C('#3553a8'), bodyDark: C('#22357a'), moustache: false, hair: C('#5b3a2a'), hairDark: C('#3a2418') }],
  ['balo', { ...humans.merchant, hat: C('#3f7a52'), hatDark: C('#285034'), trim: C('#f0c75a'), body: C('#5a6b3a'), bodyDark: C('#3c4a26'), moustache: true }],
  ['lily', { ...humans.merchant, hat: C('#a2404c'), hatDark: C('#6e2833'), trim: C('#f3dfb3'), body: C('#7a4f9c'), bodyDark: C('#54336e'), moustache: false, hair: C('#3b2a20'), hairDark: C('#261a13') }],
];
const portraitBuf = makeBuf(PORTRAIT * 4, PORTRAIT * 4);
portraitDefs.forEach(([name, cfg], idx) => {
  const ox = (idx % 4) * PORTRAIT;
  const oy = Math.floor(idx / 4) * PORTRAIT;
  // 背景圆/肩
  const bg = C('#232845');
  rect(portraitBuf, ox, oy, PORTRAIT, PORTRAIT, bg);
  rect(portraitBuf, ox, oy, PORTRAIT, 2, C('#2f3860'));
  // 肩膀
  rect(portraitBuf, ox + 5, oy + 31, 30, 9, cfg.body);
  rect(portraitBuf, ox + 5, oy + 31, 30, 2, cfg.bodyDark);
  rect(portraitBuf, ox + 16, oy + 28, 8, 5, cfg.skinDark);
  if (cfg.cape) {
    rect(portraitBuf, ox + 3, oy + 33, 5, 7, cfg.cape);
    rect(portraitBuf, ox + 32, oy + 33, 5, 7, cfg.cape);
  }
  if (cfg.apron) rect(portraitBuf, ox + 15, oy + 32, 10, 8, cfg.apron);
  // 头
  rect(portraitBuf, ox + 11, oy + 9, 18, 20, cfg.skin);
  rect(portraitBuf, ox + 27, oy + 9, 2, 20, cfg.skinDark);
  // 头发/帽子
  const hs = cfg.hairStyle;
  if (hs === 'helmet') {
    rect(portraitBuf, ox + 8, oy + 5, 24, 11, cfg.helm);
    rect(portraitBuf, ox + 12, oy + 5, 10, 2, cfg.helmLight);
    rect(portraitBuf, ox + 11, oy + 15, 18, 3, C('#101322'));
    rect(portraitBuf, ox + 8, oy + 18, 4, 10, cfg.helm);
    rect(portraitBuf, ox + 28, oy + 18, 4, 10, cfg.helm);
    rect(portraitBuf, ox + 19, oy + 6, 2, 9, cfg.trim);
  } else if (hs === 'hat') {
    rect(portraitBuf, ox + 3, oy + 11, 34, 5, cfg.hat);
    rect(portraitBuf, ox + 3, oy + 15, 34, 2, cfg.hatDark);
    rect(portraitBuf, ox + 13, oy + 4, 14, 8, cfg.hat);
    rect(portraitBuf, ox + 17, oy + 1, 8, 4, cfg.hat);
    rect(portraitBuf, ox + 20, oy + 0, 4, 2, cfg.hatDark);
    rect(portraitBuf, ox + 13, oy + 11, 14, 2, cfg.trim);
    rect(portraitBuf, ox + 10, oy + 16, 3, 7, cfg.hair);
    rect(portraitBuf, ox + 27, oy + 16, 3, 7, cfg.hair);
  } else if (hs === 'hood') {
    rect(portraitBuf, ox + 6, oy + 3, 28, 29, cfg.hat);
    rect(portraitBuf, ox + 9, oy + 4, 22, 4, cfg.hatDark);
    rect(portraitBuf, ox + 11, oy + 11, 18, 18, cfg.skin);
    rect(portraitBuf, ox + 10, oy + 8, 6, 8, cfg.hair);
    rect(portraitBuf, ox + 24, oy + 8, 6, 8, cfg.hair);
    // 崩坏像素
    rect(portraitBuf, ox + 29, oy + 20, 3, 5, C('#ff5fd2'));
    rect(portraitBuf, ox + 5, oy + 24, 3, 3, C('#7ff6ff'));
    rect(portraitBuf, ox + 32, oy + 8, 2, 4, C('#1a1c2c'));
  } else if (hs === 'bun') {
    rect(portraitBuf, ox + 9, oy + 4, 22, 9, cfg.hair);
    rect(portraitBuf, ox + 16, oy + 0, 8, 6, cfg.hair);
    rect(portraitBuf, ox + 18, oy + 1, 4, 2, cfg.hairLight);
    rect(portraitBuf, ox + 8, oy + 12, 4, 12, cfg.hair);
    rect(portraitBuf, ox + 28, oy + 12, 4, 12, cfg.hair);
  } else if (hs === 'cap') {
    rect(portraitBuf, ox + 8, oy + 4, 24, 9, cfg.hat);
    rect(portraitBuf, ox + 8, oy + 12, 30, 3, cfg.hatDark);
    rect(portraitBuf, ox + 32, oy + 1, 6, 3, cfg.trim ?? C('#e2513f'));
    rect(portraitBuf, ox + 8, oy + 14, 4, 8, cfg.hair);
    rect(portraitBuf, ox + 28, oy + 14, 4, 8, cfg.hair);
    if (cfg.moustache) {
      // 胡子
      rect(portraitBuf, ox + 15, oy + 24, 10, 2, cfg.hair);
      rect(portraitBuf, ox + 12, oy + 23, 4, 2, cfg.hair);
      rect(portraitBuf, ox + 24, oy + 23, 4, 2, cfg.hair);
    }
  } else if (hs === 'wild') {
    rect(portraitBuf, ox + 11, oy + 8, 18, 6, cfg.skin);
    rect(portraitBuf, ox + 12, oy + 8, 8, 2, cfg.skinDark);
    // 大耳朵
    rect(portraitBuf, ox + 1, oy + 13, 9, 6, cfg.skin);
    rect(portraitBuf, ox + 0, oy + 12, 3, 3, cfg.skinDark);
    rect(portraitBuf, ox + 30, oy + 13, 9, 6, cfg.skin);
    rect(portraitBuf, ox + 37, oy + 12, 3, 3, cfg.skinDark);
  } else {
    rect(portraitBuf, ox + 9, oy + 4, 22, 9, cfg.hair);
    rect(portraitBuf, ox + 12, oy + 4, 9, 2, cfg.hairLight);
    rect(portraitBuf, ox + 8, oy + 12, 4, 10, cfg.hair);
    rect(portraitBuf, ox + 28, oy + 12, 4, 10, cfg.hair);
    if (cfg.headband) rect(portraitBuf, ox + 11, oy + 11, 18, 3, cfg.headband);
  }
  // 眼睛
  const eyeY = oy + 19;
  if (hs !== 'goblin') {
    rect(portraitBuf, ox + 14, eyeY, 4, 5, C('#f6f8ff'));
    rect(portraitBuf, ox + 22, eyeY, 4, 5, C('#f6f8ff'));
    const iris = name === 'awakened' ? C('#3fe0ff') : name === 'mage' ? C('#5a78d8') : C('#2a3352');
    rect(portraitBuf, ox + 15, eyeY + 1, 2, 3, iris);
    rect(portraitBuf, ox + 23, eyeY + 1, 2, 3, iris);
    rect(portraitBuf, ox + 12, eyeY - 2, 6, 1, cfg.hairDark);
    rect(portraitBuf, ox + 22, eyeY - 2, 6, 1, cfg.hairDark);
  } else {
    rect(portraitBuf, ox + 14, eyeY, 4, 3, C('#ff5a3c'));
    rect(portraitBuf, ox + 22, eyeY, 4, 3, C('#ff5a3c'));
    rect(portraitBuf, ox + 15, eyeY + 1, 2, 1, C('#ffe9a8'));
    rect(portraitBuf, ox + 23, eyeY + 1, 2, 1, C('#ffe9a8'));
    rect(portraitBuf, ox + 16, oy + 25, 8, 2, C('#241a12'));
    rect(portraitBuf, ox + 17, oy + 25, 2, 1, C('#f4f0d8'));
    rect(portraitBuf, ox + 22, oy + 25, 2, 1, C('#f4f0d8'));
  }
  // 嘴
  if (hs !== 'goblin') rect(portraitBuf, ox + 18, oy + 26, 4, 1, cfg.skinDark);
  // 高光
  rect(portraitBuf, ox + 12, oy + 11, 4, 2, C('#ffffff', 0.12));
});

// 11-15：场景 / 地标专属头像（不再与艾拉共用白色方块脸）
function portraitCell(idx) {
  return { ox: (idx % 4) * PORTRAIT, oy: Math.floor(idx / 4) * PORTRAIT };
}
{
  // 11 腐朽地牢：石拱 + 门洞 + 紫色符文 + 幽光
  const { ox, oy } = portraitCell(11);
  rect(portraitBuf, ox, oy, 40, 40, C('#1b1d33'));
  rect(portraitBuf, ox, oy, 40, 2, C('#2c304a'));
  rect(portraitBuf, ox + 4, oy + 8, 8, 30, C('#6a7194'));
  rect(portraitBuf, ox + 28, oy + 8, 8, 30, C('#6a7194'));
  rect(portraitBuf, ox + 4, oy + 8, 8, 2, C('#98a0c0'));
  rect(portraitBuf, ox + 28, oy + 8, 8, 2, C('#98a0c0'));
  rect(portraitBuf, ox + 10, oy + 4, 20, 6, C('#6a7194'));
  rect(portraitBuf, ox + 14, oy + 2, 12, 4, C('#7f88ab'));
  rect(portraitBuf, ox + 12, oy + 10, 16, 28, C('#07060f'));
  rect(portraitBuf, ox + 14, oy + 24, 12, 3, C('#1a1630'));
  rect(portraitBuf, ox + 16, oy + 30, 8, 2, C('#241d44'));
  for (const [x, y] of [[6, 14], [31, 16], [8, 26], [29, 28], [17, 7], [22, 5]]) {
    rect(portraitBuf, ox + x, oy + y, 3, 2, C('#a06bff'));
    px(portraitBuf, ox + x + 1, oy + y - 2, C('#7fe7ff'));
  }
  rect(portraitBuf, ox + 18, oy + 16, 4, 6, C('#3b2a70'));
  px(portraitBuf, ox + 19, oy + 14, C('#ff7ad9'));
  px(portraitBuf, ox + 20, oy + 19, C('#7fe7ff'));
  rect(portraitBuf, ox, oy, 40, 1, C('#3a3f5c'));
  rect(portraitBuf, ox, oy + 39, 40, 1, C('#0e0d18'));
}
{
  // 12 古代石碑：石板 + 青色符文 + 青苔
  const { ox, oy } = portraitCell(12);
  rect(portraitBuf, ox, oy, 40, 40, C('#1e1a30'));
  rect(portraitBuf, ox, oy, 40, 2, C('#2f2a4a'));
  rect(portraitBuf, ox + 8, oy + 35, 24, 3, C('#0d0b18', 0.7));
  rect(portraitBuf, ox + 10, oy + 5, 20, 30, C('#3a3550'));
  rect(portraitBuf, ox + 12, oy + 7, 16, 26, C('#6a6490'));
  rect(portraitBuf, ox + 12, oy + 7, 4, 26, C('#8a84b0'));
  rect(portraitBuf, ox + 15, oy + 3, 10, 4, C('#5c567e'));
  rect(portraitBuf, ox + 17, oy + 11, 6, 2, C('#7fe7ff'));
  rect(portraitBuf, ox + 19, oy + 13, 2, 7, C('#7fe7ff'));
  rect(portraitBuf, ox + 16, oy + 22, 8, 2, C('#7fe7ff'));
  px(portraitBuf, ox + 21, oy + 10, C('#ff7ad9'));
  px(portraitBuf, ox + 16, oy + 25, C('#ff7ad9'));
  rect(portraitBuf, ox + 11, oy + 31, 6, 3, C('#3f6250'));
  rect(portraitBuf, ox + 26, oy + 27, 3, 3, C('#3f6250'));
  rect(portraitBuf, ox, oy, 40, 1, C('#3a3558'));
  rect(portraitBuf, ox, oy + 39, 40, 1, C('#0c0b14'));
}
{
  // 13 世界边缘裂隙：未加载棋盘格 + 青/品红故障像素
  const { ox, oy } = portraitCell(13);
  for (let y = 0; y < 40; y += 8) {
    for (let x = 0; x < 40; x += 8) {
      rect(portraitBuf, ox + x, oy + y, 8, 8, ((x / 8 + y / 8) % 2 === 0) ? C('#12101f') : C('#0b0a14'));
    }
  }
  rect(portraitBuf, ox + 18, oy + 2, 4, 36, C('#1d1a33'));
  rect(portraitBuf, ox + 19, oy + 6, 2, 26, C('#7fe7ff'));
  rect(portraitBuf, ox + 19, oy + 12, 2, 4, C('#ffffff'));
  for (const [x, y, w, h, c] of [
    [4, 8, 6, 2, '#ff5fd2'], [28, 12, 8, 2, '#7fe7ff'], [6, 24, 7, 2, '#7fe7ff'],
    [26, 28, 8, 2, '#ff5fd2'], [14, 18, 4, 2, '#ffffff'], [20, 32, 6, 1, '#ff5fd2'], [2, 16, 4, 1, '#7fe7ff'],
  ]) {
    rect(portraitBuf, ox + x, oy + y, w, h, C(c));
  }
  rect(portraitBuf, ox, oy, 40, 1, C('#3b3560'));
  rect(portraitBuf, ox, oy + 39, 40, 1, C('#0c0b15'));
}
{
  // 14 冒险者公会徽记：蓝金盾牌 + 剑
  const { ox, oy } = portraitCell(14);
  rect(portraitBuf, ox, oy, 40, 40, C('#151b3a'));
  rect(portraitBuf, ox, oy, 40, 2, C('#24305e'));
  rect(portraitBuf, ox + 9, oy + 6, 22, 24, C('#0c0a14'));
  rect(portraitBuf, ox + 11, oy + 8, 18, 20, C('#28437a'));
  rect(portraitBuf, ox + 11, oy + 8, 18, 2, C('#f0c75a'));
  rect(portraitBuf, ox + 13, oy + 28, 14, 3, C('#28437a'));
  rect(portraitBuf, ox + 17, oy + 31, 6, 3, C('#28437a'));
  rect(portraitBuf, ox + 19, oy + 34, 2, 2, C('#f0c75a'));
  rect(portraitBuf, ox + 19, oy + 10, 2, 16, C('#d7dcea'));
  rect(portraitBuf, ox + 17, oy + 18, 6, 2, C('#f0c75a'));
  rect(portraitBuf, ox + 19, oy + 25, 2, 5, C('#7a5230'));
  px(portraitBuf, ox + 14, oy + 12, C('#7fe7ff'));
  px(portraitBuf, ox + 26, oy + 12, C('#7fe7ff'));
  px(portraitBuf, ox + 20, oy + 14, C('#ffffff'));
  rect(portraitBuf, ox, oy, 40, 1, C('#3a4470'));
  rect(portraitBuf, ox, oy + 39, 40, 1, C('#0b0c18'));
}
{
  // 15 月影池塘：双月 + 水面倒影
  const { ox, oy } = portraitCell(15);
  rect(portraitBuf, ox, oy, 40, 40, C('#0e1230'));
  rect(portraitBuf, ox, oy, 40, 2, C('#1c2450'));
  ellipse(portraitBuf, ox + 12, oy + 11, 5, 5, C('#f2ecd0'));
  px(portraitBuf, ox + 14, oy + 9, C('#d4cba8'));
  px(portraitBuf, ox + 11, oy + 12, C('#d4cba8'));
  rect(portraitBuf, ox + 25, oy + 6, 8, 8, C('#cfe6ff'));
  rect(portraitBuf, ox + 27, oy + 8, 4, 4, C('#8fb6e6'));
  px(portraitBuf, ox + 26, oy + 7, C('#ffffff'));
  rect(portraitBuf, ox, oy + 19, 40, 3, C('#12251f'));
  for (let i = 0; i < 6; i++) rect(portraitBuf, ox + 2 + i * 6, oy + 16 - (i % 2) * 2, 4, 5, C('#16352a'));
  rect(portraitBuf, ox, oy + 22, 40, 18, C('#173f6e'));
  rect(portraitBuf, ox + 8, oy + 25, 8, 1, C('#bfe0ff'));
  rect(portraitBuf, ox + 22, oy + 27, 10, 1, C('#8fd0ff'));
  rect(portraitBuf, ox + 12, oy + 30, 14, 1, C('#bfe0ff'));
  rect(portraitBuf, ox + 6, oy + 33, 10, 1, C('#6fb0e0'));
  rect(portraitBuf, ox + 24, oy + 35, 8, 1, C('#6fb0e0'));
  rect(portraitBuf, ox, oy, 40, 1, C('#2f3a6e'));
  rect(portraitBuf, ox, oy + 39, 40, 1, C('#0a0d1c'));
}
writePng(path.join(OUT_UI, 'portraits.png'), portraitBuf);
{
  const big = scaleNearest(portraitBuf, 4);
  writePng(path.join(OUT_SHOTS, 'preview-portraits.png'), big);
}

// ---------------- 图标 16x16 x 16 ----------------
const icons = buildIcons();
writePng(path.join(OUT_UI, 'icons.png'), icons);
writePng(path.join(OUT_SHOTS, 'preview-icons.png'), scaleNearest(icons, 4));

// ---------------- 9-slice 面板 24x24 (边框 8) ----------------
{
  const panel = buildPanel();
  writePng(path.join(OUT_UI, 'panel.png'), panel);
  writePng(path.join(OUT_SHOTS, 'preview-panel.png'), scaleNearest(panel, 8));
}

// ---------------- 地块 tileset 16x16 x 8x4 ----------------
const tileset = buildTileset();
writePng(path.join(OUT_TILES, 'tileset.png'), tileset);
{
  const big = scaleNearest(tileset, 4);
  const bg = fillBuf(big.w + 16, big.h + 16, '#1a1c2c');
  blit(bg, big, 8, 8, 1);
  writePng(path.join(OUT_SHOTS, 'preview-tiles.png'), bg);
}

// 导出 tile 索引给引擎使用
const meta = { frameW: FRAME_W, frameH: FRAME_H, cols: COLS, rows: ROWS, rowOrder: ROWS_ORDER, col: COL, tile: tileIdx, tileSize: TILE, portrait: PORTRAIT, icon: ICON, actionSheet: { cols: 4, rows: 4, rowOrder: ['down', 'up', 'left', 'right'], col: { combo1: 0, combo2: 1, combo3: 2, jumpSlash: 3 }, frameW: FRAME_W, frameH: FRAME_H, files: ['public/assets/ai/sprites/hero-actions.png', 'public/assets/ai/sprites/hero-civil-actions.png'] } };
// HD action sheets belong to the AI art build. Preserve its metadata on regeneration.
const metaFile=path.join(ROOT,'src/asset-meta.json');
if(fs.existsSync(metaFile)){
  const previous=JSON.parse(fs.readFileSync(metaFile,'utf8'));
  if(previous.actionSheet)meta.actionSheet=previous.actionSheet;
}
fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2) + '\n');
console.log('assets generated:', Object.keys(sheets).length, 'sprite sheets, tileset', tileset.w + 'x' + tileset.h, ', portraits', portraitBuf.w + 'x' + portraitBuf.h, ', icons', icons.w + 'x' + icons.h);
