import { assemblyBase, equippedSlots, faceExpressions, type ActorSheets } from '../../assets';
import { drawSkin } from '../skeletal/layers';
import { sampleActorRig } from './directions';
import { facePose, type Expression } from './portrait';

type Features = readonly [number, number, number, number, number, number, number, number, string];
const features = faceExpressions.parts as unknown as Readonly<Record<string, Features>>;

// Local 200 × 200 face coordinates. Hair, hats and other foreground layers are drawn afterwards.
function animate(
  c: CanvasRenderingContext2D,
  points: Features,
  pose: ReturnType<typeof facePose>,
  mood: Expression,
) {
  const [mx, my, l, r, ey, rx, ry, w, skin] = points;
  const closure = Math.max(pose.blink, mood === 'think' ? 0.32 : 0);
  for (const x of [l, r]) {
    if (closure <= 0) continue;
    const edge = ey - ry + 2 * ry * closure;
    c.save();
    c.beginPath();
    c.roundRect(x - rx - 1, ey - ry - 2, rx * 2 + 2, ry * 2 + 4, ry * 0.45);
    c.clip();
    c.fillStyle = skin;
    c.fillRect(x - rx - 1, ey - ry - 2, 2 * rx + 2, edge - ey + ry + 4);
    c.beginPath();
    c.moveTo(x - rx, edge - 3);
    c.quadraticCurveTo(x, edge + 1, x + rx, edge - 3);
    c.strokeStyle = '#43222a';
    c.lineWidth = 2.5;
    c.stroke();
    c.restore();
  }
  const open = Math.max(pose.opening, mood === 'surprise' ? 0.4 : 0);
  if (!open && mood === 'speak') return;
  c.save();
  c.translate(mx, my);
  c.fillStyle = skin;
  c.beginPath();
  c.ellipse(0, 0, w + 2, w > 10 ? 5 : 2.6, 0, 0, Math.PI * 2);
  c.fill();
  const wide = (mood === 'surprise' ? 0.33 : 0.78) * w + 1.6 + open;
  const height = 1 + open * (mood === 'surprise' ? 7 : 5);
  c.fillStyle = '#612433';
  c.beginPath();
  c.ellipse(0, 0, wide, height, 0, 0, Math.PI * 2);
  c.fill();
  if (open > 0.28) {
    c.clip();
    c.fillStyle = '#ef9692';
    c.beginPath();
    c.ellipse(0, height * 0.75, wide * 0.76, height * 0.45, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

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
  const live = sampleActorRig(
    sheets,
    cell,
    { dir: 'down', phase: 0, moving: false, time: clock, stride: 0, wardrobe },
    { x: 0, y: 0 },
    1,
  )?.live;
  const head = live?.layers.find((l) => l.name === 'head');
  if (!live || !head) return false;
  const base = assemblyBase(recipe.body);
  const { face, hair, hat } =
    wardrobe && sheets.assembly
      ? { ...recipe.slots, ...equippedSlots(sheets.assembly, wardrobe) }
      : recipe.slots;
  const key = head.binding
    ? 'binding:' + head.binding
    : face && face === hair && face === hat
      ? 'fitted:' + face
      : 'face:' + face;
  const points = features[key] ?? features[base];
  const state = facePose(text, elapsed, clock, mood);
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
  drawSkin(c, live, ({ part }) => {
    c.save();
    c.translate(-part.pivotX, -part.pivotY);
    c.scale(part.width / 200, part.height / 200);
    animate(c, points, state, mood);
    c.restore();
  });
  c.restore();
  return true;
}
