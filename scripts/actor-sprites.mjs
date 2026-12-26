// 类人角色帧合成（攻击/施法/受击）与史莱姆精灵表绘制。
// 公开入口：makeHumanSheet(cfg)、makeSlimeSheet(cfg)。
// 协议：cfg 为角色配色/造型对象；返回新建 { w, h, data } 像素缓冲（FRAME_W*COLS × FRAME_H*ROWS）。
// 副作用：无（只写入新建缓冲）；依赖 ./pixel-buffer.mjs 与 ./actor-sprite-parts.mjs，无反向依赖。
import {
  makeBuf,
  C,
  px,
  rect,
  ellipse,
  line,
  mirrorFrame,
  tintFrame,
} from './pixel-buffer.mjs';
import {
  FRAME_W,
  FRAME_H,
  COLS,
  ROWS,
  ROWS_ORDER,
  COL,
  drawLegs,
  drawTorso,
  drawHead,
  drawWeaponWalk,
} from './actor-sprite-parts.mjs';

function drawAttack(buf, ox, oy, dir, cfg, f, special) {
  const uy = special.uy;
  const y = oy + uy;
  const steel = C('#dfe6f2'), steelL = C('#ffffff'), steelD = C('#8b95b3');
  const wood = C('#7a5230'), woodD = C('#4d3320'), gold = C('#f2c65a');
  const slash = C('#c8fbff', 0.95), slash2 = C('#7fe7ff', 0.8);
  const acc = cfg.acc ?? 'sword';

  if (dir === 'right') {
    const ax = ox + 16;
    if (f === 0) {
      // 蓄力：举剑于肩后
      rect(buf, ax, y + 13, 2, 4, cfg.body);
      rect(buf, ax, y + 17, 2, 2, cfg.skin);
      if (acc === 'spear') {
        rect(buf, ox + 15, y + 8, 2, 14, wood);
        rect(buf, ox + 14, y + 5, 4, 3, steel);
      } else if (acc === 'staff') {
        rect(buf, ax, y + 6, 2, 14, wood);
        rect(buf, ox + 15, y + 3, 5, 4, C('#63d8ff'));
        rect(buf, ox + 16, y + 4, 3, 2, C('#e8fdff'));
      } else if (acc === 'club') {
        rect(buf, ax, y + 6, 3, 6, wood);
        rect(buf, ax + 1, y + 11, 2, 8, woodD);
      } else {
        rect(buf, ox + 16, y + 2, 2, 9, steel);
        rect(buf, ox + 15, y + 10, 5, 2, gold);
        rect(buf, ox + 15, y + 12, 2, 2, wood);
      }
    } else if (f === 1) {
      // 横扫
      rect(buf, ax, y + 12, 4, 2, cfg.body);
      rect(buf, ox + 20, y + 12, 2, 2, cfg.skin);
      if (acc === 'spear') {
        rect(buf, ox + 15, y + 12, 9, 2, wood);
        rect(buf, ox + 22, y + 11, 3, 4, steel);
        rect(buf, ox + 23, y + 12, 1, 2, steelL);
      } else if (acc === 'staff') {
        // 法杖点出光球
        rect(buf, ox + 16, y + 12, 7, 2, wood);
        ellipse(buf, ox + 21, y + 12, 2, 2, C('#7fe7ff', 0.85));
        px(buf, ox + 21, y + 12, C('#ffffff'));
      } else if (acc === 'club') {
        rect(buf, ox + 16, y + 11, 6, 3, wood);
        rect(buf, ox + 21, y + 10, 4, 5, wood);
        px(buf, ox + 23, y + 11, woodD);
      } else {
        rect(buf, ox + 18, y + 12, 5, 2, steel);
        rect(buf, ox + 22, y + 12, 2, 2, steelL);
        rect(buf, ox + 16, y + 10, 2, 6, gold);
        rect(buf, ox + 15, y + 12, 2, 2, wood);
        px(buf, ox + 21, y + 9, slash);
        px(buf, ox + 22, y + 10, slash2);
        px(buf, ox + 23, y + 11, slash2);
        px(buf, ox + 21, y + 17, slash);
        px(buf, ox + 22, y + 16, slash2);
      }
    } else if (f === 2) {
      // 下劈
      rect(buf, ax, y + 14, 3, 3, cfg.body);
      rect(buf, ox + 18, y + 16, 2, 2, cfg.skin);
      if (acc === 'spear') {
        line(buf, ox + 16, y + 14, ox + 23, y + 21, wood);
        rect(buf, ox + 21, y + 18, 3, 3, steel);
      } else if (acc === 'staff') {
        rect(buf, ox + 16, y + 14, 2, 8, wood);
        ellipse(buf, ox + 18, y + 23, 3, 3, C('#7fe7ff', 0.8));
        rect(buf, ox + 17, y + 22, 2, 2, C('#ffffff'));
      } else if (acc === 'club') {
        rect(buf, ox + 17, y + 16, 3, 3, wood);
        rect(buf, ox + 18, y + 19, 4, 5, wood);
        rect(buf, ox + 19, y + 23, 3, 2, woodD);
      } else {
        line(buf, ox + 17, y + 15, ox + 22, y + 21, steel);
        line(buf, ox + 18, y + 15, ox + 23, y + 20, steelD);
        rect(buf, ox + 16, y + 13, 3, 3, gold);
        rect(buf, ox + 15, y + 12, 2, 2, wood);
        px(buf, ox + 20, y + 22, slash);
        px(buf, ox + 21, y + 21, slash2);
      }
    } else {
      // 收势
      rect(buf, ax, y + 14, 2, 5, cfg.body);
      rect(buf, ax, y + 19, 2, 2, cfg.skin);
      if (acc === 'sword') {
        rect(buf, ox + 17, y + 19, 2, 7, steel);
        rect(buf, ox + 16, y + 18, 4, 2, gold);
      }
    }
  } else if (dir === 'down') {
    if (f === 0) {
      rect(buf, ox + 16, y + 14, 2, 4, cfg.body);
      rect(buf, ox + 16, y + 18, 2, 2, cfg.skin);
      if (acc === 'sword') {
        rect(buf, ox + 17, y + 3, 2, 9, steel);
        rect(buf, ox + 16, y + 12, 4, 2, gold);
      } else {
        rect(buf, ox + 17, y + 5, 2, 9, wood);
        if (acc === 'staff') { ellipse(buf, ox + 18, y + 3, 2, 2, C('#7fe7ff', 0.85)); }
      }
    } else if (f === 1) {
      // 身前横扫
      rect(buf, ox + 16, y + 15, 3, 2, cfg.body);
      if (acc === 'spear') {
        rect(buf, ox + 10, y + 20, 9, 2, wood);
        rect(buf, ox + 18, y + 19, 3, 4, steel);
      } else if (acc === 'staff') {
        rect(buf, ox + 9, y + 19, 8, 2, wood);
        ellipse(buf, ox + 18, y + 20, 2, 2, C('#7fe7ff', 0.85));
      } else if (acc === 'club') {
        rect(buf, ox + 10, y + 19, 7, 3, wood);
        rect(buf, ox + 16, y + 18, 4, 5, wood);
      } else {
        rect(buf, ox + 8, y + 20, 10, 2, steel);
        rect(buf, ox + 16, y + 19, 3, 4, gold);
        px(buf, ox + 7, y + 19, slash2);
        px(buf, ox + 8, y + 18, slash);
        px(buf, ox + 18, y + 22, slash2);
      }
    } else if (f === 2) {
      rect(buf, ox + 15, y + 15, 2, 3, cfg.body);
      if (acc === 'spear') {
        rect(buf, ox + 12, y + 16, 2, 12, wood);
        rect(buf, ox + 11, y + 26, 4, 3, steel);
      } else if (acc === 'staff') {
        rect(buf, ox + 12, y + 16, 2, 8, wood);
        ellipse(buf, ox + 13, y + 25, 3, 2, C('#7fe7ff', 0.8));
      } else if (acc === 'club') {
        rect(buf, ox + 11, y + 18, 4, 4, wood);
        rect(buf, ox + 10, y + 22, 6, 4, wood);
      } else {
        rect(buf, ox + 12, y + 19, 2, 9, steel);
        rect(buf, ox + 10, y + 18, 6, 2, gold);
        px(buf, ox + 10, y + 26, slash);
        px(buf, ox + 15, y + 25, slash2);
      }
    } else {
      rect(buf, ox + 16, y + 15, 2, 4, cfg.body);
      if (acc === 'sword') rect(buf, ox + 16, y + 20, 2, 6, steelD);
    }
  } else {
    // up
    if (f === 0) {
      rect(buf, ox + 16, y + 14, 2, 4, cfg.body);
      if (acc === 'sword') {
        rect(buf, ox + 17, y + 3, 2, 9, steel);
        rect(buf, ox + 16, y + 12, 4, 2, gold);
      } else {
        rect(buf, ox + 17, y + 5, 2, 9, wood);
      }
    } else if (f === 1) {
      rect(buf, ox + 16, y + 10, 2, 3, cfg.body);
      if (acc === 'spear') {
        rect(buf, ox + 8, y + 2, 10, 2, wood);
        rect(buf, ox + 17, y + 1, 3, 4, steel);
      } else if (acc === 'staff') {
        rect(buf, ox + 7, y + 2, 9, 2, wood);
        ellipse(buf, ox + 17, y + 2, 2, 2, C('#7fe7ff', 0.85));
      } else if (acc === 'club') {
        rect(buf, ox + 8, y + 2, 7, 3, wood);
        rect(buf, ox + 14, y + 1, 4, 5, wood);
      } else {
        rect(buf, ox + 8, y + 2, 9, 2, steel);
        rect(buf, ox + 15, y + 1, 3, 4, gold);
        px(buf, ox + 7, y + 1, slash2);
        px(buf, ox + 8, y + 0, slash);
        px(buf, ox + 17, y + 5, slash2);
      }
    } else if (f === 2) {
      rect(buf, ox + 16, y + 9, 2, 3, cfg.body);
      if (acc === 'spear') {
        rect(buf, ox + 12, y + 0, 2, 14, wood);
        rect(buf, ox + 11, y + 0, 4, 3, steel);
      } else if (acc === 'staff') {
        rect(buf, ox + 12, y + 4, 2, 9, wood);
        ellipse(buf, ox + 13, y + 1, 3, 2, C('#7fe7ff', 0.8));
      } else if (acc === 'club') {
        rect(buf, ox + 11, y + 4, 4, 4, wood);
        rect(buf, ox + 10, y + 0, 6, 4, wood);
      } else {
        rect(buf, ox + 12, y + 0, 2, 10, steel);
        rect(buf, ox + 10, y + 8, 6, 2, gold);
        px(buf, ox + 9, y + 2, slash2);
        px(buf, ox + 15, y + 1, slash);
      }
    } else {
      rect(buf, ox + 16, y + 14, 2, 4, cfg.body);
      if (acc === 'sword') rect(buf, ox + 17, y + 18, 2, 7, steelD);
    }
  }
}

