export type Gardener = 'vera' | 'nico';
export type GardenFact = Readonly<{
  plot: string;
  at: number;
  source: 'witness' | 'empty' | Gardener;
}>;
export type GardenHistory = Readonly<{
  trust: number;
  facts: readonly GardenFact[];
  pending?: number;
  result?: 'kept' | 'missed' | 'explained' | 'madeUp';
  settled?: number;
}>;
export type GardenSave = Readonly<{
  clock: number;
  vera: GardenHistory;
  nico: GardenHistory;
  timers: Readonly<Record<string, number>>;
}>;
