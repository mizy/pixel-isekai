import type { PanelInput } from '../../ui';
import type { PlayState } from './state';

export function panelInput(session: Pick<PlayState, 'input' | 'pressed'>): PanelInput {
  return { click: session.input.takeClick(), pressed: (key) => session.pressed(key) };
}
