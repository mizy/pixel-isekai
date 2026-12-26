import type { Change } from '../settlements/settle';
import { createTrade, createShopMenu, createForgeMenu } from './trade';
import { createDialoguePlayback } from './dialoguePlayback';
import { createCamera, createMenuEnvironment, createWorldAmbient } from './menuEnvironment';
import { createPauseMenu } from './pauseMenu';
import { createRevival } from './revival';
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
  return {
    ...createTrade(session, commit),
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
