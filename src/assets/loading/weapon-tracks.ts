import tracks from '../atlases/weapon-tracks.json';

// Only decode the selected clip. Its playback instance owns the sampled frame cache.
export function weaponTrack(form: string, stage: number, view: string): readonly number[][][] {
  const index: Readonly<Record<string, readonly number[]>> = tracks.index;
  const sequence: readonly Readonly<Record<string, string>>[] = tracks.encoded;
  const encoded = sequence[index[form]?.[stage]]?.[view];
  if (!encoded) throw Error('未登记武器动作 ' + form + '/' + stage + '/' + view);
  return JSON.parse(encoded);
}
