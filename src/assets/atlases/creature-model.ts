import type { RigMotion, RigView, RigRegion } from './rig-model';
import type { CreatureId } from '../../data';
type Point = Readonly<{ x: number; y: number }>;
type Joint = Point &
  Readonly<{ id: string; parent: string | null; angle: number; z: number; part?: string; flip?: boolean }>;
type Part = RigRegion & Readonly<{ pivotX: number; pivotY: number }>;
type Clip = Omit<RigMotion, 'base'>;
export type CreatureRig = Readonly<{
  version: 1;
  density: number;
  parts: Readonly<Record<string, Part>>;
  views: Readonly<Record<RigView, readonly Joint[]> & Partial<Record<'se' | 'ne' | 'sw' | 'nw', readonly Joint[]>>>;
  clips: readonly Clip[];
  // Two equal links authored along +X, with a terminal marker.
  reach?: Readonly<{ base: string; mid: string; tip: string; span: number; preview: number }>;
}>;
export type CreatureSkin = Readonly<{ rig: CreatureRig; image: HTMLImageElement; kind: CreatureId }>;
