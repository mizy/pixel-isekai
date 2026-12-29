#!/usr/bin/env node
// 《像素尽头》AI 环境美术后处理 / 瓦片拼装管线（可复跑）。
//
// 输入（原始大图不入库，默认位于 .verify/ai-env/raw/）：
//   concept-world.png（美术蓝图）title-panorama.png（标题全景）
//   tiles-{grass,ground,stone,water}.png（4×2 地形纹理表）
//   textures.png（4×2 屋顶/墙面材质表）
//   parts-{town,town2,nature,arcane}.png（4×2 部件表，前两张品红底、nature 品红底、arcane 纯绿底）
// 输出：
//   public/assets/ai/env/tileset.png       128×64（8×4，24 格，索引语义与程序化 tileset 完全一致）
//   public/assets/ai/env/title.png         480×270 标题全景
//   public/assets/ai/env/buildings/*.png   guild/smithy/tavern/tower/dungeon/house_0..5
//   public/assets/ai/env/props/*.png       stall_0..3 / tree / pillar / fountain / lamp / portal / …
//   public/assets/ai/env/env.json          运行时清单（文件 + 锚点偏移）
//   scripts/ai-art/env-manifest.json       来源/prompt/sha256/调色板/校验
//   .shots/ai-env-contact-sheet.png        验收联系表（tileset 8×8 平铺预览 + 建筑/道具 2× + 标题/概念稿）
//   .verify/ai-env/build-report.json       校验与处理报告
//
// 用法：node scripts/ai-art/env-build.mjs [--strict]
// 依赖：@napi-rs/canvas（解析自 CAH 仓库，可用 CAH_REPO_ROOT 覆盖）
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readImg, savePng, envCfg, kit, OUT, MANIFEST_PATH, REPORT_PATH, CONTACT_PATH, HD, OUTLINE_COLOR, TILE, buildContactSheet, rel, sha256File, finalizeSprite } from './env-materials.mjs';
import { buildTileset, buildTextures, buildTitle, buildParts, composeHouseLike, composeTower, composeDungeon, composeStall, composeFountain, composeBoard, composePortal, makeDirectProp } from './env-scenery.mjs';


import { stageOutdoorBuildings } from './stage-outdoor-buildings.mjs';

