import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const { createDungeon, createDungeonQuery } = await load('world');

// 在内存中合成实际烘焙结果，检查最终可见像素，避免被后续绘制覆盖的图元误通过。
function bake() {
  const original = globalThis.document;
  let canvases = 0;
  let paints = 0;
  const canvas = {
    getContext(kind) {
      assert.equal(kind, '2d');
      const { width, height } = canvas;
      const pixels = new Uint8ClampedArray(width * height * 3);
      canvas.pixels = pixels;
      return {
        imageSmoothingEnabled: true,
        fillRect(x, y, w, h) {
          assert.equal(this.imageSmoothingEnabled, false);
          assert.ok([x, y, w, h].every(Number.isInteger));
          assert.ok(w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= width && y + h <= height);
          assert.match(this.fillStyle, /^#[\da-f]{6}([\da-f]{2})?$/i);
          paints++;
          const [r, g, b, alpha = 255] = this.fillStyle.slice(1).match(/../g).map(hex => parseInt(hex, 16));
          for (let j = y; j < y + h; j++) {
            for (let i = x; i < x + w; i++) {
              const k = (j * width + i) * 3;
              pixels[k] += (r - pixels[k]) * alpha / 255;
              pixels[k + 1] += (g - pixels[k + 1]) * alpha / 255;
              pixels[k + 2] += (b - pixels[k + 2]) * alpha / 255;
            }
          }
        },
      };
    },
  };
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      canvases++;
      return canvas;
    },
  };
  try {
    const dungeon = createDungeon();
    assert.equal(canvases, 1);
    assert.equal(dungeon.staticCanvas, canvas);
    assert.deepEqual([canvas.width, canvas.height], [512, 320]);
    return { dungeon, pixels: canvas.pixels, paints: () => paints };
  } finally {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  }
}

function count(pixels, x, y, w, h, matches) {
  let hits = 0;
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) {
      const k = (j * 512 + i) * 3;
      if (matches(pixels[k], pixels[k + 1], pixels[k + 2])) hits++;
    }
  }
  return hits;
}

test('地牢单次烘焙，重复实例独立且图案稳定，通行和查询不重绘', () => {
  const { dungeon, pixels, paints } = bake();
  const before = paints();
  const query = createDungeonQuery();
  for (let y = 8; y < 320; y += 16) {
    for (let x = 8; x < 512; x += 16) {
      assert.equal(dungeon.isSolidAt(x, y), query.isSolidAt(x, y));
    }
  }
  const walker = { x: 179, y: 168 };
  dungeon.moveWithCollision(walker, 4, 0, 4);
  assert.equal(walker.x, 183);
  dungeon.moveWithCollision(walker, 0, -24, 4);
  assert.equal(walker.y, 168);
  assert.equal(paints(), before);
  const other = bake();
  assert.notEqual(other.dungeon.staticCanvas, dungeon.staticCanvas);
  assert.deepEqual(other.pixels, pixels);
});

test('原有十一处火光对齐可见火芯，紫光只跟随王座中心', () => {
  const { dungeon, pixels } = bake();
  const fixtures = [
    [39, 118.4, 60], [39, 208, 60], [163.2, 136, 54],
    [217.6, 56, 62], [345.6, 56, 62], [217.6, 275.2, 62], [345.6, 275.2, 62],
    [392, 44.8, 66], [392, 281.6, 66], [483.2, 83.2, 64], [483.2, 243.2, 64],
  ];
  assert.equal(dungeon.lamps.length, 12);
  for (const [index, [tx, ty, r]] of fixtures.entries()) {
    const lamp = dungeon.lamps[index];
    assert.deepEqual(lamp, { x: tx + 1, y: ty - 8, r, color: [255, 160, 90], intensity: 1, kind: 'torch' });
    assert.ok(count(pixels, Math.round(lamp.x) - 4, Math.round(lamp.y) - 4, 9, 10,
      (red, green, blue) => red > 240 && green > 210 && blue < 180) > 8);
  }
  assert.deepEqual(dungeon.lamps.at(-1), {
    ...dungeon.bossSpawn, r: 86, color: [160, 100, 255], intensity: 0.65, kind: 'magic',
  });
});

test('冷色出口、铁栏与暗红金纹分区，角色落点不出现高亮装饰', () => {
  const { pixels } = bake();
  const cyan = (r, g, b) => g > 190 && b > 200 && r < g;
  const velvet = (r, g, b) => r > 85 && r > 2 * g && r > b;
  const gold = (r, g, b) => r > 200 && g > 125 && g > b * 1.4;
  const violet = (r, g, b) => b > 200 && b > g + 40 && r > g;
  const bright = (r, g, b) => Math.max(r, g, b) > 150;
  assert.ok(count(pixels, 46, 144, 24, 14, cyan) > 24);
  for (const x of [222, 261, 300]) {
    const iron = (r, g, b) => r > 95 && b > g;
    assert.ok(count(pixels, x + 15, 35, 1, 5, iron) >= 4);
    assert.equal(count(pixels, x + 18, 35, 1, 5, iron), 0);
  }
  assert.ok(count(pixels, 425, 65, 57, 51, velvet) > 1000);
  assert.ok(count(pixels, 443, 78, 23, 16, gold) > 35);
  assert.ok(count(pixels, 412, 130, 84, 76, violet) > 150);
  assert.equal(count(pixels, 240, 95, 80, 145, gold), 0);
  assert.equal(count(pixels, 82, 150, 18, 28, bright), 0);
  assert.equal(count(pixels, 442, 153, 24, 30, bright), 0);
});
