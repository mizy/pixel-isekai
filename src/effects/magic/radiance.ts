type Ctx = CanvasRenderingContext2D;
const turn = Math.PI * 2;

export function bloom(c: Ctx, x: number, y: number, r: number, color: string, amount: number) {
  c.save();
  try {
    c.globalAlpha *= amount;
    c.globalCompositeOperation = 'lighter';
    const light = c.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, color);
    light.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = light;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  } finally {
    c.restore();
  }
}

function star(c: Ctx, x: number, y: number, r: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const radius = i % 2 ? r * 0.24 : r;
    c.lineTo(x + Math.cos((i * turn) / 8) * radius, y + Math.sin((i * turn) / 8) * radius);
  }
  c.closePath();
  c.fill();
}

// 以喷泉为原点，世界空间的花瓣、晶石与水花不随视口滚动。
export function plazaLight(c: Ctx, x: number, y: number, time: number, night: number, low: boolean) {
  c.save();
  c.translate(x, y);
  bloom(c, 0, -21, 22, '#2dfbff', 0.21 + night * 0.32 + 0.06 * Math.sin(time * 3));
  bloom(c, 0, 3, 42, '#148aff', 0.12 + night * 0.22);
  if (!low && night < 1) {
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = (1 - night) * 0.13;
    c.transform(1, 0, -0.47, 1, 0, 0);
    for (const u of [-137, -112, 15, 68, 83, 189]) {
      const left = u + Math.sin(time * 0.34) * 5;
      const w = u % 2 ? 42 : 13;
      const ray = c.createLinearGradient(left, 0, left + w, 0);
      ray.addColorStop(0, '#ffc84b00');
      ray.addColorStop(0.48, '#ffdc89');
      ray.addColorStop(1, '#ffc84b00');
      c.fillStyle = ray;
      c.fillRect(left, -258, w, 510);
    }
    c.restore();
  }
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 12; i++) {
    const t = (time * 1.1 + i * 0.37) % 1;
    const dx = (i % 2 ? -1 : 1) * (6 + t * (7 + (i % 4)));
    c.fillStyle = '#89f6ff';
    c.globalAlpha = 1 - t;
    c.fillRect(dx, -10 + t * 15 - 7 * Math.sin(t * Math.PI), 1, 2);
  }
  c.globalAlpha = 0.9;
  star(c, 0, -22, 2.6 + Math.sin(time * 5), '#bdffff');
  c.globalCompositeOperation = 'source-over';
  if (!low)
    for (let i = 0; i < 54; i++) {
      const t = (i * 0.618 + time * 0.079) % 1;
      const dx = ((i * 179) % 348) - 174 + Math.sin(i + time * 0.9) * 11 + 24 * t;
      const dy = t * 474 - 205;
      c.globalAlpha = 0.8 * Math.sin(t * Math.PI);
      if (night > 0.4) {
        bloom(c, dx, dy, 5, '#ffe943', 0.48);
        star(c, dx, dy, 1.4, '#fff88b');
      } else {
        c.fillStyle = i % 2 ? '#ffb4c2' : '#fff2cb';
        c.fillRect(dx, dy, 2 + Math.sin(time * 4 + i), 1.2);
      }
    }
  c.restore();
}

export function impact(c: Ctx, x: number, y: number, r: number, t: number, color: string) {
  if (!(r > 0 && t >= 0 && t < 1)) return;
  c.save();
  try {
    c.translate(x, y);
    c.globalAlpha *= 1 - t;
    bloom(c, 0, 0, r * 1.65, color, 0.65);
    c.globalCompositeOperation = 'lighter';

    // 首拍亮芯迅速收束，留下空心的放射碎光，及时露出目标。
    const flash = Math.max(0, 1 - t * 2.5);
    const reach = Math.round(r * flash);
    if (reach > 0) {
      const shoulder = Math.round(reach * 0.4);
      c.fillStyle = color;
      c.fillRect(-reach, -1, reach * 2, 2);
      c.fillRect(-1, -reach, 2, reach * 2);
      c.fillStyle = '#fffce3';
      c.fillRect(-shoulder, -2, shoulder * 2, 4);
      c.fillRect(-2, -shoulder, 4, shoulder * 2);
    }

    const travel = Math.sqrt(t);
    const length = Math.min(8, Math.round(r * 0.55 * (1 - t)));
    for (let i = 0; i < 10; i++) {
      const angle = 0.45 + (i * turn) / 10;
      const distance = r * (0.35 + travel * (i % 2 ? 0.95 : 1.4));
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const tipX = Math.round(dx * distance);
      const tipY = Math.round(dy * distance);
      c.fillStyle = i % 2 ? '#ffb537' : color;
      // 短阶梯沿主轴延伸，半径较大的爆发也只画细线。
      const horizontal = Math.abs(dx) > Math.abs(dy);
      const major = Math.max(Math.abs(dx), Math.abs(dy));
      const pixels = Math.min(Math.round(length * major), Math.max(Math.abs(tipX), Math.abs(tipY)));
      for (let j = 1; j <= pixels; j += 2) {
        const size = Math.min(2, pixels - j + 1);
        const u = tipX - Math.round(dx * j / major);
        const v = tipY - Math.round(dy * j / major);
        if (horizontal) c.fillRect(dx > 0 ? u - size + 1 : u, v, size, 1);
        else c.fillRect(u, dy > 0 ? v - size + 1 : v, 1, size);
      }
      c.fillStyle = '#fffce3';
      c.fillRect(tipX, tipY, 1, 1);
    }
  } finally {
    c.restore();
  }
}

export function sigil(c: Ctx, x: number, y: number, r: number, t: number, color: string) {
  c.save();
  c.translate(x, y);
  c.scale(1, 0.78);
  bloom(c, 0, 0, r * 1.28, color, 0.26);
  c.globalCompositeOperation = 'lighter';
  c.rotate(t * 1.6);
  c.lineWidth = 0.9;
  c.strokeStyle = color;
  c.globalAlpha *= 1 - t;
  for (let i = 0; i < 12; i++) {
    c.rotate(turn / 12);
    c.beginPath();
    c.moveTo(r * 0.95, 0);
    c.lineTo(r * 0.68, r * 0.2);
    c.lineTo(r * 0.82, r * 0.47);
    c.stroke();
    star(c, r, 0, i % 3 ? 2 : 4, '#f6ffef');
  }
  c.restore();
}
