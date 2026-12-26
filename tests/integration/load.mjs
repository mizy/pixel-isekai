import { runnerImport } from 'vite';
import { resolve } from 'node:path';
export async function load(name) {
  const result = await runnerImport(resolve('src', name, 'index.ts'), { configFile: false });
  return result.module;
}
