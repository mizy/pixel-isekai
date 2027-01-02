import { assemblyBase, equippedSlots, faceExpressions, type ActorRecipe, type ActorSheets } from '../../assets';
import { drawSkin } from '../skeletal/layers';
import { sampleActorRig } from './directions';
import { facePose, type Expression } from './portrait';

type Features = readonly [number, number, number, number, number, number, number, number, string, string];
const features = faceExpressions.parts as unknown as Readonly<Record<string, Features>>;

// Local 200 × 200 face coordinates. Hair, hats and other foreground layers are drawn afterwards.
function animate(
  c: CanvasRenderingContext2D,
  points: Features,
  pose: ReturnType<typeof facePose>,
  mood: Expression,
  copy: (
    x: number,
    y: number,
    w: number,
    h: number,
    dx: number,
    dy: number,
    dw?: number,
    dh?: number,
  ) => void,
) {
  const [mx, my, l, r, ey, rx, ry, w, skin, cheek] = points;
  const blink = pose.blink * pose.blink * (3 - 2 * pose.blink);
  const focus = mood === 'think' ? 0.23 : 0;
  const closure = focus + (1 - focus) * blink;
  c.save();
  c.lineCap = 'round';
  for (const x of [l, r]) {
    const sign = x === l ? -1 : 1;
    const outer = rx * 1.39;
    const lift = mood === 'surprise' ? Math.max(0, pose.emphasis) * 0.21 : 0;
    if (closure === 0 && !lift) continue;
    c.save();
    c.translate(x, ey);
    // Follow the lash silhouette. Leave the brow, the bridge and the cheek highlights outside the mask.
    c.beginPath();
    c.moveTo(-outer, -ry * 0.46);
    c.quadraticCurveTo(-rx * 0.8, -ry * 1.64, 0, -ry * 1.32);
    c.quadraticCurveTo(rx * 0.93, -ry * 1.52, outer, -ry * 0.46);
    c.bezierCurveTo(rx * 1.37, ry * 0.38, rx * 0.84, ry * 1.26, 0, ry * 1.18);
    c.bezierCurveTo(-rx * 0.9, ry * 1.27, -rx * 1.12, ry * 0.26, -outer, -ry * 0.62);
    c.closePath();
    c.clip();
    const lid = c.createLinearGradient(0, -ry, 0, ry);
    lid.addColorStop(0, skin);
    lid.addColorStop(1, cheek);
    c.fillStyle = lid;
    c.fill();
    if (closure > 0.25) {
      c.save();
      c.globalAlpha *= 0.26 * closure;
      c.strokeStyle = '#b66a57';
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(-rx * 0.64, -ry * 0.34);
      c.quadraticCurveTo(0, -ry * 0.56, rx * 0.64, -ry * 0.34);
      c.stroke();
      c.restore();
    }
    const shut = ry * 0.12;
    const h = 1 - closure + lift;
    const centre = shut * closure;
    if (h > 0.05) {
      c.save();
      c.translate(mood === 'think' ? rx * 0.08 : 0, centre);
      c.scale(1, h);
      copy(x - outer, ey - ry * 1.26, 2 * outer, ry * 2.43, -outer, -ry * 1.26);
      c.restore();
    }
    if (closure > 0) {
      c.globalAlpha *= Math.min(1, closure * 1.5);
      c.strokeStyle = '#42232b';
      c.lineWidth = Math.max(1.7, rx * 0.14);
      const y = centre - h * ry * 0.96;
      c.beginPath();
      c.moveTo(-rx * 0.92, y + sign * ry * 0.09);
      c.quadraticCurveTo(0, y + ry * (0.64 * closure - 0.25), rx * 0.92, y - sign * ry * 0.09);
      c.stroke();
    }
    if (closure > 0.55) {
      c.beginPath();
      c.moveTo(sign * rx * 0.67, centre + ry * 0.03);
      c.quadraticCurveTo(sign * rx, centre, sign * rx * 1.06, centre - ry * 0.19);
      c.stroke();
    }
    c.restore();
  }
  c.restore();
  const open = pose.opening;
  if (!open && mood === 'speak') return;
  c.save();
  c.translate(mx, my);
  c.beginPath();
  c.ellipse(0, 0, w + 3, w > 10 ? 6.5 : 3.5, 0, 0, Math.PI * 2);
  c.clip();
  copy(mx - w - 3, my - (w > 10 ? 10 : 6), w * 2 + 6, 2, -w - 3, -7, w * 2 + 6, 14);
  c.restore();
  c.save();
  c.translate(mx, my);
  const surprised = mood === 'surprise';
  const wide = surprised
    ? 3 + open * 1.7
    : mood === 'think'
      ? Math.min(w, 6) + open
      : Math.min(12, w * 0.8 + 2) + open * 1.3;
  const height = surprised ? 2.6 + open * 4.2 : 0.7 + open * (mood === 'think' ? 2.8 : 4.7);
  c.fillStyle = '#6e2b36';
  c.beginPath();
  if (surprised) c.ellipse(0, 0, wide, height, 0, 0, Math.PI * 2);
  else {
    const corners = mood === 'think' ? 1.1 : -1.6;
    c.moveTo(-wide, corners);
    c.quadraticCurveTo(0, -height - corners, wide, corners);
    c.bezierCurveTo(wide * 0.55, height * 1.6, -wide * 0.55, height * 1.6, -wide, corners);
  }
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
  const slots =
    wardrobe && sheets.assembly
      ? { ...recipe.slots, ...equippedSlots(sheets.assembly, wardrobe) }
      : recipe.slots;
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
  drawExpressiveSkin(c, live, { ...recipe, slots }, state, mood);
  c.restore();
  return true;
}

// Front-facing layers only. Apply the face before hair and headwear in either view.
export function drawExpressiveSkin(
  c: CanvasRenderingContext2D,
  live: Parameters<typeof drawSkin>[1],
  recipe: ActorRecipe,
  state: ReturnType<typeof facePose>,
  mood: Expression,
) {
  const { face, hair, hat } = recipe.slots;
  drawSkin(c, live, (head) => {
    const { part, source } = head;
    const key = head.binding
      ? 'binding:' + head.binding
      : face && face === hair && face === hat
        ? 'fitted:' + face
        : 'face:' + face;
    const points = features[key] ?? features[assemblyBase(recipe.body)];
    c.save();
    c.translate(-part.pivotX, -part.pivotY);
    c.scale(part.width / 200, part.height / 200);
    animate(c, points, state, mood, (u, v, w, h, dx, dy, dw = w, dh = h) => {
      const sx = part.width / 200,
        sy = part.height / 200;
      c.drawImage(source ?? live.sheet, part.x + u * sx, part.y + v * sy, w * sx, h * sy, dx, dy, dw, dh);
    });
    c.restore();
  });
}
