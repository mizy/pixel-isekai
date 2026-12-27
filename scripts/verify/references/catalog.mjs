import assert from 'node:assert/strict';

export function references(d) {
  const rows = [];
  const add = (id, ...references) => rows.push({ id, references });
  const limits = d.itemLimits();
  const costs = d.RECIPE_COSTS;
  const materials = cost => Object.entries(cost).map(([id, count]) => {
    assert(Number.isSafeInteger(count) && count > 0 && count <= limits[id], 'recipe material ' + id);
    return 'item_' + id;
  });
  for (const id of Object.keys(limits)) add('item_' + id);
  for (const id of Object.keys(d.SHOP.sell)) add('sell_' + id, 'item_' + id);
  for (const { id } of d.WEAPONS) add('weapon_' + id);
  for (const { id } of d.OUTFITS) add('outfit_' + id);
  add('loadout', 'weapon_' + d.DEFAULT_WEAPON_ID, 'outfit_' + d.DEFAULT_OUTFIT_ID);
  add('brew', 'item_potion', ...materials(costs.brew));
  for (const [id, cost] of Object.entries(costs.forge)) add('forge_' + id, 'weapon_' + id, ...materials(cost));
  for (const [id, cost] of Object.entries(costs.temper)) add('temper_' + id, 'weapon_traveler_spear', ...materials(cost));
  for (const [id, material] of Object.entries(costs.upgrade.material)) {
    add('upgrade_' + id, 'forge_' + id, 'item_' + material,
      ...materials({ gel: costs.upgrade.gel, coin: costs.upgrade.coinPerLevel }));
  }
  for (const [branch, cost] of Object.entries(costs.story)) add('story_' + branch, ...materials(cost));
  for (const { action } of d.recipeDefinitions()) {
    const key = [action.kind, action.id ?? action.branch].filter(Boolean).join('_');
    add('recipe_' + key, key);
  }
  assert.deepEqual(d.ACTIVE_SKILL_IDS, d.ACTIVE_SKILLS.map(s => s.id));
  assert.equal(d.SKILL_SLOT_KEYS.length, d.DEFAULT_SKILL_SLOTS.length);
  for (const { id } of d.ACTIVE_SKILLS) {
    assert.equal(d.ACTIVE_SKILL_BY_ID[id]?.id, id);
    assert.match(d.ACTIVE_SKILL_RANK_KEY[id], /^[a-z][a-zA-Z]*$/);
    add('skill_' + id);
  }
  d.DEFAULT_SKILL_SLOTS.forEach((id, i) => add('slot_' + d.SKILL_SLOT_KEYS[i], 'skill_' + id));
  return rows;
}

export function validateReferences(d, rows = references(d)) {
  const catalog = d.createCatalog(rows);
  assert(catalog.get('skill_fire'), 'missing fire');
}
