import type { articulateHumanoid, SkinLayer } from './humanoid';

type LiveRig = ReturnType<typeof articulateHumanoid>;

// The same ordered pass list drives both renderers. Offsets are in world units.
export function visitSkin(
  rig: LiveRig,
  paint: (layer: SkinLayer, pass: 'trail' | 'body' | 'flash' | 'edge', dx: number, alpha: number) => void,
) {
  if (rig.trail) for (const layer of rig.layers) paint(layer, 'trail', rig.trail, 0.28);
  for (const layer of rig.echoes) paint(layer, 'edge', 0, layer.alpha);
  for (const layer of rig.layers) paint(layer, 'body', 0, layer.alpha);
  if (rig.flash) for (const layer of rig.layers) paint(layer, 'flash', 0, 0.65);
}

export function drawSkin(
  c: CanvasRenderingContext2D,
  rig: LiveRig,
  afterHead?: (layer: SkinLayer) => void,
  face?: HTMLCanvasElement,
) {
  c.save();
  c.imageSmoothingEnabled = false;
  visitSkin(rig, (layer, pass, dx, alpha) => {
    const { part, x, y, rotation, scaleX, scaleY } = layer;
    c.save();
    c.translate(x + dx, y);
    c.rotate(rotation);
    c.scale(scaleX, scaleY);
    c.globalAlpha *= alpha;
    if (pass === 'flash' || pass === 'edge') c.globalCompositeOperation = 'lighter';
    const surface = pass === 'body' && layer.name === 'head' ? face : undefined;
    c.drawImage(
      surface ?? layer.source ?? rig.sheet,
      surface ? 0 : part.x,
      surface ? 0 : part.y,
      part.width,
      part.height,
      -part.pivotX,
      -part.pivotY,
      part.width,
      part.height,
    );
    if (pass === 'body' && layer.name === 'head') afterHead?.(layer);
    c.restore();
  });
  c.restore();
}
