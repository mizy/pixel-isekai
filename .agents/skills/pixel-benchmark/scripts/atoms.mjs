import { measureProportion } from './actor-proportion.mjs';
import { textureAudit } from './atom-textures.mjs';
import { bodyBench } from './atom-body.mjs';
import { mkdirSync, readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { execFileSync } from 'node:child_process';
import { load } from '../../../../tools/workbench/frames.mjs';
import { silhouette, delta, eyelid, visible, validPiece } from './atom-metrics.mjs';
import { fromLegacy } from './atom-quality-legacy.mjs';
import {measure as qualityMeasure} from './atom-quality.mjs';
import { writeQualityReport } from './atom-quality-output.mjs';
import { performance } from 'node:perf_hooks';
import { visibilitySampler, regionsFromExpression, visibilityMeasures } from './atom-visibility.mjs';
import { rasterizer } from './atom-layers.mjs';
import { registrationFacts, armConnectionFacts, atomShape, mirrorFacts, sourceMatch } from './atom-registration.mjs';
import { motionProfiles, actionPose, phaseList, capturedResidual, motionSequence } from './atom-motion-quality.mjs';
import { pairCompatibilityBench } from './atom-compatibility.mjs';
import { materialFacts, readabilitySampler } from './atom-material-quality.mjs';
import { candidateContracts } from './atom-reference-contract.mjs';
import { referenceFingerprint,loadReferenceApprovals,applyReferenceApprovals,writeReferenceReview } from './atom-reference-approval.mjs';
export async function benchmarkAtoms(name = 'latest', profile='quick', {targets=[],gate=false,bodyScope=['male','female']}={}) {
  const registeredBodies=JSON.parse(readFileSync('art-source/actor-parts/bodies/profiles.json'));
  if(bodyScope.slice(0,2).join(',')!=='male,female'||new Set(bodyScope).size!==bodyScope.length||bodyScope.some(b=>!Object.hasOwn(registeredBodies,b)))throw Error('body scope requires male,female followed by registered body ids');
  if(!Object.hasOwn(motionProfiles,profile))throw Error('invalid atoms profile: '+profile);
  const suiteStart=performance.now();
  if (!/^[a-z0-9_-]+$/i.test(name)) throw Error('仅接受批次名');
  const out = '.verify/atoms/' + name + '/';
  mkdirSync(out, { recursive: true });
  const { loadActorAppearance, bindHero, bindResidentLibrary, withRecipe, assemblyBase, faceExpressions, actorProduction } =
    await load('assets');
  const { sampleActorRig, paintActorPortrait, portraitEyes, drawSkin, facePose } = await load('animation');
  const image = (p) => loadImage('public/assets/' + p),
    json = (p) => JSON.parse(readFileSync('public/assets/' + p));
  const hero = await image('web/dawn-hero.webp'),
    { assembly: lib, production } = await loadActorAppearance(image, json);
  const wanted=new Set(targets);
  for(const target of wanted){const [slot,id,...rest]=target.split('/');if(rest.length||!lib.catalog[slot]||!Object.hasOwn(lib.catalog[slot],id))throw Error('unknown atom '+target);}
  const selected=(target)=>!wanted.size||wanted.has(target);
  const fullCast=!wanted.size;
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
    production,
    assembly: lib,
    skins,
  };
  const report = {
    directions: ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'],
    expressions: ['neutral', 'speak', 'think', 'blink', 'surprise'],
    scope:fullCast?'full':'targeted',targets:[...wanted],profile,bodyScope,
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
  for (const [j, [idx, actor]] of (fullCast?Object.entries(lib.cells):[]).entries()) {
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
    const anchors = portraitEyes(actor,h,sheets.production);
    const top = Math.min(
      ...rig.layers
        .filter((l) => ['head', 'hat', 'hair'].includes(l.name))
        .map((l) => l.y - l.scaleY * l.part.pivotY),
    );
    const z = (400 * 0.655) / (h.y - top),
      a = h.part;
    const eyes = anchors.map(([cx,ey,rx,ry]) => {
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
      eyes.length === 2 && eyes.every((e) => e.pass),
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
  const nativeUnits=new WeakMap();
  function sample(cell, slots, i, stride, frame = {x: 96, y: 164, scale: 3, time: 0}) {
    const assembly = withRecipe(lib, cell, { ...lib.cells[cell], slots });
    const pose = {
      ...idle,
      dir: directions[i],
      aimAngle: ((2 - i) * Math.PI) / 4,
      moving: stride !== null,
      sprint: stride !== null,
      stride: stride ?? 0,
      time: frame.time ?? idle.time,
      ...frame.pose,
    };
    const result=sampleActorRig({ ...sheets, assembly, ...(frame.unfitted && {production:undefined}) }, cell, pose, { x: frame.x, y: frame.y }, frame.scale);
    const rig=result.live;
    nativeUnits.set(rig,result.frame.w*frame.scale/1130);
    return rig;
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
  const hosts = bodyScope.map((body) =>
    Number(Object.keys(lib.cells).find((k) => lib.cells[k].body === body && Number(k) > 1)),
  );
  // Actual native semantic front measurement; never score unsupported side/back regions.
  const visibility = visibilitySampler(drawSkin);
  const semantic = JSON.parse(readFileSync(new URL('./atom-semantic-contracts.json',import.meta.url)));
  const semanticResults = {}, semanticExtra = {};
  const structuralResults = {}, motionResults={}, materialResults={};
  const readability=readabilitySampler(drawSkin);
  const mz=await import('mz-animate/core');
  const inspectMotion=mz.inspectMotion;
  const raster = rasterizer(drawSkin),rasterHigh=rasterizer(drawSkin,384),rasterQuad=rasterizer(drawSkin,768),highControls=new Map();
  const zoom = { x:160, y:600, scale:12, time:.43 };
  const controls = hosts.map((cell) => directions.map((_, i) => render(cell, {}, i)));
  const controlFrames=hosts.map(cell=>directions.map((_,i)=>raster(sample(cell,{},i,.25))));
  const nativeDirs=['down','se','right','ne','up','ne','right','se'];
  // Cache actual bare-control frame by identical host/direction/action/phase.
  const motionControl=new Map();
  const motionPose=(cell,slots,i,action,phase,n)=>sample(cell,slots,i,null,{x:96,y:164,scale:3,pose:actionPose(action,phase,n)});
  function controlAt(cell,i,action,phase,n){
    const key=[cell,i,action,phase,n].join(':');
    if(!motionControl.has(key))motionControl.set(key,motionPose(cell,{},i,action,phase,n));
    return motionControl.get(key);
  }
  const page = createCanvas(8 * 128 + 280, 12 * 138),
    pen = page.getContext('2d');
  let row = 0;
  const measure = textureAudit();
  const flush = () =>
    writeFileSync(out + 'parts-' + Math.ceil(row / 12) + '.png', page.toBuffer('image/png'));
  for (const [slot, table] of Object.entries(lib.catalog))
    for (const id of Object.keys(table)) {
      if(!selected(slot+'/'+id))continue;
      const began = performance.now();
      const slots = { [slot]: id };
      await lib.prepare(slots);
      const target = slot + '/' + id;
      if (slot === 'hair' || slot === 'hat' || slot==='face') {
        const records = [], measurements = [], pending = [];
        for (const [index,cell] of hosts.entries()) {
          const body=bodyScope[index],base=assemblyBase(body);
          const anchors=slot==='face'?faceExpressions.parts['face:'+id]:faceExpressions.parts[base];
          const candidate=slot==='face'?{...slots,hair:base==='male'?'umber':'wine'}:slots;
          await lib.prepare(candidate);
          const result=visibility(sample(cell,candidate,0,null,zoom),regionsFromExpression(anchors),slot==='face'?['hair']: [slot]);
          const score=visibilityMeasures(result,body+'/down');
          records.push({body,result}); measurements.push(...score.measurements); pending.push(...score.pending);
        }
        for (const item of semantic.pairedFront.filter(x=>x.target===target)) {
          const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===item.actor);
          if(!Number.isFinite(cell)) { pending.push({sample:item.actor,reason:'host missing'}); continue; }
          const paired={...lib.cells[cell].slots,face:item.face,[slot]:id};for(const k of item.omitSlots??[])delete paired[k];
          await lib.prepare(paired);
          const result=visibility(sample(cell,paired,0,null,zoom),item.regions,[slot]);
          const score=visibilityMeasures(result,item.actor+'/paired/down',{enforce:true,eyeLimit:item.visibilityMaxOccludedPercent});
          records.push({body:item.actor,paired:true,result}); measurements.push(...score.measurements); pending.push(...score.pending);
          const loose = {...zoom, unfitted:true};
          const swapped=visibility(sample(cell,paired,0,null,loose),item.regions,[slot]);
          const looseScore=visibilityMeasures(swapped,item.actor+'/loose/down',{enforce:true,eyeLimit:item.visibilityMaxOccludedPercent});
          records.push({body:item.actor,loose:true,result:swapped});
          if(looseScore.measurements.some(m=>m.hard)||looseScore.pending.length)throw Error('unfitted face visibility failed '+target);
          const p=lib.items.down[slot][id].head, original=p.box;
          try {
            p.box=item.negative.hairBox;
            const negative=visibility(sample(cell,paired,0,null,loose),item.regions,[slot]);
            const negScore=visibilityMeasures(negative,item.actor+'/negative/down',{enforce:true,eyeLimit:item.visibilityMaxOccludedPercent});
            records.push({body:item.actor,negative:true,result:negative,detected:negScore.measurements.some(m=>m.hard)});
            if(!negScore.measurements.some(m=>m.hard)) throw Error('semantic visibility negative was not detected '+target);
          } finally {p.box=original;}
        }
        semanticResults[target]={records,pending};
        semanticExtra[target]=measurements;
      }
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
      const structure={pending:[],common:[],newProblems:[],shapes:[]};
      const structuralMeasures=[];
      const materialPending=[],materialMeasures=[],readabilityRecords=[];
      const hostCounts = hosts.map((cell, k) =>
        directions.map((_, i) => {
          const view = lib.items[nativeDirs[i]];
          const authored=view[slot][id],parts = Object.values(authored);
          const { pixels, contribution } = render(cell, slots, i, parts);
          const rig=sample(cell,slots,i,.25), frame=raster(rig),control=controlFrames[k][i];
          const tag=bodyScope[k]+'/'+report.directions[i]+'/run:.25';
          if(k>=2)for(const metric of ['assembly.contribution','direction.native'])structuralMeasures.push(qualityMeasure(metric,contribution,bodyScope[k]+'/'+report.directions[i],{score:contribution>=12?100:0,hard:contribution<12,unit:'changed pixels'}));
          const reg=registrationFacts(rig,control.rig,authored,tag,{nativeUnit:nativeUnits.get(rig)});
          const mat=materialFacts(slot,frame,control,authored,tag,{highResolution:f=>{const opt={x:96*f,y:164*f,scale:3*f},r=f===2?rasterHigh:rasterQuad;const key=cell+'/'+i+'/'+f;if(!highControls.has(key))highControls.set(key,r(sample(cell,{},i,.25,opt)));return {frame:r(sample(cell,slots,i,.25,opt)),control:highControls.get(key)};}});
          materialMeasures.push(...mat.measurements);materialPending.push(...mat.pending);
          if(profile!=='quick'||[0,1,4].includes(i)){
            const low=sample(cell,slots,i,.25,{x:32,y:164/3,scale:1});
            const r=readability(low,authored,contribution,tag);
            if(r.pending)materialPending.push(r.pending); else {materialMeasures.push(r.measurement);readabilityRecords.push({sample:tag,changed:r.changed,highChanged:r.highChanged});}
          }
          structuralMeasures.push(...reg.measurements);structure.pending.push(...reg.pending);
          (structure.shapes[k]??=[])[i]=atomShape(frame,authored);
          if(slot==='coat'){
            const conn=armConnectionFacts(frame,control,report.directions[i],true,tag);
            structuralMeasures.push(...conn.measurements);structure.pending.push(...conn.pending);
            if(conn.common.length)structure.common.push({sample:tag,issues:conn.common});
            if(conn.newProblems.length)structure.newProblems.push({sample:tag,issues:conn.newProblems});
          }
          differences[k].push(delta(controls[k][i], pixels));
          if (k === (slot === 'skirt' || slot === 'hair' || slot === 'hat' ? 1 : 0))
            pen.drawImage(sprite, 280 + 128 * i, y, 128, 128);
          return contribution;
        }),
      );
      for(let k=0;k<hosts.length;k++)for(const [a,b] of [[1,7],[2,6],[3,5]]){
        const tag=bodyScope[k]+'/'+report.directions[a]+'~'+report.directions[b]+'/run:.25';
        const m=mirrorFacts(structure.shapes[k][a],structure.shapes[k][b],tag);
        if(m.pending)structure.pending.push(m.pending);
        else structuralMeasures.push(...m.measurements);
      }
      structuralResults[target]=structure;
      materialResults[target]={pending:materialPending,readability:readabilityRecords};
      const motionMeasures=[], motionPending=[],motionIssues=[];
      let motionFrames=0;
      if(typeof inspectMotion==='function'){
        for(const [k,cell] of hosts.entries())for(let i=0;i<8;i++)for(const action of Object.keys(motionProfiles[profile])){
          const body=bodyScope[k],d=report.directions[i];
          const n=actorProduction.locomotion[body].motions[nativeDirs[i]+'-'+action]?.length ??
            lib.bases[assemblyBase(body)].views[nativeDirs[i]].frames[action]?.length;
          const tag=body+'/'+d+'/'+action;
          if(!n){motionPending.push({sample:tag,reason:'native action absent'});continue;}
          const phases=phaseList(action,profile,n),pieces=lib.items[nativeDirs[i]][slot][id];
          const frames=phases.map(phase=>{
            const rig=motionPose(cell,slots,i,action,phase,n),control=controlAt(cell,i,action,phase,n);
            const residual=capturedResidual(rig,control,pieces);
            const observedPieces=Object.entries(pieces).filter(([bone,p])=>rig.layers.some(l=>l.alpha>0&&sourceMatch(l,p,bone))).length;
            return {residual,totalPieces:Object.keys(pieces).length,observedPieces,tick:Math.round(phase*n/25*1000)};
          });
          motionFrames+=frames.length;
          const result=motionSequence(inspectMotion,action,tag,frames);
          motionMeasures.push(...result.measurements);motionPending.push(...result.pending);motionIssues.push(...result.issues);
        }
      } else motionPending.push({sample:'all',reason:'MZ Animate inspectMotion may not yet be exported; update isolated dependency to approved main'});
      motionResults[target]={frames:motionFrames,pending:motionPending,issues:motionIssues};
      semanticExtra[target]=[...(semanticExtra[target]??[]),...structuralMeasures,...materialMeasures,...motionMeasures];
      row++;
      if (row % 12 === 0) flush();
      check('ATM-003', target, !bad.length && hostCounts.slice(0,2).every(visible), {
        bad,
        hostCounts:hostCounts.slice(0,2),
        differences:differences.slice(0,2),
        durationMs: performance.now()-began,
        page: Math.ceil(row / 12),
        line: ((row - 1) % 12) + 1,
      });
    }
  if (row % 12) flush();
  const {matrix,pairs:pairResults,pairMs}=await pairCompatibilityBench({lib,profile,hosts,render,directions:report.directions,extra:semanticExtra,selected,bodyScope});
  const bodyBoard = createCanvas(8 * 128 + 200, Object.keys(lib.cells).length * 128);
  const bodyCtx = bodyBoard.getContext('2d');
  bodyCtx.fillStyle = '#20304a';
  bodyCtx.fillRect(0, 0, bodyBoard.width, bodyBoard.height);
  bodyCtx.fillStyle = 'white';
  bodyCtx.font = '15px sans-serif';
  for (const [j, [cell, recipe]] of (fullCast?Object.entries(lib.cells):[]).entries()) {
    const samples = [];
    const score = measureProportion(recipe, (origin, size) => sampleActorRig(sheets, +cell, idle, origin, size).live, drawSkin);
    if (score) check('CAST-001', recipe.id, score.pass, score);
    const audit = anatomy.actor(+cell, recipe);
    bodyCtx.fillText(recipe.id, 10, j * 128 + 70);
    const {motions} = actorProduction.locomotion[recipe.body];
    const phases = new Set([0.25, 0.75]);
    for (const dir of new Set(nativeDirs)) {
      const count = motions[dir+'-run'].length;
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
    check('ATM-004', recipe.id, samples.every((s) => s.pass), { samples });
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
      '空素体头身比 ' +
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
  writeFileSync(out+'semantic-visibility.json',JSON.stringify({schema:semantic.schema,results:semanticResults},null,2)+'\n');
  writeFileSync(out+'structural-registration.json',JSON.stringify({scope:'native pose control; diagnostic, not approved standard reference',results:structuralResults},null,2)+'\n');
  writeFileSync(out+'motion-quality.json',JSON.stringify({profile,engine:'native game sampleActorRig + MZ Animate inspectMotion captured poses',dependency:animationRevision,results:motionResults},null,2)+'\n');
  writeFileSync(out+'compatibility-quality.json',JSON.stringify({profile,scope:'diagnostic pairwise real native composite masks; declared-compatible semantics not yet approved',pairs:pairResults,pairMs},null,2)+'\n');
  writeFileSync(out+'material-quality.json',JSON.stringify({scope:'candidate standard interface regions and actual game-scale readability',results:materialResults},null,2)+'\n');
  const referenceDigest=referenceFingerprint(animationRevision),approval=loadReferenceApprovals();
  const references=applyReferenceApprovals(candidateContracts(lib,matrix,profile,referenceDigest,bodyScope,semantic.pairedFront),approval,{animationRevision});
  writeReferenceReview(out,{controls,digest:referenceDigest,profile,animationRevision,hosts,slots:Object.keys(lib.catalog),bodyScope,approval:approval.approved.filter(a=>a.digest===referenceDigest)});
  const quality = fromLegacy(report,{references,extra:semanticExtra,provenance:{animationRevision,semanticSchema:semantic.schema,semanticReport:'semantic-visibility.json',structuralReport:'structural-registration.json',motionReport:'motion-quality.json',compatibilityReport:'compatibility-quality.json',materialReport:'material-quality.json',referenceDigest,referenceReport:'quality-reference.json',bodyScope,pairs:matrix.length,pairMs,profile,suiteMeasurementMs:performance.now()-suiteStart}});
  writeQualityReport(out,quality);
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
  if (failed.length || lib.missing.length || gate&&quality.assets.some(a=>a.status!=='PASS')) process.exitCode = 1;
}
