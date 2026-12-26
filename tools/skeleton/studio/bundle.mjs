import { exportClip } from './export.mjs';
import { gameFiles } from './playback.mjs';
import { buildRagdoll } from './physics.mjs';

export async function bundle(renderer, project, clipId) {
  const { files } = await exportClip(renderer, project, clipId);
  const rig = buildRagdoll(project, await renderer.sample(project, clipId, 0, 'right'));
  const bytes = new TextEncoder().encode(JSON.stringify(rig, null, 2));
  files.push({
    name: 'ragdoll.json',
    base64: btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')),
  });
  files.push(...(await gameFiles(renderer, project, clipId)));
  return { files };
}
