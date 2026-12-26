import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkActorWrites } from '../../scripts/architecture/actor-writes.mjs';

test('resolved actor ownership follows loops, aliases and callbacks across session protocols', t => {
  const root = mkdtempSync(join(tmpdir(), 'actor-writes-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function source(domain, body) {
    const dir = join(root, 'src', domain);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.ts'), body);
  }
  writeFileSync(join(root, 'tsconfig.json'), JSON.stringify({
    compilerOptions: { moduleResolution: 'bundler', module: 'esnext', strict: true, types: [] },
    include: ['src'],
  }));
  source('data', `
    export interface Npc { x: number }
    export interface Monster { hp: number }
    export interface Projectile { life: number }
  `);
  source('characters', `
    import type { Monster } from '../data';
    export function damage(target: Monster) { target.hp--; }
  `);
  source('application', `
    import type { Monster as Enemy, Npc, Projectile } from '../data';
    import { damage } from '../characters';
    declare const game: { monsters: Enemy[]; residents: Npc[]; shot?: Projectile };
    declare const world: { moveWithCollision(n: Npc): void };
    const local = { x: 1 };
    world.moveWithCollision(local);
    for (const m of game.monsters) damage(m);
    const [first] = game.monsters;
    first.hp -= 1;
    game.residents.forEach(n => Object.assign(n, {x: 2}));
    for (const npc of game.residents) world.moveWithCollision(npc);
    if (game.shot) game.shot['life']++;
    type Monster = { hp: number };
    const other: Monster = { hp: 3 };
    other.hp--;
  `);
  const issues = checkActorWrites(root);
  assert.equal(issues.length, 4, issues.join('\n'));
  assert.equal(issues.filter(i => i.endsWith('characters commands')).length, 3);
  assert.ok(issues.every(i => i.startsWith('ACTOR_WRITE src/application/index.ts:')));
  assert.ok(issues.some(i => i.endsWith('combat commands')));
});
