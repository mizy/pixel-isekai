import { PLACES, TILE } from '../../data';

export function regionNameAt(x: number, y: number, inDungeon: boolean): string {
  if (inDungeon) return '腐朽地牢';
  const tx = x / TILE;
  const tz = y / TILE;
  if (tx <= 6.5 || tz <= 6.5 || tx >= 377.5 || tz >= 377.5) return '世界边缘';
  if (tx >= 309 && tx <= 327 && tz >= 144 && tz <= 164) return '腐朽地牢';
  if (((tx - PLACES.ruins.tx) / 17) ** 2 + ((tz - PLACES.ruins.tz) / 13) ** 2 < 1.25) return '西北遗迹';
  if (Math.hypot(tx - PLACES.portal.tx, tz - PLACES.portal.tz) < 5.5) return '星界传送门';
  if (((tx - PLACES.lake.tx) / 22) ** 2 + ((tz - PLACES.lake.tz) / 16) ** 2 < 1.2) return '月影池塘';
  if (tx >= 138 && tx <= 153 && tz >= 182 && tz <= 197) return '药草园';
  if (tx >= 192 && tx <= 252 && tz >= 145 && tz <= 205) return '农田';
  if (tx >= 126 && tx <= 190 && tz >= 130 && tz <= 184) return '晨星镇';
  if (tx >= 250 && tx <= 352 && tz >= 86 && tz <= 280) return '东部森林';
  if (tz >= 308) return '月影河畔';
  return '镇外荒野';
}
