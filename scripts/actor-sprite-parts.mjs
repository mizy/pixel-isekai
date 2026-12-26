// 角色精灵表协议与类人身体部件绘制（腿/躯干/头/持握武器）。
// 公开入口：FRAME_W、FRAME_H、COLS、ROWS、ROWS_ORDER、COL、
//           drawLegs、drawTorso、drawHead、drawWeaponWalk。
// 协议：cfg 为角色配色/造型对象（见脚本内 humans）；special = { pose, uy?, extendedArm? }；
//       buf 为 { w, h, data } RGBA 像素缓冲；坐标 ox/oy 为帧左上角；dir ∈ down/up/right。
// 副作用：只修改调用方传入的 buf；不持有跨调用可变状态；依赖 ./pixel-buffer.mjs，无反向依赖。
import { C, px, rect } from './pixel-buffer.mjs';

// ---------------- sprite sheet schema ----------------
// 帧 24x32，4 行方向（下/上/左/右），16 列动作：
// 0-3 行走 | 4-5 待机 | 6-9 攻击 | 10-13 施法 | 14-15 受击
export const FRAME_W = 24, FRAME_H = 32, COLS = 16, ROWS = 4;
export const ROWS_ORDER = ['down', 'up', 'left', 'right'];
export const COL = { walk: 0, idle: 4, attack: 6, cast: 10, hurt: 14 };

// ---------------- humanoid generator ----------------
const BASE_POSE_WALK = [0, 1, 2, 3];

export function drawLegs(buf, ox, oy, dir, f, cfg, special) {
  const pants = cfg.legs, pantsD = cfg.legsDark, boot = cfg.boots, sole = cfg.sole;
  let liftL = 0, liftR = 0, swing = 0;
  if (special.pose === 'walk') {
    if (dir === 'right') swing = f === 1 ? 1 : f === 3 ? -1 : 0;
    else {
      liftL = f === 1 ? 1 : 0;
      liftR = f === 3 ? 1 : 0;
    }
  }
  const drawLeg = (x, lift, dark) => {
    const p = dark ? pantsD : pants;
    rect(buf, ox + x, oy + 20, 3, 5 - lift, p);
    rect(buf, ox + x, oy + 25 - lift, 3, 3, boot);
    rect(buf, ox + x, oy + 27 - lift, 3, 1, sole);
  };
  if (dir === 'right') {
    drawLeg(10 - swing, 0, true);
    drawLeg(12 + swing, 0, false);
  } else {
    drawLeg(9, liftL, false);
    drawLeg(13, liftR, false);
  }
}

export function drawTorso(buf, ox, oy, dir, cfg, uy, armDY, armDX, special) {
  const body = cfg.body, bodyD = cfg.bodyDark, trim = cfg.trim;
  const y = oy + uy;
  // 披风（背后露出）
  if (cfg.cape && dir !== 'up') {
    rect(buf, ox + 6, y + 13, 12, 7, cfg.cape);
    rect(buf, ox + 6, y + 19, 12, 1, cfg.capeDark);
  }
  // 躯干
  rect(buf, ox + 7, y + 13, 10, 2, body);
  rect(buf, ox + 8, y + 15, 8, 5, body);
  // 右侧阴影 + 底边
  rect(buf, ox + 15, y + 13, 1, 6, bodyD);
  rect(buf, ox + 8, y + 19, 8, 1, bodyD);
  // 领口
  rect(buf, ox + 10, y + 13, 4, 1, trim);
  // 腰带
  rect(buf, ox + 8, y + 18, 8, 1, cfg.belt);
  rect(buf, ox + 11, y + 18, 2, 1, cfg.buckle);
  if (cfg.apron && dir !== 'up') {
    rect(buf, ox + 9, y + 15, 6, 5, cfg.apron);
    rect(buf, ox + 10, y + 16, 4, 1, cfg.apronDark);
  }
  if (cfg.cape && dir === 'up') {
    rect(buf, ox + 7, y + 13, 10, 7, cfg.cape);
    rect(buf, ox + 6, y + 13, 1, 6, cfg.capeDark);
    rect(buf, ox + 17, y + 13, 1, 6, cfg.capeDark);
    rect(buf, ox + 8, y + 19, 8, 1, cfg.capeDark);
    rect(buf, ox + 8, y + 20, 8, 1, trim);
  }
  // 手臂
  if (special.pose === 'attack' && special.extendedArm) {
    // 手臂前伸由武器/独立逻辑处理
  } else if (dir === 'right') {
    const ax = ox + 16 + armDX;
    rect(buf, ax, y + 14 + armDY, 2, 5, body);
    rect(buf, ax, y + 19 + armDY, 2, 2, cfg.armor ?? cfg.skin);
  } else {
    const lY = y + 14 + armDY;
    const rY = y + 14 - armDY;
    rect(buf, ox + 5, lY, 3, 5, body);
    rect(buf, ox + 5, lY + 5, 3, 2, cfg.armor ?? cfg.skin);
    rect(buf, ox + 16, rY, 3, 5, body);
    rect(buf, ox + 16, rY + 5, 3, 2, cfg.armor ?? cfg.skin);
  }
}

