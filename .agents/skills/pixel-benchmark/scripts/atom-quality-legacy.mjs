// Audit bridge: reuse V1 factual measurements without promoting source/visibility checks
// into full assembly, direction-consistency, dynamic or visual scores.
import assert from 'node:assert/strict';
import { qualityVersion, dimensions, measure, scoreAtom } from './atom-quality.mjs';
const nativeDirs = ['down','se','right','ne','up'];
const eightDirs = ['down','se','right','ne','up','nw','left','sw'];
const pct = (n, d) => n / Math.max(1, d) * 100;
const boolean = (id, yes, sample, reason) => measure(id, +yes, sample, { score: yes ? 100 : 0, hard: !yes, reason });
export function fromLegacy(report, { references = {}, extra = {}, provenance = {} } = {}) {
  const textureRows = report.rows.filter(r => r.id === 'ATM-009');
  const assetRows = report.rows.filter(r => r.id === 'ATM-003');
  assert(textureRows.length && textureRows.length === assetRows.length, 'missing or unmatched asset rows');
  const lookup = new Map(textureRows.map(r => [r.target,r]));
  assert(lookup.size === textureRows.length, 'duplicate texture target');
  const ids = new Set();
  const assets = assetRows.map((row) => {
    const target = row.target, tx = lookup.get(target);
    assert(tx && !ids.has(target), target); ids.add(target);
    const [slot,id] = target.split('/');
    const metrics = [];
    const raw = tx.metrics.textures;
    for (const t of raw) {
      const sample = t.dir + '/' + t.bone;
      const valid = Number.isFinite(t.solid) && t.solid > 0 && !t.error;
      metrics.push(boolean('texture.integrity', valid, sample, 'empty/invalid source texture'));
      if (valid) {
        metrics.push(measure('texture.isolated', pct(t.isolated, t.solid), sample));
        metrics.push(measure('texture.holes', pct(t.holes, t.solid), sample));
        // Soft AA can be entirely valid. This is a diagnostic draft score, not a hard failure.
        metrics.push(measure('texture.fringe', pct(t.fringe, t.soft + t.solid), sample));
      }
    }
    if (!raw.length) metrics.push(boolean('texture.integrity', false, 'all', 'no source texture'));
    for (const dir of nativeDirs) {
      const present = raw.some(t => t.dir === dir);
      const valid = !row.metrics.bad.some(v => v === dir || v.startsWith(dir+'/'));
      metrics.push(boolean('direction.source', present, dir, 'native source missing'));
      metrics.push(boolean('geometry.rect', present && valid, dir, 'invalid or absent source binding'));
    }
    for (let host=0; host<2; host++) for (let i=0; i<8; i++) {
      const sample = ['male','female'][host] + '/' + eightDirs[i];
      const n = row.metrics.hostCounts?.[host]?.[i];
      if(Number.isFinite(n)) {
        metrics.push(measure('assembly.contribution', n, sample,
          { score: n>=12?100:0, hard: n<12, reason:'insufficient visible native contribution', unit:'changed pixels' }));
        // Source presence and actual visible contribution are separate. A numeric frame result
        // does not prove visual consistency; keep that metric unmeasured.
        metrics.push(boolean('direction.native', n>=12, sample, 'native layer is not visible'));
      } else metrics.push(boolean('direction.native', false, sample, 'native sample missing'));
    }
    return scoreAtom({id,slot,measurements:[...metrics,...(extra[target]??[])],
      reference:references[target]??null,exclusions:references[target]?.exclusions??{},
      legacyHard:[...(!row.pass?[{metric:'ATM-003',reason:'legacy source/visibility gate'}]:[]),...(!tx.pass?[{metric:'ATM-009',reason:'legacy texture gate'}]:[])],
      durationMs:row.metrics.durationMs??null});
  });
  const counts={PASS:0,REVIEW:0,FAIL:0,PENDING:0};
  for(const a of assets)counts[a.status]++;
  const measured = Object.fromEntries(Object.keys(dimensions).map(dim=>[dim,assets.filter(a=>a.dimensions[dim].score!==null).length]));
  const t=assets.map(a=>a.durationMs).filter(n=>Number.isFinite(n)&&n>=0).sort((a,b)=>a-b);
  const timings=t.length?{count:t.length,scope:'per-atom native quality measurements and image preparation, not art generation',
    totalMs:t.reduce((a,b)=>a+b,0),medianMs:t[Math.ceil(t.length*.5)-1],p95Ms:t[Math.ceil(t.length*.95)-1],maxMs:t.at(-1)}:null;
  return { schema:qualityVersion,status:'draft-calibration',revision:report.revision,provenance,timings,
    counts, measured, assetCount:assets.length, approvedReferences:assets.filter(a=>a.reference?.status==='approved').length,
    assets:assets.sort((a,b)=>a.slot.localeCompare(b.slot)||a.id.localeCompare(b.id)) };
}
export function qualityMarkdown(report) {
  const lines=['# 原子质量 V2 · 当前实测成绩单','',
    '正式总分需要批准的标准和全部适用指标；暂测分仅用于已测范围的诊断，不是入库成绩。','',
    '| 原子 | 状态 | 正式分 | 全指标候选分 | 暂测分 | 覆盖 | T | G | A | D | M | V | 硬失败 | 单件 ms |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'];
  for(const a of report.assets)lines.push('| '+[a.detail?'['+a.slot+'/'+a.id+']('+a.detail+')':a.slot+'/'+a.id,a.status,a.score??'—',a.candidateScore??'—',a.observedScore??'—',a.coverage+'%',
    ...Object.keys(dimensions).map(k=>a.dimensions[k].score??(a.dimensions[k].observed!==null?'部分 '+a.dimensions[k].observed:'—')),
    a.hardFailures.length,a.durationMs===null?'—':Math.round(a.durationMs)].join(' | ')+' |');
  return lines.join('\n')+'\n';
}
