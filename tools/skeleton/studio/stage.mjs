import { degrees } from './render.mjs';

export function createStage(el, select, start, change, end) {
  const ctx = el.getContext('2d');
  let view, drag;
  function paint(sample, prev, project, id, zoom, overlay) {
    const w = el.clientWidth,
      h = el.clientHeight,
      r = devicePixelRatio;
    el.width = w * r;
    el.height = h * r;
    const scale = Math.min(w / 128, h / 108) * zoom;
    const x = w / 2 - 64 * scale,
      y = h / 2 - 65 * scale;
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.lineWidth = 1;
    for (const step of [8, 32]) {
      ctx.beginPath();
      for (let n = -160; n <= 288; n += step) {
        const a = Math.round(x + n * scale) + 0.5,
          b = Math.round(y + (n + 103) * scale) + 0.5;
        ctx.moveTo(a, 0);
        ctx.lineTo(a, h);
        ctx.moveTo(0, b);
        ctx.lineTo(w, b);
      }
      ctx.strokeStyle = step === 8 ? '#93acc00d' : '#93acc014';
      ctx.stroke();
    }
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.moveTo(-200, 103);
    ctx.lineTo(320, 103);
    ctx.strokeStyle = '#70dbca55';
    ctx.lineWidth = 1 / scale;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(64, 103, 22, 3, 0, 0, 7);
    ctx.fillStyle = '#0a101b80';
    ctx.fill();
    ctx.imageSmoothingEnabled = false;
    if (prev) {
      ctx.globalAlpha = 0.25;
      ctx.drawImage(prev.canvas, 0, 0);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(sample.canvas, 0, 0);
    const nodes = sample.bones.filter(
      (b) =>
        !b.id.endsWith('-blade') ||
        sample.rig.layers.some((l) => l.name === b.id) ||
        project.bones.find((d) => d.id === b.id).image,
    );
    view = { x, y, scale, nodes, id, fit: sample.scale, sign: project.dir === 'left' ? -1 : 1 };
    if (!overlay) return;
    for (const p of nodes) {
      const parent = nodes.find((a) => a.id === project.bones.find((d) => d.id === p.id).parent);
      if (!parent || parent.id === 'root') continue;
      ctx.beginPath();
      ctx.moveTo(parent.x, parent.y);
      ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = '#101426aa';
      ctx.lineWidth = 4 / scale;
      ctx.stroke();
      ctx.strokeStyle = p.id === id ? '#81ffd4' : p.id.startsWith('far') ? '#bea2ff' : '#f1f5ffbb';
      ctx.lineWidth = 1.7 / scale;
      ctx.stroke();
    }
    for (const p of nodes.toSorted((a, b) => Number(a.id === id) - Number(b.id === id))) {
      const focus = p.id === id;
      ctx.beginPath();
      ctx.arc(p.x, p.y, (focus ? 5 : 3.2) / scale, 0, 7);
      ctx.fillStyle = focus ? '#75ffcb' : '#192538';
      ctx.fill();
      ctx.strokeStyle = focus ? '#113d35' : '#efefff';
      ctx.lineWidth = 1.4 / scale;
      ctx.stroke();
      if (focus) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11 / scale, 0, 7);
        ctx.strokeStyle = '#74efc7';
        ctx.stroke();
      }
    }
  }
  el.onpointerdown = (e) => {
    if (!view || drag || e.button !== 0) return;
    const { nodes, scale, x, y, sign, id } = view;
    const distance = (p) => Math.hypot(e.offsetX - x - p.x * scale, e.offsetY - y - p.y * scale);
    const closest = nodes.toSorted((a, b) => distance(a) - distance(b))[0];
    const target = distance(closest) < 14 ? closest : nodes.find((n) => n.id === id);
    if (!target) return;
    select(target.id);
    const angle = -target.parentAngle * degrees;
    drag = { x: e.clientX, y: e.clientY, scale: scale * view.fit, sign, angle, initial: start() };
    el.setPointerCapture(e.pointerId);
  };
  el.onpointermove = (e) => {
    if (!drag || !el.hasPointerCapture(e.pointerId)) return;
    const { x, y, sign, angle, scale, initial } = drag;
    const dx = (e.clientX - x) / scale,
      dy = (e.clientY - y) / scale;
    change(
      initial,
      sign * (dx * Math.cos(angle) - dy * Math.sin(angle)),
      dx * Math.sin(angle) + dy * Math.cos(angle),
      sign * (e.clientX - x) * 0.75,
    );
  };
  el.onlostpointercapture = () => {
    if (drag) end(drag.initial);
    drag = null;
  };
  return paint;
}
