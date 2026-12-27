import assert from 'node:assert/strict';

// Same browser task as publication, before another RAF can install a listener.
export async function verifyFirstImpact(page) {
  for (const mode of ['new', 'load', 'revisit', 'abandon']) {
    const result = await page.evaluate(async mode => {
      const u = window.__pixelIsekai, g = u.game;
      const old = g.combatEvents;
      g.debugNewGame(0, true);
      if (mode === 'load' && (!g.saveNow() || !g.loadSlot(0))) throw Error('Unable to reload');
      if (mode === 'revisit') { g.debugEnterDungeon(); g.debugExitDungeon(); }
      const before = u.diagnostics().subscriptions;
      g.debugWarp(200, 200);
      g.monsters = [];
      g.player.dir = 'right';
      const m = g.debugSpawnMonster('goblin', 30, 0, 500);
      g.actions.lock(m);
      const events = [];
      const off = g.onFireHit(e => events.push(e.damage));
      window.draws = 0;
      g.castFireball();
      for (let i = 0; i < 12; i++) g.updateProjectiles(1 / 60);
      off();
      if (mode === 'abandon') g.debugNewGame(1, true);
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
      return { before, old: old.listenerCount(), events, hp: m.hp,
        drawn: window.draws > 0, after: u.diagnostics().subscriptions };
    }, mode);
    assert.deepEqual(result, {
      before: 1, old: 0, events: [7], hp: 493, drawn: mode !== 'abandon', after: 1,
    }, mode);
    console.log('PASS synchronous impact', mode, result);
  }
}
