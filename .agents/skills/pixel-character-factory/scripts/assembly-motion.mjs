// Keep the head over the supporting shoulders and ease gestures from the actual rest pose.
export function settleMotion(dir, layers, frames) {
  const index = (rows) => Object.fromEntries(rows.map((row) => [layers[row[0]].id, row]));
  if (['right', 'se', 'ne'].includes(dir))
    for (const rows of frames.run) {
      const { head, nearArm, farArm } = index(rows);
      const shoulder = dir === 'right' ? nearArm[1] : (nearArm[1] + farArm[1]) / 2;
      head[1] = Math.round((shoulder + 0.32 * (head[1] - shoulder)) * 1000) / 1000;
    }
  const rest = index(frames.idle[0]);
  for (const seq of [frames.greet, frames.bow, frames.cheer]) {
    seq.forEach((rows, i) => {
      const t = Math.min(1, Math.min(i, seq.length - 1 - i) / Math.max(1, (seq.length - 1) * 0.23));
      const weight = t * t * (3 - 2 * t);
      for (const row of rows) {
        const start = rest[layers[row[0]].id];
        if (start)
          for (let j = 1; j < row.length && j < start.length; j++)
            row[j] = Math.round((start[j] + weight * (row[j] - start[j])) * 1000) / 1000;
      }
    });
  }
}
