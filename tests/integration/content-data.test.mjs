const { createAccount } = await load('economy');
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';

const data = await load('data');
const { ITEM_LIMITS, validInventory } = await load('inventory');
const { spawnMonster, TIDE_WAVE_HP } = await load('characters');
const { RECIPES, planCraft } = await load('crafting');
const { quoteAction, SELL_PRICES, POTION_PRICE } = await load('economy');
const { mainQuestView } = await load('quests');
const { ST } = await load('story');
const { defaultSave, parseSaveJson } = await load('saves');

test('真实配方和商店引用稳定 ID，拒绝重复动作、未知武器和分支', () => {
  const rows = data.recipeDefinitions();
  assert.deepEqual(RECIPES, rows);
  const catalog = data.createTradeCatalog(rows);
  assert.deepEqual(catalog.get('forge:iron_sword').references, [
    'weapon:iron_sword', 'item:ear', 'item:gel', 'item:coin',
  ]);
  assert.deepEqual(catalog.get('shop:potion').references, ['item:coin', 'item:potion']);
  assert.equal(catalog.has('item:missing'), false);
  assert.throws(() => data.createTradeCatalog([...rows, rows[0]]), /duplicate/);
  for (const action of [
    { kind: 'forge', id: 'missing' },
    { kind: 'upgrade', id: 'apprentice_sword' },
    { kind: 'story', branch: 'missing' },
  ]) {
    assert.throws(() => data.createTradeCatalog([{ ...rows[0], action }]), /Unknown/);
  }
});

test('共享定义逐层冻结，调用者写入失败', () => {
  for (const [row, key] of [
    [data.itemLimits(), 'coin'],
    [ITEM_LIMITS, 'herb'],
    [data.monsterBase('slime'), 'hp'],
    [data.recipeDefinitions(), 0],
    [RECIPES[1], 'label'],
    [RECIPES[1].action, 'id'],
    [data.RECIPE_COSTS.forge.iron_sword, 'gel'],
    [data.FERRY_REWARDS.light, 'potion'],
    [data.FERRY_REWARDS.stone, 'ink'],
    [SELL_PRICES, 'ear'],
    [data.SHOP.sources, 'gel'],
    [data.MAIN_QUEST.wake.lines, 0],
  ]) {
    assert.ok(Object.isFrozen(row));
    assert.throws(() => { row[key] = 0; }, TypeError);
  }
});

test('存档保留八个库存字段及上限，越界时 restore 不污染原库存', () => {
  const items = {
    herb: 9999, potion: 9999, gel: 9999, ear: 9999,
    coin: 999999, ink: 999999, scroll: 99, crown: 99,
  };
  assert.deepEqual(ITEM_LIMITS, items);
  const save = defaultSave(1);
  const quest = { ...save.quest, stage: ST.CLEAR, kills: 2 };
  const result = parseSaveJson(JSON.stringify({ ...save, items, quest }), 1);
  assert.equal(result.ok, true);
  assert.deepEqual(result.data.items, items);
  assert.deepEqual(result.data.quest, quest);
  const stock = createAccount();
  stock.restore(result.data.items);
  for (const key of Object.keys(items)) {
    const over = { ...items, [key]: items[key] + 1 };
    assert.equal(validInventory(over), false);
    assert.throws(() => stock.restore(over), RangeError);
    assert.deepEqual(stock.read(), items);
  }
});

test('怪物复用基础表，精英加成、显式生命覆盖和首领实例彼此隔离', () => {
  const rng = { behavior: () => 0.5, effects: () => 0.25 };
  assert.equal(data.monsterBase('slime'), data.monsterBase('slime'));
  assert.equal(TIDE_WAVE_HP, 20);
  assert.equal(spawnMonster(rng, 'eraser', 0, 0).hp, TIDE_WAVE_HP);
  const elite = spawnMonster(rng, 'goblin', 1, 2, 'guard', { elite: true, hp: 8, maxHp: 65 });
  assert.deepEqual([elite.hp, elite.maxHp, elite.dmg, elite.exp, elite.aggroR, elite.inkDrop],
    [8, 65, 13, 54, 94, 5]);
  const normal = spawnMonster(rng, 'goblin', 1, 2);
  assert.deepEqual([normal.hp, normal.dmg, normal.animT, normal.phase, normal.idleT], [24, 9, 0.75, 1, 1]);
  const king = spawnMonster(rng, 'goblin_king', 0, 0);
  king.bossSummoned.p2 = true;
  assert.equal(spawnMonster(rng, 'goblin_king', 0, 0).bossSummoned.p2, false);
});

function economy() {
  return {
    items: { ...defaultSave(1).items, coin: 40, gel: 4, ear: 3, herb: 2 },
    ownedWeapons: ['apprentice_sword'],
    levels: { iron_sword: 1, gale_dualblade: 1, traveler_spear: 0 },
    reserve: 0, stage: ST.DUNGEON, side: 'forge', pondUnderAttack: false,
  };
}

