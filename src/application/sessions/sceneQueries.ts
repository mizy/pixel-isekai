import type { HitEvent } from '../../combat';
import type { HudData } from '../../ui';
import { HudView } from './rules';
import { createSceneSnapshot, type SceneSnapshot, type SceneSnapshotId } from '../../scenes';
import type { PlayState } from './state';

export function createSceneQueries(
  session: Pick<
    PlayState,
    | 'world'
    | 'saveImport'
    | 'respawnCanvas'
    | 'conversation'
    | 'combatEvents'
    | 'clearMonsterFrames'
    | 'entities'
    | 'disposePlayer'
    | 'suppressImpacts'
    | 'particles'
    | 'arcFx'
    | 'floaters'
    | 'lockTarget'
    | 'pendingSkill'
    | 'jBuffered'
    | 'motion'
    | 'jump'
    | 'dash'
    | 'activeSceneId'
    | 'simTick'
    | 'time'
    | 'viewX'
    | 'viewY'
    | 'viewW'
    | 'viewH'
    | 'player'
    | 'npcs'
    | 'residents'
    | 'activeMonsters'
    | 'monsterId'
    | 'projectiles'
    | 'projectileId'
    | 'buildHud'
    | 'hudTop'
    | 'portrait'
    | 'screenH'
    | 'inDungeon'
    | 'dungeon'
  >,
) {
  /**
   * Subscribe to actual fireball hits by target ID. Keep the cleanup function
   * for teardown. Duplicate listeners share one registration within the scene.
   */
  function onFireHit(listener: (event: Readonly<HitEvent>) => void): () => void {
    return session.combatEvents.events.onHit(listener);
  }

  function offFireHit(listener: (event: Readonly<HitEvent>) => void): void {
    session.combatEvents.events.offHit(listener);
  }

  /** Read-only presentation snapshot for the active world or dungeon scene. */
  function sceneSnapshot(): SceneSnapshot {
    const sceneId = session.activeSceneId();
    return createSceneSnapshot({
      sceneId,
      tick: session.simTick,
      time: session.time,
      camera: { x: session.viewX, y: session.viewY },
      viewport: { width: session.viewW, height: session.viewH },
      player: session.player,
      npcs: sceneId === 'dungeon' ? [] : session.npcs,
      monsters: session.activeMonsters(),
      monsterId: (m) => session.monsterId(m),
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
  function dispose(): void {
    session.world.navigation?.dispose();
    session.saveImport.dispose();
    session.respawnCanvas?.dispose();
    session.conversation.close();
    session.combatEvents.destroy();
    session.clearMonsterFrames();
    session.particles.dispose();
    session.residents.dispose();
    session.disposePlayer();
    session.entities.dispose();
  }

  function activeSceneId(): SceneSnapshotId {
    return session.inDungeon && session.dungeon !== null ? 'dungeon' : 'world';
  }
  return {
    resetScene() {
      session.combatEvents.enterScene();
      session.residents.clearMotions();
      session.particles.clear();
      session.floaters.length = 0;
      session.arcFx.length = 0;
      session.lockTarget = null;
      session.pendingSkill = null;
      session.jBuffered = false;
      session.motion.interrupt();
      session.motion.cast(0);
      session.jump = null;
      session.dash = null;
    },
    sceneGeneration: session.combatEvents.sceneGeneration,
    onFireHit,
    offFireHit,
    sceneSnapshot,
    hudView,
    dispose,
    activeSceneId,
  };
}
