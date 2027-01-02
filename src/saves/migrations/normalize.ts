import { readLifeSave, templateMap } from '../../data';
import {readStreet} from '../snapshots/street';
import {readOffhand,readPractice,isBrushTone,readLoadouts} from '../../data';
import { STUDIO, ENDINGS, endingAvailable, type StudioKey } from '../../data';
import { normalizeGarden } from './garden';
import { type OutfitId } from '../../data';
import {
  ACTIVE_SKILL_IDS, ACTIVE_SKILL_BY_ID,
  DEFAULT_OUTFIT_ID,
  combatSlots,
  DEFAULT_WEAPON_ID,
  EXPLORE_GRID,
  isOutfitId,isInteriorId,
  isWeaponId, weaponFinds, weaponCopies, readKit,
  WORLD_PROPS, worldPropKey, MAP_TILES,
  MAX_REFINE, FORGE_WEAPON_IDS,
  POI_BY_ID, FOREST_TRAVELER_ID, forestTravelerOutcome,
  STABILITY_MAX,
  STRONGHOLDS,
  TILE,
  VALLEY, VALLEY_BRIDGE_MARK, KNIGHT_MARK, VALLEY_GUARD_MARK, ST, isValleyChoice,
  type WeaponId,
} from '../../data';
import { ITEM_LIMITS } from '../../inventory';
import { readErrands, normalizeQuest } from '../../quests';
import { type SaveData, SAVE_VERSION, SLOT_COUNT, defaultSave, validSlot } from '../snapshots/slots';
import { isRecord, num, int, bool, str, rec } from '../validation/fields';

const retiredSkills = Object.freeze(['relay','rime','spindle','well','halo','compass','huntstar','mirror','swarm','sundial']);

