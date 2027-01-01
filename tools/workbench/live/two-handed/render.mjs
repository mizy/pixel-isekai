// 透明分层 Canvas 绘制与像素图标绘制，不依赖 DOM 全局可变状态。
import { getAsset, buildIcon } from '../../../../art-source/weapons/swords/two-handed.mjs';

function resolveAsset(assetOrId) {
  if (typeof assetOrId === 'string') return getAsset(assetOrId);
  if (!assetOrId || !assetOrId.source) throw new RangeError('asset is required');
  return assetOrId;
}

export function paintWeaponLayer(ctx, assetOrId, layerId, transform = {}) {
  const asset = resolveAsset(assetOrId);
  const layer = asset.source.layers.find((entry) => entry.id === layerId);
  if (!layer) throw new RangeError(`unknown layer: ${String(layerId)}`);
  const x = transform.x ?? 0;
  const y = transform.y ?? 0;
  const rotation = transform.rotation ?? 0;
  const scaleX = transform.scaleX ?? transform.scale ?? 1;
  const scaleY = transform.scaleY ?? transform.scale ?? 1;
  const pivotX = transform.pivotX ?? asset.source.pivotPx.x;
  const pivotY = transform.pivotY ?? asset.source.pivotPx.y;
  const alpha = transform.alpha ?? 1;
  const values = [x, y, rotation, scaleX, scaleY, pivotX, pivotY, alpha];
  if (!values.every(Number.isFinite)) throw new RangeError('non-finite paint transform');
  if (scaleX === 0 || scaleY === 0) throw new RangeError('paint scale must be non-zero');

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(scaleX, scaleY);
  ctx.translate(-pivotX, -pivotY);
  if (typeof ctx.globalAlpha === 'number') ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = asset.palette[layer.color];
  for (const span of layer.rows) {
    const width = span.x1 - span.x0 + 1;
    if (width > 0) ctx.fillRect(span.x0, span.y, width, 1);
  }
  ctx.restore();
  return layer.rows.length;
}

export function paintTwoHandedWeapon(ctx, assetOrId, rig, options = {}) {
  const asset = resolveAsset(assetOrId);
  if (!rig || !Array.isArray(rig.layers)) throw new RangeError('rig.layers is required');
  const alpha = options.alpha ?? 1;
  if (!Number.isFinite(alpha)) throw new RangeError('alpha must be finite');
  let painted = 0;
  for (const layer of rig.layers) {
    paintWeaponLayer(ctx, asset, layer.layerId, {
      x: layer.x,
      y: layer.y,
      rotation: layer.rotation,
      scaleX: layer.scaleX,
      scaleY: layer.scaleY,
      pivotX: layer.part?.pivotX,
      pivotY: layer.part?.pivotY,
      alpha: (layer.alpha ?? 1) * alpha,
    });
    painted++;
  }
  return painted;
}

export function paintMotionFrame(ctx, sample, options = {}) {
  if (!sample || !sample.rig || !sample.assetId) throw new RangeError('motion sample is required');
  return paintTwoHandedWeapon(ctx, sample.assetId, sample.rig, options);
}

export function paintIcon(ctx, assetOrId, x, y, options = {}) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new RangeError('icon position must be finite');
  const size = options.size ?? 32;
  const scale = options.scale ?? 1;
  const alpha = options.alpha ?? 1;
  if (!Number.isFinite(scale) || scale <= 0) throw new RangeError('icon scale must be positive');
  if (!Number.isFinite(alpha)) throw new RangeError('icon alpha must be finite');
  const icon = buildIcon(assetOrId, size);
  let painted = 0;
  ctx.save();
  if (typeof ctx.globalAlpha === 'number') ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;
  for (let py = 0; py < icon.height; py++) {
    for (let px = 0; px < icon.width; px++) {
      const i = (py * icon.width + px) * 4;
      if (icon.data[i + 3] === 0) continue;
      ctx.fillStyle = `rgb(${icon.data[i]}, ${icon.data[i + 1]}, ${icon.data[i + 2]})`;
      ctx.fillRect(x + px * scale, y + py * scale, scale, scale);
      painted++;
    }
  }
  ctx.restore();
  return painted;
}
