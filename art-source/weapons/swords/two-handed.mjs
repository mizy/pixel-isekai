// P0-1 双手刀剑可编辑像素源、稳定 ID、模板、锚点、透明分层与图标。
export const REFERENCE_HEIGHT = 86;

export const ASSET_IDS = Object.freeze({
  greatsword: 'iron_greatsword',
  dao: 'zhanma_dao',
});

export const TEMPLATE_IDS = Object.freeze({
  heavy: 'two_handed.heavy_three',
  wind: 'two_handed.wind_four',
});

export const TEMPLATES = Object.freeze({
  [TEMPLATE_IDS.heavy]: Object.freeze({
    id: TEMPLATE_IDS.heavy,
    name: '重刃三连',
    comboLength: 3,
    tempo: 1,
  }),
  [TEMPLATE_IDS.wind]: Object.freeze({
    id: TEMPLATE_IDS.wind,
    name: '风切四连',
    comboLength: 4,
    tempo: 1.08,
  }),
});

export const TEMPLATE_DEFAULTS = Object.freeze(
  Object.fromEntries(Object.values(ASSET_IDS).map(id => [id, TEMPLATE_IDS.heavy])),
);

function greatswordLayers() {
  const core = [];
  const edge = [];
  const shade = [];
  for (let y = 4; y <= 60; y++) {
    const t = Math.min(1, (y - 4) / 10);
    const half = 0.5 + 3.5 * t;
    const x0 = Math.round(10.5 - half);
    const x1 = Math.round(10.5 + half) - 1;
    core.push({ y, x0, x1 });
    if (y >= 6) {
      edge.push({ y, x0, x1: x0 });
      shade.push({ y, x0: x1, x1 });
    }
  }
  const fuller = [];
  for (let y = 20; y <= 50; y++) fuller.push({ y, x0: 10, x1: 11 });
  const guard = [
    { y: 59, x0: 8, x1: 13 },
    { y: 60, x0: 5, x1: 16 },
    { y: 61, x0: 2, x1: 19 },
    { y: 62, x0: 4, x1: 17 },
    { y: 63, x0: 7, x1: 14 },
    { y: 64, x0: 8, x1: 13 },
  ];
  const guardLight = [
    { y: 59, x0: 8, x1: 13 },
    { y: 61, x0: 2, x1: 6 },
    { y: 61, x0: 15, x1: 19 },
    { y: 63, x0: 7, x1: 10 },
  ];
  const grip = [];
  const wrap = [];
  for (let y = 65; y <= 81; y++) {
    grip.push({ y, x0: 9, x1: 12 });
    if ((y - 65) % 3 === 2) wrap.push({ y, x0: 9, x1: 12 });
    else wrap.push({ y, x0: 12, x1: 12 });
  }
  const pommel = [
    { y: 82, x0: 8, x1: 13 },
    { y: 83, x0: 7, x1: 14 },
    { y: 84, x0: 7, x1: 14 },
    { y: 85, x0: 8, x1: 13 },
    { y: 86, x0: 9, x1: 12 },
  ];
  return [
    { id: 'blade-core', color: 'steel', rows: core },
    { id: 'blade-shade', color: 'steelDark', rows: shade },
    { id: 'blade-edge', color: 'steelLight', rows: edge },
    { id: 'blade-fuller', color: 'fuller', rows: fuller },
    { id: 'guard', color: 'brass', rows: guard },
    { id: 'guard-light', color: 'brassLight', rows: guardLight },
    { id: 'grip', color: 'leather', rows: grip },
    { id: 'grip-wrap', color: 'leatherDark', rows: wrap },
    { id: 'pommel', color: 'brass', rows: pommel },
    {
      id: 'pommel-light',
      color: 'brassLight',
      rows: [
        { y: 83, x0: 7, x1: 14 },
        { y: 82, x0: 8, x1: 13 },
      ],
    },
    {
      id: 'gem',
      color: 'gem',
      rows: [
        { y: 60, x0: 10, x1: 11 },
        { y: 61, x0: 10, x1: 11 },
        { y: 62, x0: 10, x1: 11 },
      ],
    },
  ];
}