export function drawHead(buf, ox, oy, dir, cfg, uy, special) {
  const y = oy + uy;
  const skin = cfg.skin, skinD = cfg.skinDark, hair = cfg.hair, hairL = cfg.hairLight, hairD = cfg.hairDark;
  const style = cfg.hairStyle;
  if (dir === 'down') {
    // 脖子
    rect(buf, ox + 11, y + 12, 2, 1, skinD);
    // 脸
    rect(buf, ox + 9, y + 7, 6, 5, skin);
    rect(buf, ox + 14, y + 7, 1, 5, skinD);
    // 头发
    rect(buf, ox + 8, y + 4, 8, 3, hair);
    rect(buf, ox + 8, y + 7, 1, 2, hair);
    rect(buf, ox + 15, y + 7, 1, 2, hair);
    rect(buf, ox + 10, y + 4, 3, 1, hairL);
    // 眼睛
    rect(buf, ox + 10, y + 8, 1, 2, cfg.eye ?? C('#1b1626'));
    rect(buf, ox + 13, y + 8, 1, 2, cfg.eye ?? C('#1b1626'));
    rect(buf, ox + 11, y + 10, 2, 1, skinD);
    if (style === 'helmet') {
      rect(buf, ox + 7, y + 4, 10, 5, cfg.helm);
      rect(buf, ox + 9, y + 4, 4, 1, cfg.helmLight);
      rect(buf, ox + 9, y + 8, 6, 1, C('#101322'));
      rect(buf, ox + 7, y + 9, 2, 3, cfg.helm);
      rect(buf, ox + 15, y + 9, 2, 3, cfg.helm);
      rect(buf, ox + 11, y + 5, 2, 3, cfg.trim);
    } else if (style === 'hat') {
      rect(buf, ox + 6, y + 4, 12, 2, cfg.hat);
      rect(buf, ox + 6, y + 5, 12, 1, cfg.hatDark);
      rect(buf, ox + 9, y + 2, 6, 2, cfg.hat);
      rect(buf, ox + 10, y + 1, 4, 1, cfg.hat);
      rect(buf, ox + 11, y + 0, 2, 1, cfg.hatDark);
      rect(buf, ox + 9, y + 4, 6, 1, cfg.trim);
      px(buf, ox + 14, y + 2, C('#fff3b0'));
    } else if (style === 'hood') {
      rect(buf, ox + 7, y + 3, 10, 9, cfg.hat);
      rect(buf, ox + 7, y + 3, 10, 2, cfg.hatDark);
      rect(buf, ox + 9, y + 7, 6, 4, skin);
      rect(buf, ox + 8, y + 6, 2, 3, hair);
      rect(buf, ox + 14, y + 6, 2, 3, hair);
      rect(buf, ox + 13, y + 8, 1, 2, C('#7ff6ff', 1));
      rect(buf, ox + 7, y + 12, 10, 1, cfg.trim);
      // 像素崩坏缺口
      rect(buf, ox + 16, y + 9, 1, 2, C('#ff5fd2'));
      rect(buf, ox + 6, y + 10, 1, 1, C('#7ff6ff'));
    } else if (style === 'bun') {
      rect(buf, ox + 10, y + 2, 4, 3, hair);
      rect(buf, ox + 11, y + 2, 2, 1, hairL);
      rect(buf, ox + 8, y + 7, 1, 3, hair);
      rect(buf, ox + 15, y + 7, 1, 3, hair);
    } else if (style === 'cap') {
      rect(buf, ox + 7, y + 3, 10, 3, cfg.hat);
      rect(buf, ox + 7, y + 5, 11, 1, cfg.hatDark);
      rect(buf, ox + 16, y + 2, 3, 1, C('#e2513f'));
      rect(buf, ox + 10, y + 10, 4, 1, hairD);
      // 小胡子
      rect(buf, ox + 10, y + 10, 4, 1, hair);
    } else if (style === 'wild') {
      // 无发 + 尖耳（哥布林）
      rect(buf, ox + 9, y + 4, 6, 3, skin);
      rect(buf, ox + 9, y + 4, 3, 1, skinD);
      rect(buf, ox + 6, y + 6, 3, 2, skin);
      rect(buf, ox + 5, y + 6, 1, 1, skinD);
      rect(buf, ox + 15, y + 6, 3, 2, skin);
      rect(buf, ox + 18, y + 6, 1, 1, skinD);
      rect(buf, ox + 10, y + 8, 1, 1, C('#ff5a3c'));
      rect(buf, ox + 13, y + 8, 1, 1, C('#ff5a3c'));
      rect(buf, ox + 11, y + 10, 3, 1, C('#241a12'));
      px(buf, ox + 11, y + 10, C('#f4f0d8'));
      px(buf, ox + 13, y + 10, C('#f4f0d8'));
    } else {
      if (cfg.headband) rect(buf, ox + 8, y + 6, 8, 1, cfg.headband);
      if (cfg.moustache) rect(buf, ox + 10, y + 10, 4, 1, hair);
    }
  } else if (dir === 'up') {
    rect(buf, ox + 8, y + 4, 8, 8, hair);
    rect(buf, ox + 9, y + 4, 4, 1, hairL);
    rect(buf, ox + 8, y + 11, 8, 1, hairD);
    if (style === 'helmet') {
      rect(buf, ox + 7, y + 4, 10, 8, cfg.helm);
      rect(buf, ox + 9, y + 4, 4, 1, cfg.helmLight);
      rect(buf, ox + 11, y + 5, 2, 6, cfg.trim);
    } else if (style === 'hat') {
      rect(buf, ox + 6, y + 4, 12, 2, cfg.hat);
      rect(buf, ox + 9, y + 2, 6, 2, cfg.hat);
      rect(buf, ox + 10, y + 1, 4, 1, cfg.hat);
      rect(buf, ox + 11, y + 0, 2, 1, cfg.hatDark);
      rect(buf, ox + 9, y + 4, 6, 1, cfg.trim);
    } else if (style === 'hood') {
      rect(buf, ox + 7, y + 3, 10, 9, cfg.hat);
      rect(buf, ox + 9, y + 3, 4, 1, cfg.hatDark);
      rect(buf, ox + 7, y + 12, 10, 1, cfg.trim);
      rect(buf, ox + 16, y + 9, 1, 2, C('#ff5fd2'));
    } else if (style === 'bun') {
      rect(buf, ox + 10, y + 2, 4, 3, hair);
      rect(buf, ox + 11, y + 2, 2, 1, hairL);
    } else if (style === 'cap') {
      rect(buf, ox + 7, y + 3, 10, 3, cfg.hat);
      rect(buf, ox + 7, y + 5, 11, 1, cfg.hatDark);
    } else if (style === 'wild') {
      rect(buf, ox + 9, y + 4, 6, 3, skin);
      rect(buf, ox + 6, y + 6, 3, 2, skin);
      rect(buf, ox + 5, y + 6, 1, 1, skinD);
      rect(buf, ox + 15, y + 6, 3, 2, skin);
      rect(buf, ox + 18, y + 6, 1, 1, skinD);
      rect(buf, ox + 9, y + 6, 6, 1, skinD);
    } else if (cfg.headband) {
      rect(buf, ox + 8, y + 6, 8, 1, cfg.headband);
    }
  } else {
    // right 侧脸
    rect(buf, ox + 8, y + 7, 7, 5, skin);
    rect(buf, ox + 15, y + 7, 1, 5, skinD); // 鼻尖轮廓
    rect(buf, ox + 8, y + 4, 7, 3, hair);
    rect(buf, ox + 8, y + 7, 2, 4, hair);
    rect(buf, ox + 9, y + 4, 3, 1, hairL);
    px(buf, ox + 8, y + 9, skinD);
    rect(buf, ox + 12, y + 8, 1, 2, cfg.eye ?? C('#1b1626'));
    if (style === 'helmet') {
      rect(buf, ox + 7, y + 4, 9, 5, cfg.helm);
      rect(buf, ox + 9, y + 4, 3, 1, cfg.helmLight);
      rect(buf, ox + 11, y + 8, 5, 1, C('#101322'));
      rect(buf, ox + 7, y + 9, 2, 3, cfg.helm);
      rect(buf, ox + 11, y + 5, 2, 3, cfg.trim);
    } else if (style === 'hat') {
      rect(buf, ox + 5, y + 4, 13, 2, cfg.hat);
      rect(buf, ox + 5, y + 5, 13, 1, cfg.hatDark);
      rect(buf, ox + 9, y + 2, 5, 2, cfg.hat);
      rect(buf, ox + 10, y + 1, 3, 1, cfg.hat);
      rect(buf, ox + 11, y + 0, 2, 1, cfg.hatDark);
      rect(buf, ox + 9, y + 4, 5, 1, cfg.trim);
      px(buf, ox + 15, y + 3, C('#fff3b0'));
    } else if (style === 'hood') {
      rect(buf, ox + 6, y + 3, 10, 9, cfg.hat);
      rect(buf, ox + 7, y + 3, 8, 2, cfg.hatDark);
      rect(buf, ox + 11, y + 7, 4, 4, skin);
      rect(buf, ox + 10, y + 6, 2, 3, hair);
      rect(buf, ox + 13, y + 8, 1, 2, C('#7ff6ff'));
      rect(buf, ox + 6, y + 12, 10, 1, cfg.trim);
    } else if (style === 'bun') {
      rect(buf, ox + 6, y + 2, 4, 3, hair);
      rect(buf, ox + 7, y + 2, 2, 1, hairL);
    } else if (style === 'cap') {
      rect(buf, ox + 6, y + 3, 11, 3, cfg.hat);
      rect(buf, ox + 10, y + 5, 9, 1, cfg.hatDark);
      rect(buf, ox + 17, y + 2, 3, 1, C('#e2513f'));
      rect(buf, ox + 12, y + 10, 3, 1, hair);
    } else if (style === 'wild') {
      rect(buf, ox + 9, y + 4, 6, 3, skin);
      rect(buf, ox + 7, y + 6, 3, 2, skin);
      rect(buf, ox + 6, y + 6, 1, 1, skinD);
      rect(buf, ox + 12, y + 8, 1, 1, C('#ff5a3c'));
      rect(buf, ox + 13, y + 10, 2, 1, C('#f4f0d8'));
    } else if (cfg.headband) {
      rect(buf, ox + 8, y + 6, 7, 1, cfg.headband);
    }
  }
}

