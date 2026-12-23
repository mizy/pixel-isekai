/* 《像素尽头》service worker —— 构建时注入产物清单（src/sw.js → dist/sw.js） */
const PRECACHE = __PRECACHE_MANIFEST__;
const BUILD_VERSION = "__BUILD_VERSION__";
const CACHE_PREFIX = "pixel-isekai-";
const SHELL_CACHE = `${CACHE_PREFIX}shell-${BUILD_VERSION}`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-${BUILD_VERSION}`;
const SCOPE = self.registration.scope;

function resolve(rel) {
  return new URL(rel, SCOPE).href;
}

/** 首次安装：把构建产物 + public 资源全部塞进 shell 缓存（小并发，别把 GitHub Pages 冲垮）。 */
async function precacheAll() {
  const cache = await caches.open(SHELL_CACHE);
  const queue = [...PRECACHE];
  const worker = async () => {
    while (queue.length > 0) {
      const rel = queue.shift();
      const url = resolve(rel);
      try {
        const response = await fetch(new Request(url, { cache: "reload" }));
        if (response.ok) await cache.put(url, response);
      } catch (error) {
        console.warn("[sw] precache skipped", rel, error);
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, () => worker()));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      await precacheAll();
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter(
            (name) =>
              name.startsWith(CACHE_PREFIX) && name !== SHELL_CACHE && name !== RUNTIME_CACHE,
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

async function handleNavigate(request) {
  const shell = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) shell.put(resolve("./index.html"), response.clone()).catch(() => {});
    return response;
  } catch (error) {
    // 忽略 Vary：GitHub Pages 会给静态文件加 Vary: Accept-Encoding，匹配不上会离线白屏。
    const cached =
      (await shell.match(resolve("./"), { ignoreVary: true })) ||
      (await shell.match(resolve("./index.html"), { ignoreVary: true }));
    if (cached) return cached;
    throw error;
  }
}

async function handleAsset(request) {
  const shell = await caches.open(SHELL_CACHE);
  const cached = await shell.match(request, { ignoreVary: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const runtime = await caches.open(RUNTIME_CACHE);
    runtime.put(request, response.clone()).catch(() => {});
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // 别碰开发服务器的热更新 / 源码请求（正常构建后也不会有同源非静态请求）。
  if (url.pathname.includes("/@vite/") || url.pathname.includes("/node_modules/")) return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigate(request));
    return;
  }

  event.respondWith(handleAsset(request));
});
