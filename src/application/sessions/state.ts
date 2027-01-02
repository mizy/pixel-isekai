import {createChronicle} from './chronicle';
import { createPropHistory } from './propHistory';
import { createAccount } from '../../economy';
import { createDrops } from '../../loot';
import { createPages } from './pages';
import { createActiveArea } from './activeArea';
import { createOccupation } from '../../world';
import { createBattlePhysics, createBattleActions, createFlight, createCasting } from '../../combat';
import { createCamera } from '../../graphics';
import { createLife, createGarden, createResidents } from '../../characters';
import { createMenuFocus } from '../../ui';
import { createSlotStore, formatPlayTime } from '../../saves';
import { webSaveImport, type PickSaveFile, type webDevices } from '../../platform';
import { createEquipment } from '../../equipment';
import { createSpeech, createConversation } from '../../dialogue';
import { createWorldClock } from '../../world';
import { type Assets } from '../../assets';
import { AudioEngine } from '../../audio';
import { createCombat } from '../../combat';
import type { FloatingText, Interactable, Monster, Npc, Toast } from '../../data';
import {
  EXPLORE_GRID,
  H,
  PLACES,
  TILE,
  W,
  type PoiSave,
  type StrongholdId,
} from '../../data';
import { createParticleCloud } from '../../effects';
import type { Input } from '../../input';
import { createStory } from '../../story';
import { createQuests } from '../../quests';
import { PrologueScene } from '../../scenes';
import { type World } from '../../world';
import type { createSession } from './session';
import type { SessionCommands } from './commands';
import { createEntities } from './entities';
import { createPlayerRuntime } from './initialActors';
import {
  Landmark,
  Mode,
  PrologueMode,
  SlashArcFx,
} from './rules';

type Devices = ReturnType<typeof webDevices>;
type SessionDevices = Pick<Devices, 'storage' | 'openAudio' | 'lowDetail'> &
  Partial<Pick<Devices, 'downloadJson' | 'scratchCanvas'>>;

function createSaveImport(pick: PickSaveFile) {
  let generation = 0;
  let pending: (() => void) | undefined;
  let disposed = false;

  function cancel() {
    generation++;
    const stop = pending;
    pending = undefined;
    stop?.();
  }

  function revoke() {
    disposed = true;
    generation++;
  }

  function start(complete: Parameters<PickSaveFile>[0]) {
    if (disposed) return;
    cancel();
    const request = generation;
    const stop = pick((result) => {
      if (request !== generation) return;
      cancel();
      complete(result);
    });
    // A denied picker can finish before it returns its cleanup function.
    if (request === generation) pending = stop;
    else stop();
  }

  return {
    start, cancel, revoke, active: () => !disposed,
    dispose() {
      revoke();
      cancel();
    },
  };
}

