import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createPages } = (await runnerImport(resolve('src/application/sessions/pages.ts'), { configFile: false })).module;
const { createExploration } = (await runnerImport(resolve('src/application/sessions/exploration.ts'), { configFile: false })).module;
const { freezesWorld } = (await runnerImport(resolve('src/application/sessions/menuEnvironment.ts'), { configFile: false })).module;
const { createInventory } = await load('inventory');
const { ST } = await load('story');
const { travelerChoiceIntent, playerPrompt } = await load('ui');
const { defaultSave, normalizeSave } = await load('saves');
const { FOREST_TRAVELER_ID: id, POI_BY_ID, forestTravelerPresentation } = await load('data');

function scene({ initial = {}, potions = 2, stage = ST.EPILOGUE, epilogue = true } = {}) {
  let pending, pressedKey, click, saves = 0, heals = 0;
  const inventory = createInventory();
  inventory.grant({potion: potions, coin: 20});
  const messages = [], notices = [];
  const session = {
    mode: 'play', poiFound: structuredClone(initial), quest: {stage}, flags: {epilogue},
    pages: createPages(), inventory, player: {hp: 70, maxHp: 100, mp: 20, maxMp: 40}, motion: {stop() {}},
    absTime: () => 123, heroPortrait: () => 0,
    audio: {play() {}}, addToast(text) { notices.push(text); }, addFloater() {}, burst() {},
    saveNow() { saves++; },
    grantReward(reward) { inventory.grant(reward); return JSON.stringify(reward); },
    say(name, portrait, lines, done) { session.mode = 'dialogue'; pending = done; messages.push({name, lines}); },
    pressed(k) { return k===pressedKey; }, input: {takeClick() { const p=click;click=null;return p; }},
    vitals: { refill() {heals++;session.player.hp=session.player.maxHp;session.player.mp=session.player.maxMp;} },
  };
  Object.assign(session, createExploration(session));
  return {
    session, inventory, messages, notices, saves: () => saves, heals: () => heals,
    finish() { session.mode='play';const done=pending;pending=null;done?.();return done; },
    choose(key, p) {pressedKey=key;click=p;session.updateTravelerChoice();pressedKey=null;},
    read: () => session.poiFound[id],
  };
}

test('legacy first four coins are paid once before voluntary choice; leaving does not decide', () => {
  const f=scene();
  f.session.handlePoi(id);
  assert.match(f.messages.at(-1).lines.join(''), /破草帽/);
  f.finish();
  assert.equal(f.inventory.read().coin, 24);
  assert.equal(f.session.mode, 'traveler_choice');
  assert.equal(f.session.travelerChoiceView().potions, 2);
  assert.equal(f.read().opened,true);
  assert.equal(f.session.pages.has('rescued'), false);
  f.choose('escape');
  assert.equal(f.session.mode,'play');
  assert.equal(f.read().travelerOutcome,undefined);
  assert.equal(f.inventory.read().potion,2);
  f.session.handlePoi(id); f.finish();
  assert.equal(f.inventory.read().coin,24);
  f.choose('2');
  assert.equal(f.read().travelerOutcome,'directed');
  assert.equal(f.session.pages.has('rescued'), true);
  f.finish();
  f.session.handlePoi(id); f.finish();
  assert.equal(f.inventory.read().coin,24);
  assert.equal(f.inventory.read().potion,2);
  assert.equal(f.heals(),0);
  assert.equal(f.messages.at(-1).name,'旅人路标');
});

test('help consumes precisely one real potion; future one-time rest works only when needed', () => {
  const f=scene();
  f.session.handlePoi(id);f.finish();
  f.choose('1');
  assert.equal(f.read().travelerOutcome,'helped');
  assert.equal(f.session.pages.has('rescued'), false);
  assert.equal(f.inventory.read().potion,1);
  assert.equal(f.heals(),0);
  f.choose('1'); // dialogue, not a fresh choice
  f.finish();
  f.session.player.hp=100;f.session.player.mp=40;
  f.session.handlePoi(id);f.finish();
  assert.equal(f.read().travelerOutcome,'helped');
  assert.equal(f.heals(),0);
  f.session.player.mp=25;
  f.session.handlePoi(id);
  const old=f.finish();
  assert.equal(f.heals(),1);
  assert.equal(f.session.player.mp,40);
  assert.equal(f.read().travelerOutcome,'rested');
  assert.equal(f.session.pages.has('rescued'), true);
  old();
  f.session.handlePoi(id);f.finish();
  assert.equal(f.heals(),1);
  assert.equal(f.inventory.read().potion,1);
  assert.equal(f.inventory.read().coin,24);
});

