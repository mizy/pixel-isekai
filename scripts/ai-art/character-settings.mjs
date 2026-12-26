import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';



const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CAH_ROOT = process.env.CAH_REPO_ROOT || path.resolve(ROOT, '..', 'claude-agent-hub');
const require = createRequire(path.join(CAH_ROOT, 'package.json'));
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/ai-art/characters.json'), 'utf8'));
const RAW_DIR = path.resolve(ROOT, config.rawDir);
const OUT_SPRITES = path.resolve(ROOT, config.outSpriteDir);
const OUT_PORTRAITS = path.resolve(ROOT, config.outPortraitFile);
const OUT_PORTRAITS_HD = path.resolve(ROOT, config.outPortraitHdDir);
const OUT_FULLBODY = path.resolve(ROOT, config.outFullbodyFile);
const PORTRAIT_BASE = path.resolve(ROOT, config.outPortraitBase);
const CONTACT_SHEET = path.resolve(ROOT, config.contactSheet);
const REPORT_PATH = path.resolve(ROOT, '.verify/ai-art/build-report.json');
const MANIFEST_PATH = path.resolve(ROOT, 'scripts/ai-art/manifest.json');
const SHOTS = path.dirname(CONTACT_SHEET);

/** 高清资产倍率：1 逻辑像素 = HD 个资产像素（3× = 1440×810 下 1:1 硬像素） */
const HD = config.hd?.scale ?? 3;
const FRAME_W = 24 * HD, FRAME_H = 32 * HD, COLS = 16, ROWS = 4, FEET_Y = 28 * HD;
const PORTRAIT = 40; // 旧版小头像表（40×40 格），只作小图标/特殊剧情头像回退
const HD_PORTRAIT = config.hd?.portraitSize ?? 512;
const FULLBODY_H = config.hd?.fullbodyHeight ?? 1024;
const DIRS = ['down', 'up', 'left', 'right'];
const DIR_VEC = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };

const args = process.argv.slice(2);
const onlyIdx = args.indexOf('--only');
const only = onlyIdx >= 0 ? new Set(args[onlyIdx + 1].split(',').map((s) => s.trim()).filter(Boolean)) : null;
const strict = args.includes('--strict');

fs.mkdirSync(OUT_SPRITES, { recursive: true });
fs.mkdirSync(path.dirname(OUT_PORTRAITS), { recursive: true });
fs.mkdirSync(OUT_PORTRAITS_HD, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
export { ROOT, createCanvas, loadImage, config, OUT_SPRITES, OUT_PORTRAITS, OUT_PORTRAITS_HD, OUT_FULLBODY, PORTRAIT_BASE, CONTACT_SHEET, REPORT_PATH, MANIFEST_PATH, SHOTS, HD, FRAME_W, FRAME_H, COLS, ROWS, FEET_Y, PORTRAIT, HD_PORTRAIT, FULLBODY_H, DIRS, DIR_VEC, only, strict };
