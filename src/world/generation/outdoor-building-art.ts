import type { EnvAssets } from '../../assets';
import { TILE, type Building } from '../../data';
import { isHerbWorkshop } from './herb-workshop';
import { southWaystationKind } from './south-waystation';

export function outdoorBuildingArtJob(b: Readonly<Building>, env: EnvAssets | null) {
  const kind = southWaystationKind(b);
  const id = isHerbWorkshop(b) ? 'herb_drying_shed' : kind === 'inn' ? 'wayside_inn_blue' : kind === 'shed' ? 'wayside_freight_shed' : null;
  const sprite = id ? env?.buildings[id] : null;
  if (!sprite) return null;
  const scale = env?.hdScale ?? 3;
  const w = sprite.img.naturalWidth / scale, h = sprite.img.naturalHeight / scale;
  if (!w || !h) return null;
  const x = b.tx * TILE + sprite.ox, y = b.tz * TILE + sprite.oy;
  const base = (b.tz + b.th) * TILE;
  // The staged image includes its exact transparent gutter and authored foot
  // anchor. Do not stretch or add a second bottom-pad correction.
  return { x0:x, x1:x+w, y0:y, y1:y+h, y:base, radius:b.tw*TILE/2,
    draw(c:CanvasRenderingContext2D) {
      c.imageSmoothingEnabled=false;
      c.drawImage(sprite.img,x,y,w,h);
    },
  };
}