function daoArt() {
  const core = [];
  const spine = [];
  const edge = [];
  for (let y = 4; y <= 57; y++) {
    const t = (57 - y) / 53;
    const center = 10.5 + 6.0 * Math.pow(t, 1.45);
    const half = 3.4 * Math.pow(1 - t, 0.72) + 0.45;
    const x0 = Math.round(center - half);
    const x1 = Math.round(center + half);
    core.push({ y, x0, x1 });
    spine.push({ y, x0, x1: x0 });
    edge.push({ y, x0: Math.max(x0, x1 - 1), x1 });
  }
  const collar = [
    { y: 53, x0: 9, x1: 12 },
    { y: 54, x0: 8, x1: 13 },
    { y: 55, x0: 8, x1: 13 },
    { y: 56, x0: 8, x1: 13 },
    { y: 57, x0: 8, x1: 13 },
  ];
  const grip = [];
  const wrap = [];
  for (let y = 61; y <= 77; y++) {
    grip.push({ y, x0: 9, x1: 12 });
    if ((y - 61) % 3 === 2) wrap.push({ y, x0: 9, x1: 12 });
    else wrap.push({ y, x0: 12, x1: 12 });
  }
  const pommel = [
    { y: 78, x0: 8, x1: 13 },
    { y: 79, x0: 7, x1: 14 },
    { y: 80, x0: 8, x1: 13 },
    { y: 81, x0: 9, x1: 12 },
  ];
  const guard = [
    { y: 58, x0: 8, x1: 13 },
    { y: 59, x0: 6, x1: 15 },
    { y: 60, x0: 5, x1: 16 },
    { y: 61, x0: 6, x1: 15 },
    { y: 62, x0: 8, x1: 13 },
    { y: 63, x0: 9, x1: 12 },
  ];
  const guardLight = [
    { y: 58, x0: 8, x1: 13 },
    { y: 60, x0: 5, x1: 8 },
    { y: 60, x0: 13, x1: 16 },
  ];
  return [
    { id: 'blade-core', color: 'steel', rows: core },
    { id: 'blade-spine', color: 'steelDark', rows: spine },
    { id: 'blade-edge', color: 'edge', rows: edge },
    { id: 'blade-collar', color: 'brassLight', rows: collar },
    { id: 'grip', color: 'leather', rows: grip },
    { id: 'grip-wrap', color: 'leatherDark', rows: wrap },
    { id: 'pommel', color: 'brass', rows: pommel },
    { id: 'guard', color: 'brass', rows: guard },
    { id: 'guard-light', color: 'brassLight', rows: guardLight },
    {
      id: 'gem',
      color: 'gem',
      rows: [
        { y: 59, x0: 9, x1: 12 },
        { y: 60, x0: 10, x1: 11 },
      ],
    },
  ];
}

const ASSET_SPECS = [
  {
    id: ASSET_IDS.greatsword,
    name: '铁制大剑',
    kind: 'greatsword',
    lengthRatio: 1.32,
    gripRatio: 0.28,
    handSpacingRatio: 0.17,
    tipLateralRatio: 0,
    palette: {
      steel: '#77828e',
      steelDark: '#4b535e',
      steelLight: '#c9d4de',
      fuller: '#39414a',
      brass: '#b8893f',
      brassLight: '#e6c06a',
      leather: '#6f4a31',
      leatherDark: '#4a3020',
      gem: '#58c6d8',
    },
    source: { width: 22, height: 88, tipY: 4, pommelY: 86, pivotX: 10.5, layers: greatswordLayers() },
  },
  {
    id: ASSET_IDS.dao,
    name: '斩马刀',
    kind: 'dao',
    lengthRatio: 1.17,
    gripRatio: 0.27,
    handSpacingRatio: 0.14,
    tipLateralRatio: 0.079,
    palette: {
      steel: '#84909a',
      steelDark: '#4f5963',
      steelLight: '#cbd6dd',
      edge: '#f4f8fb',
      brass: '#9c7a44',
      brassLight: '#d9be7c',
      leather: '#542f2c',
      leatherDark: '#351b1b',
      gem: '#d8b25a',
    },
    source: { width: 24, height: 84, tipY: 4, pommelY: 80, pivotX: 10.5, layers: daoArt() },
  },
];

function buildAsset(spec) {
  const totalLength = spec.lengthRatio * REFERENCE_HEIGHT;
  const gripLength = spec.gripRatio * totalLength;
  const bladeLength = totalLength - gripLength;
  const handSpacing = spec.handSpacingRatio * REFERENCE_HEIGHT;
  const tipLateral = spec.tipLateralRatio * totalLength;
  const pixelSpan = spec.source.pommelY - spec.source.tipY;
  const scale = totalLength / pixelSpan;
  const pivotY = spec.source.pommelY - gripLength / scale;
  const bladeTip = Object.freeze({ x: tipLateral, y: -bladeLength });
  const bladeSpan = Math.hypot(bladeTip.x, bladeTip.y);
  const anchors = Object.freeze({
    mainGrip: Object.freeze({ x: 0, y: 0 }),
    offGrip: Object.freeze({ x: 0, y: handSpacing }),
    bladeRoot: Object.freeze({ x: 0, y: 0 }),
    bladeTip,
    pommel: Object.freeze({ x: 0, y: gripLength }),
  });
  const layers = spec.source.layers.map((layer) =>
    Object.freeze({
      ...layer,
      rows: Object.freeze(layer.rows.map((row) => Object.freeze({ ...row }))),
    }),
  );
  return Object.freeze({
    id: spec.id,
    name: spec.name,
    kind: spec.kind,
    defaultTemplateId: TEMPLATE_DEFAULTS[spec.id],
    lengthRatio: spec.lengthRatio,
    gripRatio: spec.gripRatio,
    handSpacingRatio: spec.handSpacingRatio,
    totalLength,
    gripLength,
    bladeLength,
    bladeSpan,
    handSpacing,
    tipLateral,
    anchors,
    palette: Object.freeze({ ...spec.palette }),
    source: Object.freeze({
      width: spec.source.width,
      height: spec.source.height,
      pivotPx: Object.freeze({ x: spec.source.pivotX, y: pivotY }),
      pixelSpan,
      scale,
      layers: Object.freeze(layers),
    }),
  });
}

