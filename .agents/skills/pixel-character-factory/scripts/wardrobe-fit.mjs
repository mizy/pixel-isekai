import assert from 'node:assert/strict';

// Every drawable declares its bone, its local rectangle and how it covers the base.
// A foot shape is paired to the shin in oblique views and to the leg in front/back.
export function validateFit(view, catalog, width, height, wearWidth = width, wearHeight = height) {
  const { items, layers } = view;
  const bind = new Map(layers.map((layer) => [layer.id, layer]));
  const feet = bind.has('nearBoot') ? ['nearBoot', 'farBoot'] : ['near', 'far'];
  const required = {
    face: ['head'],
    hair: ['head'],
    hat: ['head'],
    coat: ['body', 'nearArm', 'farArm'],
    skirt: ['skirt'],
    socks: ['near', 'far', ...feet],
    shoes: feet,
  };
  const allowed = {
    face: ['replace'],
    hat: ['over'],
    hair: ['over'],
    coat: ['replace', 'coat', 'over'],
    skirt: ['replace'],
    socks: ['replace'],
    shoes: ['boot'],
  };
  function bounds(uv) {
    assert(uv?.length === 4 && uv.every(Number.isInteger), '缺少图集坐标');
    const [x, y, w, h] = uv;
    assert(w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= width && y + h <= height, '图集越界');
  }
  for (const layer of layers) bounds(layer.uv);
  width = wearWidth;
  height = wearHeight;
  for (const [slot, options] of Object.entries(catalog)) {
    for (const id of Object.keys(options)) {
      const links = items[slot]?.[id],
        label = slot + '/' + id;
      assert(
        required[slot].every((b) => links?.[b]),
        label + ' 缺少挂点',
      );
      if (slot === 'coat') assert(Boolean(links.nearHand) === Boolean(links.farHand), label + ' 缺一侧袖口');
      for (const [bone, piece] of Object.entries(links)) {
        const layer = bind.get(bone);
        assert(
          layer && (required[slot].includes(bone) || (slot === 'coat' && ['nearHand', 'farHand'].includes(bone))),
          label + ' 非法挂点',
        );
        assert(allowed[slot].includes(piece.mode), label + ' 非法遮挡');
        for (const { box, uv } of [piece, piece.native, piece.upper, piece.lower].filter(Boolean)) {
          bounds(uv);
          assert(box?.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0, label + ' 非法尺寸');
        }
        const [, top, , h] = piece.box;
        if (['boot', 'coat'].includes(piece.mode))
          assert(piece.hideBelow > top && piece.hideBelow < top + h, label + ' 缺少遮挡边界');
        if (piece.mode === 'boot')
          assert(Math.abs(top + h - (layer.uv[3] - layer.pivot[1])) < 1, label + ' 靴底偏移');
      }
    }
  }
}
