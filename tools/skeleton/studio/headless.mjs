import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

// Pass user data as structured arguments. The browser only imports fixed studio modules.
async function capture({ project, clipId, mode, image }) {
  const { createRenderer } = await import('/tools/skeleton/studio/render.mjs');
  const { bundle } = await import('/tools/skeleton/studio/bundle.mjs');
  const renderer = await createRenderer();
  if (mode === 'kit' || mode === 'bind') {
    const { makeKit, importParts } = await import('/tools/skeleton/studio/art-kit.mjs');
    if (mode === 'kit') return { files: await makeKit(renderer, project) };
    return importParts(project, await renderer.imageFor(image));
  }
  if (mode === 'rig') {
    const { rigFiles } = await import('/tools/skeleton/studio/rig-files.mjs');
    return { files: await rigFiles(renderer, project) };
  }
  if (mode === 'pack') {
    const { gamePack } = await import('/tools/skeleton/studio/playback.mjs');
    return gamePack(renderer, project);
  }
  return bundle(renderer, project, clipId);
}

async function renderAt(origin, project, clipId, mode, image) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const blank = origin + '/studio-export.html';
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url === blank) return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
      return new URL(url).origin === origin ? route.continue() : route.abort();
    });
    await page.goto(blank);
    return await page.evaluate(capture, { project, clipId, mode, image });
  } finally {
    await browser.close();
  }
}

export async function renderFiles(project, clipId, mode, image) {
  const cacheDir = await mkdtemp(join(tmpdir(), 'studio-vite-'));
  try {
    const server = await createServer({
      root: fileURLToPath(new URL('../../../', import.meta.url)),
      configFile: false,
      envFile: false,
      cacheDir,
      server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, cors: false },
      logLevel: 'silent',
    });
    try {
      await server.listen();
      const origin = new URL(server.resolvedUrls.local[0]).origin;
      return await renderAt(origin, project, clipId, mode, image);
    } finally {
      await server.close();
    }
  } finally {
    await rm(cacheDir, { recursive: true, force: true });
  }
}
