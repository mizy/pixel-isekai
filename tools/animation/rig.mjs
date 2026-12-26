import { bindView, composeView } from '../skeleton/layers.mjs';

function validId(value) {
  return typeof value === 'string' && /^[\p{L}\p{N}_.-]+$/u.test(value);
}

function sampleClip(clip) {
  const { action, loop, frames } = clip;
  if (!validId(action) || typeof loop !== 'boolean' || !Array.isArray(frames) || !frames.length ||
      frames.length > 64 || (action === 'walk' && frames.length !== 8))
    throw new Error('Invalid clip or walk frame count');
  let elapsed = 0;
  const steps = new Set();
  return frames.map(({ durationMs, pose = {} }, index) => {
    if (!Number.isSafeInteger(durationMs) || durationMs <= 0 || !pose ||
        Object.values(pose).some(v => !Number.isFinite(v) && typeof v !== 'boolean'))
      throw new Error('Invalid duration or pose ' + index);
    // The side skeleton reaches double support at quarter and three-quarter stride.
    const stride = pose.stride ?? (action === 'walk' ? (index + 2) % 8 / 8 : 0);
    if (action === 'walk' && (!Number.isInteger(stride * 8) || stride < 0 || stride >= 1 || steps.has(stride)))
      throw new Error('Invalid or repeated walk stride');
    steps.add(stride);
    const time = elapsed / 1000;
    elapsed += durationMs;
    return {
      durationMs, index,
      pose: { time, phase: stride * Math.PI * 2, moving: action === 'walk', ...pose, stride },
    };
  });
}

export function rigFrames({ actorId, views }, clip, images, atlas, sampleSkeleton) {
  if (!validId(actorId)) throw new Error('Invalid actorId');
  const samples = sampleClip(clip);
  const { action, loop } = clip;
  return ['down', 'right', 'up'].flatMap(dir => {
    const view = views?.[dir];
    if (!Array.isArray(view?.layers)) throw new Error('Missing view ' + dir);
    const layers = bindView(view, images, atlas.cell);
    return samples.map(({ durationMs, index, pose: base }) => {
      const frameId = [actorId, dir, action, index].join('/');
      const pose = { ...base, dir };
      const rig = sampleSkeleton(pose);
      if (rig.action.action !== action) throw new Error('Pose does not match ' + frameId);
      const { order, masks, patches } = view.edits?.[action]?.[index] ?? {};
      const { image, anchors, protectedHead, placements } = composeView(layers, view.anchors, rig, atlas, order);
      return {
        image, anchors, pose, patches,
        definition: { frameId, protectedHead, masks },
        metadata: {
          actorId, dir, action, index, durationMs, loop, width: atlas.cell, height: atlas.cell,
          protectedHead, placements, pose,
        },
      };
    });
  });
}
