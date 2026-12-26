#!/usr/bin/env node
// 《像素尽头》AI 角色美术后处理脚本（可复跑）。
//
// 输入：scripts/ai-art/characters.json 指定的原始豆包 4×4 行走 sheet / 4×2 表情 sheet
//       （默认位于 .verify/ai-art/raw/，大文件不入库）。
// 输出（高清 3×）：
//   public/assets/ai/sprites/<sprite>.png   1152×384（16列×4行，72×96/帧，脚底基线 y=84）
//   public/assets/ai/portraits-hd/<id>.png  512×512 高清对话头像（透明背景、完整头肩像，不裁脸）
//   public/assets/ai/hero-fullbody.png      主角高清全身立绘（高 1024，透明背景）
//   public/assets/ai/portraits.png          160×160（旧版 4×4，40×40/格；仅保留作小图标/缺图回退）
//   .shots/ai-art-contact-sheet.png         验收联系表
//   scripts/ai-art/manifest.json            角色配置/来源/最终文件清单
//   .verify/ai-art/build-report.json        校验与处理报告
//
// 流程：HSV 色相 + 亮度 chroma key（magenta / green）→ 清除阴影与背景毛边 → 连通域去噪
//       → 边缘限域去溢色 → 网格切格 + 包围盒居中校验 → 面积均值缩到 72×96（3×）
//       → 每角色 ≤32 色 median-cut + k-means 量化 → 拼 1152×384 精灵表
//       → 行顺序 down/up/left/right（left 由 right 镜像）→ 待机/攻击/施法/受击补齐
//       → 表情表选中格完整头肩重新构图到 512×512 透明 PNG（portraits-hd）。
//
// 用法：node scripts/ai-art/build.mjs [--only id1,id2] [--strict]
// 依赖：@napi-rs/canvas（解析自 CAH 仓库，可用 CAH_REPO_ROOT 覆盖）。
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, createCanvas, loadImage, config, OUT_SPRITES, OUT_PORTRAITS, OUT_PORTRAITS_HD, OUT_FULLBODY, PORTRAIT_BASE, CONTACT_SHEET, REPORT_PATH, MANIFEST_PATH, SHOTS, HD, FRAME_W, FRAME_H, COLS, ROWS, FEET_Y, PORTRAIT, HD_PORTRAIT, FULLBODY_H, only, strict } from './character-settings.mjs';
import { estimateBgHue, readImageData, createPngBuffer, writePng, sha256File, rel } from './character-keying.mjs';
import { buildSpriteSheet, buildActionSheet, buildPortrait, buildFullbody } from './character-sheets.mjs';


