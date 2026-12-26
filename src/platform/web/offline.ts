export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // 首屏就绪后再预缓存，避免首次启动时并发拉取两套资源。
  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
    .catch((error) => console.warn('[pwa] service worker registration failed', error));
}
