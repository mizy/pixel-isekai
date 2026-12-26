// Offline composition root. Only the public domain entries supply runtime conventions.
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import { rigFrames } from '../../tools/animation/rig.mjs';
import { createFrameBaker } from '../../tools/animation/frame.mjs';
import { editableRegions } from '../../tools/art/redraw.mjs';
import { packFrames, writeAtlas } from '../../tools/atlas/actor.mjs';

const domain = async (name) =>
  (
    await runnerImport(fileURLToPath(new URL('../../src/' + name + '/index.ts', import.meta.url)), {
      configFile: false,
    })
  ).module;
const animation = await domain('animation');
const { ACTOR_ATLAS } = await domain('data');

export const bakeFrame = createFrameBaker(ACTOR_ATLAS, animation);

export function editableMask(definition) {
  return editableRegions(definition, ACTOR_ATLAS.cell, animation.resolveReplacement);
}

export function bakeAtlas(frames, sources = new Map()) {
  return packFrames(frames, sources, ACTOR_ATLAS, bakeFrame, editableMask);
}

export { writeAtlas };

// A separate layout for layered clips. The legacy hero atlas stays four columns wide.
export function bakeRig(rig, clip, images) {
  const frames = rigFrames(rig, clip, images, ACTOR_ATLAS, animation.sampleSkeleton);
  const layout = { ...ACTOR_ATLAS, columns: clip.frames.length };
  const bake = (input, sources) => {
    const result = bakeFrame(input, sources);
    return { ...result, frame: { ...result.frame, ...input.metadata } };
  };
  return packFrames(frames, images, layout, bake, editableMask);
}
