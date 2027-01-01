import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadContent, verifyContent } from '../../scripts/verify/content.mjs';
import { validateConfig } from '../../scripts/verify/data/config.mjs';
import { references, validateReferences } from '../../scripts/verify/references/catalog.mjs';
import { validateFire } from '../../scripts/verify/references/fire.mjs';
import { validateImages } from '../../scripts/verify/assets/images.mjs';
import { ICON_COUNT } from '../../scripts/asset-icons.mjs';
import { validateShaders } from '../../scripts/verify/assets/shaders.mjs';

const content = await loadContent();
const { data, audio, combat } = content;
const changeFire = fields => ({
  ...data, ACTIVE_SKILLS: data.ACTIVE_SKILLS.map(row => row.id === 'fire' ? { ...row, ...fields } : row),
});

test('current game tables, public fire path, shipped images and generated WGSL agree', async () => {
  await verifyContent(content);
});

test('bad stable IDs, nonfinite cooldown and invalid trail are rejected', () => {
  assert.throws(() => validateConfig(changeFire({ id: 'Fire!' })), /Fire!/);
  assert.throws(() => validateConfig(changeFire({ id: 'rewrite' })), /duplicate/);
  assert.throws(() => validateConfig(changeFire({ cooldown: NaN })), /fire.cooldown/);
  assert.throws(() => validateConfig({ ...data, PROJECTILE_TRAIL: { ...data.PROJECTILE_TRAIL, radius: 0 } }), /radius/);
});

test('missing skill, missing weapon and a back edge in the real recipe graph fail', () => {
  assert.throws(() => validateReferences({ ...data, DEFAULT_SKILL_SLOTS: ['gone', ...data.DEFAULT_SKILL_SLOTS.slice(1)] }), /Unknown/);
  assert.throws(() => validateReferences({ ...data, WEAPONS: data.WEAPONS.filter(w => w.id !== 'iron_sword') }), /Unknown/);
  const graph = references(data);
  graph.find(row => row.id === 'weapon_iron_sword').references.push('upgrade_iron_sword');
  assert.throws(() => validateReferences(data, graph), /cycl/i);
});

test('fireball requires player projectile, rank, hit state, audio and effects', () => {
  assert.throws(() => validateFire({ ...content, data: { ...data, projectileKind: () => 'orb' } }), /fireball/);
  assert.throws(() => validateFire({ ...content, data: { ...data, ACTIVE_SKILL_RANK_KEY: {} } }), /rank/);
  assert.throws(() => validateFire({ ...content, combat: {
    ...combat, createCombat: ports => combat.createCombat({ ...ports, damage: () => false }),
  } }), /fire hit state/);
  assert.throws(() => validateFire({ ...content, audio: { AudioEngine: () => audio.AudioEngine() } }), /sound/);
  assert.throws(() => validateFire({ ...content, effects: { paintProjectiles() {} } }), /trail/);
});

test('missing actual request and changed skill atlas dimensions fail without writing assets', async () => {
  const original = globalThis.fetch;
  await assert.rejects(validateImages(content, path => {
    if (path.endsWith('/icons.png')) throw Error('missing icons.png');
    return readFileSync(path);
  }), /missing icons.png/);
  assert.equal(globalThis.fetch, original);
  await assert.rejects(validateImages(content, path => {
    const bytes = readFileSync(path);
    if (path.endsWith('/dawn-skill.webp')) bytes.writeUIntLE(95, 24, 3);
    return bytes;
  }), /skill atlas/);
});

test('技能不能与操作图标重用格位或超出图集，旧两行图集无法发布', async () => {
  const icons = (icon) => validateImages({ ...content, data: changeFire({ icon }) });
  await assert.rejects(icons(data.CONTROL_ICONS.attack), /duplicate action icon/);
  await assert.rejects(icons(data.ACTIVE_SKILL_BY_ID.stone.icon), /duplicate action icon/);
  // Empty cells in the last row are not available to content.
  assert.equal(data.WEAPON_BY_ID.reed_shortbow.icon,25);
  assert.ok(![...data.ACTIVE_SKILLS,...data.WEAPONS.filter(w=>w.id!=='reed_shortbow')].some(row=>row.icon===25));
  await assert.rejects(icons(ICON_COUNT), /fire icon/);
  await assert.rejects(icons(Math.ceil(ICON_COUNT/8)*8), /fire icon/);
  await assert.rejects(validateImages(content, path => {
    const bytes = readFileSync(path);
    if (path.endsWith('/icons.png')) bytes.writeUInt32BE(48, 20);
    return bytes;
  }), /icons/);
  await assert.rejects(validateImages(content, path => {
    const bytes = readFileSync(path);
    if (path.endsWith('/icons.png')) bytes.writeUInt32BE(32, 20);
    return bytes;
  }), /icons/);
});

test('CPU layout drift and changed generated WGSL bindings fail', async () => {
  await assert.rejects(validateShaders({ ...content, combat: { ...combat, candidateLayout: () => ({ bytes: 4 }) } }));
  await assert.rejects(validateShaders({ ...content, combat: {
    ...combat, createCandidateKernel(device, ...args) {
      return combat.createCandidateKernel({
        ...device, createShaderModule: ({ code }) => ({ code: code.replace('array<u32>', 'array<f32>') }),
      }, ...args);
    },
  } }), /WGSL layout/);
});