// ---------------- contact sheet ----------------
async function buildContactSheet(results, portraitDataFull) {
  const chars = config.characters.filter((c) => results[c.id]?.sprite || results[c.id]?.portrait);
  if (!chars.length) return;
  const rowH = 170, headerH = 36, width = 1180;
  const height = headerH + chars.length * rowH + 10;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#171a2c';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#f2f0e6';
  ctx.font = '600 12px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.fillText('《像素尽头》AI 角色美术验收联系表（豆包 Seedream 5.0 Flash · 高清 3×）', 10, 20);
  ctx.font = '500 10px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#a9b0cc';
  ctx.fillText('头像 512→120', 12, 33);
  ctx.fillText('↓ 下 / ↑ 上 / ← 左 / → 右（72×96 帧）', 250, 33);
  ctx.fillText('下 行走 4 帧 (72×96 1:1)', 575, 33);
  ctx.fillText('攻 / 法 / 伤 (72×96)', 900, 33);

  const portraitCanvas = createCanvas(160, 160);
  const pctx = portraitCanvas.getContext('2d');
  const tint = pctx.createImageData(160, 160);
  tint.data.set(portraitDataFull);
  pctx.putImageData(tint, 0, 0);
  const hdImgs = {};
  for (const char of chars) {
    const file = path.join(OUT_PORTRAITS_HD, `${char.id}.png`);
    if (fs.existsSync(file)) { try { hdImgs[char.id] = await loadImage(file); } catch { /* ignore */ } }
  }

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    const res = results[char.id];
    const y = headerH + i * rowH;
    ctx.fillStyle = i % 2 === 0 ? '#1c2036' : '#191d31';
    ctx.fillRect(0, y, width, rowH - 4);
    ctx.fillStyle = '#f2f0e6';
    ctx.font = '600 12px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    ctx.fillText(`${char.name} · ${char.id} · sprite=${char.sprite} · portrait ${char.portraitIndex} · ${char.bg}`, 10, y + 20);
    // 头像：优先 512×512 HD 头像（对话实际使用），缺图回退旧 40×40 表
    ctx.fillStyle = '#0f1120';
    ctx.fillRect(10, y + 24, 124, 124);
    if (hdImgs[char.id]) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(hdImgs[char.id], 10, y + 26, 120, 120);
      ctx.imageSmoothingEnabled = false;
    } else if (res?.portrait) {
      const pcol = char.portraitIndex % 4, prow = Math.floor(char.portraitIndex / 4);
      ctx.drawImage(portraitCanvas, pcol * 40, prow * 40, 40, 40, 10, y + 26, 120, 120);
    } else {
      ctx.fillStyle = '#ff8fa3';
      ctx.fillText('无头像', 42, y + 90);
    }
    ctx.fillStyle = '#7fe7ff';
    ctx.font = '500 9px "PingFang SC", "Hiragino Sans GB", sans-serif';
    ctx.fillText(`pick=${res?.portraitInfo?.chosen ?? '?'} ${char.bg}`, 10, y + 158);

    if (!res?.sprite) {
      ctx.fillStyle = '#ff8fa3';
      ctx.font = '600 12px "PingFang SC", sans-serif';
      ctx.fillText('无精灵表', 260, y + 80);
      continue;
    }
    const sw = COLS * FRAME_W, sh = ROWS * FRAME_H;
    const spriteCanvas = createCanvas(sw, sh);
    const sctx = spriteCanvas.getContext('2d');
    const im = sctx.createImageData(sw, sh);
    im.data.set(res.sheetData);
    sctx.putImageData(im, 0, 0);
    ctx.fillStyle = '#0f1120';
    // 4 方向首帧（walk col 0）按输出行序 down/up/left/right；72×96 → 96×128
    const dirs = ['down', 'up', 'left', 'right'];
    dirs.forEach((dir, row) => {
      const x = 145 + row * 104;
      ctx.fillRect(x, y + 24, 96, 134);
      ctx.drawImage(spriteCanvas, 0, row * FRAME_H, FRAME_W, FRAME_H, x, y + 26, 96, 128);
      ctx.fillStyle = '#a9b0cc';
      ctx.font = '500 9px "PingFang SC", sans-serif';
      ctx.fillText(dir, x + 4, y + 161);
    });
    // 下行走 4 帧 1:1
    for (let f = 0; f < 4; f++) {
      const x = 575 + f * 76;
      ctx.fillStyle = '#0f1120';
      ctx.fillRect(x, y + 24, 72, 104);
      ctx.drawImage(spriteCanvas, f * FRAME_W, 0, FRAME_W, FRAME_H, x, y + 28, 72, 96);
    }
    // attack f2 / cast f2 / hurt f0
    const extras = [
      { col: 8, label: '攻击' },
      { col: 12, label: '施法' },
      { col: 14, label: '受击' },
    ];
    extras.forEach((e, j) => {
      const x = 900 + j * 88;
      ctx.fillStyle = '#0f1120';
      ctx.fillRect(x, y + 24, 72, 104);
      ctx.drawImage(spriteCanvas, e.col * FRAME_W, 0, FRAME_W, FRAME_H, x, y + 28, 72, 96);
      ctx.fillStyle = '#a9b0cc';
      ctx.font = '500 9px "PingFang SC", sans-serif';
      ctx.fillText(e.label, x + 4, y + 161);
    });
  }
  fs.writeFileSync(CONTACT_SHEET, canvas.toBuffer('image/png'));
}

// ---------------- main ----------------
const report = { generatedAt: new Date().toISOString(), model: config.model, characters: {}, errors: [], contactSheet: rel(CONTACT_SHEET) };
const results = {};
let portraitBaseData = null;

async function loadPortraitBase(partial) {
  let baseFile = PORTRAIT_BASE;
  if (partial && fs.existsSync(OUT_PORTRAITS)) baseFile = OUT_PORTRAITS;
  const base = await readImageData(baseFile);
  if (base.width !== 160 || base.height !== 160) throw new Error(`portrait base is not 160x160: ${rel(baseFile)} ${base.width}x${base.height}`);
  return base.data;
}

