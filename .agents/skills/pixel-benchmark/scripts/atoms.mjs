import { textureAudit } from './atom-textures.mjs';
import { bodyBench } from './atom-body.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { execFileSync } from 'node:child_process';
import { load } from '../../../../tools/workbench/frames.mjs';
import { silhouette, delta, eyelid, visible, validPiece } from './atom-metrics.mjs';
import { fromLegacy, qualityMarkdown } from './atom-quality-legacy.mjs';
import { realpathSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
export async function benchmarkAtoms(name = 'latest') {
  if (!/^[a-z0-9_-]+$/i.test(name)) throw Error('仅接受批次名');
  const out = '.verify/atoms/' + name + '/';
  mkdirSync(out, { recursive: true });
  const { loadAssembly, bindHero, bindResidentLibrary, withRecipe, assemblyBase, faceExpressions } =
    await load('assets');
  const { sampleActorRig, paintActorPortrait, drawSkin, facePose } = await load('animation');
  const image = (p) => loadImage('public/assets/' + p),
    json = (p) => JSON.parse(readFileSync('public/assets/' + p));
  const hero = await image('web/dawn-hero.webp'),
    lib = await loadAssembly(image, json);
  const prev = globalThis.document;
  let skin;
  try {
    globalThis.document = { createElement: () => createCanvas(1, 1) };
    skin = bindHero(hero);
  } finally {
    if (prev === undefined) delete globalThis.document;
    else globalThis.document = prev;
  }
  const skins = bindResidentLibrary(skin);
  skins[0] = skin;
  const sheets = {
    hero,
    skill: hero,
    production: await image('actors/production.webp'),
    assembly: lib,
    skins,
  };
  const report = {
    directions: ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'],
    expressions: ['neutral', 'speak', 'think', 'blink', 'surprise'],
    revision: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    inputs: execFileSync(
      'git',
      [
        'status',
        '--short',
        '--',
        'src/animation',
        'public/assets/actors',
        'src/assets/atlases',
        '.agents/skills/pixel-benchmark/scripts',
      ],
      { encoding: 'utf8' },
    )
      .trim()
      .split('\n')
      .filter(Boolean),
    missing: lib.missing,
    rows: [],
  };
  const check = (id, target, pass, metrics) => report.rows.push({ id, target, pass, metrics });
  const idle = { dir: 'down', moving: false, phase: 0, stride: 0, time: 0 };
  const board = createCanvas(6 * 164, Object.keys(lib.cells).length * 164),
    g = board.getContext('2d');
  g.fillStyle = '#20304a';
  g.fillRect(0, 0, board.width, board.height);
  const canvas = createCanvas(400, 400),
    ctx = canvas.getContext('2d');
  const blink = faceExpressions.motion.blink,
    clock = blink.start - blink.offset;
  for (const [j, [idx, actor]] of Object.entries(lib.cells).entries()) {
    const cell = +idx;
    function frame(mood, elapsed, time, col) {
      ctx.clearRect(0, 0, 400, 400);
      if (!paintActorPortrait(ctx, sheets, cell, mood, '好，欢迎', elapsed, time, 0, 0, 400))
        throw Error(actor.id);
      if (col !== undefined) g.drawImage(canvas, col * 164, j * 164, 160, 160);
      return ctx.getImageData(0, 0, 400, 400).data;
    }
    const neutral = frame('speak', 1, 0.25, 0),
      talk = frame('speak', 0.018, 0.25, 1),
      pause = frame('speak', 0.03, 0.25);
    const think = frame('think', 1, 0.25, 2),
      closed = frame('speak', 1, clock, 3),
      surprise = frame('surprise', 0.018, 0.25, 4);
    const changed = delta(neutral, talk),
      rest = delta(neutral, pause);
    check('ATM-001', actor.id, changed > 3 && !rest && delta(think, surprise) > 100, { changed, rest });
    const rig = sampleActorRig(sheets, cell, { ...idle, time: clock }, { x: 0, y: 0 }, 1).live;
    const h = rig.layers.find((l) => l.name === 'head');
    const { face, hair, hat } = actor.slots;
    const key = h.binding
      ? 'binding:' + h.binding
      : face && face === hair && face === hat
        ? 'fitted:' + face
        : 'face:' + face;
    const anchors = faceExpressions.parts[key] ?? faceExpressions.parts[assemblyBase(actor.body)];
    const [, , l, r, ey, rx, ry] = anchors;
    const top = Math.min(
      ...rig.layers
        .filter((l) => ['head', 'hat', 'hair'].includes(l.name))
        .map((l) => l.y - l.scaleY * l.part.pivotY),
    );
    const z = (400 * 0.655) / (h.y - top),
      a = h.part;
    const eyes = [l, r].map((cx) => {
      const u = ((cx * a.width) / 200 - a.pivotX) * h.scaleX * z,
        v = ((ey * a.height) / 200 - a.pivotY) * h.scaleY * z;
      const x = 200 + u * Math.cos(h.rotation) - v * Math.sin(h.rotation);
      const y =
        400 * (0.695 + facePose('', 1, clock, 'speak').breath * 0.003) +
        v * Math.cos(h.rotation) +
        u * Math.sin(h.rotation);
      return eyelid(
        closed,
        400,
        x,
        y,
        ((rx * a.width) / 200) * h.scaleX * z,
        ((ry * a.height) / 200) * h.scaleY * z,
      );
    });
    check(
      'ATM-002',
      actor.id,
      eyes.every((e) => e.pass),
      { eyes },
    );
    g.fillStyle = '#eff7ff';
    g.font = '14px sans-serif';
    g.fillText(actor.id, 823, j * 164 + 80);
  }
  writeFileSync(out + 'expressions.png', board.toBuffer('image/png'));
  const directions = ['down', 'right', 'right', 'right', 'up', 'left', 'left', 'left'];
  const sprite = createCanvas(192, 192),
    s = sprite.getContext('2d');
  function sample(cell, slots, i, stride) {
    const assembly = withRecipe(lib, cell, { ...lib.cells[cell], slots });
    const pose = {
      ...idle,
      dir: directions[i],
      aimAngle: ((2 - i) * Math.PI) / 4,
      moving: stride !== null,
      sprint: stride !== null,
      stride: stride ?? 0,
    };
    return sampleActorRig({ ...sheets, assembly }, cell, pose, { x: 96, y: 164 }, 3).live;
  }
  const anatomy = bodyBench({ drawSkin, check, out, directions: report.directions, sample });
  function render(cell, slots, i, parts, stride = 0.25, audit) {
    const rig = sample(cell, slots, i, stride);
    audit?.inspect(rig, i, stride);
    // Remove the exact source rectangles from the sampled frame; keep every other layer and transform.
    let without;
    if (parts) {
      const kept = rig.layers.filter(
        (layer) =>
          !parts.some((p) => {
            const [x, y, w, h] = p.uv;
            const a = layer.part;
            return (
              layer.source === p.source &&
              a.x >= x - 0.01 &&
              a.y >= y - 0.01 &&
              a.x + a.width <= x + w + 0.01 &&
              a.y + a.height <= y + h + 0.01
            );
          }),
      );
      s.clearRect(0, 0, 192, 192);
      drawSkin(s, { ...rig, layers: kept });
      without = s.getImageData(0, 0, 192, 192).data;
    }
    s.clearRect(0, 0, 192, 192);
    drawSkin(s, rig);
    const pixels = s.getImageData(0, 0, 192, 192).data;
    return without ? { pixels, contribution: delta(without, pixels) } : pixels;
  }
  const hosts = ['male', 'female'].map((body) =>
    Number(Object.keys(lib.cells).find((k) => lib.cells[k].body === body && Number(k) > 1)),
  );
  const controls = hosts.map((cell) => directions.map((_, i) => render(cell, {}, i)));
  const page = createCanvas(8 * 128 + 280, 12 * 138),
    pen = page.getContext('2d');
  let row = 0;
  const measure = textureAudit();
  const flush = () =>
    writeFileSync(out + 'parts-' + Math.ceil(row / 12) + '.png', page.toBuffer('image/png'));
  for (const [slot, table] of Object.entries(lib.catalog))
    for (const id of Object.keys(table)) {
      const began = performance.now();
      const slots = { [slot]: id };
      await lib.prepare(slots);
      const target = slot + '/' + id;
      const bad = [],
        textures = [];
      for (const [dir, view] of Object.entries(lib.items)) {
        const pieces = Object.entries(view[slot][id] ?? {});
        if (!pieces.length) bad.push(dir);
        for (const [bone, part] of pieces) {
          if (!validPiece(part)) bad.push(dir + '/' + bone);
          const stats = measure(part);
          textures.push({ dir, bone, ...stats });
        }
      }
      check('ATM-009', target, textures.length > 0 && textures.every((t) => t.solid > 0), { textures });
      const y = (row % 12) * 138;
      if (!y) {
        pen.fillStyle = '#20304a';
        pen.fillRect(0, 0, page.width, page.height);
      }
      pen.font = '14px sans-serif';
      pen.fillStyle = '#fff';
      pen.fillText(target, 8, y + 72, 270);
      const differences = hosts.map(() => []);
      const hostCounts = hosts.map((cell, k) =>
        directions.map((_, i) => {
          const view = lib.items[['down', 'se', 'right', 'ne', 'up', 'ne', 'right', 'se'][i]];
          const parts = Object.values(view[slot][id]);
          const { pixels, contribution } = render(cell, slots, i, parts);
          differences[k].push(delta(controls[k][i], pixels));
          if (k === (slot === 'skirt' || slot === 'hair' || slot === 'hat' ? 1 : 0))
            pen.drawImage(sprite, 280 + 128 * i, y, 128, 128);
          return contribution;
        }),
      );
      row++;
      if (row % 12 === 0) flush();
      check('ATM-003', target, !bad.length && hostCounts.every(visible), {
        bad,
        hostCounts,
        differences,
        durationMs: performance.now()-began,
        page: Math.ceil(row / 12),
        line: ((row - 1) % 12) + 1,
      });
    }
  if (row % 12) flush();
  const bodyBoard = createCanvas(8 * 128 + 200, Object.keys(lib.cells).length * 128);
  const bodyCtx = bodyBoard.getContext('2d');
  bodyCtx.fillStyle = '#20304a';
  bodyCtx.fillRect(0, 0, bodyBoard.width, bodyBoard.height);
  bodyCtx.fillStyle = 'white';
  bodyCtx.font = '15px sans-serif';
  for (const [j, [cell, recipe]] of Object.entries(lib.cells).entries()) {
    const samples = [];
    const audit = anatomy.actor(+cell, recipe);
    bodyCtx.fillText(recipe.id, 10, j * 128 + 70);
    const views = lib.bases[assemblyBase(recipe.body)].views;
    const phases = new Set([0.25, 0.75]);
    for (const view of Object.values(views)) {
      const count = view.frames.run.length;
      for (let f = 0; f < count; f++) phases.add(f / count);
    }
    for (const stride of phases)
      for (let i = 0; i < 8; i++) {
        const pixels = render(+cell, recipe.slots, i, undefined, stride, audit);
        const metrics = silhouette(pixels, 192);
        samples.push({ direction: report.directions[i], stride, ...metrics });
        if (stride === 0.25) bodyCtx.drawImage(sprite, 200 + i * 128, j * 128, 128, 128);
        if (!metrics.pass)
          writeFileSync(
            out + 'failure-' + cell + '-' + i + '-' + stride + '.png',
            sprite.toBuffer('image/png'),
          );
      }
    audit.finish();
    check(
      'ATM-004',
      recipe.id,
      samples.every((s) => s.pass),
      { samples },
    );
  }
  anatomy.finish();
  writeFileSync(out + 'cast.png', bodyBoard.toBuffer('image/png'));
  const reviews = report.rows.filter((r) => r.pass === false && ['ATM-005', 'ATM-006'].includes(r.id));
  const failed = report.rows.filter((r) => r.pass === false && !reviews.includes(r));
  for (const row of report.rows)
    row.status =
      row.pass === null ? 'PENDING' : row.pass ? 'PASS' : reviews.includes(row) ? 'REVIEW' : 'FAIL';
  const rows = [
    '# 原子部件画面检查',
    '',
    '方向依次为下、右下、右、右上、上、左上、左、左下。图列依次为成品、图层归属、挂点、重叠、与素体差异。',
    '',
    '| 检查 | 通过 | 需审片 | 失败 | 待定标 |',
    '|---|---:|---:|---:|---:|',
  ];
  for (const id of [...new Set(report.rows.map((r) => r.id))].sort()) {
    const n = (status) => report.rows.filter((r) => r.id === id && r.status === status).length;
    rows.push(
      '| ' + id + ' | ' + n('PASS') + ' | ' + n('REVIEW') + ' | ' + n('FAIL') + ' | ' + n('PENDING') + ' |',
    );
  }
  rows.push(
    '',
    '[表情](expressions.png) · [八向拼装](cast.png) · [待审参考](candidates.json) · [逐帧数据](report.json)',
    '',
  );
  for (const item of report.rows.filter((r) => r.id === 'ATM-005')) {
    const front = item.metrics.views[0];
    rows.push(
      '## ' + item.target,
      '',
      '头身比 ' +
        front?.ratio +
        '，带发帽 ' +
        front?.visualRatio +
        '，制作目标 ' +
        item.metrics.target +
        '。' +
        item.metrics.reasons.join('、'),
      '',
    );
    const arms = report.rows.find((r) => r.id === 'ATM-006' && r.target === item.target);
    for (const f of arms.metrics.offenders.filter((f) => f.evidence)) {
      rows.push(
        '- [' +
          f.dir +
          ' ' +
          (f.stride === null ? 'idle' : f.stride.toFixed(3)) +
          '](' +
          f.evidence +
          ') ' +
          f.problems.map((x) => x.bone + ' ' + x.reason).join('、'),
      );
    }
    rows.push('');
  }
  // V2 is diagnostic until standard references and all required metric families are calibrated.
  let animationRevision = null;
  try {
    animationRevision = execFileSync('git',['-C',realpathSync('node_modules/mz-animate'),'rev-parse','HEAD'],{encoding:'utf8'}).trim();
  } catch { /* explicit unknown dependency revision */ }
  const quality = fromLegacy(report,{provenance:{animationRevision}});
  writeFileSync(out + 'quality.json', JSON.stringify(quality,null,2)+'\n');
  writeFileSync(out + 'quality.md', qualityMarkdown(quality));
  report.quality = {schema:quality.schema,counts:quality.counts,assetCount:quality.assetCount,approvedReferences:quality.approvedReferences,report:'quality.json'};
  rows.push('', '[单件质量 V2（暂测分与覆盖）](quality.md)');
  writeFileSync(out + 'report.md', rows.join('\n'));
  writeFileSync(out + 'report.json', JSON.stringify(report, null, 2));
  console.log({
    cases: report.rows.length,
    runFrames: report.rows
      .filter((r) => r.id === 'ATM-004')
      .reduce((n, r) => n + r.metrics.samples.length, 0),
    pending: report.rows.filter((r) => r.pass === null).length,
    review: reviews.length,
    failed: failed.length,
    missing: lib.missing,
    first: failed.slice(0, 4).map((r) => r.target),
    out,
  });
  if (failed.length || lib.missing.length) process.exitCode = 1;
}
