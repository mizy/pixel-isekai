import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  registry,
  targets,
  validate,
  proportionStatus,
} from '../../../../art-source/characters/references/profiles/standards/registry.mjs';
import { build } from '../../../../art-source/characters/references/profiles/standards/build.mjs';
import { verify } from '../../../../art-source/characters/references/profiles/standards/verify.mjs';
import { plan } from './character-plan.mjs';

test('read back every atlas and both static assemblies at approved dimensions', async () => {
  const results = await verify();
  const approved = results.filter((r) => ['F0', 'C0', 'M0', 'S0'].includes(r.reference));
  assert.equal(approved.length, 20);
  assert(
    approved.every(
      (r) =>
        r.proportions === (r.reference === 'M0' ? 'review' : 'confirmed') &&
        r.layers === (r.reference === 'F0' ? 9 : 21) &&
        r.joints === 21,
    ),
  );
  const male = registry().find((p) => p.reference === 'M0');
  assert.equal(male.height, 840);
  assert.throws(() => validate([{ ...male, height: 910 }]), /proportions/);
  const mira = registry().find((p) => p.reference === 'F0');
  assert.throws(() => validate([{ ...mira, face: 'dot-rosa-face' }]), /Mira/);
  assert.throws(() => validate([{ ...mira, widths: { ...mira.widths, faceWidth: 212 } }]), /Mira/);
  assert.equal(approved.find((r) => r.reference === 'F0' && r.direction === 'down').shoulderSpan, 126.3);
  for (const p of registry()) {
    if (proportionStatus(p) === 'confirmed')
      assert.throws(() => validate([{ ...p, height: p.height + 1 }]), /Approved proportions/);
  }
});
test('one additional reference-only JSON generates five views without a runtime actor or inherited approval', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'body-rig-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const existing = registry();
  const p = structuredClone(existing.find((p) => p.reference === 'F0'));
  Object.assign(p, { id: 'fixtureBody', reference: 'Fixture0', height: 828, variants: [], runtime: false });
  p.widths.shoulders += 10;
  writeFileSync(join(dir, 'fixture.json'), JSON.stringify(p));
  const types = registry(dir);
  const all = [...existing, ...types];
  const rows = existing.filter((p) => p.runtime).map((p) => ({ body: p.id, profile: { base: p.base } }));
  const tasks = plan(targets(all), rows, all).filter((t) => t.id === p.reference);
  assert.equal(tasks.length, 5);
  assert(
    tasks.every((t) => t.candidate.proportions === 'review' && t.assembly === 'missing' && t.heads === null),
  );
  assert.throws(() => validate([...all, p]), /duplicate/);
  assert.throws(() => validate([{ ...p, levels: { ...p.levels, knee: 3 } }]), /joint order/);
  const out = join(dir, 'candidate');
  await build(types, out);
  const results = await verify(types, out);
  assert(Math.abs(results[0].shoulderSpan - p.widths.shoulders) < 1e-6);
  assert.equal(results[0].ratio, 828 / 234);
  const path = join(out, p.reference, 'rig.json');
  const rig = JSON.parse(readFileSync(path));
  const arm = rig.views.down.layers.find((l) => l.name === 'nearArm');
  arm.localPivot[0] += 1;
  writeFileSync(path, JSON.stringify(rig));
  await assert.rejects(verify(types, out), /pivot/);
  delete rig.views.right;
  writeFileSync(path, JSON.stringify(rig));
  await assert.rejects(verify(types, out));
});

import { contacts } from '../../../../art-source/characters/references/profiles/standards/contact.mjs';
test('an isolated shoulder cannot pass on assembled pixels hidden by a sleeve', () => {
  const atlas = {
    getImageData: () => ({ width: 32, height: 32, data: new Uint8Array(32 * 32 * 4).fill(255) }),
  };
  const view = {
    bones: { nearShoulder: { xy: [16, 16] } },
    layers: [
      { name: 'body', origin: [0, 0], uv: [] },
      { name: 'nearArm', origin: [40, 0], uv: [] },
    ],
  };
  assert.throws(() => contacts(atlas, view, 'fixture'), /disconnected nearShoulder/);
});

import {
  checkRecipes,
  verifyHero,
} from '../../../../art-source/characters/references/profiles/standards/hero/verify.mjs';
test('M0 uses one rig and one identity for both wardrobes in five views', async () => {
  const { poses } = await verifyHero();
  assert.equal(poses, 15);
  const base = 'art-source/characters/references/profiles/standards/';
  const view = JSON.parse(readFileSync(base + 'hero/kit/assembly.json')).views.down;
  const source = JSON.parse(readFileSync(base + 'candidate/M0/rig.json')).views.down;
  view.recipes.modern.pop();
  assert.throws(() => checkRecipes(view, source), /shared head/);
  view.recipes.modern.push('hair');
  view.items['guild-nearShoe'].pivot = 'farAnkle';
  assert.throws(() => checkRecipes(view, source));
});

import {
  capture,
  assess,
} from '../../../../art-source/characters/references/profiles/standards/hero/fit.mjs';
import { replay } from '../../../../art-source/characters/references/profiles/standards/hero/replay.mjs';
test('M0 measurements reject a covered or severed neck, raised shoulder and detached sleeve', async () => {
  const root = 'art-source/characters/references/profiles/standards/hero/kit';
  const { views } = JSON.parse(readFileSync(join(root, 'assembly.json')));
  const faults = ['old', 'gap', 'high', 'detached', 'narrow'];
  const probes = faults.map(() => capture());
  const observed = [];
  await replay(
    root,
    (d, l) => {
      if (d !== 'down' || l === 'base') return;
      const rows = probes.map((probe) => assess(probe.measure(d, l, views[d].bones)));
      assert.equal(rows[0].visible, l === 'modern' ? 4 : 0);
      assert(rows[0].issues.includes('neck.height'));
      assert(rows[1].issues.includes('neck.continuity'));
      assert(rows[2].issues.includes('near.height'));
      assert(rows[3].issues.includes('near.seam'));
      assert(rows[4].issues.includes('shoulder.width'));
      observed.push(l);
    },
    (d, l, id, paint) => {
      if (d !== 'down' || l === 'base') return;
      for (const [i, fault] of faults.entries())
        probes[i].observe(d, l, id, (g) => {
          if (id === l + '-nearSleeve') {
            if (fault === 'high') g.translate(0, -26);
            if (fault === 'detached') g.translate(-110, 0);
            if (fault === 'narrow') g.translate(26, 0);
          }
          paint(g);
          if (id === 'neck' && fault === 'gap') g.clearRect(288, 393, 30, 2);
          if (id === l + '-coat' && fault === 'old') g.fillRect(270, l === 'modern' ? 384 : 380, 66, 48);
        });
    },
  );
  assert.equal(observed.length, 2);
});

test('rear sleeves reject raised, asymmetric and overwide shoulders', async () => {
  const { fitting } = await verifyHero();
  const back = fitting.filter((r) => r.dir === 'up');
  assert.equal(back.length, 2);
  for (const row of back) {
    const raised = structuredClone(row);
    raised.shoulders[0].capTop -= 18;
    const issues = assess(raised).issues;
    assert(issues.includes('near.height'));
    assert(issues.includes('shoulder.asymmetry'));
    assert(assess({ ...row, span: row.span + 24 }).issues.includes('shoulder.width'));
  }
});
