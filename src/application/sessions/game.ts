import { presentationFor } from './presentation';
import { createAdvancement, advancementPort } from './advancement';
import { createPlayerActions, playerActionsPort } from './playerActions';
import { createPickupRewards, pickupRewardsPort } from './pickupRewards';
import { webDevices, webSaveImport } from '../../platform';
import type { SessionCommands } from './commands';
import type { Input, PressIntent } from '../../input';
import { type Assets } from '../../assets';
import type { createSession } from './session';
import { createActorPainting } from '../../scenes';
import { createAnchorActions, anchorActionsPort } from './anchorActions';
import { createAttackResolution, attackResolutionPort } from './attackResolution';
import { createBattleControls, battleControlsPort } from './battleControls';
import { createBattlePainting } from '../../scenes';
import { createControls, controlsPort } from './controls';
import { createDungeonEncounter, dungeonEncounterPort } from './dungeonEncounter';
import { createDungeonPainting } from '../../scenes';
import { createExploration, explorationPort } from './exploration';
import { createInjuryAndLoot, injuryAndLootPort } from './injuryAndLoot';
import { createInteraction, interactionPort } from './interaction';
import { createDecisionBatch } from '../../characters';
import { createAccount } from '../../economy';
import { createInventoryMenu, inventoryMenuPort } from './inventoryMenu';
import { createLandmarkInteraction, landmarkInteractionPort } from './landmarkInteraction';
import { createMonsterActivity, monsterActivityPort } from './monsterActivity';
import { createMovement, movementPort } from './movement';
import { createNewAdventure, newAdventurePort } from './newAdventure';
import { createNightTides, nightTidesPort } from './nightTides';
import { createNpcActivity, npcActivityPort } from './npcActivity';
import { createPlayerCreation, playerCreationPort } from './playerCreation';
import { createPlayerPanels, playerPanelsPort } from './playerPanels';
import { createPlaytestControls, playtestControlsPort } from './playtestControls';
import { createQuestGuide, questGuidePort } from './questGuide';
import { createSaveSlots, saveSlotsPort } from './saveSlots';
import { createScenePainting } from '../../scenes';
import { createSceneQueries, sceneQueriesPort } from './sceneQueries';
import { createSettlementPainting } from '../../scenes';
import { createMenus, menusPort } from './menus';
import { createSkillPhases, skillPhasesPort } from './skillPhases';
import { initialState, type PlayState } from './state';
import { createStoryTransitions, storyTransitionsPort } from './storyTransitions';
import { createTitleMenu, titleMenuPort } from './titleMenu';
import { createTownDialogue, townDialoguePort } from './townDialogue';
export type Game = PlayState;
export function Game(
  assets: Assets,
  ctx: CanvasRenderingContext2D,
  input: Input,
  runtime: ReturnType<typeof createSession<PressIntent>>,
  inventory = createAccount(),
  quests?: PlayState['quests'],
  story?: PlayState['story'],
  preview = false,
  suppressImpacts = false,
): Game {
  const session: PlayState = initialState(
    inventory,
    assets,
    ctx,
    runtime.region.create(assets.tileset, assets.env, assets),
    input,
    runtime,
    () => session,
    quests,
    story,
    webDevices(),
    preview,
    webSaveImport(),
  ) as PlayState;
  session.suppressImpacts = preview && suppressImpacts;
  const view = presentationFor(session);
  const injuries = createInjuryAndLoot(
    injuryAndLootPort(session), runtime.enqueueNextStep, session.combatEvents.notifying,
  );
  const { notifying, resetDamageFeedback, ...damageCommands } = injuries;
  const decisions = createDecisionBatch();
  const queries = createSceneQueries(sceneQueriesPort(session));
  const commands = {
    ...queries,
    ...createPlayerCreation(playerCreationPort(session)),
    ...createNewAdventure(newAdventurePort(session)),
    ...createTitleMenu(titleMenuPort(session)),
    ...createStoryTransitions(storyTransitionsPort(session)),
    ...createSaveSlots(saveSlotsPort(session)),
    ...createControls(controlsPort(session)),
    ...createInventoryMenu(inventoryMenuPort(session)),
    ...createAnchorActions(anchorActionsPort(session)),
    ...createMenus(menusPort(session), runtime.commit),
    ...createBattleControls(battleControlsPort(session)),
    ...createSkillPhases(skillPhasesPort(session)),
    ...createMovement(movementPort(session)),
    ...createPlayerActions(playerActionsPort(session)),
    ...createAdvancement(advancementPort(session)),
    ...createPickupRewards(pickupRewardsPort(session)),
    ...createNpcActivity(npcActivityPort(session)),
    ...createMonsterActivity(monsterActivityPort(session), decisions),
    ...createAttackResolution(attackResolutionPort(session), runtime.forecast),
    ...damageCommands,
    get onFireHit() { return queries.onFireHit; },
    get offFireHit() { return queries.offFireHit; },
    get onDamage() { return injuries.onDamage; },
    get offDamage() { return injuries.offDamage; },
    notifying,
    ...createInteraction(interactionPort(session)),
    ...createTownDialogue(townDialoguePort(session)),
    ...createLandmarkInteraction(landmarkInteractionPort(session)),
    ...createNightTides(nightTidesPort(session)),
    ...createDungeonEncounter(dungeonEncounterPort(session)),
    ...createExploration(explorationPort(session)),
    ...createQuestGuide(questGuidePort(session)),
    ...createPlayerPanels(playerPanelsPort(session)),
    ...createScenePainting(view),
    ...createDungeonPainting(view),
    ...createSettlementPainting(view),
    ...createActorPainting(view),
    ...createBattlePainting(view),
    ...createPlaytestControls(playtestControlsPort(session)),
  } satisfies SessionCommands;
  // Install the local command surface once. Domain factories receive only their ports.
  Object.defineProperties(session, Object.getOwnPropertyDescriptors(commands));
  // Keep each exit and its synchronous write together at the stable tick boundary.
  const returnToTitle = () => {
    const leavingWorld = session.mode !== 'title' && !session.inDungeon;
    commands.backToTitle();
    if (session.mode === 'title') {
      if (leavingWorld) session.resetScene();
      session.focus.select('pause', 0);
    }
  };
  session.backToTitle = () => {
    if (!session.deferUntilStable(returnToTitle)) returnToTitle();
  };
  session.exitDungeon = (showToast) => {
    const exit = () => commands.exitDungeon(showToast);
    if (!session.deferUntilStable(exit)) exit();
  };
  let closed = false;
  // Capture the scene when issuing a command, including calls retained across
  // a world → dungeon → world round trip. Ports look up the new command lazily.
  function bindBattle() {
    const scene = session.sceneGeneration();
    const current = () => !closed && session.sceneGeneration() === scene;
    type Actor = Parameters<typeof session.entities.monsterActions>[0];
    const member = (m: Actor) => session.entities.monsterTracked(m) && session.activeMonsters().includes(m);
    function battleCommand<A extends unknown[]>(command: (...args: A) => void, actor?: (...args: A) => Actor | null) {
      return (...args: A) => {
        if (!current()) return;
        const target = actor?.(...args);
        if (target && !member(target)) return;
        if (!notifying()) return command(...args);
        const token = target && session.entities.monsterActions(target);
        runtime.enqueueNextStep(() => {
          if (!current()) return;
          if (target && (!token || token !== session.entities.monsterActions(target) || !member(target))) return;
          command(...args);
        });
      };
    }
    session.damageMonster = (m, dmg, source, opts) =>
      current() && member(m) ? commands.damageMonster(m, dmg, source, opts) : null;
    session.killMonster = battleCommand(commands.killMonster, m => m);
    session.damagePlayer = battleCommand(commands.damagePlayer, (_, m) => m);
    session.damageAnchor = battleCommand(commands.damageAnchor, m => m);
    session.onBossDefeated = battleCommand(commands.onBossDefeated, m => m);
    session.execBossMove = battleCommand(commands.execBossMove, m => m);
    session.applySwordHit = battleCommand(commands.applySwordHit);
    session.castFireball = battleCommand(commands.castFireball);
    session.pressAttack = battleCommand(commands.pressAttack);
    session.tryActiveSkill = (id, slot) =>
      !current() || session.mode !== 'play' ? 'inactive' : notifying() ? 'notifying' : commands.tryActiveSkill(id, slot);
    session.startSwing = battleCommand(commands.startSwing);
    session.executeSkill = battleCommand(commands.executeSkill, (_, m) => m);
    session.startJumpSlash = battleCommand(commands.startJumpSlash, m => m);
    session.landJumpSlash = battleCommand(commands.landJumpSlash);
    session.startGust = battleCommand(commands.startGust);
    session.executeCrescent = battleCommand(commands.executeCrescent);
    session.executeStarlight = battleCommand(commands.executeStarlight);
    session.executeRewrite = battleCommand(commands.executeRewrite);
    session.updateProjectiles = dt => { if (current() && !notifying()) commands.updateProjectiles(dt); };
  }
  session.resetScene = () => {
    if (closed) return;
    session.entities.revokeMonsterActions();
    decisions.cancel();
    resetDamageFeedback(true);
    runtime.forecast.cancel();
    commands.clearCollision();
    commands.resetScene();
    bindBattle();
  };
  session.dispose = () => {
    if (closed) return;
    closed = true;
    session.saveImport.dispose();
    decisions.dispose();
    resetDamageFeedback(false);
    runtime.forecast.cancel();
    commands.clearCollision();
    commands.dispose();
  };
  const update = session.update;
  session.update = (dt) => {
    if (closed) return;
    update(dt);
    if (!closed) session.entities.sync(session.monsters, session.projectiles, session.dungeon?.monsters);
  };
  try {
    if (!session.resetRun()) throw new Error('Initial monster population exceeds session capacity');
    session.world.navigation.start();
  } catch (error) {
    session.dispose();
    session.audio.dispose();
    throw error;
  }
  return session;
}
