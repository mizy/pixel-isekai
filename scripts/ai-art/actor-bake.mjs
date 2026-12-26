// Offline composition root. Only the public domain entries supply runtime conventions.
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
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