const chars = config.characters.filter((c) => !only || only.has(c.id));
const partial = !!only || chars.length !== config.characters.length;
portraitBaseData = await loadPortraitBase(partial);

for (const char of chars) {
  const bg = config.backgrounds[char.bg];
  const mode = bg.mode, fallbackHue = bg.hue;
  const entry = {
    id: char.id,
    name: char.name,
    sprite: char.sprite,
    portraitIndex: char.portraitIndex,
    background: char.bg,
    rawSources: {},
  };
  const walkSrc = path.resolve(ROOT, char.walk.source);
  const faceSrc = path.resolve(ROOT, char.faces.source);
  try {
    if (!fs.existsSync(walkSrc)) throw new Error(`missing walk source: ${rel(walkSrc)}`);
    if (!fs.existsSync(faceSrc)) throw new Error(`missing faces source: ${rel(faceSrc)}`);
    const rawWalk = await readImageData(walkSrc);
    const rawFaces = await readImageData(faceSrc);
    entry.rawSources = {
      walk: { path: rel(walkSrc), width: rawWalk.width, height: rawWalk.height, sha256: sha256File(walkSrc) },
      faces: { path: rel(faceSrc), width: rawFaces.width, height: rawFaces.height, sha256: sha256File(faceSrc) },
    };
    console.log(`[build] ${char.id}: walk ${rawWalk.width}x${rawWalk.height}, faces ${rawFaces.width}x${rawFaces.height}`);
    const sprite = buildSpriteSheet(char, rawWalk, mode, fallbackHue);
    const portrait = buildPortrait(char, rawFaces, mode, fallbackHue);
    const spriteOut = path.join(OUT_SPRITES, `${char.sprite}.png`);
    // 两个资产都通过校验后才落盘，避免半成品覆盖好图
    writePng(spriteOut, sprite.width, sprite.height, sprite.sheet);
    entry.sprite = {
      file: rel(spriteOut),
      width: sprite.width,
      height: sprite.height,
      paletteSize: sprite.palette.length,
      palette: sprite.palette,
      bgHue: sprite.bgHue,
      mirrored: char.mirror !== false,
      residualKey: sprite.residualKey,
      validation: sprite.validation,
      sha256: sha256File(spriteOut),
    };
    // 合入 portraits
    const idx = char.portraitIndex;
    const col = idx % 4, row = Math.floor(idx / 4);
    for (let y = 0; y < PORTRAIT; y++) {
      for (let x = 0; x < PORTRAIT; x++) {
        const si = (y * PORTRAIT + x) * 4;
        const di = ((row * PORTRAIT + y) * 160 + col * PORTRAIT + x) * 4;
        portraitBaseData[di] = portrait.data[si];
        portraitBaseData[di + 1] = portrait.data[si + 1];
        portraitBaseData[di + 2] = portrait.data[si + 2];
        portraitBaseData[di + 3] = portrait.data[si + 3];
      }
    }
    // 高清对话头像 512×512 → public/assets/ai/portraits-hd/<id>.png
    const hdPortraitOut = path.join(OUT_PORTRAITS_HD, `${char.id}.png`);
    writePng(hdPortraitOut, HD_PORTRAIT, HD_PORTRAIT, portrait.hdData);
    entry.portrait = {
      file: rel(OUT_PORTRAITS),
      index: idx,
      size: PORTRAIT,
      paletteSize: portrait.palette.length,
      palette: portrait.palette,
      bgHue: portrait.bgHue,
      chosenCell: portrait.chosen,
      sourceBbox: portrait.sourceBbox,
      sourceCellSize: portrait.sourceCellSize,
      residualKey: portrait.residualKey,
    };
    entry.hdPortrait = {
      file: rel(hdPortraitOut),
      size: [HD_PORTRAIT, HD_PORTRAIT],
      paletteSize: portrait.hdPalette.length,
      palette: portrait.hdPalette,
      chosenCell: portrait.chosen,
      sourceBbox: portrait.sourceBbox,
      opaquePixels: portrait.opaque,
      residualKey: portrait.residualKey,
      sha256: sha256File(hdPortraitOut),
    };
    results[char.id] = {
      sprite: true,
      portrait: true,
      sheetData: sprite.sheet,
      portraitInfo: { chosen: portrait.chosen },
    };
    // v1.6：可选动作表（豆包生成后接入；缺失时游戏回退旧 16 列精灵表）
    if (char.actions) {
      const actSrc = path.resolve(ROOT, char.actions.source);
      if (fs.existsSync(actSrc)) {
        try {
          const rawAct = await readImageData(actSrc);
          const act = buildActionSheet(char, rawAct, mode, fallbackHue);
          const actOut = path.join(OUT_SPRITES, `${char.sprite}-actions.png`);
          writePng(actOut, act.width, act.height, act.sheet);
          entry.actions = {
            file: rel(actOut),
            width: act.width,
            height: act.height,
            paletteSize: act.palette.length,
            palette: act.palette,
            bgHue: act.bgHue,
            residualKey: act.residualKey,
            validation: act.validation,
            sha256: sha256File(actOut),
          };
          results[char.id].actions = true;
          writePng(path.join(SHOTS, `ai-art-${char.id}-actions.png`), act.width, act.height, act.sheet);
          console.log(`  -> ${rel(actOut)} ${act.width}x${act.height} (actions), palette ${act.palette.length}`);
        } catch (err) {
          entry.actionsError = err.message;
          report.errors.push({ id: `${char.id}-actions`, error: err.message });
          console.error(`[ERROR] ${char.id}-actions: ${err.message}`);
        }
      } else {
        console.log(`[skip-actions] ${char.id}: missing ${rel(actSrc)}`);
      }
    }
    // 单独预览图（便于排查）：1152×384 精灵表 + 40×40 旧头像 + 512×512 HD 头像
    writePng(path.join(SHOTS, `ai-art-${char.id}-sheet.png`), sprite.width, sprite.height, sprite.sheet);
    writePng(path.join(SHOTS, `ai-art-${char.id}-portrait.png`), PORTRAIT, PORTRAIT, portrait.data);
    fs.writeFileSync(path.join(SHOTS, `ai-art-${char.id}-portrait-hd.png`), createPngBuffer(HD_PORTRAIT, HD_PORTRAIT, portrait.hdData));
    console.log(`  -> ${rel(spriteOut)} ${sprite.width}x${sprite.height}, palette ${sprite.palette.length}, scale ${sprite.validation.scale}, portrait #${idx} pick=${portrait.chosen}, hd 512 palette ${portrait.hdPalette.length}`);
  } catch (err) {
    entry.error = err.message;
    if (err.validation) entry.validation = err.validation;
    report.errors.push({ id: char.id, error: err.message });
    console.error(`[ERROR] ${char.id}: ${err.message}`);
    // 保留已有成品不动（不要用坏图覆盖好图）
  }
  report.characters[char.id] = entry;
}

