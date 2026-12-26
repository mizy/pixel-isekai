import { place, positive } from '../../layout/bytes';

type Column<T> = {
  readonly BYTES_PER_ELEMENT: number;
  new (buffer: ArrayBuffer, offset: number, length: number): T;
};

// Only storage owners receive this allocator. Views expire on reset.
export function createCpuArena(bytes: number) {
  const page = new ArrayBuffer(positive(bytes));
  let epoch = 0;
  let cursor = 0;
  let peak = 0;
  function column<T>(type: Column<T>, count: number, alignment = type.BYTES_PER_ELEMENT) {
    if (alignment % type.BYTES_PER_ELEMENT) throw new RangeError('Misaligned column');
    const { offset, end } = place(
      cursor,
      positive(count) * type.BYTES_PER_ELEMENT,
      alignment,
      page.byteLength,
    );
    const view = new type(page, offset, count);
    cursor = end;
    peak = Math.max(cursor, peak);
    return view;
  }
  return Object.freeze({
    column,
    generation: () => epoch,
    stats: () => ({ used: cursor, peak, capacity: page.byteLength }),
    reset() {
      new Uint8Array(page, 0, cursor).fill(0);
      cursor = 0;
      epoch++;
    },
  });
}
export type CpuArena = ReturnType<typeof createCpuArena>;
