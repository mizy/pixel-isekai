import { createDirtyRanges } from '../../memory';

export function createUploadPlan(size: number, resident: boolean | 'sparse') {
  if (!Number.isSafeInteger(size) || size <= 0 || size % 4) throw new RangeError('Invalid upload size');
  const dirty = createDirtyRanges();
  if (resident === false) dirty.mark(0, size);
  function mark(start: number, end: number) {
    if (resident === true || start % 4 || end % 4 || end > size) throw new RangeError('Invalid GPU upload');
    dirty.mark(start, end);
  }
  function flush(write: (start: number, count: number) => void) {
    const batch = dirty.snapshot();
    for (const range of batch.ranges) write(range.start, range.end - range.start);
    batch.acknowledge();
  }
  return Object.freeze({ mark, flush });
}

/** For a producer that writes complete rows before increasing the shader's live count. */
export function createSparseUpload(binding: GPUBufferBinding, queue: GPUQueue) {
  const { buffer, offset = 0, size = buffer.size - offset } = binding;
  if (!(buffer.usage & GPUBufferUsage.COPY_DST) ||
      !Number.isSafeInteger(offset) || offset < 0 || offset % 4 || size > buffer.size - offset)
    throw new RangeError('Invalid sparse input');
  const plan = createUploadPlan(size, 'sparse');
  const bytes = new Uint8Array(size);
  function stageInput(start: number, data: ArrayBufferView<ArrayBuffer>) {
    plan.mark(start, start + data.byteLength);
    bytes.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), start);
  }
  function flush() {
    plan.flush((start, length) =>
      queue.writeBuffer(buffer, offset + start, bytes.subarray(start, start + length)),
    );
  }
  return Object.freeze({ stageInput, flush });
}
