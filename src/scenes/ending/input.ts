import { W } from '../../data';
import { ENDING_UI } from '../../ui';

export function endingButton(click: Readonly<{ x: number; y: number }> | null): 0 | 1 | null {
  const { btnW, btnGap, btnY, btnH } = ENDING_UI;
  if (!click || !(click.y >= btnY && click.y <= btnY + btnH)) return null;
  const left = (W - 2 * btnW - btnGap) / 2;
  for (const i of [0, 1] as const) {
    const x = left + i * (btnW + btnGap);
    if (click.x >= x && click.x <= x + btnW) return i;
  }
  return null;
}

export function endingKeys(pressed: (key: string) => boolean) {
  return {
    toggle:
      pressed('a') ||
      pressed('arrowleft') ||
      pressed('d') ||
      pressed('arrowright'),
    confirm: pressed('enter') || pressed('space') || pressed('e'),
    cancel: pressed('escape'),
  } as const;
}