export function drawWeaponWalk(buf, ox, oy, dir, cfg, uy, armDY, armDX, special) {
  const acc = cfg.acc;
  if (!acc) return;
  const steel = C('#d7dcea'), steelD = C('#8f98b3'), wood = C('#7a5230'), woodD = C('#4d3320'), gold = C('#f0c75a');
  const y = oy + uy;
  if (acc === 'sword') {
    // 收在腰侧的短剑
    if (dir === 'right') {
      rect(buf, ox + 16, y + 19, 5, 2, steelD);
      rect(buf, ox + 21, y + 19, 2, 1, steel);
      rect(buf, ox + 15, y + 18, 2, 4, gold);
    } else {
      rect(buf, ox + 16, y + 20, 2, 6, steelD);
      rect(buf, ox + 16, y + 26, 2, 1, steel);
      rect(buf, ox + 15, y + 19, 4, 2, gold);
    }
  } else if (acc === 'spear') {
    const sx = dir === 'right' ? 18 : 17;
    rect(buf, ox + sx, y + 3, 2, 23, wood);
    rect(buf, ox + sx + 2, y + 3, 1, 23, woodD);
    rect(buf, ox + sx, y + 0, 2, 3, steel);
    rect(buf, ox + sx - 1, y + 2, 4, 1, steelD);
    if (special.pose === 'attack' && special.extendedArm) {
      // 突刺由 drawAttack 处理覆盖
    }
  } else if (acc === 'staff') {
    const sx = dir === 'right' ? 18 : 17;
    rect(buf, ox + sx, y + 5, 2, 21, wood);
    rect(buf, ox + sx + 2, y + 5, 1, 21, woodD);
    rect(buf, ox + sx, y + 2, 4, 3, C('#63d8ff'));
    rect(buf, ox + sx + 1, y + 2, 2, 2, C('#e8fdff'));
    px(buf, ox + sx - 1, y + 3, C('#63d8ff', 0.7));
    px(buf, ox + sx + 4, y + 3, C('#63d8ff', 0.7));
  } else if (acc === 'club') {
    const sx = dir === 'right' ? 18 : 17;
    rect(buf, ox + sx, y + 12, 2, 12, wood);
    rect(buf, ox + sx - 1, y + 7, 4, 6, wood);
    rect(buf, ox + sx, y + 8, 2, 2, woodD);
    px(buf, ox + sx + 1, y + 6, steelD);
  }
}
