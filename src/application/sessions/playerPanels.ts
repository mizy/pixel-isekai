import {
  ACTIVE_SKILL_BY_ID,
  ACTIVE_SKILL_RANK_KEY,
  EXPLORE_GRID,
  H,
  INK_CAPTURE_COST,
  OUTFIT_BY_ID,
  PLACES,
  POIS,
  POI_BY_ID,
  POI_TOTAL,
  SKILL_SLOT_LABELS,
  STABILITY_MAX,
  STRONGHOLDS,
  STRONGHOLD_BY_ID,
  TILE,
  W,
  WORLD,
  strongholdAnchorPos,
  type ActiveSkillId,
  type StrongholdId,
} from '../../data';
import { SELL_PRICES } from '../../economy';
import type { HudData, InventoryView } from '../../ui';
import * as UI from '../../ui';
import { RECAPTURE_STAGE, REGION_NAMES, SKILL_MAX_RANK, SkillKey } from './rules';
import type { PlayState } from './state';

export function createPlayerPanels(
  session: Pick<
    PlayState,
    | 'player'
    | 'questView'
    | 'questTargetPos'
    | 'world'
    | 'strongholds'
    | 'tide'
    | 'cam'
    | 'poiFound'
    | 'side'
    | 'waitingForPond'
    | 'interactables'
    | 'mode'
    | 'currentPrompt'
    | 'capturedStrongholds'
    | 'nextTideAbs'
    | 'absTime'
    | 'clockLabel'
    | 'regionName'
    | 'sideGoal'
    | 'items'
    | 'input'
    | 'hintBarT'
    | 'bannerT'
    | 'buildGuide'
    | 'flags'
    | 'exploredRows'
    | 'foundPoiCount'
    | 'seenRegions'
    | 'skillSlots'
    | 'skillCooldown'
    | 'activeSkillUnlocked'
    | 'weaponDef'
    | 'lockTarget'
    | 'findInteractable'
    | 'quest'
    | 'monsters'
    | 'skills'
    | 'skillUnlocked'
    | 'skillPoints'
    | 'currentOutfit'
    | 'hasAdventurerOutfit'
    | 'skillRow'
    | 'skillRank'
    | 'equipment'
    | 'swordDamage'
    | 'fireballDamage'
    | 'rewriteBarrierDur'
    | 'rewriteStunDur'
    | 'nextWeapon'
    | 'panelTab'
    | 'ownedWeapons'
    | 'mpRegenRate'
    | 'skillSel'
    | 'panelMsg'
    | 'heroCell'
  >,
) {
  function buildHud(): HudData {
    const p = session.player;
    const q = session.questView();
    const target = session.questTargetPos();
    const markers: UI.UiMarker[] = [
      { x: session.world.portal.x, y: session.world.portal.y, color: '#7fe7ff', size: 2, blink: true },
      { x: PLACES.dungeonDoor.tx * TILE + 8, y: PLACES.dungeonDoor.tz * TILE + 8, color: '#a06bff', size: 3 },
    ];
    for (const def of STRONGHOLDS) {
      const pos = strongholdAnchorPos(def);
      const st = session.strongholds[def.id]!;
      markers.push({
        x: pos.x,
        y: pos.y,
        color: st.captured ? '#7fe7ff' : '#8a7fd0',
        size: st.captured ? 3 : 2,
      });
    }
    let defending = false;
    if (session.tide.active && session.tide.strongholdId) {
      const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[session.tide.strongholdId]);
      defending =
        pos.x >= session.cam.x &&
        pos.x < session.cam.x + W &&
        pos.y >= session.cam.y &&
        pos.y < session.cam.y + H;
      markers.push({ x: pos.x, y: pos.y, color: '#ff5a6e', size: 4, blink: true });
    }
    // 已发现的沿路发现点（v1.4）：未领奖励金色、已领取灰紫
    for (const def of POIS) {
      const st = session.poiFound[def.id];
      if (!st?.found) continue;
      const done = st.opened && !((def.cooldownHours ?? 0) > 0);
      markers.push({
        x: (def.tx + 0.5) * TILE,
        y: (def.tz + 0.5) * TILE,
        color: done ? '#8a86a0' : '#ffd45a',
        size: 2,
      });
    }
    if (
      session.side === 'shore' ||
      session.side === 'hunt' ||
      session.side === 'forge' ||
      session.waitingForPond()
    ) {
      const goal = session.side === 'forge' ? 'anvil' : 'pond';
      const point = session.interactables.find((it) => it.id === goal);
      if (point)
        markers.push({
          x: point.x,
          y: point.y + (session.side === 'hunt' ? 8 * TILE : 0),
          color: '#ff9acb',
          size: 3,
          blink: true,
        });
    }
    if (target) markers.push({ x: target.x, y: target.y, color: '#ffd45a', size: 4, blink: true });
    const prompt = session.mode === 'play' && !defending ? session.currentPrompt() : null;
    const caps = session.capturedStrongholds();
    const nextIn = Math.max(0, (session.nextTideAbs - session.absTime()) * 14);
    const nh = Math.floor((((session.nextTideAbs % 24) + 24) % 24) + 0.0001);
    const nextLabel = `${String(nh).padStart(2, '0')}:00`;
    let tideLine = `下一夜潮 ${nextLabel} · ${Math.ceil(nextIn)}秒`;
    let tideAlert = false;
    let strongholdLine = '暂无据点 · 落墨定稿可定住一方';
    if (session.tide.active && session.tide.strongholdId) {
      const def = STRONGHOLD_BY_ID[session.tide.strongholdId];
      const st = session.strongholds[session.tide.strongholdId]!;
      const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
      tideAlert = true;
      tideLine = `夜潮！${def.name} · ${Math.ceil(session.tide.timeLeft)}秒`;
      strongholdLine = `擦除团剩 ${session.tide.waveLeft} 只 · 稳定 ${st.stability}/${maxStab}`;
    } else if (caps.length > 0) {
      let pick = caps[0]!;
      for (const id of caps) {
        const a = session.strongholds[id]!;
        const b = session.strongholds[pick]!;
        const ra = a.stability / STABILITY_MAX[a.anchorLevel as 1 | 2];
        const rb = b.stability / STABILITY_MAX[b.anchorLevel as 1 | 2];
        if (ra < rb || (ra === rb && a.lastTideAbs < b.lastTideAbs)) pick = id;
      }
      const st = session.strongholds[pick]!;
      strongholdLine = `${STRONGHOLD_BY_ID[pick].name} 稳定 ${st.stability}/${STABILITY_MAX[st.anchorLevel as 1 | 2]}`;
    }
    return {
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      mp: Math.floor(p.mp),
      maxMp: p.maxMp,
      exp: p.exp,
      expNext: p.expNext,
      level: p.level,
      clockLabel: session.clockLabel(),
      regionName: session.regionName(),
      sideGoal: tideAlert || session.side === 'lit' || session.side === 'engraved' ? '' : session.sideGoal(),
      questTitle: q.title,
      questLines: q.lines,
      questProgress: q.progress,
      herbs: session.items.herb,
      prompt,
      minimap: session.world.miniCanvas,
      playerX: p.x,
      playerY: p.y,
      worldSize: WORLD,
      markers,
      showKeybar: session.mode === 'play' && !session.input.touchMode,
      keybarAlpha: Math.min(1, session.hintBarT / 0.5),
      guide: session.mode === 'play' && !defending && session.bannerT <= 0.1 ? session.buildGuide() : null,
      ink: session.items.ink,
      captured: caps.length,
      strongholdTotal: STRONGHOLDS.length,
      territoryLine: `据点 ${caps.length}/${STRONGHOLDS.length} · 墨 ${session.items.ink} · 守夜 ${session.flags.tidesDefended}`,
      tideLine,
      tideAlert,
      defending,
      strongholdLine,
      exploredRows: session.exploredRows,
      exploreGrid: EXPLORE_GRID,
      discoveryLine: `发现 ${session.foundPoiCount()}/${POI_TOTAL} · 区域 ${session.seenRegions.length}/${REGION_NAMES.length}`,
      touch: session.input.touchMode,
      skillSlots: session.skillSlots.slice(0, 3).map((id, i) => {
        const def = ACTIVE_SKILL_BY_ID[id];
        return {
          id,
          key: SKILL_SLOT_LABELS[i] ?? String(i + 1),
          name: def.name,
          short: def.short,
          icon: def.icon,
          mp: def.mp,
          cd: p.skillCd[id] ?? 0,
          cdMax: session.skillCooldown(id),
          locked: !session.activeSkillUnlocked(id),
          color: def.color,
        };
      }),
      weaponName: session.weaponDef()?.name ?? '未持武器',
      comboStage: p.attackT > 0 ? p.attackStage : p.comboT > 0 ? (p.comboNext + 2) % 3 : -1,
      comboActive: p.attackT > 0 || p.comboT > 0,
      lockName: session.lockTarget && !session.lockTarget.dead ? session.lockTarget.name : null,
    };
  }

  function currentPrompt(): string | null {
    const it = session.findInteractable();
    if (!it) return null;
    const tag = session.input.touchMode ? '' : '[E] ';
    if (it.kind === 'npc') return `${tag}与 ${it.label} 交谈`;
    if (it.kind === 'herb') return `${tag}采集 ${it.label}`;
    if (it.kind === 'anchor') {
      const id = it.strongholdId as StrongholdId;
      const def = STRONGHOLD_BY_ID[id];
      const st = session.strongholds[id]!;
      if (session.quest.stage < RECAPTURE_STAGE) return `${tag}调查 墨锚·${def.name}`;
      if (st.captured) return `${tag}查看墨锚 · ${def.name}`;
      const guards = session.monsters.filter(
        (m) => !m.dead && m.role === 'guard' && m.strongholdId === id,
      ).length;
      if (guards > 0) return `${tag}墨锚·${def.name}（守卫 ${guards}）`;
      return `${tag}落墨定稿·${def.name}（墨 ${session.items.ink}/${INK_CAPTURE_COST}）`;
    }
    if (it.id === 'pond' && session.side === 'shore') return tag + '寻找小芦的名钉';
    if (it.id.startsWith('poi_')) {
      const def = POI_BY_ID[it.id.slice(4)];
      return `${tag}${def?.verb ?? '调查'} ${it.label}`;
    }
    return `${tag}调查 ${it.label}`;
  }

  function skillRow(
    key: SkillKey,
    name: string,
    icon: number,
    cost: string,
    desc: string,
    extra: { id?: string; kind?: 'basic' | 'active' | 'passive'; equippedSlot?: number } = {},
  ): InventoryView['skills'][number] {
    const rank = session.skills[key];
    const locked = !session.skillUnlocked(key);
    return {
      name,
      icon,
      cost,
      desc,
      locked,
      rank,
      maxRank: SKILL_MAX_RANK,
      canUpgrade: !locked && session.skillPoints > 0 && rank < SKILL_MAX_RANK,
      ...extra,
    };
  }

  function buildInventory(): InventoryView {
    const p = session.player;
    const outfitId = session.currentOutfit();
    const outfitDef = OUTFIT_BY_ID[outfitId];
    const weapon = session.weaponDef();
    const allItems = [
      { name: '回复药水', icon: 6, count: session.items.potion, desc: 'H 饮用 · 恢复 40 生命' },
      { name: '金币', icon: 3, count: session.items.coin, desc: '通用货币 · 置办行头 / 行商买药水' },
      { name: '墨', icon: 100, count: session.items.ink, desc: '落墨 / 加固 / 委托与守夜所得' },
      ...(session.hasAdventurerOutfit()
        ? [
            outfitId === 'civil'
              ? { name: '旧冒险装（已收纳）', icon: 12, count: 1, desc: '可在装备页切换的时装' }
              : { name: '现代冲锋衣（已换下）', icon: 12, count: 1, desc: '青黑拼色 · 可在装备页切换' },
          ]
        : []),
      {
        name: '月光草',
        icon: 7,
        count: session.items.herb,
        desc: `药园 · 炼药、双刃或卖${SELL_PRICES.herb}金`,
      },
      {
        name: '史莱姆凝胶',
        icon: 8,
        count: session.items.gel,
        desc: `史莱姆 · 锻造、修锚或卖${SELL_PRICES.gel}金`,
      },
      {
        name: '哥布林耳',
        icon: 9,
        count: session.items.ear,
        desc: `哥布林 · 铁剑、修锚或卖${SELL_PRICES.ear}金`,
      },
      { name: '旧卷轴', icon: 10, count: session.items.scroll, desc: '按 R 阅读 · 第 0 笔的线索' },
      { name: '哥布林王冠', icon: 14, count: session.items.crown, desc: '击败哥布林王的证明' },
    ];
    const wardUnlocked = p.level >= 2;
    const wardBonus = (0.3 + session.skills.ward * 0.25).toFixed(2);
    const slotOf = (id: ActiveSkillId): number => session.skillSlots.indexOf(id);
    const activeRow = (id: ActiveSkillId, desc: string): InventoryView['skills'][number] => {
      const def = ACTIVE_SKILL_BY_ID[id];
      const slot = slotOf(id);
      const cost =
        slot >= 0 ? `槽${slot + 1} ${SKILL_SLOT_LABELS[slot]} · ${def.mp} MP` : `未装备 · ${def.mp} MP`;
      return session.skillRow(ACTIVE_SKILL_RANK_KEY[id], def.name, def.icon, cost, desc, {
        id,
        kind: 'active',
        equippedSlot: slot,
      });
    };
    const rankOf = (id: ActiveSkillId): number => session.skillRank(id);
    const skills: InventoryView['skills'] = [
      session.skillRow(
        'slash',
        '基础斩击',
        4,
        'J · 3 段连击',
        session.equipment.sword && weapon
          ? `${weapon.name} · 每段 ${session.swordDamage()} 基础伤害 · 第 3 段重击击退`
          : '未持剑 · 先在格伦处购置学徒短剑（12 金币）',
        { kind: 'basic', equippedSlot: -1 },
      ),
      activeRow(
        'fire',
        session.flags.fireLearned
          ? `命中 ${session.fireballDamage()} 伤害（每级 +2）· 自动追踪锁定目标 · 冷却 ${session.skillCooldown('fire').toFixed(1)}s`
          : '未学 · 去星辉魔法塔找露娜（免费）',
      ),
      activeRow(
        'rewrite',
        session.flags.rewriteUnlocked
          ? `屏障 ${session.rewriteBarrierDur().toFixed(1)}s 挡一次伤害 · 定身 ${session.rewriteStunDur().toFixed(1)}s · 冷却 ${session.skillCooldown('rewrite').toFixed(1)}s`
          : '在西北遗迹拜访觉醒者·艾拉后解锁',
      ),
      activeRow(
        'jump_slash',
        `短位移跃斩 · 落地 ${10 + (weapon?.atkBonus ?? 0) + Math.floor((p.level - 1) / 2) + rankOf('jump_slash') * 3} 伤害 · 击退/踉跄 · 冷却 ${session.skillCooldown('jump_slash').toFixed(1)}s`,
      ),
      activeRow(
        'starlight',
        `护盾 ${1 + (rankOf('starlight') >= 2 ? 1 : 0)} 层挡伤害 · 震退 ${6 + rankOf('starlight') * 3} 伤害 · 冷却 ${session.skillCooldown('starlight').toFixed(1)}s`,
      ),
      activeRow(
        'gust',
        `向目标方向疾冲（无敌）· 路径 ${5 + rankOf('gust') * 2} 伤害 · 冷却 ${session.skillCooldown('gust').toFixed(1)}s`,
      ),
      activeRow(
        'crescent',
        `扇形范围 ${56 + rankOf('crescent') * 6}px 重斩 · ${11 + (weapon?.atkBonus ?? 0) + Math.floor((p.level - 1) / 2) + rankOf('crescent') * 4} 伤害 · 冷却 ${session.skillCooldown('crescent').toFixed(1)}s`,
      ),
      session.skillRow(
        'ward',
        '星辉余韵',
        5,
        wardUnlocked ? '被动 · 已觉醒' : '觉醒 Lv.2 解锁',
        wardUnlocked ? `受击无敌 +${wardBonus}s（每点 +0.25s）` : '觉醒度 Lv.2 解锁（受击无敌 +0.3s）',
        { kind: 'passive', equippedSlot: -1 },
      ),
      session.skillRow(
        'step',
        '疾风步·轻身',
        11,
        'Shift · 无消耗',
        `移动/疾行 +${Math.round(55 + session.skills.step * 6)}%（每点 +6%）`,
        { kind: 'passive', equippedSlot: -1 },
      ),
    ];
    const next = session.nextWeapon();
    const readHint =
      session.panelTab === 0 && session.items.scroll > 0
        ? session.input.touchMode
          ? '旧卷轴：点击此提示条展开阅读（无消耗）'
          : '旧卷轴：按 R 展开阅读（第 0 笔的线索 · 无消耗）'
        : session.panelTab === 0
          ? '行商可买卖药水与素材 · 墨用于落墨定稿与加固墨锚'
          : null;
    return {
      tab: session.panelTab,
      items: allItems.filter((it) => it.count > 0),
      skills,
      equips: [
        {
          slot: '武器',
          name: weapon
            ? `${weapon.name}  →  ${next.name} · ${session.ownedWeapons.includes(next.id) ? '切换' : next.price + ' 金购入'}`
            : '未持武器',
          icon: weapon?.icon ?? 4,
          desc: weapon
            ? `攻 ${weapon.atkBonus}→${next.atkBonus}   速 ${weapon.speed}→${next.speed}   暴 ${Math.round(weapon.crit * 100)}→${Math.round(next.crit * 100)}%`
            : '未购置 · 铁匠铺格伦 12 金币（买后才能按 J）',
          equipped: !!weapon,
        },
        {
          slot: '时装',
          name: outfitDef.name,
          icon: 12,
          desc: outfitDef.desc,
          equipped: true,
        },
        {
          slot: '饰品',
          name: '星辉护符',
          icon: 13,
          desc: session.equipment.amulet
            ? `魔力自然恢复 +0.4/秒（合计 ${session.mpRegenRate().toFixed(1)}/秒）`
            : session.side === 'lit'
              ? '渡灯已点亮 · 此路未获护符'
              : '池岸支线 · 守住刻名碑',
          equipped: session.equipment.amulet,
        },
        {
          slot: '靴子',
          name: '旅人靴',
          icon: 11,
          desc: session.equipment.boots
            ? '移动与疾行速度 +10%'
            : session.side === 'engraved'
              ? '石碑已刻名 · 此路未获旅人靴'
              : '池岸支线 · 守住引路灯',
          equipped: session.equipment.boots,
        },
        {
          slot: outfitId === 'adventurer' ? '已换下' : session.hasAdventurerOutfit() ? '已收纳' : '未获得',
          name:
            outfitId === 'adventurer'
              ? '现代冲锋衣（已换下）'
              : session.hasAdventurerOutfit()
                ? '旧冒险装（已收纳）'
                : '旧冒险装（未获得）',
          icon: 12,
          desc: session.hasAdventurerOutfit()
            ? '可在装备页切换时装（地图小人 / 头像 / 立绘同步）'
            : '杂货商莉莉 8 金币（换上后可自由切换）',
          equipped: false,
        },
      ],
      stats: [
        { label: '觉醒度', value: `Lv.${p.level}` },
        { label: '挥斩伤害', value: weapon ? String(session.swordDamage()) : '未持剑' },
        { label: '魔力恢复', value: `${session.mpRegenRate().toFixed(1)} / 秒` },
        { label: '累计击杀', value: String(session.quest.totalKills) },
      ],
      readHint,
      skillPoints: session.skillPoints,
      skillSel: session.skillSel,
      skillMsg: session.panelMsg,
      touch: session.input.touchMode,
      skillSlots: [...session.skillSlots],
      hero: {
        level: p.level,
        hp: Math.ceil(p.hp),
        maxHp: p.maxHp,
        mp: Math.floor(p.mp),
        maxMp: p.maxMp,
        swordDmg: session.swordDamage(),
        fireDmg: session.fireballDamage() satisfies number,
        kills: session.quest.totalKills,
        ink: session.items.ink,
        captured: session.capturedStrongholds().length,
        skillPoints: session.skillPoints,
        outfit: outfitId !== 'civil',
        outfitName: outfitDef.name,
        actor: session.heroCell(),
      },
    };
  }
  return { buildHud, currentPrompt, skillRow, buildInventory };
}