writePng(OUT_PORTRAITS, 160, 160, portraitBaseData);
report.portraitsFile = rel(OUT_PORTRAITS);
report.portraitsHdDir = rel(OUT_PORTRAITS_HD);

// 主角全身立绘（2048 豆包原图 → 透明 PNG，高 1024，≤32 色）
{
  const extra = (config.extras ?? []).find((it) => it.id === 'hero-fullbody');
  const rawFile = path.resolve(ROOT, extra?.source ?? '.verify/ai-art/raw/hero-fullbody.png');
  if (fs.existsSync(rawFile)) {
    try {
      const raw = await readImageData(rawFile);
      const bg = config.backgrounds[extra?.bg ?? 'magenta'];
      const bgHue = estimateBgHue(raw.data, raw.width, raw.height, bg.mode, bg.hue);
      const fb = buildFullbody(raw, bg.mode, bgHue, FULLBODY_H);
      writePng(OUT_FULLBODY, fb.width, fb.height, fb.data);
      writePng(path.join(SHOTS, 'ai-art-hero-fullbody-hd.png'), fb.width, fb.height, fb.data);
      report.heroFullbody = {
        file: rel(OUT_FULLBODY),
        rawSource: rel(rawFile),
        rawSize: fb.rawSize,
        outSize: [fb.width, fb.height],
        sourceBbox: fb.sourceBbox,
        paletteSize: fb.palette.length,
        palette: fb.palette,
        opaquePixels: fb.opaque,
        residualKey: fb.residualKey,
        sha256: sha256File(OUT_FULLBODY),
      };
      console.log(`  -> ${rel(OUT_FULLBODY)} ${fb.width}x${fb.height}, palette ${fb.palette.length}`);
    } catch (err) {
      report.errors.push({ id: 'hero-fullbody', error: err.message });
      console.error(`[ERROR] hero-fullbody: ${err.message}`);
    }
  } else {
    report.errors.push({ id: 'hero-fullbody', error: `missing ${rel(rawFile)}` });
  }
}

