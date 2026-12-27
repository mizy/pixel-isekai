import { COLOR } from '../../data';
import type { PlayState } from './state';

export function createRevival(
  session: Pick<
    PlayState,
    | 'actions'
    | 'flight'
    | 'deathT'
    | 'updateWorldAmbient'
    | 'vitals'
    | 'projectiles'
    | 'deathInDungeon'
    | 'areas'
    | 'discardValley'
    | 'inDungeon'
    | 'dungeon'
    | 'motion'
    | 'resetDungeonMonsters'
    | 'camToPlayer'
    | 'mode'
    | 'fadeIn'
    | 'audio'
    | 'addToast'
    | 'saveNow'
    | 'resetScene'
    | 'lockT'
    | 'jBuffered'
    | 'world'
    | 'reviveFxT'
    | 'story'
    | 'setThought'
  >,
) {
  function updateDead(dt: number): void {
    session.deathT += dt;
    session.updateWorldAmbient(dt);
    if (session.deathT <= 2.0) return;
    session.vitals.refill();
    session.flight.clear();
    const diedInValley=session.areas.id()=== 'faded-valley';
    if(!diedInValley)session.resetScene();
    session.actions.lock(null);
    session.actions.buffer(false);
    session.motion.interrupt();
    const reviveInDungeon = session.deathInDungeon && session.inDungeon;
    session.deathInDungeon = false;
    if (reviveInDungeon && session.dungeon) {
      session.motion.respawn(session.dungeon.data.spawn);
      session.resetDungeonMonsters();
      session.camToPlayer(true);
      session.mode = 'play';
      session.fadeIn = 1;
      session.audio.play('reset');
      session.addToast('墨迹重新拼合——你在地牢入口大厅苏醒', COLOR.cyan);
      session.saveNow();
      return;
    }
    // 主世界：第一次/每次死亡都在南街一格一格拼合复活
    if(diedInValley)session.discardValley();
    else session.areas.reset();
    session.motion.respawn(session.world.playerSpawn);
    session.camToPlayer(true);
    session.mode = 'play';
    session.fadeIn = 1;
    session.reviveFxT = 1.3;
    session.audio.play('reset');
    session.addToast('像素重新拼合——你在晨星镇南街苏醒', COLOR.cyan);
    if (session.story.recordDeath()) {
      session.setThought('一格一格……我又拼回来了。', 3.4);
      session.addToast('第一次死亡：世界把你「重置」回了南街', COLOR.text);
    }
    session.saveNow();
  }

  return { updateDead };
}
