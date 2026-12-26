// 图标精灵表 16x16 × 16 的程序化绘制（索引 0-15，8 列 × 2 行）。
// 公开入口：ICON（单格边长）、buildIcons() → 新建 { w, h, data } 像素缓冲。
// 副作用：无（只写入新建缓冲）；依赖 ./pixel-buffer.mjs 的图元；不反向依赖业务脚本。
import { makeBuf, C, px, rect, ellipse, line } from './pixel-buffer.mjs';

export const ICON = 16;

export function buildIcons() {
  const icons = makeBuf(ICON * 8, ICON * 2);
  function iconCell(i) {
    return { ox: (i % 8) * ICON, oy: Math.floor(i / 8) * ICON };
  }
  function iconBorder(c) {
    const { ox, oy } = c;
    rect(icons, ox, oy, 16, 16, C('#141628'));
    rect(icons, ox, oy, 16, 1, C('#2b2f52'));
    rect(icons, ox, oy + 15, 16, 1, C('#0c0d1a'));
  }
  const gold = C('#f0c75a'), silver = C('#d7dcea');
  const ico = {
    0: (c) => { // 心
      const { ox, oy } = c;
      ellipse(icons, ox + 5, oy + 5, 4, 4, C('#d63a4c'));
      ellipse(icons, ox + 10, oy + 5, 4, 4, C('#d63a4c'));
      for (let y = 0; y < 7; y++) rect(icons, ox + 2 + Math.floor(y / 2), oy + 7 + y, 12 - Math.floor(y / 2) * 2, 1, C('#d63a4c'));
      rect(icons, ox + 4, oy + 4, 2, 2, C('#ff9aa6'));
      rect(icons, ox + 3, oy + 12, 10, 1, C('#8f2030'));
    },
    1: (c) => { // 魔力水滴
      const { ox, oy } = c;
      line(icons, ox + 8, oy + 2, ox + 4, oy + 9, C('#3f8fe0'));
      line(icons, ox + 8, oy + 2, ox + 12, oy + 9, C('#3f8fe0'));
      ellipse(icons, ox + 8, oy + 10, 4, 4, C('#4fa8f2'));
      ellipse(icons, ox + 8, oy + 10, 3, 3, C('#79c8ff'));
      rect(icons, ox + 6, oy + 8, 2, 2, C('#d8f2ff'));
    },
    2: (c) => { // 经验星
      const { ox, oy } = c;
      const cx = ox + 8, cy = oy + 8;
      for (let i = 0; i < 4; i++) {
        line(icons, cx, cy, cx + Math.cos((i * Math.PI) / 2 + Math.PI / 4) * 6, cy + Math.sin((i * Math.PI) / 2 + Math.PI / 4) * 6, C('#f7d55c'));
        line(icons, cx, cy, cx + Math.cos((i * Math.PI) / 2) * 6, cy + Math.sin((i * Math.PI) / 2) * 6, C('#f7d55c'));
      }
      ellipse(icons, cx, cy, 2, 2, C('#fff2b0'));
    },
    3: (c) => { // 金币
      const { ox, oy } = c;
      ellipse(icons, ox + 8, oy + 8, 6, 6, C('#b8862f'));
      ellipse(icons, ox + 8, oy + 8, 5, 5, C('#f0c75a'));
      rect(icons, ox + 7, oy + 5, 2, 6, C('#a9761f'));
      rect(icons, ox + 5, oy + 7, 6, 2, C('#fff0a8'));
    },
    4: (c) => { // 剑
      const { ox, oy } = c;
      line(icons, ox + 4, oy + 12, ox + 12, oy + 4, silver);
      line(icons, ox + 5, oy + 12, ox + 12, oy + 5, C('#8f98b3'));
      line(icons, ox + 11, oy + 3, ox + 13, oy + 3, C('#ffffff'));
      rect(icons, ox + 3, oy + 9, 4, 2, gold);
      rect(icons, ox + 2, oy + 12, 3, 3, C('#7a5230'));
    },
    5: (c) => { // 盾
      const { ox, oy } = c;
      rect(icons, ox + 3, oy + 2, 10, 8, silver);
      rect(icons, ox + 4, oy + 10, 8, 2, silver);
      rect(icons, ox + 6, oy + 12, 4, 1, C('#8f98b3'));
      rect(icons, ox + 5, oy + 3, 6, 6, C('#3f68b8'));
      rect(icons, ox + 7, oy + 4, 2, 6, gold);
      rect(icons, ox + 5, oy + 6, 6, 2, gold);
    },
    6: (c) => { // 回复药水
      const { ox, oy } = c;
      rect(icons, ox + 6, oy + 3, 4, 3, C('#c9d2e8'));
      rect(icons, ox + 5, oy + 1, 6, 2, C('#8b6a42'));
      ellipse(icons, ox + 8, oy + 10, 4, 4, C('#d63a4c'));
      ellipse(icons, ox + 8, oy + 10, 3, 3, C('#f05a6a'));
      rect(icons, ox + 6, oy + 8, 2, 2, C('#ffc4cc'));
    },
    7: (c) => { // 月光草
      const { ox, oy } = c;
      line(icons, ox + 8, oy + 13, ox + 8, oy + 6, C('#3f8f5a'));
      ellipse(icons, ox + 5, oy + 6, 3, 2, C('#6fd38a'));
      ellipse(icons, ox + 11, oy + 8, 3, 2, C('#6fd38a'));
      ellipse(icons, ox + 8, oy + 4, 2, 3, C('#9ff0b0'));
      rect(icons, ox + 7, oy + 4, 2, 2, C('#e8ffe8'));
      rect(icons, ox + 8, oy + 12, 2, 2, C('#5a3d28'));
    },
    8: (c) => { // 史莱姆凝胶
      const { ox, oy } = c;
      ellipse(icons, ox + 8, oy + 9, 5, 4, C('#5ccf6e'));
      ellipse(icons, ox + 8, oy + 8, 3, 2, C('#9af0a0'));
      rect(icons, ox + 5, oy + 6, 2, 2, C('#e0ffe0'));
      rect(icons, ox + 9, oy + 10, 2, 2, C('#5fcf6e'));
    },
    9: (c) => { // 哥布林耳
      const { ox, oy } = c;
      line(icons, ox + 4, oy + 11, ox + 12, oy + 4, C('#77a94c'));
      line(icons, ox + 5, oy + 12, ox + 13, oy + 5, C('#4f7a30'));
      line(icons, ox + 6, oy + 9, ox + 11, oy + 6, C('#a6d474'));
      rect(icons, ox + 3, oy + 11, 3, 3, C('#c9a25a'));
    },
    10: (c) => { // 卷轴
      const { ox, oy } = c;
      rect(icons, ox + 4, oy + 3, 8, 10, C('#e9dcc0'));
      rect(icons, ox + 3, oy + 2, 10, 2, C('#c8b896'));
      rect(icons, ox + 3, oy + 12, 10, 2, C('#c8b896'));
      rect(icons, ox + 6, oy + 6, 4, 1, C('#7a6a52'));
      rect(icons, ox + 6, oy + 8, 4, 1, C('#7a6a52'));
      rect(icons, ox + 6, oy + 10, 3, 1, C('#7a6a52'));
    },
    11: (c) => { // 旅人靴
      const { ox, oy } = c;
      rect(icons, ox + 5, oy + 2, 5, 8, C('#7a5230'));
      rect(icons, ox + 4, oy + 9, 9, 4, C('#5a3a22'));
      rect(icons, ox + 4, oy + 12, 9, 1, C('#2f1e12'));
      rect(icons, ox + 5, oy + 3, 5, 1, C('#a9764a'));
    },
    12: (c) => { // 勇者斗篷
      const { ox, oy } = c;
      rect(icons, ox + 5, oy + 2, 6, 3, C('#3350b8'));
      rect(icons, ox + 3, oy + 5, 10, 8, C('#3350b8'));
      rect(icons, ox + 7, oy + 5, 2, 8, C('#7fe7ff'));
      rect(icons, ox + 3, oy + 12, 10, 1, C('#22347c'));
    },
    13: (c) => { // 法杖光球
      const { ox, oy } = c;
      line(icons, ox + 4, oy + 13, ox + 10, oy + 6, C('#7a5230'));
      ellipse(icons, ox + 10, oy + 4, 3, 3, C('#4fa8f2'));
      ellipse(icons, ox + 10, oy + 4, 2, 2, C('#c8f6ff'));
      px(icons, ox + 10, oy + 4, C('#ffffff'));
    },
    14: (c) => { // 钥匙
      const { ox, oy } = c;
      ellipse(icons, ox + 5, oy + 5, 3, 3, gold);
      ellipse(icons, ox + 5, oy + 5, 1, 1, C('#141628'));
      line(icons, ox + 7, oy + 8, ox + 13, oy + 13, gold);
      rect(icons, ox + 11, oy + 13, 2, 2, gold);
      rect(icons, ox + 13, oy + 11, 2, 2, gold);
    },
    15: (c) => { // 罗盘
      const { ox, oy } = c;
      ellipse(icons, ox + 8, oy + 8, 6, 6, C('#8b6a42'));
      ellipse(icons, ox + 8, oy + 8, 5, 5, C('#e9dcc0'));
      line(icons, ox + 8, oy + 8, ox + 11, oy + 5, C('#d63a4c'));
      line(icons, ox + 8, oy + 8, ox + 5, oy + 11, C('#3f68b8'));
    },
  };
  for (let i = 0; i < 16; i++) {
    const c = iconCell(i);
    iconBorder(c);
    ico[i](c);
  }
  return icons;
}
