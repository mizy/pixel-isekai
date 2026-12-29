import { chromium } from 'playwright-core';
import { preview } from 'vite';

// On macOS an updater can inherit Chrome's output pipes. Node's child "close"
// then lags the actual "exit" indefinitely. Only release our two log readers
// after our own Chrome exits. Playwright still owns shutdown and profile cleanup.
function releaseLogsOnExit(child) {
  child.once('exit', () => {
    child.stdout?.destroy();
    child.stderr?.destroy();
  });
}

// Count a fallback only if this page actually requested the damaged texture.
export async function observeCreaturePage(page, errors, broken) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('requestfailed', request => errors.push(request.url()));
  page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
  if (!broken) return;
  if (!/^[a-z_]+$/.test(broken)) throw Error('Invalid creature texture: ' + broken);
  let delivered = false;
  await page.route('**/rigs/' + broken + '-*.png', async route => {
    await route.fulfill({ contentType: 'image/png', body: Buffer.from('invalid') });
    delivered = true;
  });
  page.once('close', () => {
    if (!delivered) errors.push('No corrupted texture delivered for ' + broken);
  });
}

// A creature trial owns one isolated production preview and one browser.
// Neither close may depend on the other completing. Only publish the receipt
// after this function returns, including in the single-texture failure runs.
export async function withCreaturePreview(run, {
  serve = () => preview({ preview: { host: '127.0.0.1', port: 0, open: false } }),
  launch = () => chromium.launchServer({ channel: 'chrome', host: '127.0.0.1', port: 0 }),
  connect = endpoint => chromium.connect(endpoint),
  closeTimeout = 15000,
} = {}) {
  const server = await serve();
  let owner;
  try {
    owner = await launch();
    releaseLogsOnExit(owner.process());
    const browser = await connect(owner.wsEndpoint());
    return await run({ browser, server });
  } finally {
    let timer;
    const pending = new Set();
    async function release(name, close) {
      pending.add(name);
      try { await close(); } finally { pending.delete(name); }
    }
    try {
      await Promise.race([
        Promise.all([
          release('Chrome', async () => {
            if (!owner) return;
            await owner.close();
            const child = owner.process();
            if (child.exitCode !== 0) throw Error('Chrome exited with ' + (child.signalCode ?? child.exitCode));
          }),
          release('Vite', () => {
            const closing = server.close();
            server.httpServer?.closeAllConnections();
            return closing;
          }),
        ]),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Failed to close ' + [...pending].join(', '))), closeTimeout);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
}
