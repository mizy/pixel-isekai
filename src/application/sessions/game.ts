import { releaseAll } from './cleanup';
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
import { createInnTravel, innTravelPort } from './innTravel';
import { createValleyTravel, valleyTravelPort } from './valleyTravel';
import { createValleyStory, valleyStoryPort } from './valleyStory';
import { createValleyEncounter, valleyEncounterPort } from './valleyEncounter';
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
  sceneReady?: () => void,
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
  const queries = createSceneQueries(sceneQueriesPort(session), () => {
    releaseAll('Simulation cleanup failed',
      () => resetDamageFeedback(false),
      () => runtime.pause(true),
      runtime.scheduler.dispose,
      decisions.dispose,
      runtime.forecast.cancel,
    );
  });
  const commands = {
    ...queries,
    ...createInnTravel(innTravelPort(session)),
    ...createValleyTravel(valleyTravelPort(session)),
    ...createValleyStory(valleyStoryPort(session)),
    ...createValleyEncounter(valleyEncounterPort(session)),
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
    ...createTownDialogue(townDialoguePort(session), runtime.commit),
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
  let closed = false;
  // Ports resolve these commands lazily. A retained command cannot acquire
  // authority over a later visit, even if it runs at the end of this tick.
  function bindScene() {
    const scene = session.sceneGeneration();
    const current = () => !closed && session.sceneGeneration() === scene;
    function scoped<A extends unknown[]>(command: (...args: A) => void) {
      return (...args: A) => { if (current()) command(...args); };
    }
    // Check the visit both at input and when the stable save boundary is reached.
    function atStableStep(action: () => boolean) {
      const run = () => current() && action();
      return () => current() && (session.deferUntilStable(run) || run());
    }
    session.enterInn=(id)=>atStableStep(()=>commands.enterInn(id))();
    session.exitInn=atStableStep(commands.exitInn);
    session.updateInnPlay=scoped(commands.updateInnPlay);
    session.chooseEnding = id=>atStableStep(()=>commands.chooseEnding(id))();
    session.crossStudio = atStableStep(commands.crossStudio);
    session.enterValley = atStableStep(commands.enterValley);
    session.exitValley = atStableStep(commands.exitValley);
    session.commitValleyChoice = choice => atStableStep(() => commands.commitValleyChoice(choice))();
    session.restAtValleyLamp = atStableStep(commands.restAtValleyLamp);
    session.repairValleyBridge = atStableStep(commands.repairValleyBridge);
    session.updateValleyGuard = scoped(commands.updateValleyGuard);
    session.updateValleyPlay = scoped(commands.updateValleyPlay);
    session.updateValleyChoice = scoped(commands.updateValleyChoice);
    session.updateValleyGate = scoped(commands.updateValleyGate);
    const returnToTitle = scoped(() => {
      const leavingWorld = session.mode !== 'title' && session.areas.id() === 'world';
      commands.backToTitle();
      if (session.mode === 'title') {
        if (leavingWorld) session.resetScene();
        session.focus.select('pause', 0);
      }
    });
    session.backToTitle = scoped(() => {
      if (!session.deferUntilStable(returnToTitle)) returnToTitle();
    });
    session.exitDungeon = scoped((showToast) => {
      const exit = scoped(() => commands.exitDungeon(showToast));
      if (!session.deferUntilStable(exit)) exit();
    });
    session.enterDungeon = scoped(commands.enterDungeon);
    session.debugEnterDungeon = scoped(commands.debugEnterDungeon);
    session.debugExitDungeon = scoped(commands.debugExitDungeon);
    session.debugBossHp = scoped(commands.debugBossHp);
    session.debugKillBoss = scoped(commands.debugKillBoss);
    session.updateDungeonPlay = scoped(commands.updateDungeonPlay);
    session.leaveDungeon = scoped(commands.leaveDungeon);
    session.resetDungeonMonsters = scoped(commands.resetDungeonMonsters);
    session.updateDungeonMonsters = scoped(commands.updateDungeonMonsters);
    session.updateBoss = scoped(commands.updateBoss);
    session.bossPhaseShift = scoped(commands.bossPhaseShift);
    session.saveNow = () => current() && commands.saveNow();
    session.resetScene = scoped(resetScene);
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
    session.submitTrade = scoped(commands.submitTrade);
    session.transact = (action,id)=>current()?commands.transact(action,id):'交易已失效';
    session.nearbyInteractions = () => current() ? commands.nearbyInteractions() : Object.freeze([]);
    session.selectInteraction = offer => current() && commands.selectInteraction(offer);
    session.interact = scoped(commands.interact);
    session.findInteractable = () => current() ? commands.findInteractable() : null;
    session.executeSkill = battleCommand(commands.executeSkill, (_, m) => m);
    session.updateCombat = scoped(commands.updateCombat);
    session.useProp = mode => current() && session.mode === 'play' && !notifying() && commands.useProp(mode);
    session.startJump = (): boolean => !current() || session.mode !== 'play' || notifying() ? false : commands.startJump();
    session.armJumpAttack = (): boolean => !current() || session.mode !== 'play' || notifying() ? false : commands.armJumpAttack();
    session.cancelJump = (): void => {
      if (!current()) return;
      if (!notifying()) commands.cancelJump();
      else runtime.enqueueNextStep(() => {
        if (current()) commands.cancelJump();
      });
    };
    session.startJumpSlash = battleCommand(commands.startJumpSlash, m => m);
    session.landJumpSlash = battleCommand(commands.landJumpSlash);
    session.startGust = battleCommand(commands.startGust);
    session.executeCrescent = battleCommand(commands.executeCrescent);
    session.executeFrost = battleCommand(commands.executeFrost);
    session.executeStarlight = battleCommand(commands.executeStarlight);
    session.executeRewrite = battleCommand(commands.executeRewrite);
    session.updateProjectiles = dt => { if (current() && !notifying()) commands.updateProjectiles(dt); };
  }
  function resetScene() {
    session.entities.revokeMonsterActions();
    decisions.cancel();
    resetDamageFeedback(true);
    runtime.forecast.cancel();
    commands.clearCollision();
    commands.resetScene();
    bindScene();
    sceneReady?.();
  }
  session.resetScene = resetScene;
  session.dispose = () => {
    if (closed) return;
    closed = true;
    releaseAll('Game cleanup failed', commands.dispose, commands.clearCollision, ()=>session.valley?.studio?.dispose());
  };
  const update = session.update;
  session.update = (dt) => {
    if (closed) return;
    update(dt);
    if (!closed) session.entities.sync(session.monsters, session.projectiles, session.dungeon?.monsters ?? session.valley?.monsters);
  };
  try {
    if (!session.resetRun()) throw new Error('Initial monster population exceeds session capacity');
    session.world.navigation.start();
  } catch (error) {
    try {
      releaseAll('Game cleanup failed', session.dispose, () => session.audio.dispose());
    } catch (cleanup) {
      throw new AggregateError([error, cleanup], 'Game initialization failed');
    }
    throw error;
  }
  return session;
}