function migrateLoadouts(raw:unknown) {
  const out={...rec(raw)};
  for(const key of ['A','B']){
    const entry=rec(out[key]);
    const skills=entry.skills;
    if(Array.isArray(skills) && skills.length===3 && skills.some(id=>retiredSkills.includes(id)))
      out[key]={...entry,skills:combatSlots(skills)};
  }
  return out;
}
/** v1.1（0–8）→ v1.2（0–10）阶段迁移：旧档已有装备/火球，直接落在对应新阶段 */
const V1_STAGE_MAP = [0, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** 把任意输入规范化为合法 SaveData（缺失字段用默认值补齐） */
export function normalizeSave(raw: unknown, slot = 0): SaveData {
  if (!validSlot(slot)) throw new RangeError('无效存档槽位');
  if (!isRecord(raw)) throw new Error('存档内容不是对象');
  if (typeof raw.version !== 'number' || !Number.isInteger(raw.version) || raw.version < 1)
    throw new Error('缺少存档版本号');
  if (raw.version > SAVE_VERSION)
    throw new Error(`存档版本过新（v${raw.version}），当前仅支持 v${SAVE_VERSION}`);
  /** v1.1 旧档：开局自带剑/斗篷/护符/靴与火球，且阶段为 0–8（0 登记 / 1 清剿 / 2 地牢 / 3 艾拉 / 4 落墨 / 5 旧阶段 / 6 Boss / 7 终章 / 8 后日谈） */
  const fromV1 = raw.version < 2;
  /** v1/v2 旧档是 96×96 单页坐标；v3 起世界扩成 384×384 格，旧坐标统一落回新晨星广场 */
  const fromOldMap = raw.version < 3;
  const d = defaultSave(int(raw.slot, slot, 0, SLOT_COUNT - 1));
  if(raw.street)d.street=readStreet(raw.street);
  d.version = SAVE_VERSION;
  d.savedAt = int(raw.savedAt, Date.now(), 0);
  d.playTime = num(raw.playTime, 0, 0, 1e9);
  if(Array.isArray(raw.worldProps)){
    const entries=raw.worldProps.slice(0,WORLD_PROPS.length).map(rec);
    const changes:NonNullable<typeof d.worldProps>[number][]=[];
    for(const p of WORLD_PROPS){
      if(p.kind==='stone')continue;
      const id=worldPropKey(p);
      const value=entries.find(e=>e.id===id);
      if(value?.gone===true)changes.push({id,gone:true});
      else if(value?.gone===false&&p.kind==='crate'){
        const {x,y}=value;
        if(typeof x==='number'&&typeof y==='number'&&x>=0&&y>=0&&x<MAP_TILES*TILE&&y<MAP_TILES*TILE)
          changes.push({id,gone:false,x,y});
      }
    }
    if(changes.length)d.worldProps=changes;
  }
  const life=readLifeSave(raw.life);
  if(life)d.life=life;
  const garden = normalizeGarden(raw.garden);
  if (garden) d.garden = garden;
  d.prologueMode =
    raw.prologueMode === 'watched' || raw.prologueMode === 'skipped' ? raw.prologueMode : 'none';
  d.prologueSeen = bool(raw.prologueSeen, d.prologueMode !== 'none') || d.prologueMode !== 'none';
  if(!d.prologueSeen && raw.arrival==='fall' && typeof raw.creditFrame==='number'
    && Number.isFinite(raw.creditFrame)&&raw.creditFrame>=0)d.creditFrame=raw.creditFrame;
  if(!d.prologueSeen && (raw.arrival==='fall'||raw.arrival==='bridge'||raw.arrival==='after'||
    raw.arrival==='escort'||raw.arrival==='guild'))d.arrival=raw.arrival;
  if (d.prologueSeen && d.prologueMode === 'none') d.prologueMode = 'watched';
  d.day = int(raw.day, 1, 1, 99999);
  d.hours = num(raw.hours, 20, 0, 23.999);
  const p = rec(raw.player);
  const maxWorldCoord = (MAP_TILES - 1) * TILE;
  d.player = {
    x: fromOldMap ? d.player.x : num(p.x, d.player.x, 0, maxWorldCoord),
    y: fromOldMap ? d.player.y : num(p.y, d.player.y, 0, maxWorldCoord),
    dir: ['down', 'up', 'left', 'right'].includes(str(p.dir, 'down')) ? str(p.dir, 'down') : 'down',
    level: int(p.level, 1, 1, 99),
    exp: num(p.exp, 0, 0, 1e7),
    hp: num(p.hp, fromV1 ? 110 : 60, 1, 1e5),
    mp: num(p.mp, 30, 0, 1e5),
  };
  const practice=readPractice(raw.practice,d.player.level);
  if (practice) d.practice=practice;
  const {forge,hunt}=rec(raw.gearRolls);
  const cursor=(n:unknown):n is number=>typeof n==='number' && Number.isInteger(n) && n>=0 && n<=0xffffffff;
  if (cursor(forge)&&cursor(hunt)) d.gearRolls=Object.freeze({forge,hunt});
  d.skillPoints = int(raw.skillPoints, 0, 0, 999);
  const sk = rec(raw.skills);
  // Consume legacy paid ranks once. Re-reading the normalized save sees zero.
  d.skillPoints = Math.min(999, d.skillPoints + int(sk.rewrite, 0, 0, 3));
  if(raw.version<10){
    for(const key of retiredSkills)d.skillPoints=Math.min(999,d.skillPoints+int(sk[key],0,0,3));
  }
  const lessons = Array.isArray(raw.lessons) ? raw.lessons : [];
  d.lessons = ACTIVE_SKILL_IDS.filter(id=>{
    const def=ACTIVE_SKILL_BY_ID[id];
    if(def.learned)return false;
    if((raw.version as number)<9 && raw.lessons===undefined)
      return (!def.action || id==='stone' || id==='frost') && (def.level??1)<=d.player.level;
    return lessons.includes(id) && (def.level??1)<=d.player.level;
  });
  d.skills = {
    ...templateMap(id=>int(sk[id],0,0,3)),
    ...(sk.power ? {power: int(sk.power, 0, 0, 3)} : {}),
    ...(sk.guard ? {guard: int(sk.guard, 0, 0, 3)} : {}),
    slash: int(sk.slash, 0, 0, 3),
    fire: int(sk.fire, 0, 0, 3) satisfies number,
    ward: int(sk.ward, 0, 0, 3),
    step: int(sk.step, 0, 0, 3),
    rewrite: 0,
    jumpSlash: int(sk.jumpSlash, 0, 0, 3),
    starlight: int(sk.starlight, 0, 0, 3),
    gust: int(sk.gust, 0, 0, 3),

    crescent: int(sk.crescent, 0, 0, 3),
    parry: int(sk.parry,0,0,3), dodge: int(sk.dodge,0,0,3),
  };
  const eq = rec(raw.equipment);
  const f0 = rec(raw.flags);
  // v1 旧档默认四件套为 true（旧版开局自带）；v2 新档默认只有现代冲锋衣
  const equippedSword = bool(eq.sword, fromV1);
  const equippedCloak = bool(eq.cloak, fromV1);
  // v1.6：武器 / 时装 / 技能槽（v1–v4 旧档按已有装备推导，不丢进度）
  const rawWeapons = Array.isArray(raw.ownedWeapons) ? raw.ownedWeapons : [];
  const ownedWeapons: WeaponId[] = [];
  for (const w of rawWeapons) if (isWeaponId(w) && !ownedWeapons.includes(w)) ownedWeapons.push(w);
  if (equippedSword && !ownedWeapons.includes(DEFAULT_WEAPON_ID)) ownedWeapons.unshift(DEFAULT_WEAPON_ID);
  const rawWeapon = eq.weapon;
  let weapon: WeaponId | '' = isWeaponId(rawWeapon) && ownedWeapons.includes(rawWeapon) ? rawWeapon : '';
  if (raw.version < 6 && !weapon && isWeaponId(rawWeapon) && !ownedWeapons.includes(rawWeapon)) {
    // 手改/异常存档：保留已声明武器并补进持有表
    ownedWeapons.push(rawWeapon);
    weapon = rawWeapon;
  }
  if (!weapon && ownedWeapons.length) weapon = ownedWeapons[0]!;
  const ownsAdventurer = equippedCloak || bool(f0.outfitBought, false);
  const rawOutfit = eq.outfit;
  let outfit: OutfitId = isOutfitId(rawOutfit)
    ? rawOutfit
    : ownsAdventurer
      ? 'adventurer'
      : DEFAULT_OUTFIT_ID;
  if (outfit === 'starlight') outfit = DEFAULT_OUTFIT_ID;
  if (outfit === 'adventurer' && !ownsAdventurer) outfit = DEFAULT_OUTFIT_ID;
  const finds = ownedWeapons.includes('traveler_spear') ? weaponFinds(eq.finds, weapon) : undefined;
  const copies = weaponCopies(eq.copies, ownedWeapons, weapon);
  const kit = readKit(eq.kit);
  const loadouts=readLoadouts(raw.version<10?migrateLoadouts(eq.loadouts):eq.loadouts,ownedWeapons,{kit,copies,finds});
  d.equipment = {
    ...(isBrushTone(eq.tone)?{tone:eq.tone}:{}),
    ...(loadouts?{loadouts}:{}),
    ...(kit ? {kit} : {}),
    ...(copies ? { copies } : {}),
    ...(finds ? { finds } : {}),
    ...readOffhand(weapon,eq.offhand),
    ...(weapon && typeof eq.sheathed === "boolean" ? { sheathed: eq.sheathed } : {}),
    sword: equippedSword || ownedWeapons.length > 0,
    cloak: ownsAdventurer,
    amulet: bool(eq.amulet, fromV1),
    boots: bool(eq.boots, fromV1),
    crown: bool(eq.crown, false),
    weapon,
    outfit,
  };
  d.ownedWeapons = ownedWeapons;
  const rawSlots = Array.isArray(raw.skillSlots) ? raw.skillSlots : [];
  d.skillSlots = combatSlots(rawSlots);
  const skillTimers = rec(raw.skillCooldowns);
  for (const id of ACTIVE_SKILL_IDS) {
    const remaining = num(skillTimers[id], 0, 0, ACTIVE_SKILL_BY_ID[id].cooldown);
    if (remaining > 0) (d.skillCooldowns ??= {})[id] = remaining;
  }
  const it = rec(raw.items);
  d.items = {
    herb: int(it.herb, 0, 0, ITEM_LIMITS.herb),
    potion: int(it.potion, fromV1 ? 2 : 0, 0, ITEM_LIMITS.potion),
    gel: int(it.gel, 0, 0, ITEM_LIMITS.gel),
    ear: int(it.ear, 0, 0, ITEM_LIMITS.ear),
    coin: int(it.coin, fromV1 ? 12 : 0, 0, ITEM_LIMITS.coin),
    ink: int(it.ink, 0, 0, ITEM_LIMITS.ink),
    scroll: int(it.scroll, 0, 0, ITEM_LIMITS.scroll),
    crown: int(it.crown, 0, 0, ITEM_LIMITS.crown),
  };
  const q = rec(raw.quest);
  const rawStage = int(q.stage, 0, 0, fromV1 ? 8 : 10);
  const mappedStage = fromV1 ? (V1_STAGE_MAP[rawStage] ?? 0) : rawStage;
  d.quest = {
    stage: Math.max(0, Math.min(10, mappedStage === 7 ? ST.DUNGEON : mappedStage)),
    kills: int(q.kills, 0, 0, 9999),
    ...readErrands(q.errands,mappedStage),
    herbsPicked: int(q.herbsPicked, 0, 0, 1e6),
    totalKills: int(q.totalKills, 0, 0, 1e7),
    edgeTouched: int(q.edgeTouched, 0, 0, 99),
    portalUsed: bool(q.portalUsed, false),
  };
  if (raw.version >= 6) {
    const ranks = rec(raw.levels);
    for (const id of FORGE_WEAPON_IDS) {
      if (ownedWeapons.includes(id)) d.levels[id] = int(ranks[id], 0, 0, MAX_REFINE);
    }
    d.side = normalizeQuest(raw.side, d.quest.stage);
  }
  const sh = rec(raw.strongholds);
  for (const s of STRONGHOLDS) {
    const src = rec(sh[s.id]);
    const base = d.strongholds[s.id]!;
    const level = int(src.anchorLevel, 1, 1, 2);
    const maxStab = STABILITY_MAX[level as 1 | 2];
    base.anchorLevel = level;
    base.captured = bool(src.captured, false);
    base.stability = base.captured ? int(src.stability, maxStab, 0, maxStab) : 0;
    base.nextYieldAbs = num(src.nextYieldAbs, 0, -1e6, 1e6);
    base.supplyReadyAbs = num(src.supplyReadyAbs, 0, -1e6, 1e6);
  }
  const f = rec(raw.flags);
  const def = d.flags;
  d.flags = {
    firstKill: bool(f.firstKill, def.firstKill),
    firstRespawnSeen: bool(f.firstRespawnSeen, def.firstRespawnSeen),
    firstDeathSeen: bool(f.firstDeathSeen, def.firstDeathSeen),
    rewriteUnlocked: bool(f.rewriteUnlocked, def.rewriteUnlocked),
    rewriteTried: bool(f.rewriteTried, def.rewriteTried),
    bossDefeated: bool(f.bossDefeated, def.bossDefeated),
    firstPageFinalized: bool(f.firstPageFinalized, def.firstPageFinalized),
    endingSeen: bool(f.endingSeen, def.endingSeen),
    epilogue: bool(f.epilogue, def.epilogue),
    anchorPatrolRewarded: bool(f.anchorPatrolRewarded, def.anchorPatrolRewarded),
    strongholdsLost: int(f.strongholdsLost, 0, 0, 1e6),
    // 旧档已自带装备并会火球：迁移时直接标记已购置/已换装/已学会，不再要求重新购买
    swordBought: fromV1 ? true : bool(f.swordBought, equippedSword),
    outfitBought: fromV1 ? true : bool(f.outfitBought, equippedCloak),
    fireLearned: (fromV1 ? true : bool(f.fireLearned, false)) satisfies boolean,
  };
  // v1.4：发现点 / 探索雾格 / 首次踏足区域（旧档缺省为空）
  const disc = rec(raw.discoveries);
  d.discoveries = {};
  for (const id of Object.keys(POI_BY_ID)) {
    const src = rec(disc[id]);
    d.discoveries[id] = {
      found: bool(src.found, false),
      opened: bool(src.opened, false),
      usedAbs: num(src.usedAbs, -999, -1e6, 1e6),
    };
    if (id === FOREST_TRAVELER_ID) {
      const outcome = forestTravelerOutcome(src.travelerOutcome);
      if (outcome && d.discoveries[id]!.found && d.discoveries[id]!.opened)
        d.discoveries[id]!.travelerOutcome = outcome;
    }
  }
  const explored = Array.from({ length: EXPLORE_GRID }, () => 0);
  d.explored = explored;
  if (Array.isArray(raw.explored)) {
    for (let i = 0; i < EXPLORE_GRID; i++) {
      explored[i] = int(raw.explored[i], 0, 0, (1 << EXPLORE_GRID) - 1);
    }
  }
  d.seenRegions = Array.isArray(raw.seenRegions)
    ? raw.seenRegions.filter((r): r is string => typeof r === 'string').slice(0, 32)
    : [];
  const timers=rec(raw.pageCooldowns);
  d.pageCooldowns={ring:num(timers.ring,0,0,90),undo:num(timers.undo,0,0,15)};
  d.pages = raw.version>=7 && Array.isArray(raw.pages) ? [...new Set(raw.pages.filter((v):v is string=>
    typeof v==='string' && /^[a-z0-9_]{1,48}$/.test(v)))].slice(0,256) : [];
  // Legacy saves lacked the page homecoming mark. Preserve confirmed departures
  // and original pre-epilogue visits; an undecided epilogue visit is not proof of return.
  const forest = d.discoveries[FOREST_TRAVELER_ID];
  if (raw.version < 7 && (d.discoveries.traveler_north?.opened ||
    (forest?.opened && (forest.travelerOutcome === 'directed' || forest.travelerOutcome === 'rested' ||
      (!d.flags.epilogue && !forest.travelerOutcome))))) d.pages = ['rescued'];
  // This mark was introduced with actual v8 valley travel; do not let
  // a legacy or unrelated first-page record invent a repaired second-page bridge.
  if(!(raw.version>=8 && d.quest.stage===ST.EPILOGUE && d.flags.epilogue && d.quest.portalUsed))
    d.pages=d.pages?.filter(mark=>mark!==VALLEY_BRIDGE_MARK && mark!==VALLEY_GUARD_MARK);
  // A choice is a completed second-page event, not a fabricated legacy unlock.
  if(raw.version>=8 && d.quest.stage===ST.EPILOGUE && d.flags.epilogue && d.quest.portalUsed &&
    isValleyChoice(q.valleyChoice))d.quest.valleyChoice=q.valleyChoice;
  if(!d.quest.valleyChoice)d.pages=d.pages?.filter(mark=>mark!==KNIGHT_MARK);
  // Old coordinates always describe the first page; no implicit migration into a new region.
  const region = rec(raw.region);
  if(raw.version>=8 && d.prologueSeen && isInteriorId(region.id) &&
      typeof region.x==='number' && typeof region.y==='number' && Number.isFinite(region.x) && Number.isFinite(region.y))
    d.region={id:region.id,x:region.x,y:region.y,...(region.id==='morningstar-guild'&&typeof region.district==='string'&&
        ['street','grain','glen','rosa','market','guild'].includes(region.district)?{district:region.district}:{})};
  if (raw.version >= 8 && d.prologueSeen && d.quest.stage === ST.EPILOGUE && d.flags.epilogue &&
      region.id === VALLEY.id && typeof region.x === 'number' && typeof region.y === 'number' &&
      Number.isFinite(region.x) && Number.isFinite(region.y) &&
      region.x >= 0 && region.y >= 0 && region.x < VALLEY.size * TILE && region.y < VALLEY.size * TILE)
    d.region = { id: VALLEY.id, x: region.x, y: region.y };
  const has=(id:string)=>!!d.pages?.includes(id);
  for(const stage of [STUDIO.gallery,STUDIO.deep,STUDIO.finale])
    if(!has(stage.requires))d.pages=d.pages?.filter(v=>v!==stage.mark);
  const ending=ENDINGS.find(e=>has(e.id));
  d.pages=d.pages?.filter(v=>!ENDINGS.some(e=>e.id===v)||v===ending?.id&&endingAvailable(v,has));
  if(d.region?.id===VALLEY.id&&region.studio!==undefined){
    if(typeof region.studio==='string'&&Object.hasOwn(STUDIO,region.studio)&&has(STUDIO[region.studio as StudioKey].requires))
      d.region={...d.region,studio:region.studio as StudioKey};
    else d.region={id:VALLEY.id,x:VALLEY.entry.tx*TILE+8,y:VALLEY.entry.tz*TILE+8};
  }
  return d;
}
