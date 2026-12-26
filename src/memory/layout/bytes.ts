export function positive(value: number): number {
  if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError('Expected positive integer');
  return value;
}

export function place(cursor: number, size: number, alignment: number, limit: number) {
  const offset = Math.ceil(cursor / positive(alignment)) * alignment;
  const end = offset + positive(size);
  if (!Number.isSafeInteger(end) || end > limit) throw new RangeError('Arena capacity exceeded');
  return { offset, end };
}
