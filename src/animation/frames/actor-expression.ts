import {
  assemblyBase,
  equippedSlots,
  faceExpressions,
  type ActorRecipe,
  type ActorSheets,
} from '../../assets';
import { drawSkin } from '../skeletal/layers';
import { actorView, type FramePose } from '../transitions/action';
import type { SkinLayer } from '../skeletal/humanoid';
import { facePose, type Expression } from './portrait';

type Features = readonly [number, number, number, number, number, number, number, number, string, string];
const features = faceExpressions.parts as unknown as Readonly<Record<string, Features>>;

// Local 200 × 200 face coordinates. Hair, hats and other foreground layers are drawn afterwards.
function eyePoints(points: Features, view?: readonly number[]) {
  const [, , l, r, line, radius, heightY] = points;
  const eyes = view
    ? [[view[3] * 2, view[4] * 2, view[5] * 2, view[6] * 2]]
    : [
        [l, line, radius, heightY],
        [r, line, radius, heightY],
      ];
  if (view?.length === 10) eyes.push([view[7] * 2, view[8] * 2, view[9] * 2, view[6] * 2]);
  return eyes;
}

function animate(
  c: CanvasRenderingContext2D,
  points: Features,
  view: readonly number[] | undefined,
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
  const [mouthX, mouthY, , , , , , span, skin, cheek] = points;
  const [mx, my, w] = view ? [view[0] * 2, view[1] * 2, view[2] * 2] : [mouthX, mouthY, span];
  const eyes = eyePoints(points, view);
  const blink = pose.blink * pose.blink * (3 - 2 * pose.blink);
  const focus = mood === 'think' ? 0.23 : 0;
  const closure = focus + (1 - focus) * blink;
  c.save();
  c.lineCap = 'round';
  for (const [x, ey, rx, ry] of eyes) {
    const sign = x === eyes[0][0] ? -1 : 1;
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
  if (!w || (!open && mood === 'speak')) return;
  c.save();
  c.translate(mx, my);
  c.beginPath();
  const margin = view ? Math.min(1, w * 0.15) : 3;
  c.ellipse(0, 0, w + margin, w > 10 ? 6.5 : 3.5, 0, 0, Math.PI * 2);
  c.clip();
  copy(mx - w - 3, my - (w > 10 ? 10 : 6), w * 2 + 6, 2, -w - 3, -7, w * 2 + 6, 14);
  c.restore();
  c.save();
  c.translate(mx, my);
  const surprised = mood === 'surprise';
  const desired = surprised
    ? 3 + open * 1.7
    : mood === 'think'
      ? Math.min(w, 6) + open
      : Math.min(12, w * 0.8 + 2) + open * 1.3;
  const wide = view ? Math.min(desired, w) : desired;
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

type Live = Parameters<typeof drawSkin>[1];
type Facing = ReturnType<typeof actorView>;
type State = ReturnType<typeof facePose>;
type ExpressionFrame = {
  recipe: ActorRecipe;
  state: State;
  mood: Expression;
  view: Facing;
  production?: HTMLImageElement | null;
};
const views: Readonly<Record<string, Partial<Record<Facing, readonly number[]>>>> = faceExpressions.views;

export function sampleExpression(
  sheets: ActorSheets,
  cell: number,
  pose: FramePose,
): ExpressionFrame | undefined {
  const expression = pose.expression;
  const recipe = sheets.assembly?.cells[cell === 1 ? 0 : cell];
  if (!expression || !recipe) return;
  const view = actorView(pose);
  if (view === 'up' || view === 'ne') return;
  const { text, elapsed, clock, mood } = expression;
  const state = facePose(text, elapsed, clock, mood);
  if (mood === 'speak' && !state.opening && !state.blink) return;
  const slots =
    pose.wardrobe && sheets.assembly
      ? { ...recipe.slots, ...equippedSlots(sheets.assembly, pose.wardrobe) }
      : recipe.slots;
  return { recipe: { ...recipe, slots }, state, mood, view, production: sheets.production };
}

function featureLayout(
  recipe: ActorRecipe,
  head: SkinLayer,
  view: Facing,
  production?: HTMLImageElement | null,
) {
  const { face, hair, hat } = recipe.slots;
  const { source } = head;
  const donor = recipe.anatomy?.head;
  const base = assemblyBase(
    donor && donor !== 'F1' && donor !== 'T1' && donor !== 'S1' && donor !== 'M1' ? donor : recipe.body,
  );
  const key = head.binding
    ? 'binding:' + head.binding
    : production && source === production && head.bone === 'head'
      ? 'standard:' + recipe.body
      : face && face !== 'none'
        ? face === hair && face === hat && views['fitted:' + face]
          ? 'fitted:' + face
          : 'face:' + face
        : donor === 'F1' || donor === 'T1'
          ? donor
          : base;
  const points = features[key] ?? features['face:' + face] ?? features[base];
  const mapped = views[key]?.[view];
  return { points, mapped };
}

// Normalized local coordinates for the actual front tile used by portraits.
export function portraitEyes(recipe: ActorRecipe, head: SkinLayer, production?: HTMLImageElement | null) {
  const { points, mapped } = featureLayout(recipe, head, 'down', production);
  return eyePoints(points, mapped);
}

function paintFeatures(c: CanvasRenderingContext2D, live: Live, head: SkinLayer, frame: ExpressionFrame) {
  const { recipe, state, mood, view, production } = frame;
  const { part } = head;
  const { points, mapped } = featureLayout(recipe, head, view, production);
  // No feature is preferable to painting a frontal eye onto a hidden cheek.
  if (!mapped && view !== 'down') return;
  const sx = part.width / 200,
    sy = part.height / 200;
  c.save();
  c.translate(-part.pivotX, -part.pivotY);
  c.scale(sx, sy);
  c.beginPath();
  c.rect(0, 0, 200, 200);
  c.clip();
  animate(c, points, mapped, state, mood, (u, v, w, h, dx, dy, dw = w, dh = h) => {
    c.drawImage(head.source ?? live.sheet, part.x + u * sx, part.y + v * sy, w * sx, h * sy, dx, dy, dw, dh);
  });
  c.restore();
}

type Sample = { live?: Live; expression?: ExpressionFrame };
export function drawActorSkin(c: CanvasRenderingContext2D, sample: Sample) {
  const { live, expression } = sample;
  if (!live) return;
  const head = expression && live.layers.find((l) => l.name === 'head');
  if (!head || !expression) return drawSkin(c, live);
  if (typeof document === 'undefined') return drawSkin(c, live, (l) => paintFeatures(c, live, l, expression));
  drawSkin(c, live, undefined, actorFaceSurface(sample, head));
}

// GPU scene submission uses the same local paint pass. An unframed canvas can
// reuse the renderer's texture pool without allocating a permanent atlas slot.
export function actorFaceSurface(sample: Sample, head: SkinLayer) {
  const { live, expression } = sample;
  if (!live || !expression || head.name !== 'head' || typeof document === 'undefined') return;
  const p = head.part;
  const canvas = document.createElement('canvas');
  canvas.width = p.width;
  canvas.height = p.height;
  const c = canvas.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  c.drawImage(head.source ?? live.sheet, p.x, p.y, p.width, p.height, 0, 0, p.width, p.height);
  c.globalCompositeOperation = 'source-atop';
  c.translate(p.pivotX, p.pivotY);
  paintFeatures(c, live, head, expression);
  return canvas;
}

export function drawExpressiveSkin(
  c: CanvasRenderingContext2D,
  live: Live,
  recipe: ActorRecipe,
  state: State,
  mood: Expression,
  view: Facing = 'down',
) {
  drawActorSkin(c, { live, expression: { recipe, state, mood, view } });
}
