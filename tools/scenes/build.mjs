import { buildKit } from './kit.mjs';
import { types, makeAsset, compose } from './art.mjs';
import { publish, read } from './store.mjs';
try {
  const plan = read(process.argv[2] ?? 'tools/scenes/batch.json');
  const custom = plan.custom ?? [],
    groups = plan.groups ?? [];
  if (
    plan.schema !== 1 ||
    !Number.isSafeInteger(plan.seed) ||
    !Array.isArray(groups) ||
    !Array.isArray(custom) ||
    custom.length > 128 ||
    (!groups.length && !custom.length && !plan.kit)
  )
    throw Error('需要 schema 1、整数 seed 和非空 groups 或 custom');
  const assets = [],
    images = new Map();
  for (const { types: chosen, variants } of groups) {
    if (!Array.isArray(chosen) || !chosen.length) throw Error('缺少 types');
    for (const type of chosen) {
      const max =
        type === 'ridge' ? 12 : ['smithy', 'tavern', 'guild', 'farm', 'herbalist'].includes(type) ? 2 : 1;
      if (!types.includes(type) || !Number.isInteger(variants) || variants < 1 || variants > max)
        throw Error('不支持的类型或变体数量 ' + type);
      for (let i = 1; i <= variants; i++) {
        const { record, png } = await makeAsset(type, i, plan.seed);
        if (images.has(record.id)) throw Error('重复资产 ' + record.id);
        assets.push(record);
        images.set(record.id, png);
      }
    }
  }
  for (const def of custom) {
    const { record, png } = await compose(def);
    if (images.has(record.id)) throw Error('重复资产 ' + record.id);
    assets.push(record);
    images.set(record.id, png);
  }
  const pieces = plan.kit ? await buildKit(plan.kit, images, assets) : undefined;
  console.log(
    JSON.stringify({
      batch: publish('assets', { plan, assets, pieces }, images),
      count: assets.length,
      pieces: pieces?.length,
    }),
  );
} catch (e) {
  console.error(JSON.stringify({ error: e.message }));
  process.exitCode = 1;
}
