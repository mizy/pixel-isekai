import { present } from './battleFeedback';
import type { DialogueLine } from '../../data';
import { dialogueIntent } from '../../ui';
import type { PlayState } from './state';

export function createDialoguePlayback(
  session: Pick<
    PlayState,
    | 'conversation'
    | 'mode'
    | 'motion'
    | 'audio'
    | 'updateWorldAmbient'
    | 'pressed'
    | 'input'
    | 'cutsceneFlash'
  >,
) {
  function openDialogue(lines: readonly DialogueLine[], onDone?: () => void): void {
    session.conversation.open(lines, onDone);
    session.mode = 'dialogue';
    session.motion.stop();
    present(() => session.audio.play('dialog'));
  }

  function updateDialogue(dt: number): void {
    if (session.mode !== 'dialogue') return;
    session.updateWorldAmbient(dt);
    const dialogue = session.conversation.read();
    if (!dialogue) {
      session.mode = 'play';
      return;
    }
    const lesson = dialogue.lines[dialogue.index]?.lesson;
    if (lesson?.cuts.some(([, , start, duration]) => {
      const hit = start + duration / 2;
      return dialogue.charT < hit && dialogue.charT + dt >= hit;
    })) present(() => session.audio.play('slash'));
    const intent = dialogueIntent((key) => session.pressed(key), () => !!session.input.takeClick());
    const next = session.conversation.advance(dt, intent);
    if (!next) return;
    if (next.sound) present(() => session.audio.play('dialog'));
    if (next.closed) closeDialogue(true);
  }

  function closeDialogue(runDone: boolean): void {
    if (!session.conversation.read()) return;
    const done = session.conversation.close();
    session.mode = 'play';
    session.cutsceneFlash = false;
    // L7：对话结束给 2 秒免战缓冲，避免刚关闭对话框就被贴脸魔物偷袭
    session.motion.protect(2);
    present(() => session.audio.play('dialog'));
    if (runDone) done?.();
  }

  return { openDialogue, updateDialogue, closeDialogue };
}
