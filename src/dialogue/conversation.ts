import type { DialogueLine } from '../data';
import { advanceDialogue } from './cursor';

type View = Readonly<{ lines: readonly Readonly<DialogueLine>[]; index: number; charT: number }>;

/** The caller executes completion only after it has restored play mode. */
export function createConversation() {
  let current: View | null = null;
  let completion: (() => void) | undefined;

  function open(lines: readonly DialogueLine[], onDone?: () => void) {
    current = Object.freeze({
      lines: Object.freeze(lines.map((line) => Object.freeze({ ...line }))),
      index: 0,
      charT: 0,
    });
    completion = onDone;
  }
  function close() {
    const action = completion;
    current = null;
    completion = undefined;
    return action;
  }
  function seek(index: number, charT: number) {
    if (
      !current ||
      !Number.isSafeInteger(index) ||
      !current.lines[index] ||
      !Number.isFinite(charT) ||
      charT < 0
    )
      return false;
    current = Object.freeze({ lines: current.lines, index, charT });
    return true;
  }
  function advance(dt: number, input: 'next' | 'complete' | 'wait') {
    if (!current || !Number.isFinite(dt) || dt < 0) return null;
    const next = advanceDialogue(current, dt, input);
    if (!next.closed) seek(next.index, next.charT);
    return next;
  }
  return Object.freeze({ open, read: () => current, advance, close, seek });
}