test('原七个制作槽位沿用原消耗，长枪追加基础、强化及两种定向打造，报价副本、材料及索引受约束', () => {
  const costs = [
    { gel: 1, herb: 1 },
    { ear: 3, gel: 2, coin: 2 },
    { herb: 2, gel: 2, coin: 4 },
    { ear: 2, gel: 2, coin: 16 },
    { herb: 2, gel: 2, coin: 16 },
    { gel: 2, herb: 1 },
    { gel: 1, ear: 2 },
    { herb: 1, gel: 1, coin: 4 },
    { ear: 1, gel: 2, coin: 8 },
    { herb: 2, gel: 2, coin: 12 },
    { ear: 2, gel: 2, coin: 12 },
  ];
  assert.equal(RECIPES.length, costs.length);
  for (const [i, cost] of costs.entries()) {
    const state = economy();
    if (i === 3 || i === 4) state.ownedWeapons.push('iron_sword', 'gale_dualblade');
    if (i >= 8) state.ownedWeapons.push('traveler_spear');
    const { quote } = planCraft(state, i);
    assert.ok(quote.next);
    assert.deepEqual(quote.cost, cost);
    quote.cost.gel = 100;
    assert.deepEqual(planCraft(state, i).quote.cost, cost);
    state.items.gel = 0;
    assert.equal(planCraft(state, i).quote.next, null);
    assert.equal(state.items.coin, 40);
  }
  for (const index of [-1, 1.5, RECIPES.length]) assert.throws(() => planCraft(economy(), index), RangeError);
});

test('商店保持买卖差价、修补消耗和非法交易拒绝行为', () => {
  const state = economy();
  assert.equal(POTION_PRICE, 10);
  assert.deepEqual(SELL_PRICES, { gel: 4, ear: 6, herb: 5 });
  assert.equal(quoteAction(state, { kind: 'sell', item: 'ear' }).next.items.coin, 46);
  assert.equal(quoteAction(state, { kind: 'sell', item: 'coin' }).next, null);
  assert.equal(quoteAction(state, { kind: 'potion' }).next.items.coin, 30);
  state.anchor = { captured: true, stability: 1, anchorLevel: 1 };
  const repair = quoteAction(state, { kind: 'repair', material: true });
  assert.deepEqual(repair.cost, { gel: 1, ear: 1 });
  assert.equal(repair.next.stability, 2);
  state.items.potion = ITEM_LIMITS.potion;
  assert.equal(quoteAction(state, { kind: 'potion' }).next, null);
});

test('任务文本快照独立，守夜和封印门槛保持原有显示', () => {
  const clear = { stage: ST.CLEAR, kills: 2 };
  const view = mainQuestView(clear);
  assert.equal(view.progress, '魔物 2/3 · 主线 3 / 9');
  view.lines.length = 0;
  assert.equal(mainQuestView(clear).lines.length, 2);
  const facts = { stage: ST.WATCH, capturedCount: 2, tidesDefended: 0 };
  assert.equal(mainQuestView(facts).lines[0], '夜潮 21/23/01/03 时\n守在墨锚旁清完擦除团。');
  facts.stage = ST.DUNGEON;
  assert.equal(mainQuestView(facts).lines[1], '已占 2/4 · 守夜成功 0/1。');
  facts.tidesDefended = 1;
  assert.equal(mainQuestView(facts).lines[1], '封印已解 · 守夜 1 次。');
});

test('定向打造预算按新枪 +0 逐级累计，已有强化和预留金不抵扣配方',()=>{
  const state=economy();
  state.ownedWeapons.push('traveler_spear');
  state.levels.traveler_spear=2;
  state.reserve=8;
  const before=structuredClone(state);
  for(const [i,total,missing] of [
    [9,{coin:36,gel:6,ear:3,herb:2},{coin:4,gel:2}],
    [10,{coin:36,gel:6,ear:5},{coin:4,gel:2,ear:2}],
  ]){
    const {quote,budget}=planCraft(state,i);
    assert.ok(quote.next);
    assert.equal(quote.next.items.coin,28);
    assert.deepEqual(budget,{total,missing});
    assert.ok(Object.isFrozen(budget.total)&&Object.isFrozen(budget.missing));
  }
  assert.equal(planCraft(state,8).budget,undefined);
  assert.equal(planCraft(state,0).budget,undefined);
  assert.deepEqual(state,before);
});

test('自然档药园预算回放，缺料不阻止当次可支付的交易',()=>{
  const state=economy();
  state.ownedWeapons.push('traveler_spear');
  state.levels.traveler_spear=1;
  Object.assign(state.items,{coin:466,herb:2,gel:5,ear:11});
  assert.deepEqual(planCraft(state,8).budget,{total:{coin:16,gel:2,ear:2},missing:{}});
  for(const [i,gel] of [[9,1],[10,3]]){
    const plan=planCraft(state,i);
    assert.deepEqual(plan.budget.missing,{gel});
    state.items=plan.quote.next.items;
  }
  assert.deepEqual([state.items.coin,state.items.gel,state.items.ear,state.items.herb],[442,1,9,0]);
  state.levels.traveler_spear=0;
  const upgrade=planCraft(state,8);
  assert.deepEqual(upgrade.budget,{total:{coin:24,gel:4,ear:3},missing:{gel:3}});
  assert.equal(upgrade.quote.next,null);
  assert.match(upgrade.quote.error,/凝胶1/);
});