// 联系表：读取磁盘上的最终成品，确保贴近实际游戏加载结果
const contactResults = {};
for (const char of config.characters) {
  const res = results[char.id];
  const spriteFile = path.join(OUT_SPRITES, `${char.sprite}.png`);
  if (res?.sprite && fs.existsSync(spriteFile)) {
    const data = await readImageData(spriteFile);
    contactResults[char.id] = { ...res, sheetData: data.data };
  } else if (res?.portrait) {
    contactResults[char.id] = res;
  } else if (!only) {
    contactResults[char.id] = {};
  }
}
await buildContactSheet(contactResults, portraitBaseData);

fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n');

// manifest：合并已存在的 manifest（支持 --only 局部重跑），写入完整角色清单
let prevManifest = { characters: {} };
try { prevManifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')); } catch { /* ignore */ }
let genLog = { runs: [] };
try { genLog = JSON.parse(fs.readFileSync(path.join(ROOT, '.verify/ai-art/generation-log.json'), 'utf8')); } catch { /* ignore */ }
let extraLog = { runs: [] };
try { extraLog = JSON.parse(fs.readFileSync(path.join(ROOT, '.verify/ai-art/extra-generation-log.json'), 'utf8')); } catch { /* ignore */ }
const folderLog = (extraLog.runs || []).find((r) => r.key === 'hero-fullbody');
const manifest = {
  schema: 'pixel-isekai.ai-art-manifest.v2-hd',
  title: '《像素尽头》角色美术 AI 生成清单（高清 3× + 512 头像 + 全身立绘）',
  model: config.model,
  fallbackModel: config.fallbackModel,
  generatedDate: config.generatedDate,
  tool: 'Doubao web UI via pnpm doubao:image (Seedream 5.0 Flash); fallback codebuddy:image only on refusal',
  scripts: {
    config: 'scripts/ai-art/characters.json',
    generate: 'scripts/ai-art/generate.mjs',
    generateExtra: 'scripts/ai-art/generate-extra.mjs',
    build: 'scripts/ai-art/build.mjs',
    contactSheet: config.contactSheet,
  },
  hd: {
    scale: HD,
    sampling: 'raw 2048px → area-average (Lanczos-class box) → binary alpha threshold → per-role ≤32 color median-cut + Lloyd k-means quantization; runtime draws at 1:1 at 3× backing or integer nearest upscale, imageSmoothingEnabled=false',
  },
  assetRules: {
    spriteSheet: `${FRAME_W * COLS}x${FRAME_H * ROWS} RGBA, 16 cols x 4 rows, ${FRAME_W}x${FRAME_H} per frame (logical 24x32 × ${HD})`,
    rowOrder: ['down', 'up', 'left', 'right'],
    columnLayout: { walk: '0-3', idle: '4-5', attack: '6-9', cast: '10-13', hurt: '14-15' },
    feetBaselineY: FEET_Y,
    logicalFeetBaselineY: 28,
    centerX: FRAME_W / 2,
    logicalFrame: '24x32',
    leftRight: 'left is generated by mirroring right for pixel-perfect symmetry',
    backgroundKey: 'HSV hue + luma chroma key (magenta #FF00FF or green #00FF00) with dark-shadow catch, edge despill, connected-component denoise',
    paletteMaxPerCharacter: 32,
    portraitsHd: `${HD_PORTRAIT}x${HD_PORTRAIT} RGBA transparent PNG per character (public/assets/ai/portraits-hd/<id>.png); full head-and-shoulders re-canvas without cropping face; chosen expression cell = smile (1)`,
    portraitsLegacy: '160x160, 40x40 per cell (public/assets/ai/portraits.png); kept only for small icons / special non-character fallbacks',
    fullbody: `public/assets/ai/hero-fullbody.png, transparent PNG height ${FULLBODY_H}, ≤32 colors`,
  },
  disclosure: 'AI-generated imagery (Doubao / Seedream 5.0 Flash) processed by scripts/ai-art/build.mjs. Source generation date 2026-12-21. Raw 2048px generations stay in .verify/ai-art/raw/ (not committed).',
  rawDir: config.rawDir,
  finalAssets: {
    spritesDir: config.outSpriteDir,
    portraitsHdDir: config.outPortraitHdDir,
    portraits: config.outPortraitFile,
    heroFullbody: config.outFullbodyFile,
  },
  heroFullbody: report.heroFullbody ? {
    ...report.heroFullbody,
    prompt: folderLog?.prompt ?? null,
    provider: folderLog?.provider ?? 'doubao',
    rawSource: folderLog?.source ?? report.heroFullbody.rawSource,
  } : null,
  scenePortraits: {
    script: 'scripts/ai-art/build-scene-portraits.mjs',
    size: [HD_PORTRAIT, HD_PORTRAIT],
    files: {
      '12': 'public/assets/ai/portraits-hd/scene-12.png',
      '13': 'public/assets/ai/portraits-hd/scene-13.png',
    },
    note: '程序化高清像素徽记（旧卷轴 / 世界边缘），非 AI 生图；确保对话不回退 40×40 小表。',
  },
  characters: { ...(prevManifest.characters || {}) },
};
for (const char of config.characters) {
  if (!report.characters[char.id]) continue;
  const entry = report.characters[char.id];
  const log = (genLog.runs || []).find((r) => r.character === char.id && r.asset === 'walk');
  const logFaces = (genLog.runs || []).find((r) => r.character === char.id && r.asset === 'faces');
  const logActions = (genLog.runs || []).find((r) => r.character === char.id && r.asset === 'actions');
  if (!entry.sprite && !entry.portrait) {
    // 本次失败：保留旧 manifest 条目（若存在）
    continue;
  }
  manifest.characters[char.id] = {
    name: char.name,
    nameEn: char.nameEn,
    description: char.description,
    sprite: char.sprite,
    portraitIndex: char.portraitIndex,
    background: { key: char.bg, hex: config.backgrounds[char.bg].hex },
    mirrorLeftFromRight: char.mirror !== false,
    generatedDate: config.generatedDate,
    model: config.model,
    provider: log?.provider === 'codebuddy' || logFaces?.provider === 'codebuddy' ? 'doubao + codebuddy fallback' : 'doubao',
    rawSources: entry.rawSources,
    finalFiles: {
      sprite: entry.sprite?.file ?? null,
      portraitHd: entry.hdPortrait?.file ?? null,
      portraitLegacy: `public/assets/ai/portraits.png#${char.portraitIndex}`,
      sheetSize: entry.sprite ? `${entry.sprite.width}x${entry.sprite.height}` : null,
      frameSize: `${FRAME_W}x${FRAME_H}`,
      frameCount: entry.sprite ? 64 : 0,
      paletteSize: entry.sprite?.paletteSize ?? 0,
      portraitHdSize: entry.hdPortrait ? `${entry.hdPortrait.size[0]}x${entry.hdPortrait.size[1]}` : null,
      portraitHdPaletteSize: entry.hdPortrait?.paletteSize ?? 0,
      actions: entry.actions?.file ?? null,
      actionsSize: entry.actions ? `${entry.actions.width}x${entry.actions.height}` : null,
    },
    prompts: {
      walk: log?.prompt ?? char.walk?.promptRecorded ?? null,
      faces: logFaces?.prompt ?? char.faces?.promptRecorded ?? null,
      actions: logActions?.prompt ?? null,
    },
    notes: char.walk?.regeneratedReason ?? char.walk?.status ?? null,
    qa: {
      walkCellsValid: entry.sprite?.validation?.cells?.every((c) => c.ok) ?? false,
      facesChosenCell: entry.portrait?.chosenCell ?? null,
      paletteSize: entry.sprite?.paletteSize ?? 0,
      residualKeyPixels: (entry.sprite?.residualKey ?? 0) + (entry.portrait?.residualKey ?? 0) + (entry.hdPortrait?.residualKey ?? 0),
    },
  };
}
fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');

console.log(`report: ${rel(REPORT_PATH)}`);
console.log(`manifest: ${rel(MANIFEST_PATH)}`);
console.log(`contact: ${rel(CONTACT_SHEET)}`);
console.log(`portraits: ${rel(OUT_PORTRAITS)}`);
console.log(`portraits-hd: ${rel(OUT_PORTRAITS_HD)}`);
if (report.heroFullbody) console.log(`hero fullbody: ${rel(OUT_FULLBODY)} ${report.heroFullbody.outSize.join('x')}`);
if (report.errors.length) {
  console.error(`errors: ${report.errors.length}`);
  if (strict) process.exitCode = 1;
}