function drawCast(buf, ox, oy, dir, cfg, f, special) {
  const y = oy + special.uy;
  const cyan = C('#7fe7ff', 0.9), cyanL = C('#e8fdff'), mag = C('#ff7ad9', 0.85);
  const r = 1 + f;
  let cx = ox + 12, cy = y + 20;
  if (dir === 'right') { cx = ox + 20; cy = y + 13; rect(buf, ox + 16, y + 13, 4, 2, cfg.body); }
  else if (dir === 'up') { cx = ox + 12; cy = y + 2; }
  // 法杖/法球随施法前移
  if (cfg.acc === 'staff') {
    if (dir === 'right') { rect(buf, ox + 16, y + 12, 4, 2, C('#7a5230')); }
    else { rect(buf, ox + 12, y + 12, 2, 6, C('#7a5230')); }
  }
  ellipse(buf, cx, cy, r + 1, r + 1, mag);
  ellipse(buf, cx, cy, r, r, cyan);
  if (f >= 1) ellipse(buf, cx, cy, Math.max(1, r - 1), Math.max(1, r - 1), cyanL);
  const spark = [[-3, -2], [3, -3], [4, 2], [-4, 3], [0, -5], [-2, 4]];
  for (let i = 0; i < Math.min(spark.length, 2 + f); i++) {
    px(buf, cx + spark[i][0], cy + spark[i][1], i % 2 ? cyan : C('#ffffff', 0.9));
  }
}

