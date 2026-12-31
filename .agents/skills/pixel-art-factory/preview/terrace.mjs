// Draw the distant scenery once, on a low resolution grid independent of DPR.
export function terrace(width, height) {
  const sheet = document.createElement('canvas');
  const h = 144,
    w = Math.round((h * width) / height);
  sheet.width = w;
  sheet.height = h;
  const c = sheet.getContext('2d');
  let seed = 913;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const rect = (color, x, y, a, b) => {
    c.fillStyle = color;
    c.fillRect(Math.floor(x), Math.floor(y), Math.ceil(a), Math.ceil(b));
  };
  const glow = (x, y, r, color) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    rect(g, x - r, y - r, 2 * r, 2 * r);
  };
  const sky = c.createLinearGradient(0, 0, 0, 105);
  sky.addColorStop(0, '#0a1228');
  sky.addColorStop(0.48, '#244066');
  sky.addColorStop(1, '#51808b');
  rect(sky, 0, 0, w, h);
  for (let i = 0; i < w / 3; i++) rect('#c0e7ff88', rnd() * w, rnd() * 57, 1, 1);
  const moon = Math.floor(w * 0.725);
  glow(moon, 32, 61, '#6bcffd90');
  for (let y = -14; y <= 14; y++) {
    const x = Math.round(Math.sqrt(210 - y * y));
    rect(y > 8 ? '#a2d4ed' : '#d4f4ff', moon - x, 32 + y, x * 2, 1);
  }
  for (let i = 0; i < 42; i++) {
    const x = rnd() * w,
      y = 29 + rnd() * 44;
    rect('#7596b12a', x, y, rnd() * 49, 1);
    rect('#86b4cf1c', x - 6, y + 1, rnd() * 35, 2);
  }
  for (let i = 0; i < 3; i++) {
    let n = 0;
    for (let x = 0; x < w; x++) {
      n = 0.91 * n + (rnd() - 0.5) * 2.4;
      const y = 57 + i * 14 + Math.sin(0.042 * x + 3 * i) * 10 + Math.sin(0.109 * x + i) * 4 + n;
      rect(['#2c4e71', '#203753', '#142841'][i], x, y, 1, 112 - y);
      if (i === 2 && rnd() < 0.16) pine(x, y + 4, 6 + rnd() * 13, '#142841');
    }
  }
  function pine(x, y, size, color) {
    rect(color, x, y - size, 1, size);
    for (let j = 1; j < size * 0.84; j++) {
      const b = Math.floor(j * (0.14 + 0.09 * rnd()) * (0.72 + (j % 5) * 0.09));
      rect(color, x - b, y - size + j, 1 + b * 2, 1);
    }
  }
  for (let i = 0; i < w * 0.14; i++) {
    const x = rnd() * w;
    pine(x, 109, (16 + rnd() * 39) * (0.5 + Math.abs(x / w - 0.5) * 1.65), '#0c1c31');
  }
  rect('#081426', 0, 99, w, 45);
  for (let x = 0; x < w; x += 22) rect('#091528', x, 87, 4, 15);
  rect('#142036', 0, 87, w, 3);
  rect('#37516a', 0, 87, w, 1);
  for (let y = 100; y < h;) {
    const depth = 4 + Math.floor((y - 100) / 8);
    for (let x = -Math.floor(rnd() * 50); x < w;) {
      const len = 32 + Math.floor(rnd() * 51);
      rect(rnd() < 0.5 ? '#1c3044' : '#182b40', x, y, len - 1, depth - 1);
      rect('#355065', x, y, len - 2, 1);
      rect('#4e687b70', x + 3, y + 2, rnd() * len * 0.5, 1);
      x += len;
    }
    y += depth;
  }
  for (const x of [Math.floor(w * 0.175), Math.floor(w * 0.825)]) {
    rect('#0a1321', x - 3, 71, 7, 32);
    rect('#12182a', x - 6, 98, 13, 5);
    rect('#524042', x - 4, 75, 9, 4);
    rect('#101325', x - 6, 64, 13, 13);
    rect('#ff8053', x - 5, 66, 11, 9);
    rect('#ffe293', x - 3, 67, 7, 7);
    rect('#160f22', x, 65, 1, 11);
    for (let i = 0; i < 5; i++) rect('#131931', x - 8 + i, 64 - i, 17 - 2 * i, 1);
    rect('#405369', x - 4, 59, 9, 1);
    rect('#101526', x - 1, 56, 3, 3);
    glow(x, 70, 30, '#ff913968');
    glow(x, 70, 13, '#ffa43b9e');
    for (let i = 0; i < 14; i++) rect('#ff9d5333', x - 8 + rnd() * 12, 102 + rnd() * 37, 2 + rnd() * 9, 1);
  }
  const shade = c.createLinearGradient(0, 0, w, 0);
  for (const [t, a] of [
    [0, 0.75],
    [0.23, 0.1],
    [0.5, 0],
    [0.77, 0.1],
    [1, 0.75],
  ])
    shade.addColorStop(t, 'rgba(5,12,27,' + a + ')');
  rect(shade, 0, 0, w, h);
  return sheet;
}
