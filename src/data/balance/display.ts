export const W = 480;
export const H = 270;
export const TILE = 16;
/** 每页 96 格；世界是画册摊开的 4×4 页 = 384×384 格（1 格 = 8m，约 3.07km 见方） */
export const MAP_TILES = 384;
export const WORLD = MAP_TILES * TILE;
export const TITLE = '像素尽头';
export const VERSION = 'v1.15.7';

/** icons.png 的固定操作图标。技能随装备槽切换，取自 ACTIVE_SKILLS。 */
export const CONTROL_ICONS = Object.freeze({ attack: 4, potion: 6, bag: 15, interact: 22, pause: 23 });

export const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif';

export const FONT_STACK = Object.freeze({
  font: (size: number, weight = 600) => `${weight} ${size}px ${FONT}`,
});

export const COLOR = Object.freeze({
  text: '#f5f3ea',
  textDim: '#c6cce8',
  gold: '#f0c75a',
  sideQuest: '#ff9acb',
  goldDim: '#b8903f',
  cyan: '#7fe7ff',
  red: '#ff6b6b',
  green: '#8be88f',
  panelBg: '#1a1c33',
  shadow: 'rgba(6,7,16,0.85)',
});

export const DIR_ROW: Record<'down' | 'up' | 'left' | 'right', number> = Object.freeze({
  down: 0,
  up: 1,
  left: 2,
  right: 3,
});

export const DIR_VEC = Object.freeze({
  down: Object.freeze([0, 1] as const),
  up: Object.freeze([0, -1] as const),
  left: Object.freeze([-1, 0] as const),
  right: Object.freeze([1, 0] as const),
});

export const SPRITE_W = 24;
export const SPRITE_H = 32;
export const SPRITE_FEET_Y = 28;
export const ACTION_FRAMES: Record<string, number> = Object.freeze({
  walk: 0,
  idle: 4,
  attack: 6,
  cast: 10,
  hurt: 14,
});
/** 高清资产源倍率：精灵帧 72×96 / 瓦片 48×48 / 环境建筑均按 3× 逻辑尺寸存储 */
export const HD_ASSET_SCALE = 3;
export const PORTRAIT_HD_SIZE = 512;
