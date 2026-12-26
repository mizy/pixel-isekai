import { validateShaders } from "./assets/shaders.mjs";
import { validateImages } from "./assets/images.mjs";
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateConfig } from './data/config.mjs';
import { validateReferences } from './references/catalog.mjs';
import { validateFire } from './references/fire.mjs';

export async function loadContent() {
  const names = ['data', 'assets', 'combat', 'animation', 'effects', 'audio', 'characters'];
  return Object.fromEntries(await Promise.all(names.map(async name => {
    const entry = resolve('src', name, 'index.ts');
    return [name, (await runnerImport(entry, { configFile: false })).module];
  })));
}

export async function verifyContent(content) {
  validateConfig(content.data);
  validateReferences(content.data);
  validateFire(content);
  await validateImages(content);
  await validateShaders(content);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await verifyContent(await loadContent());
  console.log('Content verification passed');
}
