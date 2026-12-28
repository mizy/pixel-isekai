import assert from 'node:assert/strict';

export function validateConfig(d) {
  assert.match(d.VERSION, /^v\d+\.\d+\.\d+$/);
  const positive = (n, field) => assert(Number.isFinite(n) && n > 0, field);
  for (const table of ['ACTIVE_SKILLS', 'WEAPONS', 'OUTFITS', 'STRONGHOLDS', 'POIS']) {
    const ids = new Set();
    assert(d[table].length, table);
    for (const { id, name } of d[table]) {
      assert.match(id, /^[a-z][a-z0-9_]*$/);
      assert(!ids.has(id), table + ' duplicate ' + id);
      ids.add(id);
      assert(name.trim(), table + '.' + id);
    }
  }
  for (const skill of d.ACTIVE_SKILLS) {
    if (skill.id === 'parry' || skill.id === 'dodge') assert.equal(skill.windup, 0, skill.id + '.instant');
    else positive(skill.windup, skill.id + '.windup');
    for (const key of ['cooldown', 'recover']) positive(skill[key], skill.id + '.' + key);
    assert(Number.isSafeInteger(skill.mp) && skill.mp >= 0, skill.id + '.mp');
    assert.match(skill.color, /^#[\da-f]{6}$/i);
  }
  for (const weapon of d.WEAPONS) {
    for (const key of ['price', 'speed', 'reach']) positive(weapon[key], weapon.id + '.' + key);
    assert.equal(weapon.comboScale.length, weapon.arcDot.length, weapon.id);
    weapon.comboScale.forEach(n => positive(n, weapon.id + '.comboScale'));
    assert(weapon.arcDot.every(n => Number.isFinite(n) && Math.abs(n) <= 1), weapon.id);
  }
  for (const row of [...d.STRONGHOLDS, ...d.POIS]) {
    for (const n of [row.tx, row.tz]) assert(n >= 0 && n < d.MAP_TILES, row.id);
  }
  for (const row of d.STRONGHOLDS) assert.equal(row.guardCount, row.guardOffsets.length, row.id);
  assert.equal(d.MAP_TILES * d.TILE, d.WORLD);
  assert.equal(d.PAGE_TILES * d.MAP_PAGES, d.MAP_TILES);
  assert.equal(d.POIS.length, d.POI_TOTAL);
  for (const [id, limit] of Object.entries(d.itemLimits())) {
    assert(Number.isSafeInteger(limit) && limit > 0, 'item limit ' + id);
  }
  const trail = d.PROJECTILE_TRAIL;
  for (const key of ['sampleDistance', 'segments', 'width', 'radius', 'spacing']) positive(trail[key], 'trail.' + key);
  assert(Number.isInteger(trail.segments) && trail.opacity > 0 && trail.opacity <= 1, 'trail');
  assert.match(trail.heroGlow, /^#[\da-f]{6}$/i);
  positive(d.ACTION_SAMPLING.releaseSeconds, 'cast release');
  assert.equal(d.ACTION_SAMPLING.castWindup + d.ACTION_SAMPLING.castRelease, 1);
}
