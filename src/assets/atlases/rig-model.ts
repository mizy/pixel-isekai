import type { Dir, WeaponId } from '../../data';
import type { HumanoidSkin } from './hero-parts';

/** Authored coordinates are pixels in the 86 px wide reference pose, y down. */
export type RigView = Exclude<Dir, 'left'>;
export type RigTransform = Readonly<{ x: number; y: number; angle: number }>;
export type RigBinding = RigTransform &
  Readonly<{
    pivotX: number;
    pivotY: number;
    order?: 'auto' | 'back' | 'front';
    hidden?: boolean;
  }>;
export type RigRegion = Readonly<{ x: number; y: number; width: number; height: number }>;
export type RigBone<T = RigRegion> = RigBinding &
  Readonly<{
    id: string;
    parent: string | null;
    image?: T;
    views?: Readonly<Partial<Record<RigView, Partial<RigBinding>>>>;
  }>;
export type RigKey = RigTransform & Readonly<{ bone: string; frame: number; view?: RigView | 'se' | 'ne' | 'sw' | 'nw' }>;
export type RigMotion = Readonly<{
  id: string;
  base:
    | 'strike1'
    | 'strike2'
    | 'strike3'
    | 'idle'
    | 'walk'
    | 'run'
    | 'dash'
    | 'guard'
    | 'dodge'
    | 'cast'
    | 'jump';
  fps: number;
  frames: number;
  loop: boolean;
  keys: readonly RigKey[];
}>;
/** Image regions in a file are relative to the optional parts PNG. */
export type ActorRigSource = Readonly<{
  version: 1;
  actorId: string;
  cell: number;
  baseCell: number;
  weapon: WeaponId | 'none';
  resident: boolean;
  image?: string;
  bones: readonly RigBone[];
  clips: readonly RigMotion[];
}>;
/** Loaded regions address the combined sheet. No data URLs, editor state or playback clocks. */
export type BoundActorRig = Readonly<{
  actorId: string;
  cell: number;
  resident: boolean;
  weapon: WeaponId | 'none';
  skin: HumanoidSkin;
  bones: readonly RigBone[];
  motion: (id: string) => RigMotion | undefined;
}>;
export type ActorRigLibrary = Readonly<{
  find: (cell: number) => BoundActorRig | undefined;
  residentCell: (actorId: string) => number | undefined;
}>;
