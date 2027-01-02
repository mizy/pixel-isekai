// Post-segmentation mask cleanup for dark outlines on a pale, neutral backdrop.
// Only follow near-grey pixels connected to transparency. Keep enclosed highlights.
export function trimMatte({data, width, height}, depth = 4) {
  const seen = new Uint8Array(width * height);
  const queue = [];
  function visit(i) {
    if (seen[i]) return;
    const k = i * 4;
    const r = data[k], g = data[k + 1], b = data[k + 2];
    if (!data[k + 3] || Math.min(r,g,b) < 82 || Math.max(r,g,b) - Math.min(r,g,b) > 30) return;
    seen[i] = 1;
    queue.push(i);
  }
  function around(i, fn) {
    const x = i % width;
    for (let j = i - width; j <= i + width; j += width) {
      if (j < 0 || j >= seen.length) continue;
      if (x) fn(j - 1);
      if (j !== i) fn(j);
      if (x + 1 < width) fn(j + 1);
    }
  }
  for (let i = 0; i < seen.length; i++) {
    if (!data[i * 4 + 3]) around(i, visit);
  }
  let start = 0;
  for (let layer = 1; layer < depth && start < queue.length; layer++) {
    const end = queue.length;
    while (start < end) around(queue[start++], visit);
  }
  for (const i of queue) data.fill(0, i * 4, i * 4 + 4);
  return queue.length;
}
