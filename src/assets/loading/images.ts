import type { createImageCache } from '../cache/images';

export function readImage(src: string, signal: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    function finish(error?: Error) {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      img.onload = img.onerror = null;
      if (error) {
        img.removeAttribute('src');
        reject(error);
      } else resolve(img);
    }
    const abort = () => finish(new DOMException('Image released', 'AbortError'));
    const timer = setTimeout(() => finish(new Error(`image timeout: ${src}`)), 15000);
    signal.addEventListener('abort', abort, { once: true });
    img.onload = () => finish();
    img.onerror = () => finish(new Error(`image load failed: ${src}`));
    img.src = src;
  });
}

export function createImageBatch(cache: ReturnType<typeof createImageCache>) {
  const refs = new Set<() => void>();
  const controller = new AbortController();
  async function loadImage(src: string) {
    if (controller.signal.aborted) throw new DOMException('Image batch released', 'AbortError');
    const lease = cache.acquire(src);
    refs.add(lease.release);
    return lease.ready;
  }
  async function loadFirst(srcs: string[]): Promise<HTMLImageElement> {
    let lastErr: unknown = null;
    for (const src of srcs) {
      try {
        return await loadImage(src);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error(`image load failed: ${srcs.join(', ')}`);
  }

  async function loadOptional(src: string): Promise<HTMLImageElement | null> {
    try {
      return await loadImage(src);
    } catch {
      return null;
    }
  }

  function release() {
    controller.abort();
    for (const close of refs) close();
    refs.clear();
  }
  return Object.freeze({ loadImage, loadFirst, loadOptional, release, signal: controller.signal });
}