export function initialState(
  stock: ReturnType<typeof import('../../inventory').createInventory> | ReturnType<typeof createAccount>,
  assets: Assets,
  ctx: CanvasRenderingContext2D,
  world: World,
  input: Input,
  runtime: Pick<ReturnType<typeof createSession>, 'arena' | 'streams' | 'snapshot' | 'deferUntilStable'>,
  current: () => Pick<SessionCommands, 'monsterId' | 'damageMonster' | 'activeMonsters' | 'notifying'> & { simTick: number; flight: ReturnType<typeof createFlight> },
  quests = createQuests(),
  story = createStory(),
  devices?: SessionDevices,
  preview = false,
  pickSaveFile = webSaveImport(),
) {
  const { streams, arena } = runtime;
  const inventory = 'balance' in stock ? stock : createAccount(stock);
  const drops = createDrops();
  const saveImport = createSaveImport(pickSaveFile);
  let mode: Mode = 'title';
  const gear = createEquipment();
  const focus = createMenuFocus();
  const actors = createPlayerRuntime(arena, preview);
  let currentPlayer = actors.reset(world.playerSpawn);
  const worldClock = createWorldClock();
  const conversation = createConversation();
  const occupation = createOccupation();
  const camera = createCamera();
  const entities = createEntities(arena, () => combatEvents.sceneGeneration(), assets.sprites);
  const combatEvents = createCombat<Monster>({
    tick: () => current().simTick,
    accept: (shot, target): boolean => !current().notifying() && entities.currentShot(shot) && shot.owner !== 'enemy' &&
      current().flight.read().includes(shot) && entities.monsterTracked(target) && !target.dead &&
      current().activeMonsters().includes(target),
    identify: (m) => current().monsterId(m),
    damage: (m, amount, critical, element, projectile) => {
      const practice=currentPlayer.progression.training.shot(projectile);
      const receipt = current().damageMonster(m, amount, element, { crit: critical, kb: 3, ...(practice&&{practice}) });
      return typeof receipt === 'number' ? receipt : null;
    },
  });
  const actions = createBattleActions(entities.monsterActions, gear.wielded);
  const casting = createCasting();
  const particles = createParticleCloud(arena, 512);
  const offCharge = casting.onEnd(particles.stopCharge);
  const areas = createActiveArea();
  return {
    assets,
    ctx,
    world,
    audio: AudioEngine(devices),
    slots: createSlotStore(devices?.storage ?? (() => null), saveImport.active),
    simTick: 0,
    combatEvents,
    input,
    get mode(): Mode { return mode; },
    set mode(next: Mode) {
      if (mode === 'slots' && next !== mode) saveImport.cancel();
      mode = next;
    },
    suppressImpacts: false,
    time: 0,
    uiTime: 0,
    worldClock,
    get hours() {
      return worldClock.hours();
    },
    get day() {
      return worldClock.day();
    },
    playTime: 0,
    playTimeLabel() { return formatPlayTime(this.playTime); },
    fadeIn: 0,
    glitchT: 0,
    deathT: 0,
    get player() { return currentPlayer.player; },
    get motion() { return currentPlayer.motion; },
    get vitals() { return currentPlayer.vitals; },
    get cooldowns() { return currentPlayer.cooldowns; },
    resetPlayer() {
      currentPlayer = actors.reset(world.playerSpawn);
    },
    chronicle:createChronicle(worldClock),
    propHistory: createPropHistory(),
    life:createLife(), speech:createSpeech(),
    garden: createGarden(),
    residents: createResidents(arena, Math.max(1, world.npcSpawns?.length ?? 0), preview),
    npcs: [] as readonly Readonly<Npc>[],
    monsters: [] as Monster[],
    drops,
    get pickups() { return drops.read(); },
    physicsOwner: 0,
    physics: createBattlePhysics<Monster, Readonly<{owner:number; practice?:import('../../progression').PracticeAction}>>(),
    flight: createFlight(),
    get projectiles() { return this.flight.read(); },
    disposePlayer: actors.dispose,
    entities,
    particles, offCharge,
    floaters: [] as FloatingText[],
    toasts: [] as Toast[],
    pendingIncome: [] as { name: string; gained: string; count: number }[],
    interactables: [] as Interactable[],
    conversation,
    get dialogue() {
      return conversation.read();
    },
    focus,
    get panelTab() { return focus.tab(); },
    get pauseSel() { return focus.read('pause'); },
    renderScale: 3,
    lowDetail: devices?.lowDetail() ?? false,
    mapVisible: true,
    pauseConfirm: null as number | null,
    get side() { return quests.readSide(); },
    get forgeSel() { return focus.read('forge'); },
    forgeMsg: '',
    weaponChoice: 0,
    saveFailed: false,
    shopNpc: '',
    shopMsg: '',
    bannerT: 0,
    bannerTitle: '',
    bannerSub: '',
    hintBarT: 10,
    pages: createPages(),
    attention: { combat: 0, idle: 0, best: Infinity, goal: "" },
    get jBuffered() { return actions.buffered; },
    get hitstopT() { return actions.freeze; },
    camera,
    get shakeT() { return camera.duration; },
    get shakeMag() { return camera.magnitude; },
    get lockTarget() { return actions.target; },
    get lockT() { return actions.remaining; },
    casting, actions,
    get pendingSkill() { return this.casting.read(); },
    get jump() { return actions.jump; },
    get dash() { return actions.dash; },
    arcFx: [] as SlashArcFx[],
    get comboHits() { return actions.hits; },
    cam: camera.position,
    get rng() { return streams; },
    resetRandom: streams.reset,
    snapshot<T>(collect: () => T) {
      return runtime.snapshot(collect);
    },
    deferUntilStable(callback: () => void) {
      return runtime.deferUntilStable(callback);
    },
    inventory,
    get items() {
      return inventory.read();
    },
    gear,
    get progression() { return currentPlayer.progression; },
    get equipment() { return gear.read().equipment; },
    get ownedWeapons() { return gear.read().ownedWeapons; },
    get levels() { return gear.read().levels; },
    get skills() { return currentPlayer.progression.read().skills; },
    get skillPoints() { return currentPlayer.progression.read().skillPoints; },
    get skillSlots() { return currentPlayer.progression.read().skillSlots; },
    quests,
    get quest() {
      return quests.read();
    },
    prologueSeen: false,
    prologueMode: 'none' as PrologueMode,
    prologue: null as PrologueScene | null,
    activeSlot: null as number | null,
    get titleSel() { return focus.read('title'); },
    get slotSel() { return focus.read('slots'); },
    slotMode: 'manage' as 'new' | 'manage',
    slotConfirm: null as { kind: 'delete' | 'overwrite'; slot: number; sel: number } | null,
    slotMsg: '',
    saveTimer: 9,
    saveImport,
    downloadJson: devices?.downloadJson,
    get skillSel() { return focus.read('skill'); },
    panelMsg: null as string | null,
    panelMsgT: 0,
    occupation,
    strongholds: occupation.view,
    story,
    get flags() {
      return story.read();
    },
    anchorId: null as StrongholdId | null,
    anchorMsg: '',
    anchorTeleport: false,
    poiFound: {} as Record<string, PoiSave>,
    exploredRows: Array.from({ length: EXPLORE_GRID }, () => 0) as number[],
    seenRegions: [] as string[],
    exploreT: 0,
    thought: null as { text: string; t: number } | null,
    reviveFxT: 0,
    dungeonReturnPos: { x: PLACES.dungeonReturn.tx * TILE + 8, y: PLACES.dungeonReturn.tz * TILE },
    get endingSel() { return focus.read('ending'); },
    cutsceneFlash: false,
    areas,
    get inDungeon() { return areas.id() === 'dungeon'; },
    get dungeon() { return areas.dungeon(); },
    get inn() { return areas.inn(); },
    get valley() { return areas.valley(); },
    deathInDungeon: false,
    debugCamPos: null as { x: number; y: number } | null,
    landmarks: [
      { name: '西街礼拜堂', x: 142.5 * TILE, y: 154 * TILE, r: 58 },
      { name: '东街面包坊', x: 168.5 * TILE, y: 160 * TILE, r: 49 },
      { name: '南岸水磨坊', x: 155 * TILE, y: 175 * TILE, r: 65 },
      { name: '北门', x: 159.5 * TILE, y: 132 * TILE, r: 60 },
      { name: '南门', x: 159.5 * TILE, y: 184 * TILE, r: 60 },
      { name: '西门', x: 128.5 * TILE, y: 161.5 * TILE, r: 52 },
      { name: '东门', x: 188.5 * TILE, y: 161.5 * TILE, r: 52 },
      { name: '冒险者公会', x: 151.5 * TILE, y: 154.5 * TILE, r: 100 },
      { name: '铁匠铺', x: 175.5 * TILE, y: 153 * TILE, r: 84 },
      { name: '醉月鹿酒馆', x: 173.5 * TILE, y: 180 * TILE, r: 90 },
      { name: '星辉魔法塔', x: 147 * TILE, y: 179 * TILE, r: 92 },
      { name: '药草园', x: 145 * TILE, y: 189 * TILE, r: 112 },
      { name: '月影池塘', x: 188 * TILE, y: 69.5 * TILE, r: 92 },
      { name: '腐朽地牢', x: 318 * TILE, y: 158.5 * TILE, r: 100 },
      { name: '西北遗迹', x: 76 * TILE, y: 73 * TILE, r: 112 },
      { name: '星界传送门', x: 184 * TILE, y: 141.5 * TILE, r: 84 },
      { name: '世界边缘 · 西', x: 6 * TILE, y: 162 * TILE, r: 74 },
      { name: '世界边缘 · 北', x: 160 * TILE, y: 6 * TILE, r: 74 },
    ] as Landmark[],
    portrait: false,
    viewW: W as number,
    viewH: H as number,
    hudTop: 0,
    hudWidth: W as number,
    screenH: H as number,
    viewX: 0,
    viewY: 0,
    scratchCanvas:devices?.scratchCanvas,
    respawnCanvas: devices?.scratchCanvas?.(24, 32),
  };
}
export type PlayState = ReturnType<typeof initialState> & SessionCommands;
