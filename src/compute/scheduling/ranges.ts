/** Identity is the backing allocation, not a view or a version of its bytes. */
export type ComputeRange = Readonly<{
  resource: Readonly<{ byteLength: number }>;
  offset: number;
  size: number;
  version: number;
}>;

export type Access = Readonly<{
  reads?: readonly ComputeRange[];
  writes?: readonly ComputeRange[];
}>;

export function natural(n: number) {
  return Number.isSafeInteger(n) && n >= 0;
}

function snapshot({ resource, offset, size, version }: ComputeRange) {
  if (
    !resource || !natural(resource.byteLength) || !natural(offset) ||
    !natural(size) || !size || size > resource.byteLength - offset || !natural(version)
  ) throw new RangeError('Invalid compute range');
  if (ArrayBuffer.isView(resource))
    return { resource: resource.buffer, offset: resource.byteOffset + offset, size, version };
  return { resource, offset, size, version };
}

function overlaps(a: ComputeRange, b: ComputeRange) {
  return a.resource === b.resource && a.offset < b.offset + b.size && b.offset < a.offset + a.size;
}

export function accessOf({ reads = [], writes = [] }: Access) {
  const inputs = reads.map(snapshot);
  const outputs = writes.map(snapshot);
  for (const [i, output] of outputs.entries()) {
    if (outputs.some((other, j) => j < i && overlaps(output, other)))
      throw new Error('Overlapping output ranges');
    for (const input of inputs) {
      if (overlaps(input, output) && (input.offset !== output.offset || input.size !== output.size))
        throw new Error('Partial in-place overlap');
    }
  }
  return { inputs, outputs };
}

type Ranges = ReturnType<typeof accessOf>;
export function conflicts(a: Ranges, b: Ranges) {
  return a.outputs.some((w) => b.inputs.some((r) => overlaps(w, r)) ||
    b.outputs.some((v) => overlaps(w, v))) ||
    b.outputs.some((w) => a.inputs.some((r) => overlaps(w, r)));
}
