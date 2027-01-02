import {auditLocomotion} from './locomotion.mjs';
import { cross } from '../../../../art-source/characters/references/profiles/standards/hero/cross.mjs';
import { verifyHero } from '../../../../art-source/characters/references/profiles/standards/hero/verify.mjs';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
import { options, bodies, plan, diagnostics, status, lineup, pointChanges } from './character-plan.mjs';
import { briefs, replaceLayer } from './character-layers.mjs';

import {
  registry,
  targets,
} from '../../../../art-source/characters/references/profiles/standards/registry.mjs';
import { verify } from '../../../../art-source/characters/references/profiles/standards/verify.mjs';
const root = 'art-source/characters/references';
const read = (file) => JSON.parse(readFileSync(file));
function markdown(result) {
  const { batch, state, profile, rows, audit, tasks, work, layer } = result;
  const lines = [
    '# 角色原子组件检测 · ' + batch,
    '',
    '**' + state + '** · ' + profile,
    '',
    '![空槽同尺度剪影](lineup.png)',
    '',
    '| 体型 | 底模 | 代表角色 | 正面高度 | 头高 | 头身比 | 肩点跨度 |',
    '|---|---|---|---:|---:|---:|---:|',
  ];
  for (const r of rows) {
    const v = r.views[0];
    lines.push(
      '| ' + [r.body, r.profile.base, r.actor, v.height, v.head, v.ratio, v.shoulderSpan].join(' | ') + ' |',
    );
  }
  lines.push(
    '',
    '数值为 192 px 画布上的 NPC 空槽实测，头身比无量纲。仅用于诊断。',
    '',
    '## 参考与生成准备',
    '',
    '已确认 ' +
      tasks.filter((t) => t.assembly === 'reference').length +
      ' / ' +
      tasks.length +
      ' 份方向拼装参考。五官点位与素体关节仍待复标。',
    '',
    '## 跨体型静态试装',
    '',
    ...Object.entries(result.cross.stats).map(
      ([key, s]) =>
        ({ direct: '直接挂接', adapted: '按宿主适配', headwear: '宿主原脸换发与试帽' })[key] +
        '通过 ' +
        s.passed +
        ' / ' +
        s.total +
        '。',
    ),
    ...result.cross.failures.map((r) => '- ' + [r.host, r.dir, r.look ?? '头饰', ...r.issues].join(' · ')),
    '',
    '[试装矩阵及系数](cross.json) · [正面](cross-front.png) · [现代](cross-modern.png) · [公会](cross-guild.png) · [保留宿主原脸](cross-nativeHeads.png)',
    '',
    '[主角颈肩检查](hero-fit.json) · ' +
      result.hero.fitting.length +
      ' 个方向与装束组合，失败 ' +
      result.hero.failures.length +
      ' 个。',
    ...result.hero.fitting
      .filter((r) => r.dir === 'down' || r.issues.length)
      .map(
        (r) =>
          '- ' +
          r.look +
          ' / ' +
          r.dir +
          ' · 颈部 ' +
          r.visible +
          ' px · 衣袖跨度 ' +
          r.span +
          ' px · ' +
          (r.issues.join(', ') || '通过'),
      ),
    '',
    '[五向标定](calibration.json) · ' +
      result.calibration.length +
      ' 份标准方向图已逐像素重拼，其中 ' +
      result.calibration.filter((c) => c.proportions === 'confirmed').length +
      ' 份比例已确认。骨点待审。偏差为运行时减候选。',
    '',
    '[参考缺口](tasks.json) · [同版型生成输入](briefs.json) · [人脸](face.json) · [素体](body.json)',
  );
  lines.push('', '## 队列与候选偏差', '');
  for (const q of result.queue)
    lines.push(
      '- ' +
        q.a +
        ' − ' +
        q.b +
        ' · ' +
        q.metric +
        ' · ' +
        q.gapPx +
        ' px · ' +
        (q.ordered ? '顺序符合' : '复核顺序'),
    );
  for (const p of result.offsets)
    lines.push('- ' + p.kind + ' · ' + p.name + ' · Δx ' + p.dx + ' px · Δy ' + p.dy + ' px');
  if (layer)
    lines.push(
      '',
      '## 单件换装 · ' + layer.id,
      '',
      '左、上、宽、高相对参考的偏差为 [' +
        layer.delta.join(', ') +
        '] px，单件轮廓 IoU ' +
        layer.iou.toFixed(4) +
        '，整人变化 ' +
        layer.changed +
        ' 像素。' +
        layer.action +
        '。',
      '',
      '[换装图](replacement.png) · [变化像素](difference.png) · [原始量测](layer.json)',
    );
  if (audit) {
    lines.push('## 成年角色比例评分', '', '正式配方正面静止，颅顶至足底除以裸头高。超出范围直接失败。', '',
      '| 角色 | 身高 px | 裸头 px | 头身比 | 允许范围 | 比例分 |', '|---|---:|---:|---:|---:|---:|');
    for (const r of audit.proportions)
      lines.push('| ' + [r.target, r.height, r.headHeight, r.ratio?.toFixed(3) ?? '缺失', r.min + '–' + r.max, r.score].join(' | ') + ' |');
    lines.push('');
    lines.push(
      '',
      '## 运行时体型探测',
      '',
      audit.assets +
        ' 件 · ' +
        audit.rows +
        ' 组可读性探测 · ' +
        audit.pairs +
        ' 组邻接配对 · ' +
        audit.pairSamples +
        ' 个配对样本，未量测 ' +
        audit.pairUnmeasured +
        ' 个。',
      '',
      '检查项通过 ' +
        audit.checks.PASS +
        '，失败 ' +
        audit.checks.FAIL +
        '，复核 ' +
        audit.checks.REVIEW +
        '，待定 ' +
        audit.checks.PENDING +
        '。正式部件待定 ' +
        audit.assetStatuses.PENDING +
        ' 件。',
      '',
      '[矩阵](matrix.csv) · [审计](audit.json) · [原始报告](../report.json) · [复查清单](work.json)',
      '',
    );
    for (const w of work)
      lines.push(
        '- ' +
          [
            w.priority,
            w.test,
            w.subject,
            w.host,
            w.samples?.map((s) => s.sample).join(' ') ?? JSON.stringify(w.first),
            w.action,
          ]
            .filter(Boolean)
            .join(' · '),
      );
  } else lines.push('', '仅运行参考和几何检查，未执行全库动作及适配检查。');
  lines.push('', '未自动审批、未修改正式资源。完整结果见 [summary.json](summary.json)。');
  return lines.join('\n') + '\n';
}

