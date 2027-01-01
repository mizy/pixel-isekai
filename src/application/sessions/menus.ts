import { sessionPort } from './ports';
import type { Change } from '../settlements/settle';
import { createTrade, createShopMenu, createForgeMenu } from './trade';
import { createDialoguePlayback } from './dialoguePlayback';
import { createCamera, createMenuEnvironment, createWorldAmbient } from './menuEnvironment';
import { createPauseMenu } from './pauseMenu';
import { createRevival } from './revival';
export const menusPort = sessionPort(
  ['chronicle','sceneGeneration','areas', 'discardValley', 'inDungeon', 'dungeon', 'quest', 'occupation', 'equipment', 'hasAdventurerOutfit', 'levels', 'ownedWeapons',
    'rng', 'deferUntilStable', 'gear', 'inventory', 'quests', 'strongholds', 'audio', 'saveNow', 'side', 'items',
    'motion', 'input', 'pressed','submitTrade', 'transact', 'forgeSel', 'focus', 'economy', 'weaponDef', 'pendingSkill', 'jump', 'dash',
    'conversation', 'updateWorldAmbient', 'pauseSel', 'addToast', 'backToTitle', 'actions',
    'flight', 'world', 'jBuffered', 'projectiles', 'lockT', 'story', 'resetScene', 'vitals',
    'resetDungeonMonsters', 'camToPlayer', 'setThought', 'camera', 'player', 'floaters',
    'toasts', 'particles', 'arcFx'],
  ['mapVisible', 'shopNpc', 'shopMsg', 'mode', 'forgeMsg', 'cutsceneFlash', 'pauseConfirm', 'deathT', 'reviveFxT', 'deathInDungeon', 'fadeIn', 'panelMsg', 'panelMsgT',
    'thought', 'glitchT'],
);

export function createMenus(
  session: Parameters<typeof createTrade>[0] &
    Parameters<typeof createShopMenu>[0] &
    Parameters<typeof createForgeMenu>[0] &
    Parameters<typeof createDialoguePlayback>[0] &
    Parameters<typeof createPauseMenu>[0] &
    Parameters<typeof createRevival>[0] &
    Parameters<typeof createCamera>[0] &
    Parameters<typeof createMenuEnvironment>[0] &
    Parameters<typeof createWorldAmbient>[0],
  commit: (changes: readonly Change[]) => boolean,
) {
  const trade = createTrade(session, commit);
  const transact: typeof trade.transact = (action, anchorId) => {
    if (action.kind === 'forge' || action.kind === 'temper') return '装备仅可购买或从魔物掉落获得';
    return trade.transact(action, anchorId);
  };
  return {
    ...trade, transact,
    ...createShopMenu(session),
    ...createForgeMenu(session),
    ...createDialoguePlayback(session),
    ...createPauseMenu(session),
    ...createRevival(session),
    ...createCamera(session),
    ...createMenuEnvironment(session),
    ...createWorldAmbient(session),
  };
}
