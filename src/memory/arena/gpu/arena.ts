import { place, positive } from '../../layout/bytes';

// Each page wraps a real device buffer or an injected test device.
// The owner calls release only after recording all consumers of a slice.
export function createGpuArena<T extends { readonly size: number; destroy(): void }>(
  buffer: T,
  alignment: number,
) {
  positive(buffer.size);
  positive(alignment);
  const free = [{ offset: 0, end: buffer.size }];
  let retained = 0;
  let closed = false;
  let peak = 0;

  function returnSlice(offset: number, end: number) {
    retained -= end - offset;
    if (closed) {
      if (retained === 0) buffer.destroy();
      return;
    }
    free.push({ offset, end });
    free.sort((a, b) => a.offset - b.offset);
    for (let i = free.length - 1; i > 0; i--) {
      if (free[i - 1].end === free[i].offset) {
        free[i - 1].end = free[i].end;
        free.splice(i, 1);
      }
    }
  }

  function acquire(size: number) {
    if (closed) throw new Error('Arena disposed');
    positive(size);
    const i = free.findIndex((range) => Math.ceil(range.offset / alignment) * alignment + size <= range.end);
    if (i < 0) return null;
    const range = free[i];
    const { offset, end } = place(range.offset, size, alignment, range.end);
    const left = range.offset < offset ? [{ offset: range.offset, end: offset }] : [];
    const right = end < range.end ? [{ offset: end, end: range.end }] : [];
    free.splice(i, 1, ...left, ...right);
    retained += size;
    peak = Math.max(peak, retained);
    let released = false;
    return Object.freeze({
      buffer,
      offset,
      size,
      async release(completed: Promise<unknown>) {
        if (released) throw new Error('Duplicate GPU release');
        released = true;
        try {
          await completed;
        } catch (error) {
          dispose();
          throw error;
        } finally {
          returnSlice(offset, end);
        }
      },
    });
  }

  function dispose() {
    if (closed) return;
    closed = true;
    free.length = 0;
    if (!retained) buffer.destroy();
  }
  return Object.freeze({ acquire, dispose, stats: () => ({ retained, peak, capacity: buffer.size }) });
}
