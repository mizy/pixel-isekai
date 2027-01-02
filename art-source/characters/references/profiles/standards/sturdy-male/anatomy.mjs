import { createCanvas, loadImage, Path2D } from '@napi-rs/canvas';
const guide = await loadImage(new URL('guide.png', import.meta.url).pathname);
// Source coordinates before mirroring. The torso and pelvis use one continuous
// projection so the waist contour and painted shading agree throughout the overlap.
const cuts = {
  down: [
    104,
    'M92 116H117 L118 124 L142 130 Q138 154 130 174 L135 198 Q123 201 113 220 Q104 230 95 220 Q85 201 73 198 L79 174 Q70 152 67 130 L92 124Z',
    [84, 'M73 194 Q88 175 102 218 Q105 256 94 270 L99 361 H47 L66 264 L62 212Z'],
    [124, 'M136 194 Q120 175 106 218 Q103 256 114 270 L109 361 H160 L143 264 L145 212Z'],
  ],
  se: [
    246,
    'M243 116H260 L262 123 L275 130 L268 177 L273 195 Q254 195 244 218 Q237 230 226 213 L217 202 Q224 184 225 168 L219 148 L223 126 L241 123Z',
    [260, 'M241 218 Q247 192 272 190 L275 212 L275 235 L274 245 L289 362 H240 L250 334 L248 270Z'],
    [230, 'M223 185 Q241 195 243 220 L248 302 L248 356 H195 L218 267 L217 245 L217 207 Q218 198 223 185Z'],
  ],
  right: [
    382,
    'M374 116H397 L410 207 Q405 228 377 223 L361 211 L352 136Z',
    [383, 'M363 207 Q384 184 402 208 L405 267 L410 361 H340 L366 265Z'],
  ],
  ne: [
    520,
    'M508 116H533 L533 124 L550 130 L539 175 Q539 189 549 208 Q548 230 523 221 Q496 231 488 214 L503 165 L485 127Z',
    [535, 'M519 213 Q539 191 549 210 L547 236 L546 244 L558 361 H516 L524 333 L520 266Z'],
    [505, 'M488 206 Q506 187 523 210 L521 259 L514 274 L518 362 H465 L486 268 L488 234Z'],
  ],
  up: [
    670,
    'M658 116H683 L685 123 L710 129 L693 175 L706 210 Q700 229 671 222 Q641 229 636 210 L647 175 L632 128 L657 123Z',
    [689, 'M671 215 Q685 190 704 208 L705 244 L720 360 H674 L677 269Z'],
    [652, 'M635 208 Q655 190 670 215 L662 266 L666 360 H615 L635 238Z'],
  ],
};
const boxes = {
  neck: [224, 332, 158, 75],
  body: [158, 369, 290, 208],
  pelvis: [170, 548, 266, 108],
  Thigh: [-83, 544, 166, 238],
  Shin: [-72, 735, 144, 204],
  Foot: [-93, 899, 214, 88],
};
export function layout(l, view) {
  const key = l.name.replace(/^(near|far)/, '');
  if (!boxes[key]) return;
  let [x, y, w, h] = boxes[key];
  if (key !== l.name) x += Math.round(view.bones[l.name.replace(key, 'Hip')].xy[0]);
  l.origin = [x, y];
  l.localPivot = view.bones[l.pivot].xy.map((n, i) => n - l.origin[i]);
  l.bounds = [x, y, w, h];
  l.uv = [0, 0, w, h];
}
export function paint(dir, l, live) {
  const id = live ? l.id : l.name;
  if (/Arm|Hand|Forearm/.test(id)) return;
  const [mid, trunk, near, far] = cuts[dir],
    leg = /^(near|far)/.test(id);
  const [center, path] = leg
    ? id.startsWith('near') !== (dir === 'ne' || (dir === 'up' && live))
      ? near
      : (far ?? near)
    : [mid, trunk];
  const [, , w, h] = l.uv,
    a = createCanvas(w, h),
    c = a.getContext('2d');
  if (!live && id === 'neck') {
    c.fillStyle = '#df9253';
    c.fillRect(dir === 'se' ? 42 : 54, 0, 50, 44);
  }
  const flip = ['se', 'right', 'ne'].includes(dir) ? -1 : 1;
  const sx = live ? 2.78 : 2.86;
  const sy = leg ? (live ? 2.49 : 2.57) : live ? 2.98 : 2.59;
  const [x, y] = live
    ? [
        l.pivot[0] + (id === 'skirt' ? ({down:93,se:82,right:87,ne:87,up:93})[dir] : 0),
        l.pivot[1] + (leg ? (id.endsWith('Boot') ? -154 : 0) : id === 'skirt' ? -239 : 0),
      ]
    : [-l.origin[0] + 303, -l.origin[1] + (leg ? 631 : 358)];
  const anchor = leg ? (live ? 218 : 222) : 116;
  const cx = leg && !live ? mid : center;
  // Centre each thigh under the pelvis, compensating the asymmetric oblique pivots.
  const shift =
    live && leg
      ? dir === 'se'
        ? id.startsWith('near')
          ? -12
          : -23
        : dir === 'ne'
          ? id.startsWith('near')
            ? -8
            : 2
          : 0
      : 0;

  c.save();
  if (live && (id === 'near' || id === 'far')) {
    c.scale(1, h / (h + 44));
    c.translate(0, 44);
  }
  c.translate(x + shift, y);
  c.scale(flip * sx, sy);
  c.translate(-cx, -anchor);
  c.clip(new Path2D(path));
  if (!leg && dir === 'se') {
    c.fillStyle = '#eea664';
    c.fillRect(220, 128, 45, 28);
  }
  c.drawImage(guide, 0, 116);
  // The far arm overlaps the flank on the three-quarter guide.
  if (dir === 'se' && (!leg || center === 230)) {
    const flank = c.createLinearGradient(217, 0, 228, 0);
    flank.addColorStop(0, '#ce804c');
    flank.addColorStop(1, '#f5ae6b');
    c.fillStyle = flank;
    c.fill(new Path2D('M217 190 L226 166 Q225 186 229 203 L215 214Z'));
  }
  if (dir === 'down' && !leg) {
    c.fillStyle = '#df9253';
    c.fillRect(93,116,23,3);
  }
  if (!leg && dir === 'se') {
    c.fillStyle = '#f4ad6e';
    c.fill(new Path2D('M220 126 L235 125 Q222 128 222 152 L216 153Z'));
  }

  if (!leg && dir === 'ne') {
    c.fillStyle = '#efaa69';
    c.fill(new Path2D('M490 126 L507 125 Q506 149 497 174 L489 190Z'));
  }

  if (dir === 'right' && !leg) {
    const g = c.createLinearGradient(358, 0, 405, 0);
    g.addColorStop(0, '#fdb979');
    g.addColorStop(0.65, '#e59959');
    g.addColorStop(1, '#cb763d');
    c.fillStyle = g;
    c.fill(new Path2D('M376 123 Q357 136 365 170 L358 215 L390 226 L401 135Z'));
  }
  c.restore();
  if (!live && id === 'body' && (dir === 'se' || dir === 'ne')) {
    c.globalCompositeOperation = 'destination-over';
    c.fillStyle = '#eda766';
    c.beginPath();
    c.ellipse(dir === 'se' ? 218 : 212, 39, 34, 29, 0, 0, Math.PI * 2);
    c.fill();
  }
  return a;
}
