export type ImageReader = (url: string, signal: AbortSignal) => Promise<HTMLImageElement>;

type Entry = {
  controller: AbortController;
  ready: Promise<HTMLImageElement>;
  refs: number;
  bytes: number;
};

/** Retain only unreferenced, decoded images within the idle budget, in LRU order. */
export function createImageCache(read: ImageReader, idleBudget = 0) {
  if (!Number.isSafeInteger(idleBudget) || idleBudget < 0) throw new RangeError('Invalid image budget');
  const cache = new Map<string, Entry>();
  let idleBytes = 0;
  function acquire(url: string) {
    const cached = cache.get(url);
    let entry: Entry;
    if (cached) {
      entry = cached;
      if (!entry.refs) idleBytes -= entry.bytes;
    } else {
      const controller = new AbortController();
      const ready = read(url, controller.signal)
        .then((image) => {
          if (controller.signal.aborted) throw new DOMException('Image released', 'AbortError');
          entry.bytes = image.naturalWidth * image.naturalHeight * 4;
          return image;
        })
        .catch((error) => {
          if (cache.get(url) === entry) cache.delete(url);
          throw error;
        });
      entry = { ready, controller, refs: 0, bytes: 0 };
      cache.set(url, entry);
    }
    entry.refs++;
    let released = false;
    function release() {
      if (released) return;
      released = true;
      if (--entry.refs || cache.get(url) !== entry) return;
      cache.delete(url);
      if (!entry.bytes) {
        entry.controller.abort();
        return;
      }
      if (entry.bytes > idleBudget) return;
      cache.set(url, entry);
      idleBytes += entry.bytes;
      for (const [key, item] of cache) {
        if (idleBytes <= idleBudget) break;
        if (item.refs) continue;
        idleBytes -= item.bytes;
        cache.delete(key);
      }
    }
    return Object.freeze({ ready: entry.ready, release });
  }
  return Object.freeze({ acquire });
}
