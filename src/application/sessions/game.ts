import type { SessionCommands } from './commands';
import type { Input } from '../../input';
import { type Assets } from '../../assets';
import type { createSession } from './session';
import { createWorld } from '../../world';
import { createActorPainting } from './actorPainting';
import { createAnchorActions } from './anchorActions';
import { createAttackResolution } from './attackResolution';
import { createBattleControls } from './battleControls';
import { createBattlePainting } from './battlePainting';
import { createControls } from './controls';
import { createDungeonEncounter } from './dungeonEncounter';
import { createDungeonPainting } from './dungeonPainting';
import { createExploration } from './exploration';
import { createInjuryAndLoot } from './injuryAndLoot';
import { createInteraction } from './interaction';
import { createInventoryMenu } from './inventoryMenu';
import { createLandmarkInteraction } from './landmarkInteraction';
import { createMonsterActivity } from './monsterActivity';
import { createMovement } from './movement';
import { createNewAdventure } from './newAdventure';
import { createNightTides } from './nightTides';
import { createNpcActivity } from './npcActivity';
import { createPlayerCreation } from './playerCreation';
import { createPlayerPanels } from './playerPanels';
import { createPlaytestControls } from './playtestControls';
import { createQuestGuide } from './questGuide';
import { createSaveSlots } from './saveSlots';
import { createScenePainting } from './scenePainting';
import { createSceneQueries } from './sceneQueries';
import { createSettlementPainting } from './settlementPainting';
import { createShopsAndRest } from './shopsAndRest';
import { createSkillPhases } from './skillPhases';
import { initialState, type PlayState } from './state';
import { createStoryTransitions } from './storyTransitions';
import { createTitleMenu } from './titleMenu';
import { createTownDialogue } from './townDialogue';
export type Game = PlayState;
export function Game(
  assets: Assets,
  ctx: CanvasRenderingContext2D,
  input: Input,
  runtime: ReturnType<typeof createSession<never>>,
): Game {
  const session: PlayState = initialState(
    assets,
    ctx,
    createWorld(assets.tileset, assets.env, assets),
    input,
    runtime.arena,
    () => session,
  ) as PlayState;
  const commands = {
    ...createSceneQueries(session),
    ...createPlayerCreation(session),
    ...createNewAdventure(session),
    ...createTitleMenu(session),
    ...createStoryTransitions(session),
    ...createSaveSlots(session),
    ...createControls(session),
    ...createInventoryMenu(session),
    ...createAnchorActions(session),
    ...createShopsAndRest(session, runtime.commit),
    ...createBattleControls(session),
    ...createSkillPhases(session),
    ...createMovement(session),
    ...createNpcActivity(session),
    ...createMonsterActivity(session),
    ...createAttackResolution(session),
    ...createInjuryAndLoot(session),
    ...createInteraction(session),
    ...createTownDialogue(session),
    ...createLandmarkInteraction(session),
    ...createNightTides(session),
    ...createDungeonEncounter(session),
    ...createExploration(session),
    ...createQuestGuide(session),
    ...createPlayerPanels(session),
    ...createScenePainting(session),
    ...createDungeonPainting(session),
    ...createSettlementPainting(session),
    ...createActorPainting(session),
    ...createBattlePainting(session),
    ...createPlaytestControls(session),
  } satisfies SessionCommands;
  Object.assign(session, commands);
  const update = session.update;
  session.update = (dt) => {
    update(dt);
    session.entities.sync(session.monsters, session.projectiles, session.dungeon?.monsters);
  };
  session.resetRun();
  return session;
}
