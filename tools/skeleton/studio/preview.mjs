import { WebGpuRendererHost } from '../../../src/graphics/index.ts';
import { buildWorldSceneInput, WORLD_ACTOR_SCALE } from '../../../src/scenes/index.ts';
import { origin, masterSize } from './framing.mjs';
import { gameFiles, openPlayback, openRigPlayback } from './playback.mjs';
import { buildRagdoll, simulateRagdoll } from './physics.mjs';

// Same public scene projection as a live actor. The studio owns the tiny scene
// and its clock. It never needs a session, a map change or a save slot.
export function playbackScene(playback, frame, dir) {
  const pose = playback.pose(frame, dir);
  const zoom = playback.zoom / WORLD_ACTOR_SCALE;
  const side = masterSize / zoom;
  const actor = {
    id: 'player',
    kind: 'player',
    type: playback.actorId,
    x: origin.x / zoom,
    y: origin.y / zoom,
    facing: dir,
    animation: { moving: false, animT: 0, attackT: 0, castT: 0, hurtT: 0, flashT: 0, phase: 0 },
  };
  const snapshot = {
    sceneId: 'world',
    tick: Math.floor(frame),
    time: pose.customClip.seconds,
    camera: { x: 0, y: 0 },
    viewport: { width: side, height: side },
    actors: [actor],
    projectiles: [],
  };
  return buildWorldSceneInput(
    {
      mode: 'play',
      sceneGeneration: () => 1,
      sceneSnapshot: () => snapshot,
      world: { visibleTerrainChunks: () => [], visibleDecorations: () => [] },
      dungeon: null,
      heroCell: () => playback.cell,
      heroPose: () => pose,
    },
    { actors: playback.sheets },
  );
}

function paintSkeleton(ctx, rig, time) {
  ctx.clearRect(0, 0, masterSize, masterSize);
  ctx.strokeStyle = '#73ebc5';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const l of simulateRagdoll(rig, time % 2.5)) {
    ctx.beginPath();
    ctx.moveTo(l.x1, l.y1);
    ctx.lineTo(l.x2, l.y2);
    ctx.stroke();
  }
}

export async function showPreview({ renderer, dialog, canvas, controls, project, clip, frame, physics }) {
  let host,
    raf,
    disposed = false;
  const events = new AbortController();
  const { signal } = events;
  const status = controls.querySelector('small');
  const source = controls.querySelector('#motionSource');
  const timeline = dialog.querySelector('#motionTime');
  function stop() {
    if (disposed) return;
    disposed = true;
    events.abort();
    cancelAnimationFrame(raf);
    host?.destroy();
    controls.hidden = true;
    timeline.hidden = true;
    delete status.dataset.backend;
    delete status.dataset.motion;
  }
  // A native close event can arrive after a second visit already began.
  dialog.querySelector('#close').addEventListener('click', stop, { signal, capture: true });
  dialog.addEventListener('cancel', stop, { signal });
  dialog.addEventListener(
    'close',
    () => {
      if (!dialog.open) stop();
    },
    { signal },
  );
  window.addEventListener('pagehide', stop, { signal });
  function play(draw) {
    const start = performance.now();
    function render() {
      if (disposed || !dialog.open || host?.status.phase === 'failed') return;
      draw((performance.now() - start) / 1000);
      raf = requestAnimationFrame(render);
    }
    render();
  }
  canvas.hidden = !physics;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, masterSize, masterSize);
  try {
    if (physics) {
      const rig = buildRagdoll(project, await renderer.sample(project, clip.id, frame));
      play((t) => paintSkeleton(ctx, rig, t));
      return;
    }
    controls.hidden = false;
    status.textContent = '载入骨骼…';
    source.disabled = true;
    source.value = 'rig';
    let dir = project.dir,
      index = 0;
    function direction(value) {
      dir = value;
      for (const b of controls.querySelectorAll('button')) b.classList.toggle('on', b.value === dir);
    }
    direction(dir);
    controls.addEventListener(
      'click',
      (e) => {
        if (e.target.matches('button')) direction(e.target.value);
      },
      { signal },
    );
    const rig = await openRigPlayback(renderer, project, clip.id);
    if (disposed || !dialog.open) return;
    const atlas = await openPlayback(await gameFiles(renderer, project, clip.id));
    if (disposed || !dialog.open) return;
    source.disabled = false;
    let playback = rig;
    const scene = () => playbackScene(playback, index, dir);
    host = WebGpuRendererHost({
      container: canvas.parentElement,
      insertBefore: canvas,
      width: masterSize,
      height: masterSize,
      sceneProvider: scene,
      onStatus(info) {
        if (disposed) return;
        status.dataset.backend = info.actualBackend;
        if (info.phase === 'failed') {
          cancelAnimationFrame(raf);
          timeline.hidden = true;
          source.disabled = true;
        }
        status.textContent =
          info.phase === 'ready'
            ? 'PixiJS 8 · WebGPU'
            : info.phase === 'failed'
              ? 'WebGPU 不可用，请检查设备和浏览器后重新试播'
              : '启动 WebGPU…';
        status.title = info.reason ?? '';
      },
    });
    await host.start();
    if (!host.isReady) return;
    if (disposed || !dialog.open) return;
    const pause = timeline.querySelector('button');
    const seek = timeline.querySelector('input');
    const number = timeline.querySelector('output');
    timeline.hidden = false;
    seek.max = String(clip.frames - 1);
    let paused = false,
      position = frame,
      prev = 0;
    function setPaused(value) {
      paused = value;
      pause.textContent = paused ? '播放' : '暂停';
      if (paused) position = Math.floor(position);
    }
    setPaused(false);
    pause.addEventListener('click', () => setPaused(!paused), { signal });
    seek.addEventListener(
      'input',
      () => {
        position = seek.valueAsNumber;
        setPaused(true);
      },
      { signal },
    );
    let last = -1,
      view,
      backend;
    play((t) => {
      if (!paused) position = (position + (t - prev) * clip.fps) % clip.frames;
      prev = t;
      index = source.value === 'rig' ? position : Math.floor(position);
      const next = source.value === 'rig' ? rig : atlas;
      if (last === index && view === dir && backend === host.status.actualBackend && playback === next)
        return;
      playback = next;
      if (Math.floor(last) !== Math.floor(index)) {
        seek.value = String(Math.floor(index));
        number.value = Math.floor(index) + 1 + ' / ' + clip.frames;
      }
      last = index;
      view = dir;
      backend = host.status.actualBackend;
      if (host.isReady) host.render(scene());

      status.dataset.motion = source.value;
    });
  } catch (error) {
    if (disposed) return;
    stop();
    dialog.close();
    throw error;
  }
}
