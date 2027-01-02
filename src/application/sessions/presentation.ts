import { skillCharge, skillLight } from '../../effects';
import { speakerPose } from '../../animation';
import { KNIGHT_MARK, studioProgress } from '../../data';
import { createWorldDetails, type Presentation, type WorldSceneQuery } from '../../scenes';
import { ACTIVE_SKILL_BY_ID, SPELL_EFFECTS } from '../../data';
import type { PlayState } from './state';

// Actors have owner-controlled getters. Copy membership only when it changes,
// including same-length replacements. Never give a painter the owner's array.
function membership<T>() {
  let last: readonly T[] = Object.freeze([]);
  return (rows: readonly T[]) => {
    if (last.length === rows.length) {
      let i = 0;
      while (i < rows.length && last[i] === rows[i]) i++;
      if (i === rows.length) return last;
    }
    return last = Object.freeze(rows.slice());
  };
}

const empty = Object.freeze([]);
function frozenCopies<T extends object>(rows: readonly T[]) {
  if (!rows.length) return empty;
  return Object.freeze(rows.map(row => Object.freeze({ ...row })));
}

function dungeonReader(game: PlayState) {
  const members = membership<PlayState['monsters'][number]>();
  let source: PlayState['dungeon'] = null;
  let view: Presentation['dungeon'] = null;
  return () => {
    const dungeon = game.dungeon;
    if (!dungeon) {
      source = view = null;
      return null;
    }
    const monsters = members(dungeon.monsters);
    if (!view || source !== dungeon || view.monsters !== monsters || view.boss !== dungeon.boss) {
      const { width, height, staticCanvas, roomAt, lamps } = dungeon.data;
      const data = source === dungeon && view ? view.data :
        Object.freeze({ width, height, staticCanvas, roomAt, lamps: frozenCopies(lamps) });
      view = Object.freeze({ data, monsters, boss: dungeon.boss });
      source = dungeon;
    }
    return view;
  };
}

// The localhost preview owns debug setters, even on frozen objects. Strip
// those setters from the player and the nested cooldown view before drawing.
function playerReader(game: PlayState) {
  let actor: PlayState['player'] | undefined;
  let view: Presentation['player'];
  function readOnly<T extends object>(source: T): Readonly<T> {
    const fields = Object.getOwnPropertyDescriptors(source);
    for (const field of Object.values<PropertyDescriptor>(fields)) {
      if (field.set) field.set = undefined;
    }
    if ('skillCd' in fields) fields.skillCd.value = readOnly(fields.skillCd.value);
    return Object.freeze(Object.create(null, fields));
  }
  return () => {
    if (game.player !== actor) {
      actor = game.player;
      view = readOnly(actor);
    }
    return view;
  };
}

