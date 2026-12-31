import type { Dir } from '../../data';
export type ArrivalCheckpoint = 'fall'|'bridge'|'after'|'escort'|'guild';
export type ArrivalState = {
  checkpoint: ArrivalCheckpoint;
  t: number;
  hold: number;
  confirm: number;
  hero: { sprint:boolean; stride:number; x:number; y:number; dir:Dir; moving:boolean };
  mira: { x:number; y:number; dir:Dir; moving:boolean };
};