export async function runCharacters(args) {
  const opt = options(args),
    { batch, profile } = opt;
  const dir = resolve('.verify/atoms', batch),
    out = join(dir, 'characters');
  assert(!existsSync(dir), 'Batch exists. Choose a new batch name.');
  mkdirSync(resolve('.verify/atoms'), { recursive: true });
  mkdirSync(dir);
  mkdirSync(out);
  const save = (file, data) =>
    writeFileSync(join(out, file), typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n');
  const run = (file, ...args) =>
    execFileSync(process.execPath, [join(root, file), ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
    });
  try {
    const offsets = [];
    const log = [run('mira/verify.mjs'), run('anatomy/check.mjs')];
    for (const kind of ['face', 'body']) {
      const measurement = JSON.parse(run('anatomy/measure.mjs', kind, ...(opt[kind] ? [opt[kind]] : [])));
      const frozen = read(join(root, 'anatomy', kind + '-measurements.json'));
      assert.deepEqual(measurement.reference, frozen.reference, 'Reference drift in ' + kind);
      offsets.push(...pointChanges(kind, measurement.delta));
      save(kind + '.json', measurement);
    }
    log.push(run('profiles/measure.mjs', out));
    const { rows } = read(join(out, 'snapshot.json'));
    const types = registry();
    save('locomotion.json',auditLocomotion(read('src/assets/atlases/production.json'),read('art-source/characters/cast.json'),types));
    const csv = targets(types);
    const tasks = plan(csv, rows, types);
    const calibration = await verify(types, undefined, rows);
    const hero = await verifyHero({ reportOnly: true });
    const { stats, failures } = await cross(out, types);
    save('hero-fit.json', hero);
    save('targets.csv', csv);
    save('calibration.json', calibration);
    save('tasks.json', tasks);
    const mira = join(root, 'mira/v1'),
      spec = read(join(mira, 'manifest.json'));
    save('briefs.json', briefs(spec, mira));
    const layer = opt.layer ? await replaceLayer(mira, spec, opt.layer, out) : null;
    if (layer) save('layer.json', layer);
    let audit = null,
      missing = [],
      work = [];
    if (profile !== 'refs') {
      const { benchmarkAtoms } = await import('./atoms.mjs');
      await benchmarkAtoms(batch, profile, { bodyScope: [...bodies] });
      log.push(run('profiles/matrix.mjs', batch, out));
      audit = read(join(out, 'audit.json'));
      missing = read(join(dir, 'report.json')).missing;
      work = diagnostics(audit);
      save('work.json', work);
    }
    const state =
      hero.failures.length || failures.length ? 'FAIL' : status(audit, missing, process.exitCode === 1);
    const result = {
      batch,
      profile,
      state,
      offsets,
      calibration,
      cross: { stats, failures },
      hero,
      queue: lineup(rows),
      rows,
      tasks,
      work,
      missing,
      audit,
      layer,
    };
    save('checks.log', log.join('\n'));
    save('summary.json', result);
    save('report.md', markdown(result));
    console.log(state, join(out, 'report.md'));
    if (state === 'FAIL') process.exitCode = 1;
  } catch (error) {
    save('error.json', { batch, profile, state: 'ERROR', message: error.message });
    process.exitCode = 2;
    console.error(error.message);
  }
}
