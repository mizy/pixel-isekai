import assert from 'node:assert/strict';

// Runs in Playwright, with real project art and real transparent pixels.
export async function reviewStudioFrames(courier) {
  const { createRenderer } = await import('/tools/skeleton/studio/render.mjs');
  const { alphaBounds } = await import('/tools/skeleton/studio/framing.mjs');
  const { createProject, describeCommands, applyCommands } =
    await import('/tools/skeleton/studio/project.mjs');
  const { gameFiles, openPlayback, openRigPlayback } = await import('/tools/skeleton/studio/playback.mjs');
  const { playbackScene } = await import('/tools/skeleton/studio/preview.mjs');
  const { sampleActorRig } = await import('/src/animation/index.ts');
  const renderer = await createRenderer();
  const spec = describeCommands();
  let checked = 0,
    jumps = 0,
    scaled = 0,
    runtime = 0,
    worst = 0,
    liveWorst = 0;
  for (const cell of [...spec.cell, 'courier']) {
    for (const weapon of spec.weapon) {
      const base = cell === 'courier' ? courier : { ...createProject(), cell };
      const p = applyCommands(base, [{ op: 'character', weapon }]);
      for (const clip of p.clips) {
        let scale = null;
        for (const dir of ['down', 'right', 'up']) {
          for (let i = 0; i < clip.frames; i++) {
            const info = [cell, weapon, clip.id, dir, i].join('/');
            const { canvas, joints, scale: factor } = await renderer.sample(p, clip.id, i, dir);
            const { data } = canvas.getContext('2d').getImageData(0, 0, 128, 128);
            const box = alphaBounds(data, 128, 128);
            if (!box || box.left <= 0 || box.top <= 0 || box.right >= 128 || box.bottom >= 128)
              throw Error('Blank or clipped ' + info);
            for (const { x, y } of Object.values(joints)) {
              if (!(x >= 0 && y >= 0 && x < 128 && y < 128)) throw Error('Invalid joint ' + info);
            }
            scale ??= factor;
            if (scale !== factor || factor <= 0 || factor > 1) throw Error('Unstable scale ' + info);
            if (clip.base === 'jump') jumps++;
            if (factor < 1) scaled++;
            checked++;
          }
        }
      }
    }
  }
  for (const clip of courier.clips) {
    const action = clip.id;
    const playback = await openPlayback(await gameFiles(renderer, courier, action));
    const live = await openRigPlayback(renderer, courier, action);
    if (playback.zoom !== live.zoom) throw Error('Editor zoom mismatch ' + action);
    for (const dir of ['down', 'right', 'up', 'left']) {
      for (let frame = 0; frame < clip.frames; frame++) {
        const sample = await renderer.sample(courier, action, frame, dir);
        const articulated = sampleActorRig(live.sheets, live.cell, live.pose(frame, dir), { x: 0, y: 0 }, 1);
        const layers = articulated?.live?.layers;
        if (!layers || !layers.find((l) => l.name === 'lamp')) throw Error('Missing bound lamp ' + action);
        const parts = playbackScene(live, frame, dir).sprites.filter((s) => s.id.startsWith('player:body:'));
        if (
          parts.length !== layers.length ||
          !parts.every((s) => s.texture.source === articulated.live.sheet && s.mirrorX === (dir === 'left'))
        )
          throw Error('Wrong skeletal scene ' + [action, dir, frame]);
        const rig = sampleActorRig(
          playback.sheets,
          playback.cell,
          playback.pose(frame, dir),
          { x: 0, y: 0 },
          1,
        );
        const scene = playbackScene(playback, frame, dir);
        const sprite = scene?.sprites.find((s) => s.id === 'player');
        const atlas = sprite?.texture.frame;
        if (!atlas || atlas.x !== 96 * frame || sprite.mirrorX !== (dir === 'left'))
          throw Error('Wrong scene frame');
        const expected = sample.joints;
        for (const k of ['nearHand', 'farHand', 'cast']) {
          const livePoint = articulated.attachment(k);
          const error = Math.hypot(
            livePoint.x * live.zoom + 64 - expected[k].x,
            livePoint.y * live.zoom + 103 - expected[k].y,
          );
          if (!(error < 1e-6) || livePoint.fallback)
            throw Error('Live joint drift ' + [action, dir, frame, k, error]);
          liveWorst = Math.max(liveWorst, error);
          const p = rig.attachment(k);
          const projectedX = p.x * playback.zoom + 64,
            projectedY = p.y * playback.zoom + 103;
          const delta = Math.hypot(projectedX - expected[k].x, projectedY - expected[k].y);
          if (!(delta < 1.5) || p.fallback) throw Error('Attachment drift ' + [action, dir, frame, k, delta]);
          worst = Math.max(worst, delta);
        }
        runtime++;
      }
    }
  }
  return { checked, jumps, scaled, runtime, maxAttachmentErrorPx: worst, maxRigErrorPx: liveWorst };
}

export async function reviewPreview(page, dir, mode) {
  const backend = page.locator('#backend[data-backend="' + mode + '"]');
  if (mode === 'webgpu')
    await page.evaluate(() => {
      const copy = GPUQueue.prototype.copyExternalImageToTexture;
      let uploads = 0,
        rigUploads = 0;
      GPUQueue.prototype.copyExternalImageToTexture = function (input, ...args) {
        if (input.source.width === 1920 && input.source.height === 288) uploads++;
        if (input.source.height > 156 && input.source.height < 288 && input.source.width >= 720) rigUploads++;
        return copy.call(this, input, ...args);
      };
      window.finishStudioAudit = () => {
        GPUQueue.prototype.copyExternalImageToTexture = copy;
        delete window.finishStudioAudit;
        return { atlas: uploads, rig: rigUploads };
      };
    });
  await page.click('#game');
  await backend.waitFor({ timeout: 15000 });
  const viewport = page.locator(mode === 'webgpu' ? '#game-canvas-webgpu' : '#preview');
  await viewport.waitFor();
  await page.waitForSelector('#backend[data-motion=rig]');
  await page.locator('#seekMotion').fill('2');
  await page.locator('#seekMotion').fill('6');
  await page.waitForFunction(() => document.querySelector('#motionFrame').value === '7 / 20');
  assert.equal(await page.locator('#pauseMotion').innerText(), '播放');
  assert.equal(await page.locator('#game-canvas-webgpu').count(), mode === 'webgpu' ? 1 : 0);
  await page.screenshot({ path: dir + (mode === 'webgpu' ? '/game.png' : '/canvas.png') });
  for (const source of ['rig', 'atlas']) {
    const frames = new Set();
    await page.selectOption('#motionSource', source);
    await page.waitForSelector('#backend[data-motion=' + source + ']');
    assert.equal(await page.locator('#seekMotion').inputValue(), '6');
    for (const direction of ['right', 'up', 'left', 'down']) {
      await page.click('#previewControls [value="' + direction + '"]');
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      );
      frames.add((await viewport.screenshot()).toString('base64'));
    }
    assert.equal(frames.size, 4);
  }
  await page.selectOption('#motionSource', 'rig');
  await page.waitForSelector('#backend[data-motion=rig]');
  await page.click('#pauseMotion');
  await page.waitForFunction(() => document.querySelector('#motionFrame').value !== '7 / 20');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#game-canvas-webgpu', { state: 'detached' });
  await page.waitForSelector('#backend[data-backend]', { state: 'detached' });
  if (mode === 'webgpu') {
    const uploads = await page.evaluate(() => window.finishStudioAudit());
    assert.deepEqual(uploads, { atlas: 1, rig: 1 });
    return uploads;
  }
  return 0;
}