function drawHumanFrame(buf, ox, oy, dir, pose, f, cfg, col) {
  const special = { pose, uy: 0, extendedArm: false };
  if (pose === 'walk') {
    if (f % 2 === 1) special.uy = -1;
  } else if (pose === 'idle') {
    special.uy = f;
  } else if (pose === 'attack') {
    special.extendedArm = f === 1 || f === 2;
    if (f === 3) special.uy = 0;
  } else if (pose === 'cast') {
    special.extendedArm = true;
  } else if (pose === 'hurt') {
    special.uy = 0;
  }

  let armDY = 0, armDX = 0;
  if (pose === 'walk') {
    if (f === 1) armDY = 1;
    else if (f === 3) armDY = -1;
    if (dir === 'right') armDX = f === 1 ? -1 : f === 3 ? 1 : 0;
  }

  if (pose === 'attack') {
    drawLegs(buf, ox, oy, dir, 0, cfg, { pose: 'idle' });
    drawTorso(buf, ox, oy, dir, cfg, 0, 0, 0, { pose: 'attack', extendedArm: true });
    drawHead(buf, ox, oy, dir, cfg, 0, special);
    drawAttack(buf, ox, oy, dir, cfg, f, special);
  } else if (pose === 'cast') {
    drawLegs(buf, ox, oy, dir, 0, cfg, { pose: 'idle' });
    drawTorso(buf, ox, oy, dir, cfg, 0, 0, 0, { pose: 'attack', extendedArm: true });
    drawHead(buf, ox, oy, dir, cfg, 0, special);
    drawCast(buf, ox, oy, dir, cfg, f, special);
  } else {
    drawLegs(buf, ox, oy, dir, f, cfg, special);
    drawTorso(buf, ox, oy, dir, cfg, special.uy, armDY, armDX, special);
    drawHead(buf, ox, oy, dir, cfg, special.uy, special);
    drawWeaponWalk(buf, ox, oy, dir, cfg, special.uy, armDY, armDX, special);
  }
  if (pose === 'hurt') {
    tintFrame(buf, ox, oy, FRAME_W, FRAME_H, [255, 86, 86], f === 0 ? 0.5 : 0.28);
  }
  void col;
}

