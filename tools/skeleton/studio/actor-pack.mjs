import { gameTarget, applyCommands } from './project.mjs';
import { gamePack } from './playback.mjs';
import { zipFiles } from './pack.mjs';
import { saveFile } from './art-kit.mjs';

// Each visit owns one export. Closing while baking cancels between clips and
// suppresses both the pending download and any late edits of the project.
export function openActorPack(dialog, renderer, project, commit) {
  if (dialog.open) return;
  const form = dialog.querySelector('form');
  const status = form.querySelector('output');
  const { actorId, cell } = form.elements;
  const initial = gameTarget(project);
  actorId.value = initial.actorId;
  cell.value = initial.cell;
  const count = project.clips.length;
  status.textContent = count + ' 个动作 · 实时骨骼、烘焙图集与源项目';
  const owner = new AbortController();
  const editable = [actorId, cell, ...form.querySelectorAll('button[value]')];
  function busy(value) {
    for (const e of editable) e.disabled = value;
  }
  busy(false);
  function dispose() {
    owner.abort();
    form.onsubmit = null;
  }
  function finish() {
    dispose();
    dialog.close();
  }
  // The native close event is queued. A new export may already own the
  // dialog when that event arrives, so remove this visit's handlers now.
  dialog.addEventListener(
    'close',
    () => {
      if (!dialog.open) dispose();
    },
    { signal: owner.signal },
  );
  dialog.addEventListener('cancel', dispose, { signal: owner.signal });
  form.querySelector('#packCancel').addEventListener('click', finish, { signal: owner.signal });
  const current = () => dialog.open && !owner.signal.aborted;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (actorId.disabled) return;
    const target = { actorId: actorId.value.trim(), cell: cell.valueAsNumber };
    try {
      const next = applyCommands(project, [{ op: 'target', ...target }]);
      if (e.submitter?.value === 'export') {
        busy(true);
        const { files } = await gamePack(renderer, next, async (clip, index) => {
          status.textContent = index + 1 + ' / ' + count + ' · ' + clip.name;
          await new Promise((resolve) => setTimeout(resolve, 0));
          owner.signal.throwIfAborted();
        });
        if (!current()) return;
        saveFile(zipFiles(files), target.actorId + '.zip');
      }
      if (!project.target || target.actorId !== initial.actorId || target.cell !== initial.cell) commit(next);
      finish();
    } catch (err) {
      if (!current()) return;
      status.textContent = err.message;
      busy(false);
    }
  };
  dialog.showModal();
}