// ======================= MAIN =======================
async function main() {
  const report = {
    schema: 'pixel-isekai.ai-env-build-report.v1',
    generatedAt: new Date().toISOString(),
    rawDir: envCfg.rawDir,
    outDir: envCfg.outDir,
    tiles: { sheets: [], palette: [], tileSources: {}, missing: [] },
    textures: { list: [] },
    title: null,
    parts: [],
    partsMissing: [],
    buildings: {},
    props: {},
    warnings: [],
  };

  // 1) tiles / textures / title
  const tiles = await buildTileset(report);
  const textures = await buildTextures(report);
  const titleImg = await buildTitle(report);

  // 2) parts
  const parts = await buildParts(report);

  // 3) buildings
  const buildingSprites = {};
  const runtimeBuildings = {};
  for (const name of ['guild', 'smithy', 'tavern']) {
    const r = kit.buildings[name];
    const { sp, padTop, padBottom } = composeHouseLike(name, r, parts, textures, name.length);
    const { img, palette } = finalizeSprite(sp, kit.spritePaletteMax, { outlineColor: OUTLINE_COLOR });
    const file = `buildings/${name}.png`;
    savePng(path.join(OUT, file), img);
    buildingSprites[name] = { img, padTop, padBottom, file, palette: palette.length };
    runtimeBuildings[name] = { file, ox: 0, oy: -padTop };
    report.buildings[name] = { file, size: [img.w, img.h], offset: [0, -padTop], palette: palette.length, sourceParts: [r.roof, r.wall, r.door, 'chimney', ...r.windows, r.decor === 'guild' ? 'shield+banner' : r.decor === 'smithy' ? 'sign_anvil' : r.decor === 'tavern' ? 'sign_deer+lantern' : 'accent'] };
  }
  {
    const r = kit.buildings.tower;
    const { sp, padTop, padBottom } = composeTower(parts, textures, r);
    const { img, palette } = finalizeSprite(sp, kit.spritePaletteMax, { outlineColor: OUTLINE_COLOR });
    const file = 'buildings/tower.png';
    savePng(path.join(OUT, file), img);
    buildingSprites.tower = { img, padTop, padBottom, file, palette: palette.length };
    runtimeBuildings.tower = { file, ox: 0, oy: -padTop };
    report.buildings.tower = { file, size: [img.w, img.h], offset: [0, -padTop], palette: palette.length, sourceParts: ['stonewall', 'roof_purple', 'window_warm', 'window_dark', 'door_wood', 'crystal'] };
  }
  {
    const r = kit.buildings.dungeon;
    const { sp, padTop, padBottom } = composeDungeon(parts, textures, r);
    const { img, palette } = finalizeSprite(sp, kit.spritePaletteMax, { outlineColor: OUTLINE_COLOR });
    const file = 'buildings/dungeon.png';
    savePng(path.join(OUT, file), img);
    buildingSprites.dungeon = { img, padTop, padBottom, file, palette: palette.length };
    runtimeBuildings.dungeon = { file, ox: 0, oy: -padTop };
    report.buildings.dungeon = { file, size: [img.w, img.h], offset: [0, -padTop], palette: palette.length, sourceParts: ['stoneblocks', 'dungeon_arch'] };
  }
  buildingSprites.houses = [];
  const runtimeHouses = [];
  kit.buildings.houses.forEach((r, i) => {
    const { sp, padTop, padBottom } = composeHouseLike(`house_${i}`, r, parts, textures, i);
    const { img, palette } = finalizeSprite(sp, kit.spritePaletteMax, { outlineColor: OUTLINE_COLOR });
    const file = `buildings/house_${i}.png`;
    savePng(path.join(OUT, file), img);
    buildingSprites.houses.push({ img, padTop, padBottom, file, palette: palette.length });
    runtimeHouses.push({ file, ox: 0, oy: -padTop });
    report.buildings[`house_${i}`] = { file, size: [img.w, img.h], offset: [0, -padTop], palette: palette.length, roof: r.roof, wall: r.wall };
  });

  // 4) props
  const propSprites = {};
  const runtimeProps = {};
  const saveProp = (key, sprite, file, ox, oy, reportInfo = {}) => {
    savePng(path.join(OUT, file), sprite.img);
    propSprites[key] = sprite;
    runtimeProps[key] = { file, ox, oy, ...reportInfo };
    report.props[key] = { file, size: [sprite.img.w, sprite.img.h], offset: [ox, oy], ...reportInfo };
  };
  // direct props (arrays)
  for (const [kind, list] of Object.entries(kit.propDirect)) {
    const entries = [];
    list.forEach((d, i) => {
      const part = parts[d.part];
      if (!part) return;
      const addShadow = d.part !== 'fence';
      const built = makeDirectProp(part, addShadow);
      if (!built) return;
      const file = `props/${kind}${list.length > 1 ? `_${i}` : ''}.png`;
      savePng(path.join(OUT, file), built.img);
      entries.push({ img: built.img, file, ox: d.ox, oy: d.oy });
    });
    if (entries.length) {
      propSprites[kind] = entries;
      runtimeProps[kind] = entries.map((e) => ({ file: e.file, ox: e.ox, oy: e.oy }));
      report.props[kind] = entries.map((e) => ({ file: e.file, size: [e.img.w, e.img.h], offset: [e.ox, e.oy] }));
    }
  }
  // stalls
  {
    const arr = [];
    kit.stallColors.forEach((color, i) => {
      const { img, palette } = composeStall(i, color, parts);
      const file = `props/stall_${i}.png`;
      savePng(path.join(OUT, file), img);
      arr.push({ img, file, ox: 0, oy: -3 });
      report.props[`stall_${i}`] = { file, size: [img.w, img.h], offset: [0, -3], color, palette: palette.length };
    });
    propSprites.stalls = arr;
    runtimeProps.stalls = arr.map((e) => ({ file: e.file, ox: e.ox, oy: e.oy }));
  }
  // fountain
  {
    const { img, palette } = composeFountain(parts);
    const file = 'props/fountain.png';
    savePng(path.join(OUT, file), img);
    propSprites.fountain = { img, file, ox: -28, oy: -56 };
    runtimeProps.fountain = [{ file, ox: -28, oy: -56 }];
    report.props.fountain = { file, size: [img.w, img.h], offset: [-28, -56], palette: palette.length };
  }
  // board
  {
    const { img, palette } = composeBoard();
    const file = 'props/board.png';
    savePng(path.join(OUT, file), img);
    propSprites.board = { img, file, ox: -14, oy: -33 };
    runtimeProps.board = [{ file, ox: -14, oy: -33 }];
    report.props.board = { file, size: [img.w, img.h], offset: [-14, -33], palette: palette.length };
  }
  // portal
  {
    const { img, palette } = composePortal(textures);
    const file = 'props/portal.png';
    savePng(path.join(OUT, file), img);
    propSprites.portal = { img, file, ox: -32, oy: -22 };
    runtimeProps.portal = [{ file, ox: -32, oy: -22 }];
    report.props.portal = { file, size: [img.w, img.h], offset: [-32, -22], palette: palette.length };
  }
  // lamp / bush / handcart / lantern (used or available)
  if (parts.lamp) {
    const built = makeDirectProp(parts.lamp, true);
    propSprites.lamp = { img: built.img, file: 'props/lamp.png', ox: -8, oy: -17 };
    savePng(path.join(OUT, 'props/lamp.png'), built.img);
    report.props.lamp = { file: 'props/lamp.png', size: [built.img.w, built.img.h], offset: [-8, -17] };
  }
  if (parts.bush) {
    const built = makeDirectProp(parts.bush, true);
    propSprites.bush = { img: built.img, file: 'props/bush.png', ox: -11, oy: -15 };
    savePng(path.join(OUT, 'props/bush.png'), built.img);
  }
  if (parts.handcart) {
    const built = makeDirectProp(parts.handcart, true);
    propSprites.handcart = { img: built.img, file: 'props/handcart.png', ox: -13, oy: -17 };
    savePng(path.join(OUT, 'props/handcart.png'), built.img);
  }
  if (parts.boulder) {
    const built = makeDirectProp(parts.boulder, true);
    propSprites.boulder = { img: built.img, file: 'props/boulder.png', ox: -12, oy: -15 };
    savePng(path.join(OUT, 'props/boulder.png'), built.img);
  }

  // 5) runtime env.json
  const runtime = {
    schema: 'pixel-isekai.ai-env-runtime.v2-hd',
    generatedAt: report.generatedAt,
    hdScale: HD,
    logicalTileSize: 16,
    title: 'title.png',
    tileset: 'tileset.png',
    buildings: { ...runtimeBuildings, ...stageOutdoorBuildings(OUT) },
    houses: runtimeHouses,
    stalls: runtimeProps.stalls,
    props: {
      tree: runtimeProps.tree,
      pillar: runtimeProps.pillar,
      fence: runtimeProps.fence,
      barrel: runtimeProps.barrel,
      crate: runtimeProps.crate,
      anvil: runtimeProps.anvil,
      sign: runtimeProps.sign,
      well: runtimeProps.well,
      grave: runtimeProps.grave,
      fountain: runtimeProps.fountain,
      board: runtimeProps.board,
      portal: runtimeProps.portal,
    },
    lamp: propSprites.lamp ? { file: propSprites.lamp.file, ox: -8, oy: -17 } : null,
    portal: { file: 'props/portal.png', ox: -32, oy: -22 },
  };
  fs.writeFileSync(path.join(OUT, 'env.json'), JSON.stringify(runtime, null, 2) + '\n');
  report.runtimeManifest = rel(path.join(OUT, 'env.json'));
  report.runtimeManifestSha256 = sha256File(path.join(OUT, 'env.json'));

  // 6) scripts/ai-art/env-manifest.json（prompt/来源/sha256/产物）
  let genLog = { runs: [] };
  try { genLog = JSON.parse(fs.readFileSync(path.join(ROOT, '.verify/ai-env/generation-log.json'), 'utf8')); } catch { /* ignore */ }
  const sources = envCfg.items.map((it) => {
    const src = path.resolve(ROOT, it.source);
    const run = genLog.runs.find((r) => r.key === it.id) || null;
    return {
      id: it.id, kind: it.kind, source: it.source, exists: fs.existsSync(src),
      sha256: fs.existsSync(src) ? sha256File(src) : null,
      bytes: fs.existsSync(src) ? fs.statSync(src).size : null,
      provider: run?.provider ?? 'doubao',
      fallbackFromDoubao: run?.fallbackFromDoubao ?? false,
      generatedAt: run?.generatedAt ?? null,
      prompt: it.prompt,
    };
  });
  const manifest = {
    schema: 'pixel-isekai.ai-env-manifest.v2-hd',
    hd: { scale: HD, tileSize: TILE, sampling: 'raw 2048→area average→50% mirror for seamless tiles→≤64 color quantization; buildings/props HD textures & parts composited on 3× pixel buffer' },
    model: envCfg.model,
    fallbackModel: envCfg.fallbackModel,
    generatedDate: envCfg.generatedDate,
    rawDir: envCfg.rawDir,
    outDir: envCfg.outDir,
    runtimeManifest: rel(path.join(OUT, 'env.json')),
    tileset: { file: rel(path.join(OUT, 'tileset.png')), size: [128 * HD, 64 * HD], tileSize: TILE, sha256: report.tiles.sha256, palette: report.tiles.palette, tileSources: report.tiles.tileSources },
    title: { ...report.title, file: rel(path.join(OUT, 'title.png')) },
    buildings: report.buildings,
    props: report.props,
    sources,
    buildScript: 'scripts/ai-art/env-build.mjs',
    kit: 'scripts/ai-art/env-kit.json',
    generateScript: 'scripts/ai-art/env-generate.mjs',
    config: 'scripts/ai-art/env.json',
    warnings: report.warnings,
  };
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
  report.manifest = rel(MANIFEST_PATH);
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n');

  // 7) contact sheet
  const tsMeta = fs.existsSync(path.join(OUT, 'tileset.png')) ? await readImg(path.join(OUT, 'tileset.png')) : { w: 128 * HD, h: 64 * HD, data: new Uint8ClampedArray(128 * HD * 64 * HD * 4) };
  const titleMeta = await readImg(path.join(OUT, 'title.png'));
  const contact = await buildContactSheet(
    { w: tsMeta.w, h: tsMeta.h, data: tsMeta.data },
    { w: titleMeta.w, h: titleMeta.h, data: titleMeta.data },
    buildingSprites, propSprites, parts
  );
  report.contactSheet = { file: rel(CONTACT_PATH), size: [contact.width, contact.height] };
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n');

  console.log(`built env art → ${rel(OUT)} (HD ${HD}×: tileset ${128*HD}x${64*HD}, title ${480*HD}x${270*HD}, ${Object.keys(buildingSprites).length + kit.buildings.houses.length} building groups, ${Object.keys(propSprites).length} prop groups)`);
  if (report.warnings.length) console.warn('warnings:', report.warnings);
  console.log(`contact: ${rel(CONTACT_PATH)} ${contact.width}x${contact.height}`);
}
main().catch((err) => { console.error(err); process.exit(1); });
