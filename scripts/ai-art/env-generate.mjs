#!/usr/bin/env node
// 串行调用豆包（Seedream 5.0 Flash）生成《像素尽头》环境美术源图：
//   宏观世界全图概念稿、标题全景、4 张地形图块表、1 张建筑材质纹理表、4 张部件表。
// 用法：node scripts/ai-art/env-generate.mjs [--only id1,id2] [--force]
// 与 scripts/ai-art/generate.mjs 同一约定：execFile 参数数组、串行、同一 prompt 的
// Doubao 拒图时立刻用 codebuddy:image 兜底；原始大图只留在 .verify/ai-env/raw/（不入库）。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CAH_ROOT = process.env.CAH_REPO_ROOT || '/Users/mizy/projects/claude-agent-hub';
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/ai-art/env.json'), 'utf8'));
const RAW_DIR = path.resolve(ROOT, config.rawDir);
const RUNS_DIR = path.resolve(ROOT, '.verify/ai-env/runs');
const LOG_PATH = path.resolve(ROOT, '.verify/ai-env/generation-log.json');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(RUNS_DIR, { recursive: true });

const args = process.argv.slice(2);
const onlyIdx = args.indexOf('--only');
const only = onlyIdx >= 0 ? args[onlyIdx + 1].split(',').map((s) => s.trim()).filter(Boolean) : null;
const force = args.includes('--force');

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function runCli(script, prompt, outDir) {
  const cliArgs = [script, '--prompt', prompt, '--out-dir', outDir];
  if (script === 'doubao:image') cliArgs.push('--new-chat');
  return execFileSync('pnpm', cliArgs, {
    cwd: CAH_ROOT,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    timeout: 300000,
    env: { ...process.env, CAH_REPO_ROOT: CAH_ROOT },
  });
}

function extractJson(text) {
  const trimmed = text.trim();
  try { return JSON.parse(trimmed); } catch { /* fallthrough */ }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
  throw new Error('no JSON in CLI stdout');
}

function loadLog() {
  try { return JSON.parse(fs.readFileSync(LOG_PATH, 'utf8')); } catch { return { runs: [] }; }
}
function saveLog(log) {
  fs.writeFileSync(LOG_PATH, JSON.stringify(log, null, 2) + '\n');
}

function looksRefused(err) {
  const s = `${err?.message ?? ''}\n${err?.stdout ?? ''}\n${err?.stderr ?? ''}`;
  return /refus|拒绝|无法生成|暂时无法|不能生成|content|违规|审核/i.test(s);
}

function generateOne(item) {
  const srcPath = path.resolve(ROOT, item.source);
  if (fs.existsSync(srcPath) && !force) {
    console.log(`[skip] ${item.id} exists: ${item.source}`);
    return;
  }
  const outDir = path.join(RUNS_DIR, item.id);
  fs.mkdirSync(outDir, { recursive: true });
  for (const f of ['doubao-result.json', 'codebuddy-result.json']) {
    try { fs.rmSync(path.join(outDir, f)); } catch { /* ignore */ }
  }
  const started = Date.now();
  let provider = 'doubao';
  let result = null;
  let fallback = false;
  try {
    const stdout = runCli('doubao:image', item.prompt, outDir);
    result = extractJson(stdout);
  } catch (err) {
    if (!looksRefused(err)) {
      console.error(`[fail] doubao ${item.id}: ${err?.message ?? err}`);
      fs.writeFileSync(path.join(outDir, 'error.txt'), `${err?.stdout ?? ''}\n${err?.stderr ?? ''}\n${err?.message ?? ''}`);
      throw err;
    }
    console.warn(`[refused] doubao ${item.id} -> codebuddy fallback (same prompt)`);
    fallback = true;
    provider = 'codebuddy';
    const stdout = runCli('codebuddy:image', item.prompt, outDir);
    result = extractJson(stdout);
  }
  const images = result?.images ?? [];
  if (!images.length) {
    throw new Error(`${provider} returned no images for ${item.id}; result=${JSON.stringify(result).slice(0, 400)}`);
  }
  const srcImg = images[0];
  fs.mkdirSync(path.dirname(srcPath), { recursive: true });
  fs.copyFileSync(srcImg, srcPath);
  const entry = {
    key: item.id,
    kind: item.kind,
    provider,
    fallbackFromDoubao: fallback,
    prompt: item.prompt,
    outDir: path.relative(ROOT, outDir),
    rawImage: srcImg,
    source: path.relative(ROOT, srcPath).split(path.sep).join('/'),
    bytes: fs.statSync(srcPath).size,
    sha256: sha256File(srcPath),
    durationMs: Date.now() - started,
    generatedAt: new Date().toISOString(),
    logPath: result?.logPath ?? null,
    url: result?.url ?? null,
  };
  const log = loadLog();
  log.runs = log.runs.filter((r) => r.key !== item.id);
  log.runs.push(entry);
  saveLog(log);
  console.log(`[ok] ${item.id} via ${provider} (${entry.durationMs}ms, ${(entry.bytes / 1024 / 1024).toFixed(2)}MB) -> ${entry.source}`);
}

const items = config.items.filter((it) => !only || only.includes(it.id));
console.log(`generating serially: ${items.map((i) => i.id).join(', ')}`);
for (const item of items) generateOne(item);
console.log('done.');
