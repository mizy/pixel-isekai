import type { PlayState } from './state';
import type { Monster } from '../../data';

// Combat does not own a map, inventory, save file or input device. Both the
// adventure and a detached participant supply just these capabilities.
type Services = {
  equipment: Pick<PlayState['equipment'], 'sword' | 'offhand' | 'sheathed' | 'kit' | 'boots' | 'tone'>;
  audio: Pick<PlayState['audio'], 'play' | 'battle'>;
  input: Pick<PlayState['input'], 'axis' | 'isSprinting'> & Partial<Pick<PlayState['input'],'cancelEpoch'>>;
  entities: Pick<PlayState['entities'], 'volleyOf' | 'spawnProjectiles' | 'canSpawnProjectiles' | 'reserveFire'> & {
    monsterActions(
      m: Monster,
    ): Pick<NonNullable<ReturnType<PlayState['entities']['monsterActions']>>, 'rewrite'|'parried'> | null;
  };
  story: { tryRewrite(): void };
  flight: Pick<PlayState['flight'], 'append' | 'retain'>;
  pages?: { relics: Pick<PlayState['pages']['relics'], 'canSplit' | 'split' | 'capture'> };
  rng: Pick<PlayState['rng'], 'combat' | 'effects'>;
};
export type FighterPort<K extends keyof PlayState> = Readonly<
  Pick<PlayState, Exclude<K, keyof Services>> & Pick<Services, Extract<K, keyof Services>>
>;