const ASSETS = Object.freeze(
  Object.fromEntries(ASSET_SPECS.map((spec) => [spec.id, buildAsset(spec)])),
);

export function listAssets() {
  return Object.freeze(Object.values(ASSETS));
}

export function getAsset(assetId) {
  const asset = ASSETS[assetId];
  if (!asset) throw new RangeError(`unknown two-handed asset: ${String(assetId)}`);
  return asset;
}

export function getTemplate(templateId) {
  const template = TEMPLATES[templateId];
  if (!template) throw new RangeError(`unknown two-handed template: ${String(templateId)}`);
  return template;
}

export function templatesForAsset(assetId) {
  getAsset(assetId);
  return Object.freeze(Object.values(TEMPLATES).map((template) => template.id));
}

export function resolveAssetTemplate(assetId, templateId) {
  const asset = getAsset(assetId);
  const id = templateId === undefined || templateId === null ? asset.defaultTemplateId : templateId;
  const template = getTemplate(id);
  return { asset, template, assetId: asset.id, templateId: template.id };
}

function asAsset(assetOrId) {
  return typeof assetOrId === 'string' ? getAsset(assetOrId) : assetOrId;
}

function parseHex(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255, 255];
}

export function rasterizeLayer(assetOrId, layerId) {
  const asset = asAsset(assetOrId);
  if (!asset || !asset.source) throw new RangeError('asset is required');
  const layer = asset.source.layers.find((entry) => entry.id === layerId);
  if (!layer) throw new RangeError(`unknown layer: ${String(layerId)}`);
  const { width, height } = asset.source;
  const data = new Uint8ClampedArray(width * height * 4);
  const [r, g, b, a] = parseHex(asset.palette[layer.color]);
  for (const span of layer.rows) {
    if (!Number.isInteger(span.y) || span.y < 0 || span.y >= height) {
      throw new RangeError(`${layerId} pixel row out of bounds: ${span.y}`);
    }
    const x0 = Math.max(0, Math.min(width - 1, span.x0));
    const x1 = Math.max(0, Math.min(width - 1, span.x1));
    for (let x = x0; x <= x1; x++) {
      const i = (span.y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  return { width, height, data };
}

export const layerImageData = rasterizeLayer;

export function composeAssetRgba(assetOrId) {
  const asset = asAsset(assetOrId);
  if (!asset || !asset.source) throw new RangeError('asset is required');
  const { width, height } = asset.source;
  const out = new Uint8ClampedArray(width * height * 4);
  for (const layer of asset.source.layers) {
    const img = rasterizeLayer(asset, layer.id);
    for (let i = 0; i < out.length; i += 4) {
      const sa = img.data[i + 3] / 255;
      if (sa === 0) continue;
      const da = out[i + 3] / 255;
      const oa = sa + da * (1 - sa);
      if (oa === 0) continue;
      out[i] = Math.round((img.data[i] * sa + out[i] * da * (1 - sa)) / oa);
      out[i + 1] = Math.round((img.data[i + 1] * sa + out[i + 1] * da * (1 - sa)) / oa);
      out[i + 2] = Math.round((img.data[i + 2] * sa + out[i + 2] * da * (1 - sa)) / oa);
      out[i + 3] = Math.round(oa * 255);
    }
  }
  return { width, height, data: out };
}

export function buildIcon(assetOrId, size = 32) {
  const asset = asAsset(assetOrId);
  if (!asset || !asset.source) throw new RangeError('asset is required');
  if (!Number.isInteger(size) || size < 8 || size > 128) {
    throw new RangeError('icon size must be an integer between 8 and 128');
  }
  const comp = composeAssetRgba(asset);
  const data = new Uint8ClampedArray(size * size * 4);
  const scale = Math.min((size - 2) / comp.width, (size - 2) / comp.height);
  const dw = Math.max(1, Math.round(comp.width * scale));
  const dh = Math.max(1, Math.round(comp.height * scale));
  const ox = Math.floor((size - dw) / 2);
  const oy = Math.floor((size - dh) / 2);
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(comp.width - 1, Math.floor(x / scale));
      const sy = Math.min(comp.height - 1, Math.floor(y / scale));
      const si = (sy * comp.width + sx) * 4;
      if (comp.data[si + 3] === 0) continue;
      const di = ((oy + y) * size + (ox + x)) * 4;
      data[di] = comp.data[si];
      data[di + 1] = comp.data[si + 1];
      data[di + 2] = comp.data[si + 2];
      data[di + 3] = comp.data[si + 3];
    }
  }
  return { width: size, height: size, data };
}
