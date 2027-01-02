import type { ActorSheets } from '../../assets';
import { sampleActorRig } from './directions';
import { drawActorSkin } from './actor-expression';
import { facePose, type Expression } from './portrait';

export function paintActorPortrait(
  c: CanvasRenderingContext2D,
  sheets: ActorSheets | null | undefined,
  cell: number,
  mood: Expression,
  text: string,
  elapsed: number,
  clock: number,
  x: number,
  y: number,
  size: number,
  wardrobe?: readonly (string | undefined)[],
) {
  const recipe = sheets?.assembly?.cells[cell === 1 ? 0 : cell];
  if (!sheets || !recipe) return false;
  const sample = sampleActorRig(
    sheets,
    cell,
    {
      dir: 'down',
      phase: 0,
      moving: false,
      time: clock,
      stride: 0,
      wardrobe,
      expression: { mood, text, elapsed, clock },
    },
    { x: 0, y: 0 },
    1,
  );
  const live = sample?.live;
  const head = live?.layers.find((l) => l.name === 'head');
  if (!live || !head) return false;
  const state = sample?.expression?.state ?? facePose(text, elapsed, clock, mood);
  const top = Math.min(
    ...live.layers
      .filter((l) => ['head', 'hair', 'hat'].includes(l.name))
      .map((l) => l.y - l.scaleY * l.part.pivotY),
  );
  const zoom = (size * 0.655) / (head.y - top);
  c.save();
  c.beginPath();
  c.rect(x, y, size, size);
  c.clip();
  c.translate(x + size * 0.5, y + size * (0.695 + state.breath * 0.003 - state.emphasis * 0.035));
  c.rotate(state.tilt);
  c.scale(zoom, zoom);
  c.translate(-head.x, -head.y);
  drawActorSkin(c, sample);
  c.restore();
  return true;
}
