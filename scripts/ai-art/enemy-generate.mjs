#!/usr/bin/env node
// 敌人高清美术第一批原始图生成（豆包 Seedream 5.0 Flash，串行、一次一个请求）。
// 用法：node scripts/ai-art/enemy-generate.mjs [--only slime,goblin] [--force] [--deadline 2026-12-22T13:55:00+08:00]
// 约定（与 modern-generate.mjs 一致）：
// - 只调用 CAH 仓库的 `pnpm doubao:image --prompt ... --out-dir ... --new-chat`（execFile 参数数组，不做 shell 拼接）；
// - 今日免费额度耗尽时立即停止并如实报错，绝不自动改走付费 CodeBuddy（5.71 credits/张）；
// - 有 --deadline（ISO 时间）时，超过截止时间即停（做不完也不越过，也不开始一个跑不完的请求）；
// - 原始大图只放 .verify/ai-enemy/raw/，不入库。后处理见 enemy-build.mjs（下一轮切片）。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CAH_ROOT = process.env.CAH_REPO_ROOT || '/Users/mizy/projects/claude-agent-hub';
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/ai-art/enemies.json'), 'utf8'));
const RAW_DIR = path.resolve(ROOT, config.rawDir);
const RUNS_DIR = path.resolve(ROOT, config.runsDir);
const LOG_PATH = path.join(RAW_DIR, 'generation-log.json');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(RUNS_DIR, { recursive: true });

const args = process.argv.slice(2);
const force = args.includes('--force');
const onlyIdx = args.indexOf('--only');
const only = onlyIdx >= 0 ? args[onlyIdx + 1].split(',').map((s) => s.trim()).filter(Boolean) : Object.keys(config.items);
const deadlineIdx = args.indexOf('--deadline');
const deadlineMs = deadlineIdx >= 0 ? Date.parse(args[deadlineIdx + 1]) : null;
if (deadlineIdx >= 0 && !Number.isFinite(deadlineMs)) {
  console.error('[fail] invalid --deadline (use ISO datetime with timezone)');
  process.exit(1);
}

function quotaExhausted(err) {
  const s = `${err?.message ?? ''}\n${err?.stdout ?? ''}\n${err?.stderr ?? ''}`;
  return /今日.{0,12}(额度|次数).{0,4}用完|免费额度.{0,4}用完|额度已用完|次数已用完|开通.{0,4}订阅|quota.{0,20}exhausted|daily.{0,12}limit/i.test(s);
}
function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
function extractJson(text) {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    /* fallthrough */
  }
  const a = trimmed.indexOf('{');
  const b = trimmed.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(trimmed.slice(a, b + 1));
  throw new Error('no JSON in CLI stdout');
}
function loadLog() {
  try {
    return JSON.parse(fs.readFileSync(LOG_PATH, 'utf8'));
  } catch {
    return { runs: [] };
  }
}
function remainingMs() {
  return deadlineMs == null ? Infinity : deadlineMs - Date.now();
}
function buildPrompt(item) {
  const bg = config.backgrounds[item.bg];
  return config.promptTemplate
    .replaceAll('{desc}', item.desc)
    .replaceAll('{proportion}', item.proportion)
    .replaceAll('{bgLabel}', bg.label)
    .replaceAll('{bgHex}', bg.hex);
}

for (const key of only) {
  const item = config.items[key];
  if (!item) {
    console.error(`[skip] ${key}: not found in enemies.json`);
    continue;
  }
  const outFile = path.resolve(ROOT, item.output);
  if (fs.existsSync(outFile) && !force) {
    console.log(`[skip] ${key} raw exists: ${path.relative(ROOT, outFile)}`);
    continue;
  }
  const outDir = path.join(RUNS_DIR, key);
  fs.mkdirSync(outDir, { recursive: true });
  const prompt = buildPrompt(item);
  const started = Date.now();

  let result = null;
  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const left = remainingMs();
    if (left < 45_000) {
      console.error(`[deadline] stop before ${key} (remaining ${Math.max(0, Math.round(left / 1000))}s)`);
      process.exitCode = 3;
      break;
    }
    const timeout = Math.min(240_000, Math.max(45_000, left - 10_000));
    try {
      const stdout = execFileSync('pnpm', ['doubao:image', '--prompt', prompt, '--out-dir', outDir, '--new-chat'], {
        cwd: CAH_ROOT,
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
        timeout,
        env: { ...process.env, CAH_REPO_ROOT: CAH_ROOT },
      });
      result = extractJson(stdout);
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      if (quotaExhausted(err)) {
        console.error(`[quota] ${key}: 今日图片生成免费额度已用完（未调用付费 CodeBuddy）。`);
        process.exitCode = 2;
        break;
      }
      console.error(`[warn] ${key} attempt ${attempt} failed (${Date.now() - started}ms): ${err?.message ?? err}`);
    }
  }
  if (process.exitCode === 2 || process.exitCode === 3) break;
  if (!result) {
    console.error(`[fail] ${key}: ${lastErr?.message ?? 'no result'}`);
    process.exitCode = 1;
    break;
  }
  const img = (result?.images ?? [])[0];
  if (!img) {
    console.error(`[fail] ${key}: provider returned no images`);
    process.exitCode = 1;
    break;
  }
  fs.copyFileSync(img, outFile);
  const log = loadLog();
  log.runs = log.runs.filter((r) => r.key !== key);
  log.runs.push({
    key,
    provider: 'doubao',
    model: config.model,
    prompt,
    source: path.relative(ROOT, outFile),
    bytes: fs.statSync(outFile).size,
    sha256: sha256File(outFile),
    durationMs: Date.now() - started,
    generatedAt: new Date().toISOString(),
    url: result.url ?? null,
  });
  fs.writeFileSync(LOG_PATH, JSON.stringify(log, null, 2) + '\n');
  console.log(`[ok] ${key} via doubao (${Date.now() - started}ms, ${(fs.statSync(outFile).size / 1024 / 1024).toFixed(2)}MB) -> ${path.relative(ROOT, outFile)}`);
}
