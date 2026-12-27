import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';

const { WEAPON_BY_ID, weaponStage, defaultWeaponLevels } = await load('data');
const { inSwordArc, swingImpact } = await load('combat');
const { quoteAction } = await load('economy');
const { createEquipment, weaponCandidates, nextWeaponId } = await load('equipment');
const { defaultSave, parseSaveJson } = await load('saves');

const sword = WEAPON_BY_ID.apprentice_sword;
const spear = WEAPON_BY_ID.traveler_spear;

test('existing three sword families retain phase tables, spear commits to slower narrow opening and sweep', () => {
  const dur = [0.34, 0.36, 0.52], hitAt = [0.1, 0.11, 0.17];
  for (const id of ['apprentice_sword', 'iron_sword', 'gale_dualblade']) {
    for (let i = 0; i < 3; i++) {
      const stage = weaponStage(WEAPON_BY_ID[id], i);
      assert.equal(stage.dur, dur[i]);
      assert.equal(stage.hitAt, hitAt[i]);
      assert.equal(stage.thrustWidth, undefined);
      assert.ok(Object.isFrozen(stage));
    }
  }
  const a = weaponStage(spear, 0), b = weaponStage(spear, 1), c = weaponStage(spear, 2);
  assert.ok(a.dur > dur[0] && b.dur > dur[1] && c.dur > dur[2]);
  assert.ok(a.hitAt < a.dur && b.hitAt < b.dur && c.hitAt < c.dur);
  assert.equal(a.thrustWidth, 8);
  assert.equal(b.thrustWidth, 9);
  assert.equal(c.thrustWidth, undefined);
  assert.ok(c.heavy && !a.heavy && !b.heavy);
});

test('same combat geometry lets longer stab reach a forward enemy, not the close flank or rear', () => {
  const shape = (weapon, stage) => {
    const base = weaponStage(weapon, stage);
    const { range } = swingImpact(stage, base, weapon, 10, 1);
    return { x: 0, y: 10, aimX: 1, aimY: 0, range, dot: base.dot, ...(base.thrustWidth ? { thrustWidth: base.thrustWidth } : {}) };
  };
  const cut = shape(sword, 0), jab = shape(spear, 0), sweep = shape(spear, 2);
  const hit = (strike, x, centerY, boss = false) => inSwordArc(strike, { x, centerY, boss });
  assert.equal(hit(cut, 50, 0), false);
  assert.equal(hit(jab, 50, 0), true);
  assert.equal(hit(jab, jab.range, 0), false);
  assert.equal(hit(jab, 20, 8), false);
  assert.equal(hit(jab, 20, 7.99), true);
  assert.equal(hit(jab, -4, 0), false);
  assert.equal(hit(jab, 0, 1), false);
  assert.equal(hit(cut, -4, 0), true);
  assert.equal(hit(sweep, -4, 0), true);
  assert.equal(hit(jab, jab.range + 5, 0, true), true);
  assert.equal(inSwordArc(jab, { x: 30, centerY: 0, dead: true }), false);
});

test('normal priced purchase and refinement share gear owner and preserve old save progression', () => {
  const save = defaultSave(1);
  const old = parseSaveJson(JSON.stringify({ ...save, levels: { iron_sword: 0, gale_dualblade: 0 } }), 1);
  assert.equal(old.ok, true);
  assert.equal(old.data.levels.traveler_spear, 0);
  const gear = createEquipment();
  gear.grantWeapon();
  assert.deepEqual(weaponCandidates('apprentice_sword'), ['iron_sword', 'gale_dualblade', 'traveler_spear']);
  assert.equal(nextWeaponId('apprentice_sword', 2), 'traveler_spear');
  const economy = { items: { ...save.items, coin: 20, ear: 1, gel: 2 }, levels: defaultWeaponLevels(), ownedWeapons: ['apprentice_sword'], reserve: 0, stage: 4, side: 'idle', pondUnderAttack: false };
  const purchase = quoteAction(economy, { kind: 'buy', id: 'traveler_spear' });
  assert.equal(purchase.error, '');
  assert.equal(purchase.next.items.coin, 2);
  const tx = gear.prepare(purchase.next); assert.equal(tx.valid(), true); tx.apply();
  assert.equal(gear.read().equipment.weapon, 'traveler_spear');
  const upgraded = quoteAction({ ...economy, items: { ...economy.items, coin: 20 }, ...gear.read() }, { kind: 'upgrade', id: 'traveler_spear' });
  assert.equal(upgraded.next.levels.traveler_spear, 1);
  gear.prepare(upgraded.next).apply();
  const recovered = parseSaveJson(JSON.stringify({ ...save, ...gear.read() }), 1);
  assert.equal(recovered.ok, true);
  assert.equal(recovered.data.equipment.weapon, 'traveler_spear');
  assert.equal(recovered.data.levels.traveler_spear, 1);
  assert.deepEqual(recovered.data.ownedWeapons, ['apprentice_sword', 'traveler_spear']);
});
