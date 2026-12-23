#!/usr/bin/env node
// 串行调用豆包（Seedream 5.0 Flash）生成《像素尽头》角色的行走 sheet 与表情 sheet。
// 用法：node scripts/ai-art/generate.mjs [--only id1,id2] [--asset walk|faces] [--force]
//       node scripts/ai-art/generate.mjs --style anime [--only id1,id2] [--asset portrait|sprite|fullbody] [--dry-run] [--force] [--paid-fallback]
// 本脚本只通过 execFile 参数数组传 prompt（不做 shell 字符串拼接）；同一时刻只跑一个生成进程。
// 豆包拒图时，用同一 prompt 立刻调用 codebuddy:image 兜底（同一 --out-dir）。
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
const LOG_PATH = path.resolve(ROOT, '.verify/ai-art/generation-log.json');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(RUNS_DIR, { recursive: true });

const args = process.argv.slice(2);
const onlyIdx = args.indexOf('--only');
const only = onlyIdx >= 0 ? args[onlyIdx + 1].split(',').map((s) => s.trim()).filter(Boolean) : null;
const assetIdx = args.indexOf('--asset');
const assetOnly = assetIdx >= 0 ? args[assetIdx + 1] : null;
const force = args.includes('--force');
const styleIdx = args.indexOf('--style');
const style = styleIdx >= 0 ? args[styleIdx + 1] : 'pixel';
const dryRun = args.includes('--dry-run');
const paidFallback = args.includes('--paid-fallback');
if (!['pixel', 'anime'].includes(style)) throw new Error(`unknown --style ${style}`);
/** 今日免费额度耗尽：不是内容拒图；绝不可据此自动改走付费 CodeBuddy（5.71 credits/张） */
function detectQuotaExhausted(err) {
  const s = `${err?.message ?? ''}\n${err?.stdout ?? ''}\n${err?.stderr ?? ''}`;
  return /今日.{0,12}(额度|次数).{0,4}用完|免费额度.{0,4}用完|额度已用完|次数已用完|开通.{0,4}订阅|quota.{0,20}exhausted|daily.{0,12}limit/i.test(s);
}
function quotaText(err) {
  const s = `${err?.message ?? ''}\n${err?.stderr ?? ''}`;
  const m = s.match(/今日[^\n。]*。(?:[^\n。]*。)?/);
  return (m?.[0] ?? s.split('\n').find((l) => /额度|次数|用完/.test(l)) ?? '').trim().slice(0, 200);
}

function fillPrompt(tpl, desc, bg) {
  return tpl
    .replaceAll('{desc}', desc)
    .replaceAll('{bgLabel}', bg.label)
    .replaceAll('{bgHex}', bg.hex);
}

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
  // CLI 成功时 stdout 为 JSON；容错：取最后一个完整 JSON 对象。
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

