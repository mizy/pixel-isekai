// Some front rigs call the screen-left arm "near". Align the shoulder, not the name.
export function limbKey(bone, dir, source, target) {
  if (!['down', 'up'].includes(dir) || !/(Arm|Hand)$/.test(bone)) return bone;
  const sign = (v) => Math.sign(v.nearArm.anchor[0] - v.farArm.anchor[0]);
  if (sign(source) === sign(target)) return bone;
  return bone.replace(/^(near|far)/, (s) => (s === 'near' ? 'far' : 'near'));
}
export function bindToBase(v, dir, slot, binding, texture) {
  const mapped = {};
  const { bones } = v;
  const shoulders = { nearArm: { anchor: bones.nearArm.slice(1) }, farArm: { anchor: bones.farArm.slice(1) } };
  for (const [bone, p] of Object.entries(binding)) {
    if (bone.startsWith('skirt') && bone !== 'skirt0') continue;
    const k = bone === 'skirt0' ? 'skirt' : limbKey(bone, dir, binding, shoulders);
    const uv = p.uv.slice();
    if (k === 'skirt') uv[3] = binding.skirt5.uv[1] + binding.skirt5.uv[3] - uv[1];
    const [px, py] = p.pivot;
    const box = [-px * 2, -py * 2, uv[2] * 2, uv[3] * 2];
    const layer = v.layers.find((l) => l.id === k);
    const piece = (mapped[k] = { uv, box, texture, mode: 'replace' });
    if (k === 'body') {
      // Cover both the neck and the top of the deforming waistband.
      box[1] = -22;
      box[3] = bones.skirt[2] - bones.body[2] - box[1] + 36;
    }
    if (k === 'head') box[1] = Math.max(box[1], 58 - box[3]);
    if (k.endsWith('Arm')) {
      const [x, y, r] = binding.body.anchor,
        a = (r * Math.PI) / 180;
      piece.shoulderX =
        (p.anchor[0] - x) * Math.cos(a) + (p.anchor[1] - y) * Math.sin(a) - (bones[k][1] - bones.body[1]);
      const elbow = binding[bone.replace('Arm', 'Hand')].anchor;
      const length = Math.hypot(elbow[0] - p.anchor[0], elbow[1] - p.anchor[1]);
      const scale = (bones[k.replace('Arm', 'Hand')][2] - bones[k][2]) / Math.max(1, length);
      box[1] = Math.min(-14, box[1] * scale);
      box[3] = Math.max(uv[3] * 2 * scale, 103 - box[1]);
    }
    if (['legs', 'socks', 'shoes'].includes(slot)) {
      if (k.endsWith('Boot') || !bones.nearBoot) {
        const bottom = layer.uv[3] - layer.pivot[1];
        box[1] = Math.min(box[1], -12);
        box[3] = bottom - box[1];
      } else {
        box[1] = Math.min(box[1], -10);
        box[3] = bones[k + 'Boot'][2] - bones[k][2] - box[1] + 22;
      }
      if (slot === 'shoes') {
        piece.mode = 'boot';
        piece.hideBelow = box[1] + box[3] * p.lip + 3;
      }
    }
  }
  return mapped;
}
