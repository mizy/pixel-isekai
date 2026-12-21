#!/usr/bin/env node
// 串行调用豆包（Seedream 5.0 Flash）生成角色全身立绘等 extras 源图。
// 与 generate.mjs 相同约定：execFile 参数数组、一次只跑一个请求，豆包拒图时用同一 prompt
// 立刻调用 codebuddy:image 兜底；原始大图只留在 .verify/ai-art/raw/（不入库）。
// 用法：node scripts/ai-art/generate-extra.mjs [--only hero-fullbody] [--force]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CAH_ROOT = process.env.CAH_REPO_ROOT || '/Users/mizy/projects/claude-agent-hub';
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/ai-art/characters.json'), 'utf8'));
const RAW_DIR = path.resolve(ROOT, config.rawDir);
const RUNS_DIR = path.resolve(ROOT, '.verify/ai-art/runs');
const LOG_PATH = path.resolve(ROOT, '.verify/ai-art/extra-generation-log.json');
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
/** 今日免费额度耗尽不是内容拒图；不自动改走付费 CodeBuddy（5.71 credits/张） */
function detectQuotaExhausted(err) {
  const s = `${err?.message ?? ''}\n${err?.stdout ?? ''}\n${err?.stderr ?? ''}`;
  return /今日.{0,12}(额度|次数).{0,4}用完|免费额度.{0,4}用完|额度已用完|次数已用完|开通.{0,4}订阅|quota.{0,20}exhausted|daily.{0,12}limit/i.test(s);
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
    result = extractJson(runCli('doubao:image', item.prompt, outDir));
  } catch (err) {
    if (detectQuotaExhausted(err)) {
      console.error(`[quota] doubao ${item.id}: 今日图片生成免费额度已用完（未调用付费 CodeBuddy）`);
      throw err;
    }
    if (!looksRefused(err)) {
      console.error(`[fail] doubao ${item.id}: ${err?.message ?? err}`);
      fs.writeFileSync(path.join(outDir, 'error.txt'), `${err?.stdout ?? ''}\n${err?.stderr ?? ''}\n${err?.message ?? ''}`);
      throw err;
    }
    console.warn(`[refused] doubao ${item.id} -> codebuddy fallback (same prompt)`);
    fallback = true;
    provider = 'codebuddy';
    result = extractJson(runCli('codebuddy:image', item.prompt, outDir));
  }
  const images = result?.images ?? [];
  if (!images.length) throw new Error(`${provider} returned no images for ${item.id}`);
  const srcImg = images[0];
  fs.mkdirSync(path.dirname(srcPath), { recursive: true });
  fs.copyFileSync(srcImg, srcPath);
  const bg = config.backgrounds[item.bg] ?? config.backgrounds.magenta;
  const entry = {
    key: item.id,
    character: item.character,
    kind: item.kind,
    provider,
    fallbackFromDoubao: fallback,
    prompt: item.prompt,
    bg,
    outDir: path.relative(ROOT, outDir),
    rawImage: srcImg,
    source: path.relative(ROOT, srcPath),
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

const items = (config.extras ?? []).filter((it) => !only || only.includes(it.id));
console.log(`generating extras serially: ${items.map((it) => it.id).join(', ') || '(none)'}`);
for (const item of items) generateOne(item);
console.log('done.');
