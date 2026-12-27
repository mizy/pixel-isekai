import { releaseAll } from './cleanup';
import { validSlot } from '../../saves';
import type { PressIntent } from '../../input';
import type { Game } from './game';
import type { createSession } from './session';

type Run = Readonly<{ game: Game; runtime: ReturnType<typeof createSession<PressIntent>> }>;

function release({ game, runtime }: Run) {
  releaseAll('Run cleanup failed', game.dispose, () => game.audio.dispose(), runtime.dispose);
}

/** Construct and restore in isolation. Only a prepared run can take over shared inputs. */
export function ownRuns<T extends Run>(first: T, create: () => T, activate: (next: T) => void) {
  let current = first;
  let closed = false;
  let replacing = false;

  function bind(owner: T) {
    const game = owner.game;
    function replace(prepare: (candidate: Game) => boolean) {
      if (closed || replacing || current !== owner || !game.saveImport.active()) return false;
      replacing = true;
      let next: T | undefined;
      try {
        next = create();
        if (!prepare(next.game)) {
          game.slotMsg = next.game.slotMsg;
          return false;
        }
        if (closed) return false;
        bind(next);
        current = next;
        try {
          release(owner);
        } catch (error) {
          // The old run is already revoked. A cleanup fault cannot roll back
          // a prepared replacement or abort the next animation frame.
          console.error(error);
        }
        if (closed) return false;
        activate(next);
        return true;
      } finally {
        replacing = false;
        if (next && next !== current) release(next);
      }
    }
    // These are the external entry points. During preparation the unpublished
    // candidate still has its own local initialization commands.
    game.startNewGame = (slot) => {
      if (!validSlot(slot)) return;
      replace(candidate => {
        candidate.startNewGame(slot);
        return candidate.mode === 'prologue';
      });
    };
    game.debugNewGame = (slot = 0, skip = false) => {
      if (!validSlot(slot)) return;
      replace(candidate => {
        candidate.debugNewGame(slot, skip);
        return candidate.mode === (skip ? 'play' : 'prologue');
      });
    };
    game.loadSlot = (slot) => {
      if (!validSlot(slot)) return false;
      try {
        return replace(candidate => candidate.loadSlot(slot));
      } catch (error) {
        if (current !== owner) throw error;
        game.slotMsg = '读取失败：' + String(error);
        return false;
      }
    };
    game.applySave = (data) => {
      if (!validSlot(data.slot)) return;
      replace(candidate => {
        candidate.applySave(data);
        candidate.mode = game.mode;
        return true;
      });
    };
    game.resetRun = (extra = 0) => replace(candidate => candidate.resetRun(extra));
  }
  bind(first);
  return Object.freeze({
    current: () => current,
    dispose() {
      if (closed) return;
      closed = true;
      release(current);
    },
  });
}
