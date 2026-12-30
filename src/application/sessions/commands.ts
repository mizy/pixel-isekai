import type { createProjectileSweep, HitEvent, PendingSkill } from '../../combat';
import type {
  DialogueLine,
  InteriorId,
  Interactable,
  Monster,
  MonsterKind,
  MonsterRole,
  Npc,
  Pickup,
  Projectile,
  StrongholdSave,
} from '../../data';
import {
  type ActiveSkillId,
  type OutfitId,
  type PoiDef,
  type PoiSave,
  type StrongholdDef,
  type StrongholdId,
  type WeaponDef, type Kit,
  type WeaponId,
} from '../../data';
import { type Action, type Economy } from '../../economy';
import type { TouchButtonId, TouchHudState } from '../../input';
import { type Inventory } from '../../inventory';
import { type SaveData, type SaveFlags } from '../../saves';
import type {
  AnchorView,
  HudData,
  InventoryView,
  QuestGuide,
  SlotsView,
  TitleMenuView,
} from '../../ui';
import * as UI from '../../ui';
import { HudView, PlayerState, SkillKey, SlashArcFx } from './rules';
import { type SceneSnapshot, type SceneSnapshotId } from '../../scenes';

export type SkillResult = 'accepted' | 'inactive' | 'invalid' | 'locked' | 'busy' | 'cooldown' | 'mana' | 'capacity' | 'notifying';