function generateOne(char, asset) {
  const assetCfg = char[asset];
  if (!assetCfg) return;
  const srcPath = path.resolve(ROOT, assetCfg.source);
  if (fs.existsSync(srcPath) && !force) {
    console.log(`[skip] ${char.id}-${asset} exists: ${path.relative(ROOT, srcPath)}`);
    return;
  }
  const bg = config.backgrounds[char.bg];
  const template =
    asset === 'walk' ? config.walkPromptTemplate : asset === 'actions' ? config.actionPromptTemplate : config.facePromptTemplate;
  if (!template) throw new Error(`missing prompt template for asset ${asset}`);
  const prompt =
    fillPrompt(template, assetCfg.description ?? char.description, bg) + (assetCfg.promptExtra ? ` ${assetCfg.promptExtra}` : '');
  const key = `${char.id}-${asset}`;
  const outDir = path.join(RUNS_DIR, key);
  fs.mkdirSync(outDir, { recursive: true });
  // 清掉本目录上一次的 result 避免误读（保留日志）
  for (const f of ['doubao-result.json', 'codebuddy-result.json']) {
    try { fs.rmSync(path.join(outDir, f)); } catch { /* ignore */ }
  }
  const started = Date.now();
  let provider = 'doubao';
  let result = null;
  let fallback = false;
  try {
    const stdout = runCli('doubao:image', prompt, outDir);
    result = extractJson(stdout);
  } catch (err) {
    if (detectQuotaExhausted(err)) {
      // 免费额度耗尽：按约定不自动改走付费 CodeBuddy（每张 5.71 credits）
      console.error(`[quota] doubao ${key}: ${quotaText(err)}（未调用 CodeBuddy）`);
      throw err;
    }
    if (!looksRefused(err)) {
      console.error(`[fail] doubao ${key}: ${err?.message ?? err}`);
      fs.writeFileSync(path.join(outDir, 'error.txt'), `${err?.stdout ?? ''}\n${err?.stderr ?? ''}\n${err?.message ?? ''}`);
      throw err;
    }
    console.warn(`[refused] doubao ${key} -> codebuddy fallback (same prompt)`);
    fallback = true;
    provider = 'codebuddy';
    const stdout = runCli('codebuddy:image', prompt, outDir);
    result = extractJson(stdout);
  }
  const images = result?.images ?? [];
  if (!images.length) {
    throw new Error(`${provider} returned no images for ${key}; result=${JSON.stringify(result).slice(0, 400)}`);
  }
  const srcImg = images[0];
  fs.mkdirSync(path.dirname(srcPath), { recursive: true });
  fs.copyFileSync(srcImg, srcPath);
  const entry = {
    key,
    character: char.id,
    asset,
    provider,
    fallbackFromDoubao: fallback,
    prompt,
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
  log.runs = log.runs.filter((r) => r.key !== key);
  log.runs.push(entry);
  saveLog(log);
  console.log(`[ok] ${key} via ${provider} (${entry.durationMs}ms, ${(entry.bytes / 1024 / 1024).toFixed(2)}MB) -> ${entry.source}`);
}

// ---------------- 二次元写实 key visual 重绘（--style anime，2026-12-21） ----------------
// 输出：portraits-hd2/<id>.png（单张 2048 胸像色键源）、sprites-anime/<sprite>.png（4×4 行走表源）、
//       hero-fullbody-anime.png（主角全身立绘源）；原始大图只留 .verify/ai-art/anime-raw/。
async function runAnime() {
  const anime = config.anime;
  if (!anime) throw new Error('config.anime missing in characters.json');
  const rawDir = path.resolve(ROOT, anime.rawDir);
  const logPath = path.resolve(ROOT, anime.logPath);
  const pendingFile = path.resolve(ROOT, anime.pendingFile);
  const chars = config.characters.filter((c) => !only || only.includes(c.id));
  const wanted = assetOnly ? [assetOnly] : ['portrait', 'sprite'];
  if (assetOnly && !['portrait', 'sprite', 'fullbody'].includes(assetOnly)) throw new Error(`unknown anime --asset ${assetOnly}`);
  const priority = anime.costEstimate?.priorityIfPartial ?? [];
  const credit = anime.costEstimate?.codebuddyCreditPerImage ?? 5.71;

  const items = [];
  const addItem = (char, asset) => {
    const bgKey = char.anime?.bg ?? char.bg;
    const bg = config.backgrounds[bgKey];
    const negative = char.anime?.negative ? ` Extra constraint: ${char.anime.negative}` : '';
    let tpl, source, output, extra = '';
    if (asset === 'portrait') {
      tpl = anime.portraitPromptTemplate;
      source = `${anime.rawDir}/${char.id}-portrait.png`;
      output = `${anime.outPortraitDir}/${char.id}.png`;
    } else if (asset === 'sprite') {
      tpl = anime.spritePromptTemplate;
      source = `${anime.rawDir}/${char.id}-sprite.png`;
      output = `${anime.outSpriteDir}/${char.sprite}.png`;
      extra = char.anime?.spriteExtra ? ` ${char.anime.spriteExtra}` : '';
    } else {
      tpl = anime.fullbodyPromptTemplate;
      source = `${anime.rawDir}/${char.id}-fullbody.png`;
      output = anime.outFullbodyFile;
    }
    const prompt = fillPrompt(tpl, char.anime.desc, bg) + negative + extra;
    const key = `${char.id}-${asset}`;
    items.push({
      key, priority: priority.indexOf(key), character: char.id, name: char.name, asset, sprite: char.sprite,
      rawPath: source, outPath: output,
      rawExists: fs.existsSync(path.resolve(ROOT, source)),
      outputExists: fs.existsSync(path.resolve(ROOT, output)),
      bg: { key: bgKey, hex: bg.hex, mode: bg.mode, hue: bg.hue },
      creditIfCodeBuddy: credit,
      prompt,
    });
  };
  for (const char of chars) {
    for (const asset of wanted) addItem(char, asset);
    if (char.id === 'hero' && (!assetOnly || assetOnly === 'fullbody')) addItem(char, 'fullbody');
  }
  items.sort((a, b) => (a.priority < 0 ? 999 : a.priority) - (b.priority < 0 ? 999 : b.priority));
  const relOf = (abs) => path.relative(ROOT, abs).split(path.sep).join('/');

  let prevLog = { runs: [] };
  try { prevLog = JSON.parse(fs.readFileSync(logPath, 'utf8')); } catch { /* ignore */ }
  const writeAnimeLog = (log) => {
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    fs.writeFileSync(logPath, JSON.stringify(log, null, 2) + '\n');
  };

  if (dryRun) {
    const lastQuota = [...(prevLog.runs ?? [])].reverse().find((r) => r.status === 'quota_exhausted') ?? null;
    const pending = {
      schema: 'pixel-isekai.ai-art.anime-pending.v1',
      generatedAt: new Date().toISOString(),
      model: anime.model,
      status: 'awaiting-doubao-quota',
      lastQuotaProbe: lastQuota ? { at: lastQuota.generatedAt, reason: lastQuota.refusalText, provider: 'doubao', paidFallbackUsed: false } : null,
      summary: {
        total: items.length,
        portraits: items.filter((i) => i.asset === 'portrait').length,
        sprites: items.filter((i) => i.asset === 'sprite').length,
        fullbody: items.filter((i) => i.asset === 'fullbody').length,
        rawPresent: items.filter((i) => i.rawExists).length,
        codebuddyCreditPerImage: credit,
        codebuddyTotalIfAllPaid: +(items.length * credit).toFixed(2),
      },
      policy: anime.costEstimate.policy,
      heroNoHeadband: {
        rule: '男主绝对不要发带/头带/头巾/额带/任何额头绑带，只保留自然深蓝黑短发',
        negative: config.characters.find((c) => c.id === 'hero')?.anime?.negative ?? null,
        allPromptsIncludeConstraint: items.filter((i) => i.character === 'hero').every((i) => /no headband/i.test(i.prompt)),
      },
      commands: {
        plan: 'node scripts/ai-art/generate.mjs --style anime --dry-run',
        quotaProbe: 'node scripts/ai-art/generate.mjs --style anime --only hero --asset portrait',
        generateAll: 'node scripts/ai-art/generate.mjs --style anime',
        build: 'node scripts/ai-art/build.mjs --anime',
      },
      items: items.map(({ rawPath, outPath, ...rest }) => ({ ...rest, rawSource: rawPath, finalFile: outPath })),
    };
    fs.writeFileSync(pendingFile, JSON.stringify(pending, null, 2) + '\n');
    console.log(`anime plan: ${items.length} images (${pending.summary.portraits} portraits, ${pending.summary.sprites} sprites, ${pending.summary.fullbody} fullbody), raw present ${pending.summary.rawPresent}/${items.length}`);
    for (const it of items) console.log(`  [${it.rawExists ? 'raw' : '   '}] ${it.key} <- ${it.rawPath} -> ${it.outPath}${it.priority >= 0 ? ` (#${it.priority + 1})` : ''}`);
    console.log(`pending list: ${relOf(pendingFile)} (CodeBuddy fallback would cost ${pending.summary.codebuddyTotalIfAllPaid} credits, not used automatically)`);
    return 0;
  }

  console.log(`generating anime images serially (${items.length}): ${items.map((i) => i.key).join(', ')}`);
  const log = { runs: prevLog.runs ?? [] };
  let quotaHit = false;
  let refusalHit = false;
  for (const it of items) {
    const srcPath = path.resolve(ROOT, it.rawPath);
    if (fs.existsSync(srcPath) && !force) {
      console.log(`[skip] ${it.key} exists: ${it.rawPath}`);
      continue;
    }
    const outDir = path.join(RUNS_DIR, `anime-${it.key}`);
    fs.mkdirSync(outDir, { recursive: true });
    for (const f of ['doubao-result.json', 'codebuddy-result.json']) {
      try { fs.rmSync(path.join(outDir, f)); } catch { /* ignore */ }
    }
    const started = Date.now();
    let provider = 'doubao';
    let result = null;
    let fallback = false;
    try {
      result = extractJson(runCli('doubao:image', it.prompt, outDir));
    } catch (err) {
      if (detectQuotaExhausted(err)) {
        quotaHit = true;
        const reason = quotaText(err) || '今日图片生成免费额度已用完';
        const entry = {
          key: it.key, character: it.character, asset: it.asset, provider: 'doubao',
          status: 'quota_exhausted', refusalText: reason, prompt: it.prompt,
          creditIfCodeBuddy: credit, codeBuddyCalled: false,
          durationMs: Date.now() - started, generatedAt: new Date().toISOString(),
          outDir: relOf(outDir), source: it.rawPath,
        };
        log.runs = log.runs.filter((r) => r.key !== it.key);
        log.runs.push(entry);
        writeAnimeLog(log);
        console.error(`[quota] ${it.key}: ${reason} -> 停止批量，不调用付费 CodeBuddy（${credit} credits/张）`);
        break;
      }
      if (!looksRefused(err)) {
        fs.writeFileSync(path.join(outDir, 'error.txt'), `${err?.stdout ?? ''}\n${err?.stderr ?? ''}\n${err?.message ?? ''}`);
        throw err;
      }
      if (!paidFallback) {
        refusalHit = true;
        const reason = quotaText(err) || String(err?.message ?? err);
        log.runs = log.runs.filter((r) => r.key !== it.key);
        log.runs.push({
          key: it.key, character: it.character, asset: it.asset, provider: 'doubao',
          status: 'refused_no_paid_fallback', refusalText: reason, prompt: it.prompt,
          creditIfCodeBuddy: credit, codeBuddyCalled: false,
          durationMs: Date.now() - started, generatedAt: new Date().toISOString(),
        });
        writeAnimeLog(log);
        console.error(`[refused] ${it.key}: ${reason} -> 未加 --paid-fallback，不调用 CodeBuddy`);
        break;
      }
      console.warn(`[refused] doubao ${it.key} -> codebuddy fallback（已显式 --paid-fallback，${credit} credits）`);
      fallback = true;
      provider = 'codebuddy';
      result = extractJson(runCli('codebuddy:image', it.prompt, outDir));
    }
    const images = result?.images ?? [];
    if (!images.length) throw new Error(`${provider} returned no images for ${it.key}`);
    const srcImg = images[0];
    fs.mkdirSync(path.dirname(srcPath), { recursive: true });
    fs.copyFileSync(srcImg, srcPath);
    const entry = {
      key: it.key, character: it.character, asset: it.asset, provider,
      status: 'generated', fallbackFromDoubao: fallback, creditCost: provider === 'codebuddy' ? credit : 0,
      prompt: it.prompt, bg: it.bg, outDir: relOf(outDir), rawImage: srcImg,
      source: it.rawPath, bytes: fs.statSync(srcPath).size, sha256: sha256File(srcPath),
      durationMs: Date.now() - started, generatedAt: new Date().toISOString(),
      logPath: result?.logPath ?? null, url: result?.url ?? null,
    };
    log.runs = log.runs.filter((r) => r.key !== it.key);
    log.runs.push(entry);
    writeAnimeLog(log);
    console.log(`[ok] ${it.key} via ${provider} (${entry.durationMs}ms, ${(entry.bytes / 1024 / 1024).toFixed(2)}MB) -> ${entry.source}`);
  }
  if (quotaHit || refusalHit) {
    console.error('anime batch stopped before completion; run `node scripts/ai-art/generate.mjs --style anime --dry-run` to refresh pending list.');
    return quotaHit ? 2 : 3;
  }
  console.log('anime done.');
  return 0;
}

if (style === 'anime') {
  process.exitCode = await runAnime();
} else {
  const chars = config.characters.filter((c) => !only || only.includes(c.id));
  const assets = assetOnly ? [assetOnly] : ['walk', 'faces', 'actions'];
  console.log(`generating serially: ${chars.map((c) => c.id).join(',')} × [${assets.join(', ')}]`);
  for (const char of chars) {
    for (const asset of assets) {
      generateOne(char, asset);
    }
  }
  console.log('done.');
}
