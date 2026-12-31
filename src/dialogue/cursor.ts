import type { DialogueLine } from '../data';
interface Cursor {
  readonly lines: readonly DialogueLine[];
  readonly index: number;
  readonly charT: number;
}
export function advanceDialogue(cursor: Cursor, dt: number, input: 'next' | 'complete' | 'wait') {
  const { index, lines } = cursor;
  const line = lines[index];
  if (!line) return { index, charT: 0, closed: true, sound: false };
  const duration = line.text.length / 36;
  const charT = cursor.charT + dt;
  if (input !== 'wait' && charT < duration) return { index, charT: duration, closed: false, sound: true };
  if (input !== 'next' && !(line.lesson && charT >= line.lesson.duration)) return { index, charT, closed: false, sound: false };
  if (index + 1 < lines.length) return { index: index + 1, charT: 0, closed: false, sound: true };
  return { index, charT, closed: true, sound: false };
}
