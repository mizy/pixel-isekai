export const W = 480;
export const H = 270;
export const TILE = 16;
export const MAP_TILES = 96;
export const WORLD = MAP_TILES * TILE;
export const TITLE = '转生剑与魔法异世界';
export const VERSION = 'v0.2';

export const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif';

export const FONT_STACK = {
  font: (size: number, weight = 600) => `${weight} ${size}px ${FONT}`,
};

export const COLOR = {
  text: '#f2f0e6',
  textDim: '#a9b0cc',
  gold: '#f0c75a',
  goldDim: '#b8903f',
  cyan: '#7fe7ff',
  red: '#ff6b6b',
  green: '#8be88f',
  panelBg: '#1a1c33',
  shadow: 'rgba(6,7,16,0.85)',
};

export const DIR_ROW: Record<'down' | 'up' | 'left' | 'right', number> = {
  down: 0,
  up: 1,
  left: 2,
  right: 3,
};

export const DIR_VEC: Record<'down' | 'up' | 'left' | 'right', [number, number]> = {
  down: [0, 1],
  up: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};

export const SPRITE_W = 24;
export const SPRITE_H = 32;
export const SPRITE_FEET_Y = 28;
export const ACTION_FRAMES: Record<string, number> = { walk: 0, idle: 4, attack: 6, cast: 10, hurt: 14 };