// A stable port per game. Getters always see the current run, including after load.
export function presentationFor(game: PlayState): Presentation {
  const player = playerReader(game);
  const monsters = membership<PlayState['monsters'][number]>();
  const dungeon = dungeonReader(game);
  let interactions: PlayState['interactables'] | undefined;
  let points: Presentation['interactables'] = Object.freeze([]);
  let discoveries: Presentation['poiFound'] = Object.freeze({});
  let count = 0;
  const landmarks = frozenCopies(game.landmarks);
  const input = Object.freeze({
    get touchMode() { return game.input.touchMode; },
    get panelOffset() { return game.input.panelOffset; },
    setPanelOffset(value: number, left = 0) { game.input.setPanelOffset(value, left); },
    isSprinting() { return game.input.isSprinting(); },
  });
  const audio = Object.freeze({ get isEnabled() { return game.audio.isEnabled; } });
  const world = Object.freeze({
    get isSolidAt() { return game.activeCollision().isSolidAt; },
    get lamps() { return game.valley ? empty : game.world.lamps; },
    get portal() { return game.world.portal; },
    get scenery() { return game.valley ? () => [] : game.world.scenery; },
    get drawMotion() { return game.valley?.data.surface.drawMotion ?? game.world.drawMotion; },
    get visitMotion() { return game.valley?.data.surface.visitMotion ?? game.world.visitMotion; },
  });
  const particles = Object.freeze({ visit: game.particles.visit });
  return Object.freeze({
    input, audio, world, particles,
    drawn: game.pages.drawn,
    get undoReady(){return game.pages.canUndo() && game.items.ink>0;},
    get day(){return game.day;},
    get ctx() { return game.ctx; },
    set ctx(value: Presentation['ctx']) { game.ctx = value; },
    get portrait() { return game.portrait; },
    set portrait(value: Presentation['portrait']) { game.portrait = value; },
    get renderScale() { return game.renderScale; },
    set renderScale(value: Presentation['renderScale']) { game.renderScale = value; },
    get hudWidth() { return game.hudWidth; },
    set hudWidth(value: number) { game.hudWidth = value; },
    get hudTop() { return game.hudTop; },
    set hudTop(value: Presentation['hudTop']) { game.hudTop = value; },
    get screenH() { return game.screenH; },
    set screenH(value: Presentation['screenH']) { game.screenH = value; },
    get viewX() { return game.viewX; },
    set viewX(value: Presentation['viewX']) { game.viewX = value; },
    get viewY() { return game.viewY; },
    set viewY(value: Presentation['viewY']) { game.viewY = value; },
    get viewW() { return game.viewW; },
    set viewW(value: Presentation['viewW']) { game.viewW = value; },
    get viewH() { return game.viewH; },
    set viewH(value: Presentation['viewH']) { game.viewH = value; },
    get assets() { return game.assets; },
    get cam() { return game.cam; },
    get player() { return player(); },
    get flameCast(){return game.player.castT>0 && game.actions.spell==='fire';},
    get starStaff(){return game.player.castT>0 && game.actions.spell && game.pages.has('staff') ? game.actions.spell : undefined;},
    get kick(){return game.actions.kick;},
    get defense(){return game.actions.defense;},
    get charging(){return game.actions.charging;},
    get heavy(){return game.player.attackT>0?game.actions.heavy:undefined;},
    get attackAim() {
      if (!game.actions.charging&&(game.player.attackT <= 0 || game.actions.swingContact)) return;
      const aim = game.aimVec();
      return Math.atan2(aim.y, aim.x);
    },
    get swingContact() { return game.actions.swingContact; },
    get npcs() {
      if(game.valley)return empty;
      return game.areas.id()==='world'&&game.assets?.roomArt?.['morningstar-guild']&&!game.prologue?.arrival?
        game.npcs.filter(n=>n.id!=='mira'):game.npcs;
    },
    get motionTime() { return game.entities.motionTime(); },
    get exits() { return game.entities.exits(); },
    get monsters() { return monsters(game.valley?.monsters ?? game.monsters); },
    get lockTarget() { return game.lockTarget; },
    get pickups() { return game.pickups; },
    get props() { return game.physics?.read(); },
    get projectiles() { return game.projectiles; },
    get floaters() { return frozenCopies(game.floaters); },
    get interactables() {
      if (interactions !== game.interactables) {
        interactions = game.interactables;
        points = Object.freeze(interactions.map(it => Object.freeze({
          ...it, get x() { return it.x; }, get y() { return it.y; },
          get herbActive() { return it.herbActive; }, get herbTimer() { return it.herbTimer; },
        })));
      }
      return points;
    },
    get equipment() { return game.equipment; },
    get strongholds() { return game.strongholds; },
    get poiFound() {
      const rows = game.poiFound;
      let size = 0;
      for (const key in rows) {
        const a = rows[key], b = discoveries[key];
        if (!b || a.found !== b.found || a.opened !== b.opened || a.usedAbs !== b.usedAbs ||
            a.travelerOutcome !== b.travelerOutcome) { size = -1; break; }
        size++;
      }
      if (size === count) return discoveries;
      const next: PlayState['poiFound'] = Object.create(null);
      count = 0;
      for (const key of Object.keys(rows)) {
        next[key] = Object.freeze({ ...rows[key] });
        count++;
      }
      return discoveries = Object.freeze(next);
    },
    get quest() { return game.quest; },
    get flags() { return game.flags; },
    get side() { return game.side; },
    get time() { return game.time; },
    get uiTime() { return game.uiTime; },
    get hours() { return game.hours; },
    get mode() { return game.mode; },
    get shopNpc() { return game.shopNpc; },
    get shopMsg() { return game.shopMsg; },
    get items() { return game.items; },
    get skillSlots() { return game.skillSlots; },
    landmarks,
    get respawnCanvas() { return game.respawnCanvas; },
    get prologue() { return game.prologue?.presentation ?? null; },
    get speech(){return game.speech?.read(game.sceneGeneration())},
    get dialogue() { return game.dialogue; },
    get thought() { return game.thought && Object.freeze({ ...game.thought }); },
    get toasts() { return frozenCopies(game.toasts); },
    get bannerTitle() { return game.bannerTitle; },
    get bannerSub() { return game.bannerSub; },
    get bannerT() { return game.bannerT; },
    get hintBarT() { return game.hintBarT; },
    get fadeIn() { return game.fadeIn; },
    get glitchT() { return game.glitchT; },
    get deathT() { return game.deathT; },
    get reviveFxT() { return game.reviveFxT; },
    get cutsceneFlash() { return game.cutsceneFlash; },
    get mapVisible() { return game.mapVisible; },
    get book(){return game.chronicle.read();},
    get pauseSel() { return game.pauseSel; },
    get pauseConfirm() { return game.pauseConfirm; },
    get endingSel() { return game.endingSel; },
    get saveFailed() { return game.saveFailed; },
    get lowDetail() { return game.lowDetail; },
    get suppressImpacts() { return game.suppressImpacts; },
    get areaId() { return game.areas.id(); },
    get district(){return game.areas.inn()?.district?.view();},
    get areaBounds() { return game.areas.bounds(); },
    get studio(){
      const studio=game.valley?.studio;
      if(studio)return {room:studio.room,art:studio.art,paperExit:studio.paper?.read(game.time),progress:studioProgress(game.pages.has)};
    },
    get studioUnlocked(){return game.pages.has(KNIGHT_MARK);},
    get valleyExit() { return game.valley?.data.query.exit ?? null; },
    get valleyBridgeRestored(){return game.valley?.data.query.bridgeRestored??false;},
    get inDungeon() { return game.inDungeon; },
    get dungeon() { return dungeon(); },
    get jump() { return game.jump; },
    get dash() { return game.dash; },
    get pendingSkill() { return game.pendingSkill; },
    get arcFx() {
      const cast=game.pendingSkill;
      const action=cast && ACTIVE_SKILL_BY_ID[cast.id]?.action;
      const charge=cast && action && skillCharge(game.player,action.kind==='pulse',cast.t,cast.windup);
      if(!charge && !game.arcFx.some(a=>a.anchorId!==undefined))return frozenCopies(game.arcFx);
      const rows=game.arcFx.flatMap(a=>{
        if(a.anchorId===undefined)return [a];
        const m=game.activeMonsters().find(m=>!m.dead && game.monsterId(m)===a.anchorId);
        return m && (m.stunT || a.t<=.24)?[{...a,x:m.x,y:m.y}]:[];
      });
      if(charge)rows.push(charge);
      return frozenCopies(rows);
    },
    playTimeLabel() { return game.playTimeLabel(); },
    get activeSkillUnlocked() { return game.activeSkillUnlocked; },
    get skillCooldown() { return game.skillCooldown; },
    get down() { return game.down; },
    get canUseProp() { return game.canUseProp; },
    get dungeonExitPrompt() { return game.dungeonExitPrompt; },
    get hasAdventurerOutfit() { return game.hasAdventurerOutfit; },
    get heroCell() { return game.heroCell; },
    get heroPortrait() { return game.heroPortrait; },
    get weaponDef() { return game.weaponDef; },
    get monsterCenterY() { return game.monsterCenterY; },
    get capturedStrongholds() { return game.capturedStrongholds; },
    get shakeOffset() { return game.shakeOffset; },
    get clockLabel() { return game.clockLabel; },
    get regionName() { return game.regionName; },
    get nightFactor() { return game.nightFactor; },
    buildHud() { return game.hudView().data; },
    get buildInventory() { return game.buildInventory; },
    get fishingView() { return game.fishingView; },
    get travelerChoiceView() { return game.travelerChoiceView; },
    get titleView() { return game.titleView; },
    get slotsView() { return game.slotsView; },
    get anchorView() { return game.anchorView; },
    get forgeView() { return game.forgeView; },
    get setRenderScale() { return game.setRenderScale; },
    get panelTransform() { return game.panelTransform; },
    get worldTransform() { return game.worldTransform; },
    get hudTransform() { return game.hudTransform; },
    get renderOverlay() { return game.renderOverlay; },
    get drawFrame() { return game.drawFrame; },
    get renderPause() { return game.renderPause; },
    get buildShopView() { return game.buildShopView; },
    get renderDungeon() { return game.renderDungeon; },
    get renderStrongholdAnchors() { return game.renderStrongholdAnchors; },
    get renderRespawnFx() { return game.renderRespawnFx; },
    get renderReviveFx() { return game.renderReviveFx; },
    get renderThought() { return game.renderThought; },
    get renderFinaleOmen() { return game.renderFinaleOmen; },
    get renderLandmarks() { return game.renderLandmarks; },
    get drawFerry() { return game.drawFerry; },
    get anchorLights() { return game.anchorLights; },
    get renderHerbMarkers() { return game.renderHerbMarkers; },
    get renderDepthEntities() { return game.renderDepthEntities; },
    get renderNpcDecor() { return game.renderNpcDecor; },
    get renderSlash() { return game.renderSlash; },
    get heroCastOrigin() { return game.heroCastOrigin; },
    get heroPose() { return game.heroPose; },
    get drawHeroSprite() { return game.drawHeroSprite; },
    get renderLockOn() { return game.renderLockOn; },
    get renderPickups() { return game.renderPickups; },
    get renderProjectiles() { return game.renderProjectiles; },
    get renderParticles() { return game.renderParticles; },
    get renderFloaters() { return game.renderFloaters; },
    get renderNight() { return game.renderNight; },
  });
}

