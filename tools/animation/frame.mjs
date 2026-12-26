import { redraw } from '../art/redraw.mjs';
import { sampleAttachments } from '../skeleton/attachments.mjs';

export function createFrameBaker(atlas, { sampleSkeleton, resolveReplacement }) {
  return function bakeFrame({ image, definition, pose, patches = [], anchors = {} }, sources) {
    if (!definition?.frameId) throw new Error('Invalid source view');
    const attachments = sampleAttachments(pose, anchors, atlas, sampleSkeleton);
    const { output, mask, applied, rejected } = redraw(
      image, definition, patches, sources, atlas.cell, resolveReplacement,
    );
    const frame = { frameId: definition.frameId, ...attachments, applied, rejected };
    return { output, mask, frame };
  };
}
