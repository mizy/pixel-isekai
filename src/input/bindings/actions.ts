import type { TouchButtonId } from '../touch/controls';

export type BindingMode =
  'play' | 'dead' | 'shop' | 'panel' | 'anchor' | 'slots' | 'ending' | 'prologue' | 'menu';

export function touchActions(
  id: TouchButtonId,
  mode: BindingMode,
  panelTab: number,
  slots: readonly [string, string, string],
): string[] {
  if (id === 'brush') return mode === 'play' ? ['f'] : [];
  const skillKey = (i: 0 | 1 | 2): string => slots[i];
  if (mode === 'prologue') {
    return id === 'attack' || id === 'skill1' || id === 'skill2' || id === 'skill3' || id === 'interact'
      ? ['e']
      : [];
  }
  // 跳跃靠近普攻便于连按；键盘 R 与空格都保留为独立跳跃键，空格仍兼交互。
  if (id === 'jump') return mode === 'play' ? ['r'] : [];
  if (mode === 'slots') {
    if (id === 'attack') return ['enter'];
    if (id === 'interact' || id === 'pause' || id === 'bag') return ['escape'];
    return [];
  }
  if (mode === 'ending') {
    if (id === 'attack' || id === 'interact') return ['enter'];
    if (id === 'pause' || id === 'bag') return ['escape'];
    return [];
  }
  if (mode === 'play' || mode === 'dead') {
    switch (id) {
      case 'attack':
        return ['j'];
      case 'skill1':
        return [skillKey(0)];
      case 'skill2':
        return [skillKey(1)];
      case 'skill3':
        return [skillKey(2)];
      case 'interact':
        return ['e', 'enter'];
      case 'potion':
        return ['h'];
      case 'bag':
        return ['b'];
      case 'pause':
        return ['escape'];
    }
  }
  switch (id) {
    case 'attack':
      if (mode === 'shop') return ['1'];
      if (mode === 'panel') return panelTab === 0 ? ['r'] : ['enter'];
      if (mode === 'anchor') return ['1'];
      return ['enter'];
    case 'bag':
      if (mode === 'panel') return ['b'];
      return ['escape'];
    case 'pause':
      return ['escape'];
    case 'skill1':
      if (mode === 'shop') return ['2'];
      if (mode === 'panel') return ['q'];
      if (mode === 'anchor') return ['2'];
      return ['enter'];
    case 'skill2':
      if (mode === 'shop') return ['3'];
      if (mode === 'panel') return ['e'];
      if (mode === 'anchor') return ['4'];
      return [];
    case 'skill3':
      if (mode === 'shop') return ['4'];
      if (mode === 'panel') return ['1'];
      return [];
    case 'interact':
      if (mode === 'shop' || mode === 'anchor') return ['escape'];
      if (mode === 'panel') return ['e'];
      return ['e', 'enter'];
    case 'potion':
      if (mode === 'shop') return ['3'];
      if (mode === 'anchor') return ['3'];
      return [];
  }
  return [];
}


/** Same explicit locomotion intent for walking and direction-sensitive skills. */
export function movementVector(down: (key: string) => boolean, axis: Readonly<{ x: number; y: number; mag: number }>) {
  if (axis.mag > 0) return { x: axis.x, y: axis.y };
  return {
    x: Number(down('d') || down('arrowright')) - Number(down('a') || down('arrowleft')),
    y: Number(down('s') || down('arrowdown')) - Number(down('w') || down('arrowup')),
  };
}
