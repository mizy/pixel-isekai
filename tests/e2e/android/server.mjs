import { createServer } from 'node:http';
import { once } from 'node:events';
import { access, readFile, realpath } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp', '.png': 'image/png', '.wasm': 'application/wasm',
};

// Serve only the existing production output. Keep signal handling in the runner
// so a preview server cannot exit the process before ADB cleanup completes.
export async function previewBuild(hostname) {
  const root = await realpath('dist');
  await access(join(root, 'index.html'));
  const httpServer = createServer(async (request, response) => {
    try {
      const host = hostname + ':' + httpServer.address().port;
      if (request.headers.host !== host || !['GET', 'HEAD'].includes(request.method)) {
        response.writeHead(403).end();
        return;
      }
      const path = decodeURIComponent(new URL(request.url, 'http://' + host).pathname);
      const file = await realpath(join(root, path === '/' ? 'index.html' : path));
      if (!file.startsWith(root + sep)) throw Error('Outside dist');
      const data = await readFile(file);
      response.writeHead(200, {
        'Content-Type': mime[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      }).end(data);
    } catch {
      response.writeHead(404).end();
    }
  });
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  return {
    httpServer,
    close() {
      return new Promise((resolve, reject) => {
        httpServer.close(error => error ? reject(error) : resolve());
        httpServer.closeAllConnections();
      });
    },
  };
}
