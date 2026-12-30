import { forestWolfSheet } from '../../../../../scripts/forest-wolf-sprites.mjs';
import { silverWolfKingSheet } from '../../../../../scripts/silver-wolf-king-sprites.mjs';
import { chapterOneBossSheet, CHAPTER_ONE_BOSSES } from '../../../../../scripts/chapter-one-boss-sprites.mjs';
import { forestMarshSheet, FOREST_MARSH_TYPES } from '../../../../../scripts/forest-marsh-monster-sprites.mjs';
import { secondWildSheet, WILD_TYPES } from '../../../../../scripts/vine-beetle-serpent-wisp-sprites.mjs';
import { thirdWildSheet, RUIN_TYPES } from '../../../../../scripts/ruin-scorpion-crane-puppet-sprites.mjs';
import { finalWildSheet, FINAL_TYPES } from '../../../../../scripts/final-six-monster-sprites.mjs';
import { candidateBossSheet, CANDIDATE_BOSSES } from '../../../../../scripts/three-boss-candidate-sprites.mjs';
import { finaleBossSheet, FINALE_BOSSES } from '../../../../../scripts/final-two-boss-sprites.mjs';
import { validateProject, applyCommands, createProject } from '../../../../../tools/skeleton/studio/project.mjs';
import { renderFiles } from '../../../../../tools/skeleton/studio/headless.mjs';

const catalog = new Map([
  ['forest_wolf', forestWolfSheet],
  ['wolf_king', silverWolfKingSheet],
]);
for (const [ids, draw] of [
  [CHAPTER_ONE_BOSSES, chapterOneBossSheet],
  [FOREST_MARSH_TYPES, forestMarshSheet],
  [WILD_TYPES, secondWildSheet],
  [RUIN_TYPES, thirdWildSheet],
  [FINAL_TYPES, finalWildSheet],
  [CANDIDATE_BOSSES, candidateBossSheet],
  [FINALE_BOSSES, finaleBossSheet],
])
  for (const id of ids) catalog.set(id, draw);
export const templates = [...catalog.keys()];
export function beast(name) {
  if (!catalog.has(name)) throw Error('Unknown template ' + name);
  return catalog.get(name)(name);
}

// Bake only the separate padded regions. Motion curves remain editable.
export async function rig(project, ops = []) {
  const current = applyCommands(validateProject(project ?? createProject()), ops);
  const { files } = await renderFiles(current, null, 'rig');
  return {
    'project.json': Buffer.from(JSON.stringify(current, null, 2)),
    ...Object.fromEntries(files.map((f) => [f.name, Buffer.from(f.base64, 'base64')])),
  };
}
