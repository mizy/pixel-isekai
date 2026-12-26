// The compute and draw passes bind the same resident particle buffer.
export function submitParticles(
  pass: {
    uploadParameters: () => void;
    dispatchWorkgroups: (groups: number) => void;
    drawInstances: (count: number) => void;
  },
  count: number,
  width: number,
) {
  if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(width) || width < 1)
    throw new RangeError('Invalid dispatch');
  if (count === 0) return;
  pass.uploadParameters();
  pass.dispatchWorkgroups(Math.ceil(count / width));
  pass.drawInstances(count);
}
