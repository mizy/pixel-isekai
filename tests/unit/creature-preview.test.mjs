import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { installAtlasProbe } from '../e2e/creature-quality-probe.mjs';
import { observeCreaturePage, withCreaturePreview } from '../../scripts/verify/creature-preview.mjs';

function resources() {
  const events = [];
  const child = Object.assign(new EventEmitter(), {exitCode: 0});
  const browser = {
    process: () => child, wsEndpoint: () => 'local',
    close: () => { events.push('browser'); child.emit('exit'); },
  };
  const server = {
    close: () => events.push('server'),
    httpServer: { closeAllConnections: () => events.push('connections') },
  };
  return { events, browser, child, server, serve: () => server, launch: () => browser,
    connect: endpoint => { assert.equal(endpoint, 'local'); return browser; } };
}

test('creature trials release both resources even when browser shutdown waits on the preview', async () => {
  const fixture = resources();
  let resume;
  fixture.browser.close = () => new Promise(resolve => { resume = resolve; });
  fixture.server.httpServer.closeAllConnections = () => resume();
  assert.equal(await withCreaturePreview(({ browser, server }) => {
    assert.equal(browser, fixture.browser);
    assert.equal(server, fixture.server);
    return 18;
  }, fixture), 18);
  assert.deepEqual(fixture.events, ['server']);
});

test('a failed browser launch or assertion releases its own resources and preserves the failure', async () => {
  const first = resources(), next = resources();
  first.launch = () => { throw Error('launch'); };
  await assert.rejects(withCreaturePreview(assert.fail, first), /launch/);
  assert.deepEqual(first.events, ['server', 'connections']);
  assert.deepEqual(next.events, []);
  await assert.rejects(withCreaturePreview(() => { throw Error('wrong skin'); }, next), /wrong skin/);
  assert.deepEqual(next.events, ['browser', 'server', 'connections']);
});

test('a hanging or failed cleanup never produces a successful trial', async () => {
  const slow = resources(), failed = resources();
  slow.closeTimeout = 10;
  slow.browser.close = () => new Promise(() => {});
  await assert.rejects(withCreaturePreview(() => true, slow), /Failed to close Chrome/);
  assert.deepEqual(slow.events, ['server', 'connections']);
  failed.browser.close = () => { throw Error('disconnect'); };
  await assert.rejects(withCreaturePreview(() => true, failed), /disconnect/);
  assert.deepEqual(failed.events, ['server', 'connections']);
});

test('only the exiting browser releases its log streams, including after connection failure', async () => {
  const fixture = resources(), logs = [];
  fixture.child.stdout = {destroy: () => logs.push('out')};
  fixture.child.stderr = {destroy: () => logs.push('err')};
  fixture.connect = () => { assert.deepEqual(logs, []); throw Error('cannot connect'); };
  await assert.rejects(withCreaturePreview(assert.fail, fixture), /cannot connect/);
  assert.deepEqual(logs, ['out', 'err']);
  assert.equal(fixture.child.listenerCount('exit'), 0);
  assert.deepEqual(fixture.events, ['browser', 'server', 'connections']);
});

test('an unexpected Chrome exit still fails even if all checks passed', async () => {
  const fixture = resources();
  fixture.child.exitCode = 1;
  await assert.rejects(withCreaturePreview(() => true, fixture), /Chrome exited with 1/);
});

test('a corrupted texture must be delivered to each page that tests a fallback', async () => {
  const errors = [];
  for (const requested of [true, false]) {
    const page = new EventEmitter();
    let handler;
    page.route = (glob, route) => {
      assert.equal(glob, '**/rigs/wolf_king-*.png');
      handler = route;
    };
    await observeCreaturePage(page, errors, 'wolf_king');
    if (requested) await handler({fulfill: ({contentType, body}) => {
      assert.equal(contentType, 'image/png');
      assert.equal(body.toString(), 'invalid');
    }});
    assert.deepEqual(errors, []);
    page.emit('close');
  }
  assert.deepEqual(errors, ['No corrupted texture delivered for wolf_king']);
  await assert.rejects(observeCreaturePage(new EventEmitter(), [], '*'), /Invalid creature/);
});

test('only a selected native encounter gets credit for its candidate texture', async t => {
  const previous = process.env.DOT_QUALITY_ATLAS;
  t.after(() => {
    if (previous === undefined) delete process.env.DOT_QUALITY_ATLAS;
    else process.env.DOT_QUALITY_ATLAS = previous;
  });
  const bandit = 'bandit_leader', wolf = 'rift_claw_wolf';
  let deliver;
  const page = {route(pattern, handler) {
    assert.equal(pattern, '**/rigs/bandit_leader-*.png');
    deliver = handler;
  }};
  delete process.env.DOT_QUALITY_ATLAS;
  const normal = await installAtlasProbe(page, bandit, true, false, [wolf]);
  assert.equal(normal(), 0);
  process.env.DOT_QUALITY_ATLAS = fileURLToPath(new URL('../../art-source/creatures/bandit_leader/parts.png', import.meta.url));
  await assert.rejects(installAtlasProbe(page, bandit, true, false, [wolf]), /encounter selection/);
  await assert.rejects(installAtlasProbe(page, bandit, true, wolf), /healthy native/);
  await assert.rejects(installAtlasProbe(page, bandit, false, false), /healthy native/);
  assert.equal(deliver, undefined);
  const requests = await installAtlasProbe(page, bandit, true, false, [wolf, bandit]);
  await assert.rejects(deliver({fulfill() {throw Error('interrupted')}}), /interrupted/);
  assert.equal(requests(), 0);
  await deliver({fulfill({contentType,body}) {
    assert.equal(contentType, 'image/png');
    assert.equal(body.toString('ascii', 1, 4), 'PNG');
  }});
  assert.equal(requests(), 1);
  assert.equal(requests(bandit), 1);
  assert.equal(requests(wolf), 0);
});

test('the browser trial reports page, console and network errors, ignoring successful requests', async () => {
  const errors = [], page = new EventEmitter();
  await observeCreaturePage(page, errors);
  page.emit('response', {status: () => 200});
  page.emit('console', {type: () => 'log'});
  assert.deepEqual(errors, []);
  page.emit('response', {status: () => 404, url: () => 'missing'});
  page.emit('requestfailed', {url: () => 'broken'});
  page.emit('console', {type: () => 'error', text: () => 'console'});
  page.emit('pageerror', Error('page'));
  assert.deepEqual(errors, ['missing', 'broken', 'console', 'page']);
});