export function worldSceneFor(game: PlayState, run = 0): WorldSceneQuery {
  const dungeon = dungeonReader(game);
  return Object.freeze({
    world: Object.freeze({
      get lamps() { return game.valley ? empty : game.world.lamps; },
      get visibleDecorations() { return game.valley ? () => [] : game.world.visibleDecorations; },
      get visibleTerrainChunks() { return game.valley?.data.surface.visibleTerrainChunks ?? game.world.visibleTerrainChunks; },
      get npcSpawns() { return game.valley ? empty : game.world.npcSpawns; },
    }),
    get speaking() { return game.mode==='dialogue' ? speakerPose(game.dialogue, game.uiTime) : undefined; },
    get mode() { return game.prologue?.arrival?'play':game.mode; },
    get dungeon() { return dungeon(); },
    get lowDetail() { return game.lowDetail; },
    get flags() { return game.flags; },
    get nightFactor() { return game.nightFactor; },
    get skillLights() {
      if(game.suppressImpacts||!game.arcFx?.length)return empty;
      return Object.freeze(game.arcFx.flatMap(arc=>{
        const light=skillLight(arc);
        return light?[Object.freeze(light)]:[];
      }));
    },
    get chargeLight() {
      const cast = game.pendingSkill;
      const id = cast && ACTIVE_SKILL_BY_ID[cast.id].presentation;
      if (!id || game.mode === 'dead' || game.suppressImpacts) return;
      const style = SPELL_EFFECTS[id];
      return { ...game.heroCastOrigin(), radius: style.charge.light, emission: true,
        strength: style.flight.strength, color: Number.parseInt(style.flight.glow.slice(1), 16) };
    },
    get lightBlocked() { return game.activeCollision().isSolidAt; },
    run,
    details: createWorldDetails(presentationFor(game)),
    get sceneGeneration() { return game.sceneGeneration; },
    sceneSnapshot(){
      const base=game.sceneSnapshot();
      return game.prologue?.arrival?.stage().project(base) ?? base;
    },
    heroPose(){return game.prologue?.arrival?.stage().pose ?? game.heroPose()},
    get heroCell() { return game.heroCell; },
    get monsterFrame() { return game.monsterFrame; },
  });
}
