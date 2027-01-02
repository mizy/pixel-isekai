import { createCanvas, Path2D } from '@napi-rs/canvas';
// Lift only the outer rim, keeping the waist, buttons and hem fixed.
export function collar(image, w, h, modern, i) {
  const top = modern ? 376 : 365;
  const lift = i === 0 ? (modern ? 15 : 9) : 0;
  const g = createCanvas(w, h + lift).getContext('2d');
  const split = modern ? 48 : 66;
  const srcH = (image.height * split) / h;
  g.drawImage(image, 0, 0, image.width, srcH, 0, 0, w, split + lift);
  g.drawImage(image, 0, srcH, image.width, image.height - srcH, 0, split + lift, w, h - split);
  if (!modern && i === 3) {
    // Trim the extra outer lip of the rear armhole under the separate shoulder cap.
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.fill(new Path2D('M239 73 L269 73 V163 H241 Q250 117 239 73Z'));
    g.restore();
  }
  if (!modern && i === 0) {
    const rim = createCanvas(w, 114).getContext('2d');
    rim.drawImage(g.canvas, 0, 0);
    g.clearRect(0, 0, w, 114);
    for (let row = 0; row < 114; row++) {
      const expand = 0.2 * Math.min(1, (114 - row) / 74);
      g.drawImage(rim.canvas, 0, row, w, 1, (-expand * w) / 2, row, w * (1 + expand), 1);
    }
  }
  const x = Math.floor(w / 2),
    y = 380 - top + lift;
  const center = x + [0, 10, 7, 0, 0][i];
  const depth = (modern ? [30, 23, 15, 17, 16] : [26, 19, 14, 14, 13])[i];
  const apex = y + depth;
  const edge = i < 2 ? apex - (modern ? 18 : 21) : apex - 5;
  const curve =
    i < 2
      ? `M${x - 32} ${edge} Q${center - 6} ${apex - 9} ${center} ${apex} Q${center + 10} ${apex - 11} ${x + 32} ${edge}`
      : `M${x - 32} ${edge} Q${center} ${apex + 5} ${x + 32} ${edge}`;
  const opening = new Path2D(curve + ` L${x + 32} -1 H${x - 32} Z`);
  const back = createCanvas(64, apex + 2).getContext('2d');
  back.drawImage(g.canvas, 32 - x, 0);
  g.globalCompositeOperation = 'source-atop';
  g.strokeStyle = '#261a26';
  g.lineWidth = 6;
  g.stroke(new Path2D(curve));
  g.globalCompositeOperation = 'destination-out';
  g.fill(opening);
  return { front: g.canvas, back: back.canvas, top: top - lift };
}
