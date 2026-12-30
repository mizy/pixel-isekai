import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { withAdventure } from './adventure.mjs';
import { readSave } from './saved.mjs';
import { validatePlan, playTape, firstDivergence } from './mission.mjs';
import { sweep } from './challenge.mjs';
import { rulesDigest } from './evidence.mjs';

const [op, path, savePath, dir = '.verify/arena/trials', url] = process.argv.slice(2);
const read = (path) => readFileSync(path, 'utf8');
const json = (path) => JSON.parse(read(path));
if (op === 'diff') {
  const delta = firstDivergence(json(path), json(savePath));
  console.log(delta ?? 'No differences');
  if (delta) process.exitCode = 1;
} else if (['sweep', 'mission', 'compare'].includes(op)) {
  const config = path === '-' ? {} : json(path);
  const text = savePath && savePath !== '-' ? read(savePath) : undefined;
  const save = text !== undefined ? readSave(text) : undefined;
  mkdirSync(dir, { recursive: true });
  function write(name, value) {
    const file = join(dir, name + '.json');
    if ([path, savePath].some((p) => p && resolve(p) === resolve(file))) throw Error('Would overwrite input');
    writeFileSync(file, JSON.stringify(value));
  }
  const meta = { rules: rulesDigest(), saveSHA256: text && createHash('sha256').update(text).digest('hex') };
  if (op === 'sweep') {
    const report = sweep(config, save, ({ map, seed }, replay) =>
      write(map + '-' + seed + '.replay', replay),
    );
    write('sweep', { ...meta, config, ...report });
    console.table(
      report.rows.map(({ map, seed, status, result, diagnosis }) => ({
        map,
        seed,
        status,
        tick: result.ticks,
        refused: diagnosis.refusals.length,
        stalls: diagnosis.stalls.length,
        lastHit: diagnosis.lastDamage?.tick,
      })),
    );
    console.log(report.counts);
  } else {
    if (!text) throw Error('An exported save is required');
    const plan = validatePlan(config);
    const sim = withAdventure(text, plan.seed, (p) => playTape({ plan }, p));
    write('simulation', sim);
    const { frames, ...outcome } = sim;
    const report = { ...meta, plan, ...outcome };
    if (op === 'compare') {
      const { gameTrace } = await import('./browser-trial.mjs');
      const game = await gameTrace(url ?? 'http://127.0.0.1:5183/', plan, save);
      write('game', game);
      report.firstDifference = firstDivergence(game, sim);
      report.comparedThrough = report.firstDifference?.tick ?? sim.tick;
      if (report.firstDifference) process.exitCode = 1;
    }
    if (!['success', 'completed', 'already-satisfied'].includes(sim.status)) process.exitCode = 1;
    write('report', report);
    console.log(report);
  }
} else throw Error('Use sweep|mission|compare PLAN.json SAVE.json OUT [URL] or diff GAME.json SIM.json');
