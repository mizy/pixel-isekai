import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';

const { createConversation } = await load('dialogue');
const { createWorldClock, nightFactorAt } = await load('world');

test('each world owns time and only simulation steps count towards midnight', () => {
  const a = createWorldClock(),
    b = createWorldClock();
  a.set(2, 23.5);
  assert.equal(a.advance(7), 1);
  assert.deepEqual([a.day(), a.hours(), a.absolute()], [3, 0, 48]);
  assert.equal(a.advance(-2), 0);
  assert.equal(a.advance(NaN), 0);
  assert.equal(a.absolute(), 48);
  assert.equal(b.absolute(), 20);
  assert.throws(() => b.set(3, NaN), RangeError);
  assert.equal(b.absolute(), 20);
  assert.deepEqual([5, 6, 7, 18, 19.5, 21, -1].map(nightFactorAt), [1, 0.5, 0, 0, 0.5, 1, 1]);
});

test('dialogue completion is consumed once, after the caller has closed the previous line', () => {
  const a = createConversation(),
    b = createConversation();
  let completed = 0;
  const lines = [{ speaker: '镇民', text: '你好' }];
  a.open(lines, () => {
    completed++;
    a.open([{ speaker: '同伴', text: '走吧' }]);
  });
  lines[0].text = 'changed';
  assert.equal(a.read().lines[0].text, '你好');
  assert.throws(() => {
    a.read().index = 1;
  }, TypeError);
  assert.equal(b.read(), null);
  assert.equal(a.advance(0, 'next').closed, false);
  assert.equal(a.advance(0, 'next').closed, true);
  const done = a.close();
  assert.equal(a.close(), undefined);
  assert.equal(a.advance(1, 'next'), null);
  done();
  assert.equal(completed, 1);
  assert.equal(a.read().lines[0].speaker, '同伴');
  a.open(lines, () => completed++);
  a.close();
  assert.equal(completed, 1);
});

test('replacing dialogue cancels stale completion and invalid seeks leave the cursor unchanged', () => {
  const c = createConversation();
  c.open([{ text: 'a' }], () => assert.fail('cancelled dialogue ran'));
  c.open([{ text: 'b' }]);
  const old = c.read();
  assert.equal(c.seek(2, 1), false);
  assert.equal(c.seek(0, -1), false);
  assert.equal(c.read(), old);
  assert.equal(c.close(), undefined);
});

test('application cancellation discards completion, while normal completion may open another scene', async () => {
  const { runnerImport } = await import('vite');
  const { resolve } = await import('node:path');
  const { createMenus } = (
    await runnerImport(resolve('src/application/sessions/menus.ts'), { configFile: false })
  ).module;
  const conversation = createConversation();
  const session = {
    mode: 'play',
    conversation,
    get dialogue() {
      return conversation.read();
    },
    input: { takeClick: () => false },
    pressed: (key) => key === 'e',
    ...(await runnerImport(resolve('src/application/sessions/initialActors.ts'), { configFile: false }))
      .module.createPlayerRuntime((await load('memory')).createCpuArena(512)).reset({ x: 0, y: 0 }),
    audio: { play() {} },
  };
  Object.assign(
    session,
    createMenus(session, () => false),
    { updateWorldAmbient() {} },
  );
  const lines = [{ speaker: '公会', text: '欢迎' }];
  session.openDialogue(lines, () => assert.fail('cancelled'));
  session.closeDialogue(false);
  assert.equal(session.dialogue, null);
  let times = 0;
  session.openDialogue(lines, () => {
    times++;
    assert.equal(session.mode, 'play');
    assert.equal(session.dialogue, null);
    session.openShop('mira');
  });
  session.updateDialogue(1);
  assert.equal(session.mode, 'shop');
  assert.equal(session.player.invulnT, 2);
  assert.equal(times, 1);
  assert.equal(conversation.close(), undefined);
});
