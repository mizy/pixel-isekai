import type { VisibleFrame } from '../extraction/frame';

export function projectLights(frame: VisibleFrame, width: number, height: number) {
  const { scaleX, scaleY, offsetX, offsetY } = frame.projection.world;
  const visible = [];
  let bloom = false;
  for (const light of frame.lighting?.lights ?? []) {
    const x = light.x * scaleX + offsetX;
    const y = light.y * scaleY + offsetY;
    const rx = light.radius * scaleX;
    const ry = light.radius * scaleY;
    if (!(rx > 0 && ry > 0 && light.strength > 0 && x + rx >= 0 && y + ry >= 0 &&
        x - rx <= width && y - ry <= height)) continue;
    visible.push({
      x: 2 * x / width - 1, y: 1 - 2 * y / height,
      rx: 2 * rx / width, ry: 2 * ry / height,
      occlusion: light.occlusion, color: light.color, gain: light.strength / 255, emission: light.emission,
    });
    bloom ||= light.emission;
  }
  return { visible, bloom, night: frame.lighting?.night ?? 0 };
}

export type ProjectedLights = ReturnType<typeof projectLights>;
