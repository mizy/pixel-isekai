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
  function column<T extends ArrayBufferView>(type: Column<T>, count: number, alignment?: number) {
    const generation = epoch;
    const start = cursor;
    const width = positive(type.BYTES_PER_ELEMENT);
    const align = alignment === undefined ? width : positive(alignment);
    if (align % width) throw new RangeError('Misaligned column');
    const { offset, end } = place(
      start,
      positive(count) * width,
      align,
      page.byteLength,
    );
    if (epoch !== generation || cursor !== start) throw new Error('Arena changed during allocation');
    const view = new type(page, offset, count);
    if (!ArrayBuffer.isView(view) || view.buffer !== page || view.byteOffset !== offset ||
        view.byteLength !== end - offset) throw new TypeError('Invalid column view');
    // A nested allocation owns its range. Never return the overlapping outer
    // view or move the cursor back over the nested allocation.
    if (epoch !== generation || cursor !== start) throw new Error('Arena changed during allocation');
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