export function makeHumanSheet(cfg) {
  const buf = makeBuf(FRAME_W * COLS, FRAME_H * ROWS);
  ROWS_ORDER.forEach((dir, row) => {
    const oy = row * FRAME_H;
    const put = (col, pose, f) => {
      const ox = col * FRAME_W;
      drawHumanFrame(buf, ox, oy, dir === 'left' ? 'right' : dir, pose, f, cfg);
      if (dir === 'left') mirrorFrame(buf, ox, oy, FRAME_W, FRAME_H);
    };
    for (let f = 0; f < 4; f++) put(COL.walk + f, 'walk', f);
    for (let f = 0; f < 2; f++) put(COL.idle + f, 'idle', f);
    for (let f = 0; f < 4; f++) put(COL.attack + f, 'attack', f);
    for (let f = 0; f < 4; f++) put(COL.cast + f, 'cast', f);
    for (let f = 0; f < 2; f++) put(COL.hurt + f, 'hurt', f === 0 ? 0 : 1);
  });
  return buf;
}

// ---------------- slime generator ----------------
export function makeSlimeSheet(cfg) {
  const buf = makeBuf(FRAME_W * COLS, FRAME_H * ROWS);
  ROWS_ORDER.forEach((dir, row) => {
    const oy = row * FRAME_H;
    const put = (col, pose, f) => {
      const ox = col * FRAME_W;
      // 压扁/拉伸参数
      let rx = 7, ry = 5, cy = 23, dx = 0, dy = 0;
      if (pose === 'walk') {
        const k = [0, 1, 0, 2][f];
        if (k === 1) { rx = 8; ry = 4; cy = 24; dx = -1; }
        if (k === 2) { rx = 6; ry = 6; cy = 22; dx = 1; }
      } else if (pose === 'idle') {
        if (f === 1) { rx = 7; ry = 4; cy = 24; }
      } else if (pose === 'attack') {
        if (f === 0) { ry = 4; cy = 24; rx = 8; }
        if (f === 1) { ry = 6; cy = 22; rx = 7; }
        if (f === 2) { ry = 6; cy = 22; rx = 6; dx = dir === 'left' ? -3 : dir === 'right' ? 3 : 0; }
        if (f === 3) { ry = 4; cy = 24; rx = 8; }
      } else if (pose === 'cast') {
        ry = 5 + (f % 2); cy = 24 - (f % 2);
      }
      const cx = 12 + dx;
      // 阴影由引擎绘制；这里画身体
      ellipse(buf, ox + cx, oy + cy, rx, ry, cfg.body);
      ellipse(buf, ox + cx, oy + cy - 1, Math.max(1, rx - 2), Math.max(1, ry - 2), cfg.bodyLight);
      // 底部深色
      rect(buf, ox + cx - rx + 1, oy + cy + ry - 1, rx * 2 - 2, 1, cfg.bodyDark);
      // 高光
      rect(buf, ox + cx - rx + 2, oy + cy - ry + 1, 2, 1, cfg.highlight);
      px(buf, ox + cx - rx + 1, oy + cy - ry + 2, cfg.highlight);
      // 眼睛
      const eyeY = oy + cy - 1;
      if (dir === 'down') {
        rect(buf, ox + cx - 3, eyeY, 2, 2, C('#ffffff'));
        rect(buf, ox + cx + 2, eyeY, 2, 2, C('#ffffff'));
        rect(buf, ox + cx - 3, eyeY + 1, 1, 1, C('#14221c'));
        rect(buf, ox + cx + 2, eyeY + 1, 1, 1, C('#14221c'));
        if (pose === 'attack' && f === 2) rect(buf, ox + cx - 1, eyeY + 2, 3, 2, C('#14221c'));
      } else if (dir === 'right') {
        rect(buf, ox + cx + 1, eyeY, 2, 2, C('#ffffff'));
        px(buf, ox + cx + 2, eyeY + 1, C('#14221c'));
        rect(buf, ox + cx - 2, eyeY, 1, 2, C('#ffffff'));
      } else if (dir === 'left') {
        rect(buf, ox + cx - 3, eyeY, 2, 2, C('#ffffff'));
        px(buf, ox + cx - 3, eyeY + 1, C('#14221c'));
        rect(buf, ox + cx + 1, eyeY, 1, 2, C('#ffffff'));
      } else {
        // 背面：无眼，加背部亮斑
        rect(buf, ox + cx - 2, oy + cy - 2, 3, 2, cfg.highlight);
      }
      if (pose === 'cast') {
        const cy2 = oy + 12 - f;
        ellipse(buf, ox + cx, cy2, 2 + (f % 2), 2, C('#7fe7ff', 0.8));
        px(buf, ox + cx, cy2, C('#ffffff'));
      }
      if (pose === 'hurt') tintFrame(buf, ox, oy, FRAME_W, FRAME_H, [255, 86, 86], 0.45);
    };
    for (let f = 0; f < 4; f++) put(COL.walk + f, 'walk', f);
    for (let f = 0; f < 2; f++) put(COL.idle + f, 'idle', f);
    for (let f = 0; f < 4; f++) put(COL.attack + f, 'attack', f);
    for (let f = 0; f < 4; f++) put(COL.cast + f, 'cast', f);
    for (let f = 0; f < 2; f++) put(COL.hurt + f, 'hurt', f);
  });
  return buf;
}
