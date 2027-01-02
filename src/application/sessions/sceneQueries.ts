import { present,showSkillCue } from './battleFeedback';
import { terrainCue } from '../../effects';
import { releaseAll } from './cleanup';
import { createBattlePhysics, createCasting, createFlight } from '../../combat';
import { sessionPort } from './ports';
import type { HudData } from '../../ui';
import { HudView } from './rules';
import { createSnapshotReader, type SceneSnapshot, type SceneSnapshotId } from '../../scenes';

export const sceneQueriesPort = sessionPort(
  ['assets','prologue','propHistory','progression','areas', 'pages', 'audio', 'jump', 'dash', 'monsterId', 'actions', 'occupation', 'camera', 'world',
    'saveImport', 'drops', 'respawnCanvas', 'conversation', 'combatEvents', 'clearMonsterFrames',
    'entities', 'disposePlayer', 'suppressImpacts', 'particles', 'spawnSlashArc', 'arcFx', 'floaters',
    'lockTarget', 'pendingSkill', 'jBuffered', 'motion', 'activeSceneId', 'simTick', 'time',
    'viewX', 'viewY', 'viewW', 'viewH', 'player', 'npcs', 'residents', 'activeMonsters',
    'projectiles', 'projectileId', 'buildHud', 'hudTop', 'portrait', 'screenH', 'inDungeon',
    'dungeon'],
  ['physics','flight', 'casting', 'offCharge'],
);

export function createSceneQueries(
  session: ReturnType<typeof sceneQueriesPort>,
  revokeTasks?: () => void,
) {
  const collect = createSnapshotReader();
  /** Read-only presentation snapshot for the active world or dungeon scene. */
  function sceneSnapshot(): SceneSnapshot {
    const sceneId = session.activeSceneId();
    return collect({
      sceneId,
      tick: session.simTick,
      time: session.time,
      camera: { x: session.viewX, y: session.viewY },
      viewport: { width: session.viewW, height: session.viewH },
      player: session.player,
      npcs: sceneId!=='world'?[]:session.prologue?.arrival||!session.assets?.roomArt?.['morningstar-guild']?
        session.npcs:session.npcs.filter(n=>n.id!=='mira'),
      motionTime: session.entities.motionTime(),
      exits: session.entities.exits(),
      paperExit: session.areas.valley()?.studio?.paper?.read(session.time),
      monsters: session.activeMonsters(),
      monsterId: (m) => session.monsterId(m),
      props: session.physics?.read(),
      projectiles: session.projectiles,
      projectileId: (p) => session.projectileId(p),
      battleParticles: session.suppressImpacts ? undefined : session.particles?.snapshot?.(),
    });
  }

  /**
   * Safe read-only HUD query backed by the existing buildHud() snapshot.
   * Copies mutable collections and freezes the payload so presentation layers
   * cannot mutate gameplay state.
   */
  function hudView(): HudView {
    const hud = session.buildHud();
    const data = Object.freeze({
      ...hud,
      questLines: Object.freeze([...hud.questLines]) as unknown as string[],
      markers: Object.freeze(
        hud.markers.map((m) => Object.freeze({ ...m })),
      ) as unknown as HudData['markers'],
      guide: hud.guide ? Object.freeze({ ...hud.guide }) : null,
      exploredRows: Object.freeze([...hud.exploredRows]) as unknown as HudData['exploredRows'],
      skillSlots: hud.skillSlots
        ? (Object.freeze(
            hud.skillSlots.map((s) => Object.freeze({ ...s })),
          ) as unknown as HudData['skillSlots'])
        : undefined,
    });
    return Object.freeze({
      data,
      hudTop: session.hudTop,
      promptY: session.portrait ? session.screenH * 0.6 - session.hudTop : undefined,
    });
  }

  /** Detach registered objects before the runtime resets its CPU arena. */
  let closed = false;
  function dispose(): void {
    if (closed) return;
    closed = true;
    // Invalidate writers and listeners before any caller-controlled cleanup.
    releaseAll('Scene cleanup failed',
      () => session.saveImport.revoke(),
      () => session.combatEvents.destroy(),
      () => session.physics?.dispose(),
      () => session.flight.dispose(),
      () => revokeTasks?.(),
      () => session.saveImport.dispose(),
      () => session.occupation.dispose(),
      () => session.actions.dispose(),
      () => session.offCharge?.(),
      () => session.casting.dispose(),
      () => session.drops.clear(),
      () => session.camera.dispose(),
      () => session.areas.reset(),
      () => session.world.disposeTerrain?.(),
      () => session.world.navigation?.dispose(),
      () => session.respawnCanvas?.dispose(),
      () => session.conversation.close(),
      () => session.clearMonsterFrames(),
      () => session.world.clearDecorationFrames?.(),
      () => session.particles.dispose(),
      () => session.residents.dispose(),
      () => session.disposePlayer(),
      () => session.entities.dispose(),
    );
  }

  function activeSceneId(): SceneSnapshotId {
    return session.areas.id();
  }
  return {
    resetScene() {
      if (closed) return;
      session.combatEvents.enterScene();
      session.entities.clearExits();
      session.offCharge();
      session.casting.dispose();
      session.physics?.dispose();
      // The scene owns its listeners and clears them on dispose.
      const props=session.areas?.id()==='world'
        ? session.propHistory.placements((x,y,r)=>session.world.circleBlocked(x,y,r)):undefined;
      session.physics = props
        ? createBattlePhysics(props.values, {ground:session.world.tileKindAt})
        : createBattlePhysics();
      props?.bind(session.physics);
      session.physics.on(event=>{
        if(session.suppressImpacts)return;
        const cue=terrainCue(event);
        if(cue)present(()=>showSkillCue(session,cue));
      });
      session.flight.dispose();
      session.casting = createCasting();
      session.offCharge = session.casting.onEnd(session.particles.stopCharge);
      session.flight = createFlight();
      present(() => session.audio?.stopScene?.());
      session.pages.clear();
      session.drops.clear();
      present(() => session.world.clearTerrain?.());
      present(() => session.world.clearDecorationFrames?.());
      present(() => session.clearMonsterFrames());
      session.residents.clearMotions();
      session.particles.clear();
      session.floaters.length = 0;
      session.arcFx.length = 0;
      session.actions.clear();
      session.progression?.training.clear();
      session.motion.interrupt();
      session.motion.cast(0);
    },
    sceneGeneration: session.combatEvents.sceneGeneration,
    get onFireHit() { return session.combatEvents.events.onHit; },
    get offFireHit() { return session.combatEvents.events.offHit; },
    sceneSnapshot,
    hudView,
    dispose,
    activeSceneId,
  };
}
