import { COLOR } from '../../data';
import { pauseIntent } from '../../ui';
import { panelInput } from './menuInput';
import type { PlayState } from './state';

export function createPauseMenu(
  session: Pick<
    PlayState,
    | 'chronicle'
    | 'input'
    | 'pressed'
    | 'mode'
    | 'focus'
    | 'mapVisible'
    | 'pauseSel'
    | 'pauseConfirm'
    | 'audio'
    | 'backToTitle'
    | 'addToast'
  >,
) {
  function updatePause(): void {
    if (session.mode !== 'pause') return;
    const book=session.chronicle?.read();
    const result = pauseIntent({ book,sel: session.pauseSel, confirm: session.pauseConfirm }, panelInput(session));
    session.focus.select('pause', result.action === 'resume' ? 0 : result.sel);
    session.pauseConfirm = result.confirm;
    for (let i = 0; i < result.moves; i++) session.audio.play('menu');
    if(result.action==='history'){
      session.chronicle.turn(Infinity);
      session.audio.play('menu');
    }else if(book){
      if(result.action==='closeBook')session.chronicle.turn(null);
      if(result.action==='previous')session.chronicle.turn(book.page-1);
      if(result.action==='next')session.chronicle.turn(book.page+1);
    }else if (result.action === 'bag') {
      session.focus.select('panel', 0);
      session.mode = 'panel';
      session.audio.play('menu');
    } else if (result.action === 'map') {
      session.mapVisible = !session.mapVisible;
      session.audio.play('menu');
    } else if (result.action === 'title') {
      session.backToTitle();
      if (session.mode !== 'pause') session.focus.select('pause', 0);
    } else if (result.action === 'audio') {
      const on = session.audio.toggle();
      session.audio.play('menu');
      if (on) session.addToast('音效已开启', COLOR.cyan);
    } else if (result.action) {
      session.mode = result.action === 'resume' ? 'play' : 'help';
      session.audio.play('menu');
    }
  }

  return { updatePause };
}