export type SessionCommands = import('../../scenes').SceneDraw & {
  monsterFrame: import('../../animation').MonsterFrameResolver;
  clearMonsterFrames(): void;
  onDamage(listener: import('./battleFeedback').DamageListener): () => void;
  offDamage(listener: import('./battleFeedback').DamageListener): void;
  onFireHit(listener: (event: Readonly<HitEvent>) => void): () => void;
  offFireHit(listener: (event: Readonly<HitEvent>) => void): void;
  canUseProp(): boolean;
  useProp(mode: import('../../combat').PropAction): boolean;
  resetScene(): void;
  sceneGeneration(): number;
  sceneSnapshot(): SceneSnapshot;
  hudView(): HudView;
  dispose(): void;
  activeSceneId(): SceneSnapshotId;
  hasAdventurerOutfit(): boolean;
  currentOutfit(): OutfitId;
  heroCell(): number;
  weaponDef(): WeaponDef | null;
  skillRank(id: ActiveSkillId): number;
  mpRegenRate(): number;
  maxHpAt(level: number): number;
  makePlayer(): PlayerState;
  freshStrongholds(): Record<StrongholdId, StrongholdSave>;
  freshFlags(): SaveFlags;
  resetRun(extraMonsters?: number, restoring?: boolean, changes?:import('../../saves').SaveData['worldProps']): boolean;
  openSpawnPos(tx: number, tz: number): { x: number; y: number };
  createMonster(
    kind: MonsterKind,
    px: number,
    py: number,
    role?: MonsterRole,
    over?: Partial<Monster>,
  ): Monster;
  createGuard(def: StrongholdDef, px: number, py: number, attackCd?: number): Monster;

  startRun(): void;
  unlockAudio(): void;
  buildTitleMenu(): { view: TitleMenuView; latest: number | null };
  titleView(): TitleMenuView;
  openSlots(mode: 'new' | 'manage'): void;
  slotsView(): SlotsView;
  slotOccupied(slot: number): boolean;
  mainSlotAction(slot: number): void;
  confirmSlots(ok: boolean): void;
  updateSlots(): void;
  updateTitle(): void;
  startNewGame(slot: number): void;
  finishPrologue(skipped: boolean): void;
  updatePrologue(dt: number): void;
  backToTitle(): void;
  clampPlayerToSpawn(): void;
  enterEpilogue(): void;
  updateEnding(): void;
  collectSave(slot: number): SaveData;
  saveNow(): boolean;
  persistSnapshot(data: SaveData): boolean;
  applySave(data: SaveData): void;
  loadSlot(slot: number): boolean;
  exportSlot(slot: number): boolean;
  triggerImport(slot: number): void;
  importSaveText(text: string, slot: number): boolean;
  touchKeys(id: TouchButtonId): readonly string[];
  skillCooldown(id: ActiveSkillId): number;
  skillCdOf(id: ActiveSkillId): number;
  touchHudState(): TouchHudState;
  update(dt: number): void;
  pressed(k: string): boolean;
  down(k: string): boolean;
  updatePanel(dt: number): void;
  openScrollReader(): void;
  skillUnlocked(key: SkillKey): boolean;
  activeSkillUnlocked(id: ActiveSkillId): boolean;
  skillNames(): Record<SkillKey, string>;
  assignSkillSlot(index: number, slotIndex: number): boolean;
  nextWeapon(): WeaponDef;
  cycleWeapon(): void;
  cycleOutfit(): void;
  tryUpgradeSkill(index: number): boolean;
  setPanelMsg(msg: string): void;
  absTime(): number;
  supplyWait(): number;
  openAnchor(id: StrongholdId): void;
  teleportTargets(id: StrongholdId): readonly { key: string; label: string; x: number; y: number; strongholdId?: StrongholdId }[];
  anchorView(): AnchorView;
  updateAnchor(): void;
  anchorRowAction(id: StrongholdId, i: number): void;
  doTeleport(t: { label: string; x: number; y: number }): void;
  anchorPrimary(id: StrongholdId): void;
  captureStronghold(id: StrongholdId): void;
  fortifyStronghold(id: StrongholdId): void;
  repairStronghold(id: StrongholdId, material?: boolean): void;
  anchorSupply(id: StrongholdId): void;
  updatePause(): void;
  economy(anchorId?: StrongholdId): Economy;
  submitTrade(run:()=>void):void;
  transact(action: Action, anchorId?: StrongholdId): string;
  updateShop(): void;
  openForge(): void;
  sideGoal(): string;
  forgeView(): UI.ForgeView;
  updateForge(): void;
  updateDead(dt: number): void;
  camToPlayer(instant?: boolean): void;
  setThought(text: string, t?: number): void;
  updateEffectsInMenus(dt: number): void;
  updateWorldAmbient(dt: number): void;
  updateDialogue(dt: number): void;
  openDialogue(lines: readonly DialogueLine[], onDone?: () => void): void;
  closeDialogue(runDone: boolean): void;
  openShop(npcId: string): void;
  enterInn(id?:InteriorId):boolean;
  exitInn():boolean;
  interactInn():void;
  restoreInn(local: Readonly<{x:number;y:number}>,home: Readonly<{x:number;y:number}>,id?:InteriorId):boolean;
  updateInnPlay(dt:number):void;
  openValleyGate(): boolean;
  updateValleyGate(): void;
  enterValley(): boolean;
  exitValley(): boolean;
  valleyExitPrompt(): boolean;
  valleyStoryPrompt(): string | null;
  interactValleyStory(): boolean;
  updateValleyChoice(): void;
  commitValleyChoice(choice: import('../../data').ValleyChoice): boolean;
  restAtValleyLamp(): boolean;
  repairValleyBridge(): boolean;
  crossStudio():boolean;
  challengeStudio():boolean;
  chooseEnding(id:string):boolean;
  challengeKnight(): boolean;
  populateValleyEncounter(): boolean;
  updateValleyGuard(dt:number): void;
  settleValleyGuard(monster:Readonly<Monster>): boolean;
  prepareValley(returnPos: Readonly<{x:number;y:number}>, bridgeRestored?:boolean): import('./activeArea').ValleyVisit;
  restoreValley(visit: import('./activeArea').ValleyVisit, region: import('../../saves').RegionSave): boolean;
  discardValley(): boolean;
  updateValleyPlay(dt: number): void;
  activeMonsters(): readonly Monster[];
  activeCollision(): {
    moveWithCollision: (e: { x: number; y: number }, dx: number, dy: number, r: number) => void;
    isSolidAt: (x: number, y: number) => boolean;
  };
  stepBonus(): number;
  rewriteStunDur(): number;
  rewriteBarrierDur(): number;
  rewriteCdDur(): number;
  addHitstop(sec: number, stagger?: number): void;
  addShake(mag: number, sec: number, angle?: number): void;
  shakeOffset(): { x: number; y: number };
  spawnSlashArc(
    x: number,
    y: number,
    angle: number,
    radius: number,
    sweep: number,
    color: string,
    accent: string,
    maxT: number,
    kind?: SlashArcFx['kind'],
    reverse?: boolean,
  ): void;
  monsterCenterY(m: Monster): number;
  updateAutoLock(dt: number): void;
  aimVec(): { x: number; y: number; hasTarget: boolean };
  faceLock(): void;
  handleCombatInputs(): void;
  pressAttack(): void;
  tryActiveSkill(id: ActiveSkillId, slot: number): SkillResult;
  executeSkill(id: ActiveSkillId, target: Monster | null, gustDirection?: PendingSkill['gustDirection']): void;
  executeRewrite(): void;
  startJump(): boolean;
  armJumpAttack(): boolean;
  cancelJump(): void;
  startJumpSlash(target: Monster | null): void;
  landJumpSlash(): void;
  executeStarlight(): void;
  startGust(direction?: PendingSkill['gustDirection']): void;
  executeCrescent(): void;
  executeFrost(): void;
  updateCombat(dt: number): void;
  guardWorldEdge(): void;
  movePlayer(dt: number): void;
  tickPlayerTimers(dt: number): void;
  updatePlay(dt: number): void;
  updateDungeonPlay(dt: number): void;
  dungeonExitPrompt(): boolean;
  startSwing(): void;
  swordDamage(weapon?: WeaponDef | null, kit?: Kit): number;
  fireballDamage(kit?: Kit): number;
  drinkPotion(): void;
  gainExp(amount: number): void;
  selectInteraction(offer:Readonly<Interactable>):boolean;
  nearbyInteractions():readonly Readonly<Interactable>[];
  findInteractable(): Interactable | null;
  updateNpcs(dt: number): void;
  pickNpcTarget(n: Npc): void;
  monsterSuppressed(m: Monster): boolean;
  updateMonsters(dt: number): void;
  updateEraser(m: Monster, dt: number): void;
  onFirstRespawn(m: Monster): void;
  updatePickups(dt: number): void;
  grantReward(reward: Partial<Inventory>): string;
  collectPickup(pk: Readonly<Pickup>): void;
  collisionView: ReturnType<typeof createProjectileSweep>['collisionView'];
  updateProjectiles(dt: number): void;
  applySwordHit(): void;
  castFireball(element?: HitEvent['element']): void;
  monsterId(m: Monster): number;
  projectileId(pr: Projectile): number;
  notifying(): boolean;
  /** Bound to the acquired scene. Stale or non-member targets return null.
   * Observer follow-ups return 'queued' and revalidate enrollment before settlement. */
  damageMonster(
    m: Monster,
    dmg: number,
    source: import('../../combat').DamageSource,
    opts?: import('../../combat').ImpactOptions & { practice?:import('../../progression').PracticeAction },
  ): number | 'queued' | null;
  addInk(amount: number, x: number, y: number): void;
  killMonster(m: Monster): void;
  damagePlayer(dmg: number, from: Monster | null, source?: object): void;
  interact(target: Interactable): void;
  handleAnchorInteract(target: Interactable): void;
  say(speaker: string, portrait: number, texts: readonly string[], onDone?: () => void): void;
  heroPortrait(): number;
  gearStatusLine(): string;
  buySwordFromGeln(): void;
  buyOutfitFromLily(): void;
  openNpcDialogue(n: Npc): void;
  handleObject(target: Interactable): void;
  addToast(text: string, color?: string): void;
  addFloater(
    x: number,
    y: number,
    text: string,
    color: string,
    opts?: { crit?: boolean; scale?: number },
  ): void;
  burst(x: number, y: number, color: string, count: number): void;
  capturedStrongholds(): readonly StrongholdId[];
  activeTideErasers(): number;
  nextTideAbsTime(): number;
  updateStrongholdEconomy(): void;
  onNewDay(): void;
  updateTides(dt: number): void;
  waitingForPond(): boolean;
  startTide(): void;
  spawnTideWave(id: StrongholdId, count: number, _banner: boolean): void;
  openNearWorld(x: number, y: number): { x: number; y: number };
  damageAnchor(m: Monster): void;
  clearTideErasers(): void;
  resolveTide(defended: boolean): void;
  loseStronghold(id: StrongholdId): void;
  suppressAroundStronghold(id: StrongholdId): void;
  applyStrongholdOccupation(): void;
  reconcileProgress(silent?: boolean): void;
  enterDungeon(): void;
  exitDungeon(showToast?: boolean): void;
  leaveDungeon(): void;
  resetDungeonMonsters(): void;
  updateDungeonMonsters(dt: number): void;
  updateBoss(m: Monster, dt: number, busy: boolean): void;
  engageBoss(m: Readonly<Monster>): boolean;
  bossPhaseShift(m: Monster): void;
  execBossMove(m: Monster): void;
  onBossDefeated(m: Monster): void;
  clockLabel(): string;
  nightFactor(): number;
  regionName(): string;
  markExplored(force?: boolean): boolean;
  foundPoiCount(): number;
  poiState(id: string): PoiSave;
  discoverPoi(def: PoiDef): void;
  updateExploration(dt: number): void;
  handlePoi(id: string): void;
  resolvePoi(def: PoiDef): void;
  updateFishing(dt: number): void;
  fishingView(): import('../../ui').FishingView | null;
  travelerChoiceView(): import('../../ui').TravelerChoiceView | null;
  updateTravelerChoice(): void;
  nearestAnchorPos(onlyUncaptured: boolean): { x: number; y: number; label: string } | null;
  questTargetPos(): { x: number; y: number; label: string } | null;
  questView(): { title: string; lines: readonly string[]; progress: string };
  postgamePatrol(): ReturnType<typeof import('../../quests').anchorPatrol>;
  buildGuide(): QuestGuide | null;
  buildHud(): HudData;
  currentPrompt(): string | null;
  skillRow(
    key: SkillKey,
    name: string,
    icon: number,
    cost: string,
    desc: string,
    extra?: { id?: string; kind?: 'basic' | 'active' | 'passive'; equippedSlot?: number },
  ): InventoryView['skills'][number];
  buildInventory(): InventoryView;
  debugStart(): void;
  debugDropRates(
    kind: MonsterKind,
    role?: MonsterRole,
    elite?: boolean,
    n?: number,
  ): { avgMaterials: number; coinRate: number; avgCoins: number };
  debugWarp(tx: number, tz: number): void;
  debugCamera(x: number, y: number): void;
  debugCameraClear(): void;
  debugTalk(id: string): void;
  debugObject(id: string): void;
  debugPanel(tab: 0 | 1 | 2 | 3 | 4): void;
  debugPause(sel?: number): void;
  debugClock(h: number): void;
  debugSetStage(stage: number): void;
  debugPlay(): void;
  debugNewGame(slot?: number, skipPrologue?: boolean): void;
  debugFinishPrologue(skip?: boolean): void;
  debugSkipPrologueRect(): { x: number; y: number; w: number; h: number };
  debugLoadSlot(slot: number): boolean;
  debugOpenSlots(mode: 'new' | 'manage'): void;
  debugSetDayHour(day: number, hour: number): void;
  debugGrantInk(n: number): void;
  debugGrantPoints(n: number): void;
  debugTideNow(): boolean;
  debugResolveTide(defended?: boolean): void;
  debugCapture(id: StrongholdId): boolean;
  debugEnterDungeon(): void;
  debugExitDungeon(): void;
  debugBossHp(hp: number): void;
  debugKillBoss(): void;
  debugImportSave(text: string, slot?: number): boolean;
  debugExportText(slot: number): string | null;
  debugCollectSave(): SaveData;
  debugDefaultSave(slot?: number): SaveData;
  debugNormalizeSave(raw: unknown): SaveData;
  debugSetPlayerHp(hp: number, mp?: number): void;
  debugGiveWeapon(id: WeaponId, equip?: boolean): void;
  debugSetSlot(slot: number, id: ActiveSkillId): void;
  debugSpawnMonster(kind?: MonsterKind, dx?: number, dy?: number, hp?: number): Monster | null;
  debugLockName(): string | null;
  debugJumpState(): Readonly<{
    airborne: boolean; armed: boolean; t: number; total: number; tx: number; ty: number;
    invulnT: number; x: number; y: number; recoverT: number; attackT: number; mp: number;
  }>;
  debugSaveNow(): void;
};