test('old opened saves offer follow-up without duplicating gold; insufficient potion keeps choice open', () => {
  const prior={ [id]: {found:true,opened:true,usedAbs:-999} };
  const f=scene({initial:prior,potions:0});
  f.session.handlePoi(id);f.finish();
  assert.equal(f.inventory.read().coin,20);
  f.choose('1');
  assert.equal(f.session.mode,'traveler_choice');
  assert.match(f.session.travelerChoiceView().message,/不足/);
  assert.equal(f.read().travelerOutcome,undefined);
  f.choose(null,{x:200,y:165});
  assert.equal(f.read().travelerOutcome,'directed');
  assert.equal(f.inventory.read().potion,0);
  const early=scene({stage:ST.GEAR,epilogue:false});
  early.session.handlePoi(id);early.finish();
  assert.equal(early.session.mode,'play');
  assert.equal(early.inventory.read().coin,24);
  assert.equal(early.read().travelerOutcome,undefined);
});

test('normalized v6 outcomes preserve only valid opened forest traveler; sign and assisted NPC are distinct', () => {
  for(const outcome of ['helped','rested','directed']) {
    const save=defaultSave();
    save.discoveries[id]={found:true,opened:true,usedAbs:-999,travelerOutcome:outcome};
    const round=normalizeSave(JSON.parse(JSON.stringify(save)));
    assert.equal(round.discoveries[id].travelerOutcome,outcome);
    const f=scene({initial:round.discoveries});
    f.session.handlePoi(id);
    assert.equal(f.messages.at(-1).name,outcome==='helped'?'受助旅人':'旅人路标');
    assert.equal(f.inventory.read().coin,20);
  }
  const s=defaultSave();
  s.discoveries[id]={found:true,opened:true,usedAbs:-999,travelerOutcome:'fake'};
  s.discoveries.traveler_north={found:true,opened:true,usedAbs:-999,travelerOutcome:'helped'};
  const normalized=normalizeSave(s);
  assert.equal(normalized.discoveries[id].travelerOutcome,undefined);
  assert.equal(normalized.discoveries.traveler_north.travelerOutcome,undefined);
  assert.equal(forestTravelerPresentation('directed').kind,'stele');
  assert.equal(forestTravelerPresentation('rested').kind,'stele');
  assert.equal(forestTravelerPresentation('helped').kind,'traveler');
  const facts={point:{kind:'object',id:'poi_'+id,label:POI_BY_ID[id].name},touch:false,guards:()=>0,ink:0};
  assert.equal(playerPrompt({...facts,forestTraveler:'directed'}),'[E] 查看 旅人路标');
  assert.equal(playerPrompt({...facts,forestTraveler:'helped'}),'[E] 交谈 受助旅人');
});

test('choice click hit zones and cancellation priority freeze the world, without implicit E selection', () => {
  assert.equal(travelerChoiceIntent(()=>false,{x:200,y:100}),'help');
  assert.equal(travelerChoiceIntent(()=>false,{x:200,y:165}),'direct');
  assert.equal(travelerChoiceIntent(()=>false,{x:200,y:233}),'later');
  assert.equal(travelerChoiceIntent(k=>k==='e',null),null);
  assert.equal(travelerChoiceIntent(k=>k==='escape'||k==='1',{x:200,y:100}),'later');
  assert.equal(freezesWorld('traveler_choice'),true);
});

test('legacy v6 traveler homecoming migrates prior departures, not a waiting helper; v7 pending choice stays pending', () => {
  for (const outcome of [undefined,'helped','rested','directed']) {
    const save=defaultSave();
    save.version=6;
    save.flags.epilogue=true;
    save.discoveries[id]={found:true,opened:true,usedAbs:-999,travelerOutcome:outcome};
    const migrated=normalizeSave(save);
    assert.equal(migrated.pages.includes('rescued'),outcome==='rested'||outcome==='directed');
    assert.deepEqual(normalizeSave(migrated).pages,migrated.pages);
  }
  const old=defaultSave();old.version=6;old.discoveries[id]={found:true,opened:true,usedAbs:-999};
  assert.deepEqual(normalizeSave(old).pages,['rescued']);
  const next=defaultSave();
  next.flags.epilogue=true;
  next.discoveries[id]={found:true,opened:true,usedAbs:-999};
  assert.deepEqual(normalizeSave(next).pages,[]);
});
