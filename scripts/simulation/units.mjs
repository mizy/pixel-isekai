import { savedBuild } from './saved.mjs';
import { styles } from './formation.mjs';
import { readGear } from './loadout.mjs';
import { equipmentSpeed } from '../balance/runtime.mjs';
import { profiles } from './human.mjs';
import { data as D, chars, world, builds, rank, levels } from './rules.mjs';
export const species = ['slime', 'goblin', 'forest_wolf', 'eraser', ...Object.keys(D.WILD)];
export const bosses = ['wolf_king', ...Object.keys(D.FIELD_BOSSES), 'goblin_king'];
export const elites = ['claw_wolf', 'bandit', 'forest_giant', 'valley_guard'];
export const strategies = [
  ...Object.keys(profiles),
  'native',
  'dummy',
  'aggressive',
  'ranged',
  'weakest',
  'evade',
  'healer',
  'flee',
];
export function integer(n, lo, hi, label) {
  if (!Number.isInteger(n) || n < lo || n > hi) throw Error('Invalid ' + label + ': ' + n);
  return n;
}
export function catalog() {
  const region = world.prepareWorld().query();
  const residents = region.npcSpawns.map((n) => ({
    type: 'npc:' + n.id,
    name: n.name,
    portrait: n.portrait,
  }));
  const specials = ['裂爪灰狼', '山贼头目', '森林巨哥布林'].map((name) =>
    region.monsterSpawns.find((s) => s.name === name),
  );
  if (specials.some((s) => !s?.elite)) throw Error('Missing elite definition');
  return { region, residents, specials };
}
function weapon(s) {
  const id = s.weapon ?? 'apprentice_sword',
    refine = s.refine ?? 0;
  if (D.isHuntWeapon(id)) {
    const hunt = D.readHuntRoll(s.hunt);
    if (!Number.isInteger(refine) || refine<0 || refine>D.MAX_REFINE || (refine&&!hunt) || s.roll || s.affix || (s.hunt && !hunt)) throw Error('Invalid hunt weapon');
    return D.resolveWeaponStats(id, D.defaultWeaponLevels(), undefined, hunt ? { id, hunt, rank:refine } : undefined);
  }
  const build = builds.find(
    (b) => b.id === id && b.refine === refine && b.roll === s.roll && b.affix === s.affix,
  );
  if (!build || s.hunt) throw Error('Invalid weapon build: ' + id);
  return build.stats;
}
export function createUnit(s, id, team, point, rng, cat, imitation) {
  const { type } = s,
    npc = cat.residents.find((n) => n.type === type);
  const hero = type === 'hero',
    human = hero || !!npc;
  const policy = s.ai ?? (hero ? 'aggressive' : npc ? 'flee' : 'native');
  if (!strategies.includes(policy) || (!human && ['healer', 'ranged', 'evade'].includes(policy)))
    throw Error('Invalid strategy ' + policy);
  if (Object.hasOwn(profiles, policy) && (!human || s.input !== undefined || s.rewrite !== undefined))
    throw Error(
      'Human reaction policy requires autonomous humanoid without scripted input or opening rewrite',
    );
  if (s.style !== undefined && (!human || !Object.hasOwn(profiles, policy) || !styles.includes(s.style)))
    throw Error('Invalid combat style');
  if (s.saved !== undefined && (!hero || Object.keys(s).some(key =>
    !['type','ai','input','at','team','count','style','tactic','saved'].includes(key))))
    throw Error('Saved hero cannot override equipment, resources or skills');
  const saved = s.saved !== undefined ? savedBuild(s.saved) : undefined;
  let unit;
  if (human) {
    if (
      s.input !== undefined &&
      (!Array.isArray(s.input) ||
        !s.input.every(
          (v, i) =>
            Array.isArray(v) &&
            (v.length === 3 || ([4, 5].includes(v.length) &&
              (D.isActiveSkillId(v[3]) || ['kick','throw','attack','jump','jump_attack',null].includes(v[3])) &&
              (v.length === 4 || typeof v[4] === 'boolean'))) &&
            Number.isInteger(v[0]) &&
            v[0] > (s.input[i - 1]?.[0] ?? 0) &&
            v.slice(1,3).every((n) => Number.isFinite(n) && Math.abs(n) <= 1),
        ))
    )
      throw Error('Invalid movement input');
    const level = integer(saved?.level ?? s.level ?? 5, 1, levels, 'level'),
      gear = saved?.gear ?? readGear(s.gear),
      clothing = D.clothingBenefits(gear?.kit),
      maxHp = chars.playerMaxHp(level, !!gear?.cloak,clothing.hp);
    if (
      s.tactic !== undefined &&
      (!Object.hasOwn(profiles, policy) || !['focus', 'cover', 'duelist'].includes(s.tactic))
    )
      throw Error('Tactics require autonomous human reaction AI');
    const practice = D.readPractice(s.practice,level);
    if (s.practice!==undefined && !practice) throw Error('Invalid practice history');
    const stats = saved?.weapon ?? weapon(s);
    const serial = s.roll ? (s.roll === 'fang' ? D.SPEAR_CAPACITY + 1 : 1)
      : s.hunt ? D.HUNT_START : s.affix ? D.COPY_START : undefined;
    if (s.deed !== undefined && (!serial || s.refine !== D.MAX_REFINE || !D.isWeaponDeed(stats.id, s.deed)))
      throw Error('Invalid weapon deed');
    const ranged = stats.family === 'bow';
    const auto =
      level === 1
        ? s.tactic || ranged
          ? ['parry', 'dodge', 'fire']
          : ['parry', 'dodge', 'jump_slash']
        : ranged
          ? ['fire', 'gust', 'dodge']
          : stats.family === 'fist'
            ? ['parry', 'dodge', 'gust']
            : stats.family === 'staff'
              ? ['fire', 'starlight', 'dodge']
              : ['parry', 'dodge', 'crescent'];
    const configured = s.skillSlots ?? (Object.hasOwn(profiles, policy) ? 'auto' : []);
    if (configured !== 'auto' && (!Array.isArray(configured) || ![0, 3].includes(configured.length)))
      throw Error('Expected auto, [] or three distinct skills');
    const skillSlots = configured === 'auto' ? auto : configured.slice();
    if (s.brush !== undefined && typeof s.brush !== 'boolean') throw Error('Invalid brush');
    const brush = s.brush ?? s.rewrite !== undefined;
    if (s.rewrite !== undefined && !brush) throw Error('Opening rewrite requires brush');
    const ranks = {
      guard: integer(s.guard ?? 0, 0, rank, 'guard'),
      step: integer(s.step ?? 0, 0, rank, 'step'),
      slash: integer(s.slash ?? 0, 0, rank, 'slash'),
      power: integer(s.power ?? 0, 0, rank, 'power'),
      ward: integer(s.ward ?? 0, 0, rank, 'ward'),
      rewrite: integer(s.rewrite ?? 0, 0, rank, 'rewrite'),
    };
    if (s.skillRanks !== undefined) {
      if (!s.skillRanks || typeof s.skillRanks !== 'object' || Array.isArray(s.skillRanks))
        throw Error('Invalid ranks');
      for (const [id, n] of Object.entries(s.skillRanks)) {
        if (!skillSlots.includes(id) || !D.isActiveSkillId(id) || id === 'rewrite')
          throw Error('Rank requires equipped skill');
        ranks[D.ACTIVE_SKILL_RANK_KEY[id]] = integer(n, 0, rank, id);
      }
    }
    unit = {
      kind: 'human',
      input: s.input,
      inputIndex: 0,
      barrierT: 0,
      rewrite: s.rewrite === undefined ? undefined : integer(s.rewrite, 0, rank, 'rewrite'),
      name: npc?.name ?? '主角',
      portrait: npc?.portrait,
      level,
      weapon: stats,
      ...(serial ? { weaponRecord: { serial, rank: s.refine ?? 0, deed: s.deed } } : {}),
      ...(practice && {practice}),
      gear,
      tactic: s.tactic,
      style: s.style,
      ranks,
      skillSlots,
      brush,
      ...(saved ?? {}),
      hp: saved?.initial.hp ?? maxHp,
      maxHp,
      speed: chars.playerStep(
        1,
        0,
        {
          sprint: true,
          boots: equipmentSpeed(gear?.boots, gear?.kit),
          stepBonus: D.footworkSpeed(saved?.ranks.step ?? ranks.step),
          attacking: false,
        },
        1,
      ).vx,
      dir: 'down',
      combo: 0,
      attackT: 0,
      castT: 0,
      animT: 0,
      phase: 0,
      hurtT: 0,
      flashT: 0,
      stunT: 0,
    };
  } else {
    if (
      [
        'gear',
        'practice',
        'guard',
        'step',
        'tactic',
        'skillSlots',
        'skillRanks',
        'brush',
        'rewrite',
        'input',
        'weapon',
        'deed',
        'refine',
        'hunt',
        'roll',
        'level',
        'ward',
        'power',
        'slash',
        'affix',
      ].some((k) => k in s)
    )
      throw Error('Hero configuration on monster');
    const special = cat.specials[elites.indexOf(type)];
    const field = Object.hasOwn(D.FIELD_BOSSES, type) ? type : undefined;
    const king = type === 'wolf_king';
    const guardian = type === 'valley_guard',
      v = D.VALLEY_GUARD;
    const kind = guardian
      ? 'goblin'
      : (special?.kind ?? (king ? 'forest_wolf' : field ? D.FIELD_BOSSES[field].kind : type));
    if (!species.includes(kind) && !['goblin_king', 'eraser'].includes(kind))
      throw Error('Unknown unit ' + type);
    const extra = guardian
      ? {
          name: '残线守卫',
          hp: v.hp,
          dmg: v.damageBeforeElite,
          speed: v.speed,
          aggroR: v.aggroBeforeElite,
          attackCd: 0.8,
        }
      : special
        ? { name: special.name }
        : field || king
          ? { name: D.FIELD_BOSSES[field]?.name ?? cat.region.monsterSpawns.find((x) => (king ? x.wolfKing : x.fieldBoss === field)).name }
          : {};
    unit = chars.spawnMonster(
      rng,
      kind,
      point.x,
      point.y,
      type === 'goblin_king' ? 'boss' : kind === 'eraser' ? 'tide' : 'normal',
      {
        ...extra,
        elite: !!(guardian || special || field || king),
        fieldBoss: field,
        ...(imitation ? {imitation} : {}),
        wolfKing: king,
      },
    );
  }
  return {
    ...unit,
    ...point,
    id,
    type,
    team,
    policy,
    human,
    npc: !!npc,
    dead: false,
    moving: false,
    invulnT: 0,
    meta: {},
    stats: { damage: 0, taken: 0, healing: 0, hits: 0, kills: 0, distance: 0 },
  };
}
