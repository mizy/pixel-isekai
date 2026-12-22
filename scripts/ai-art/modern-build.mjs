#!/usr/bin/env node
// 第一幕 · 现代幕美术后处理（确定性、可重复跑；macOS 使用系统 sips，Linux 可装 imagemagick 后替换命令）。
// 输入：.verify/ai-modern/raw-keyart.png（豆包 2848×1600 原始大图，不入库）
// 输出：public/assets/ai/modern/{keyart,phone,canvas,window}.png + scripts/ai-art/modern-manifest.json
// 主角现代装 hero-civil：由 scripts/ai-art/build.mjs --only hero-civil 输出（本脚本只校验）。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/ai-art/modern.json'), 'utf8'));
const RAW_DIR = path.resolve(ROOT, config.rawDir);
const OUT_DIR = path.resolve(ROOT, config.outDir);
const MANIFEST = path.join(ROOT, 'scripts/ai-art/modern-manifest.json');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(path.join(RAW_DIR, 'crops'), { recursive: true });

const sips = (args) => execFileSync('sips', args, { stdio: 'pipe' });
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const dims = (file) => {
  const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], { encoding: 'utf8' });
  const w = Number(/pixelWidth:\s*(\d+)/.exec(out)?.[1] ?? 0);
  const h = Number(/pixelHeight:\s*(\d+)/.exec(out)?.[1] ?? 0);
  return [w, h];
};
const rawKeyart = path.resolve(ROOT, config.items.keyart.source);
const keyartOut = path.join(OUT_DIR, config.items.keyart.output);
if (fs.existsSync(rawKeyart)) {
  const [w, h] = config.items.keyart.size;
  sips(['-z', String(h), String(w), rawKeyart, '--out', keyartOut]);
  console.log(`[keyart] ${w}x${h} <- ${path.relative(ROOT, rawKeyart)}`);
} else if (fs.existsSync(keyartOut)) {
  console.log('[keyart] raw missing; keeping existing output');
} else {
  console.error('[keyart] missing raw .verify/ai-modern/raw-keyart.png and no existing output');
  process.exit(1);
}

const manifest = {
  version: config.version,
  generatedDate: config.generatedDate,
  model: config.model,
  note: 'AI disclosure：现代幕 key art 由豆包 Seedream 5.0 Flash 生成；特写由 keyart 裁切；hero-civil 由豆包 4×4 行走表/4×2 表情表经 build.mjs 处理。原始大图不入库（.verify/ai-modern/、.verify/ai-art/raw/）。pnpm assets 不触碰 public/assets/ai/。',
  keyart: {
    source: path.relative(ROOT, rawKeyart),
    output: path.relative(ROOT, keyartOut),
    size: config.items.keyart.size,
    rawSize: fs.existsSync(rawKeyart) ? dims(rawKeyart) : null,
    sha256: sha256(keyartOut),
    prompt: config.items.keyart.prompt,
  },
  crops: {},
  heroCivil: {},
};

for (const key of ['phone', 'canvas', 'window']) {
  const item = config.items[key];
  const src = rawKeyart;
  const out = path.join(OUT_DIR, item.output);
  if (!fs.existsSync(src)) continue;
  const tmp = path.join(RAW_DIR, 'crops', `${key}-crop.png`);
  const { x, y, w, h } = item.crop;
  sips(['--cropOffset', String(y), String(x), '-c', String(h), String(w), src, '--out', tmp]);
  const [ow, oh] = item.size;
  sips(['-z', String(oh), String(ow), tmp, '--out', out]);
  manifest.crops[key] = {
    from: 'keyart',
    crop: item.crop,
    output: path.relative(ROOT, out),
    size: item.size,
    sha256: sha256(out),
    note: item.note,
  };
  console.log(`[crop] ${key} ${item.crop.w}x${item.crop.h}@${item.crop.x},${item.crop.y} -> ${item.size.join('x')}`);
}

const civil = config.items['hero-civil'];
manifest.heroCivil = {
  outputs: civil.output.map((p) => ({ file: p, exists: fs.existsSync(path.resolve(ROOT, p)), sha256: fs.existsSync(path.resolve(ROOT, p)) ? sha256(path.resolve(ROOT, p)) : null })),
  raw: civil.raw,
  prompt: civil.prompt,
  note: civil.note,
};
fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
console.log(`manifest: ${path.relative(ROOT, MANIFEST)}`);
