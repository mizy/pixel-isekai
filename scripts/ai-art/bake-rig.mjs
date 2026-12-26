// Composition root for local, explicitly annotated sources. Never discover or edit release sheets.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { readRigPng } from '../../tools/assets/rig-png.mjs';
import { bakeRig, writeAtlas } from './actor-bake.mjs';

const [rigFile, clipFile, output, ...extra] = process.argv.slice(2);
if (!output || extra.length) throw new Error('Usage: node scripts/ai-art/bake-rig.mjs rig.json clip.json new-dir');
const rig = JSON.parse(readFileSync(rigFile, 'utf8'));
const clip = JSON.parse(readFileSync(clipFile, 'utf8'));
const images = new Map();
for (const [id, file] of Object.entries(rig.sources)) {
  const path = resolve(dirname(rigFile), file);
  try {
    images.set(id, readRigPng(path));
  } catch (error) {
    // Missing optional patch sources are reported per frame. bindView requires all body parts.
    if (error.code !== 'ENOENT') throw error;
  }
}
const atlas = bakeRig(rig, clip, images);
writeAtlas(output, atlas);
const rejected = atlas.manifest.reduce((count, frame) => count + frame.rejected.length, 0);
console.log(JSON.stringify({ output, frames: atlas.manifest.length, rejected }));
