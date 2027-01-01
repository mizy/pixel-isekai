import assert from 'node:assert/strict';
import { ICON, ICON_COUNT } from '../../asset-icons.mjs';
import { readFileSync } from 'node:fs';

export function dimensions(bytes, path) {
  if (path.endsWith('.png')) {
    assert.equal(bytes.subarray(0, 16).toString('hex'), '89504e470d0a1a0a0000000d49484452', path);
    assert.equal(bytes.subarray(-8).toString('hex'), '49454e44ae426082', path);
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  }
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', path);
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, path);
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', path);
  const type = bytes.toString('ascii', 12, 16);
  if (type === 'VP8X') return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
  if (type === 'VP8L') {
    assert.equal(bytes[20], 47, path);
    const bits = bytes.readUInt32LE(21);
    return [(bits & 16383) + 1, ((bits >>> 14) & 16383) + 1];
  }
  assert.equal(type, 'VP8 ', path);
  assert.equal(bytes.toString('hex', 23, 26), '9d012a', path);
  return [bytes.readUInt16LE(26) & 16383, bytes.readUInt16LE(28) & 16383];
}

function manifestSizes(d, read) {
  const json = file => JSON.parse(read('scripts/ai-art/' + file + 'manifest.json'));
  const env = json('env-'), modern = json('modern-'), art = json('');
  assert.equal(env.schema, 'pixel-isekai.ai-env-manifest.v2-hd');
  assert.equal(art.schema, 'pixel-isekai.ai-art-manifest.v2-hd');
  assert.equal(env.hd.tileSize, d.TILE * d.HD_ASSET_SCALE);
  const sizes = new Map();
  sizes.set(env.tileset.file, env.tileset.size);
  sizes.set('public/assets/web/title.webp', env.title.outSize);
  for (const entry of [...Object.values(env.buildings), ...Object.values(env.props).flat()]) {
    sizes.set(env.outDir + '/' + entry.file, entry.size);
  }
  for (const entry of [modern.keyart, ...Object.values(modern.crops)]) {
    sizes.set(entry.output.replace('/ai/modern/', '/web/').replace('.png', '.webp'), entry.size);
  }
  for (const entry of Object.values(art.characters)) {
    sizes.set(entry.finalFiles.portraitHd, entry.finalFiles.portraitHdSize.split('x').map(Number));
  }
  for (const path of Object.values(art.scenePortraits.files)) sizes.set(path, art.scenePortraits.size);
  sizes.set(art.finalAssets.portraits, [160, 160]);
  return sizes;
}

// Exercise the real asset selection and generated canvases without a DOM or network.
export async function validateImages({ data: d, assets }, read = readFileSync) {
  const sizes = manifestSizes(d, read);
  const seen = new Set();
  const previous = new Map(['Image', 'fetch', 'document'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const errors = [];
  let bundle;
  try {
    globalThis.fetch = async url => {
      if (url.startsWith('/assets/actors/')) {
        assert.match(url, /^\/assets\/actors\/(?:bodies\/(?:female|male)-base|cast|parts\/common|motions\/(?:male|female)|catalog)\.json$/);
        return { ok: true, json: async () => JSON.parse(read('public' + url)) };
      }
      assert.equal(url, '/assets/ai/env/env.json');
      const env = JSON.parse(read('public' + url));
      assert.equal(env.schema, 'pixel-isekai.ai-env-runtime.v2-hd');
      assert.equal(env.hdScale, d.HD_ASSET_SCALE);
      assert.equal(env.logicalTileSize, d.TILE);
      return { ok: true, json: async () => env };
    };
    globalThis.Image = function () {
      return {
        set src(url) {
          if (!url) return;
          try {
            assert.match(url, /^\/assets\/[\w/-]+\.(png|webp)$/);
            const path = 'public' + url;
            const size = dimensions(read(path), path);
            assert(size.every(n => n > 0), path);
            if (sizes.has(path)) assert.deepEqual(size, sizes.get(path), path);
            if (url.includes('/portraits-hd/')) assert.deepEqual(size, [d.PORTRAIT_HD_SIZE, d.PORTRAIT_HD_SIZE], path);
            seen.add(path);
            [this.width, this.height] = size;
            this.naturalWidth = this.width;
            this.naturalHeight = this.height;
            this.complete = true;
            queueMicrotask(() => this.onload?.());
          } catch (error) {
            errors.push(error);
            // Settle the loader even for required images. The recorded error always fails verification.
            this.width = this.height = 1;
            queueMicrotask(() => this.onload?.());
          }
        },
      };
    };
    globalThis.document = {
      createElement: () => ({
        getContext: () => new Proxy({}, { get: () => () => ({ data: [], addColorStop() {} }) }),
      }),
    };
    bundle = assets.createAssetLibrary().acquire();
    const result = await bundle.ready;
    if (errors.length) throw errors[0];
    for (const path of sizes.keys()) assert(seen.has(path), 'missing runtime image ' + path);
    const { cell, columns, castStart, foot } = d.ACTOR_ATLAS;
    assert(Number.isInteger(cell) && cell > foot && foot > 0, 'atlas foot');
    const skins=result.actors.skins;
    for(const {cell,actorId} of assets.residentLooks){
      const body=skins[cell];
      assert(body,actorId+' missing shared parts');
      assert.equal(body.sheet,skins[2].sheet);
      for(const {head} of [body.front,body.side,body.back]){
        assert(head.x>=0 && head.y>=0 && head.x+head.width<=body.sheet.width && head.y+head.height<=body.sheet.height,actorId+' invalid view');
      }
    }
    for (const key of ['hero', 'skill']) {
      const image = result.actors[key];
      assert.deepEqual([image.width, image.height], [cell * columns, cell * columns], key + ' atlas');
    }
    assert(Number.isInteger(castStart) && castStart >= 0 && castStart + columns <= columns ** 2, 'cast frames');
    for (const index of Object.values(assets.CAST_CELL)) assert(index >= 0 && index < columns ** 2, 'cast cell');
    assert.deepEqual([result.fireball.width, result.fireball.height], [16, 16], 'fireball canvas');
    assert.deepEqual([result.icons.width, result.icons.height], [ICON*8, ICON*Math.ceil(ICON_COUNT/8)], 'icons');
    const controls = Object.entries(d.CONTROL_ICONS).map(([id, icon]) => ({ id, icon }));
    const actions = [...d.ACTIVE_SKILLS, ...controls];
    assert.equal(new Set(actions.map(a => a.icon)).size, actions.length, 'duplicate action icon');
    for (const { icon, id } of [...actions, ...d.WEAPONS]) {
      assert(Number.isInteger(icon) && icon >= 0 && icon < ICON_COUNT, id + ' icon');
    }
    for (const guardKind of new Set(['slime', 'goblin', ...d.STRONGHOLDS.map(s => s.guardKind)])) {
      const sprite = result.sprites[guardKind];
      const grid = [16 * d.SPRITE_W, 4 * d.SPRITE_H];
      const original = 'public/assets/sprites/' + guardKind + '.png';
      assert.deepEqual(dimensions(read(original), original), grid, guardKind + ' fallback');
      assert(seen.has('public/assets/monsters/' + guardKind + '.png'), guardKind + ' HD source');
      assert.deepEqual([sprite.width, sprite.height], grid.map(n => n * d.HD_ASSET_SCALE), guardKind);
    }
  } catch (error) {
    throw errors[0] ?? error;
  } finally {
    bundle?.release();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}
