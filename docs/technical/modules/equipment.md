# 装备 · equipment

[模块索引](README.md) · [目标目录](../../../src/equipment/) · [架构契约](../architecture.md)

公开入口为 `src/equipment/index.ts`。允许直接依赖：inventory、data。

| 契约 | 约束 |
| --- | --- |
| 输入 | 装备意图、交易报价中的武器结果、已规范化的存档字段 |
| 输出 | 冻结的 EquipmentSnapshot、轮换结果、可回滚的交易变更 |
| 独占状态 | 装备槽、已持有的武器、武器强化等级 |
| 副作用与清理 | 更新槽位，不复制物品或直接改角色属性 |
| 验收场景 | 未持有时换装失败且原装备保留 |

## 主手与副手

```mermaid
stateDiagram-v2
    单剑 --> 剑盾: toggleShield()
    剑盾 --> 单剑: toggleShield()
    剑盾 --> 双手占用: 换入双手武器或成对武器
    双手占用 --> 单剑: 选择单手剑
    双手占用 --> 剑盾: 穿戴剑盾配装
```

`gear.toggleShield()` 要求当前持有并装备可配盾的单手剑，操作失败保留原快照。基础木盾随单手剑共享，持有资格由 `ownedWeapons.some(canEquipShield)` 推导。相较单独维护盾牌数量，这避免旧档补发和重复领取。收剑保留搭配并隐藏双手装备。存档、交易、A/B 配装与换装统一用 `readOffhand` 清除不兼容值。应用在当前帧稳定后切换并存盘，失败回滚。战斗与工厂只读 `FramePose.offhand`，逐帧计算盾牌位置，不保存动画状态。

## 武器与旧档形象

每局创建一个 `gear = createEquipment()`。应用用 getter 将 `gear.read()` 的 equipment、ownedWeapons、levels 投影到原字段。快照及子对象均冻结，后续命令不会改变旧快照。重开调用 `reset()`，读档用 `restore({ equipment, ownedWeapons, levels })` 复制规范化的字段。没有全局状态或订阅。

应用扣款后用 `gear.grantWeapon()` 获得并装备初始短剑，或用 `gear.grantCloak()` 获得并穿上冒险装。剧情、角色生命、音效和保存由应用协调。池岸安放奖励用 `gear.grantAccessory('boots')` 或 `gear.grantAccessory('amulet')`。调试授予武器可用 `gear.grantWeapon(id, false)` 保留当前选择。

- `nextWeaponId(current, option)` 按同武器族原循环顺序后接其他武器族候选；数字 option 从零开始，D 循环候选，不要求买齐中间武器。预览和提交共用该顺序。
- `planWeaponChange({ sword, current, option, owned })` 未持剑返回 `needsSword`。已持有目标时返回 `equip`，可购买的目标返回 `buy`。若持有列表缺少初始短剑，轮换到它时返回 `unchanged`，不发起购买。
- `planOutfitChange('civil', true)` 返回 `adventurer`，再次切换回 `civil`。没有旧冒险装时返回 `null`。读档时仍用 `resolveOutfit` 处理无效或未持有的旧形象。衣裤材质另由当前穿戴实例决定。

武器轮换调用 `gear.cycleWeapon(option)`。`gear.cycleOutfit(hasAdventurerOutfit())` 只保留旧形象能力，不增加装备槽。领域按上述计划提交已持有的选择。返回 buy 时由应用发起交易，失败保留跳选状态。预览直接调用纯函数，不触发命令。

## 交易

应用将报价中的 `gear.prepare({ ownedWeapons, levels, equip })` 与背包、支线和据点变更交给同一个 settlement。prepare 复制输入，拒绝过期快照、重复持有、未持有的目标和非法强化。apply 同时替换三个字段，后续步骤异常时 rollback 恢复原快照。只有整批成功才反馈和保存。见[领域及装配测试](../../../tests/integration/owned-loadouts.test.mjs)。

## 基础系统 v1.15.0

toggleWeapon() 仅对已拥有的当前武器切换 sheathed。无武器返回 false，成功返回 true。卸下保留 sword 任务凭证和 ownedWeapons，应用层 weaponDef() 返回 null。

换装和武器交易由应用在当前连段及施法完成后提交；动作中明确拒绝且不消费，不允许将旧动作的前摇与新武器的命中形状混合。初始/旧档强化等级由同一武器目录派生，缺长枪等级归零而非赠送武器。

## 精英掉落的旅者长枪

主世界常规精英结算调用 `gear.collectSpear(rng.loot, 'elite')`。学徒短剑解锁后六种词条独立等概率抽取，允许同名同词条共存。史莱姆王调用 `gear.collectSpear(rng.loot, 'wind')`，古代石像守护者传 `'edge'`。应用层选择词条池，装备域只按池抽取对应的三个品阶，首杀与复战均可重复，每次成功只取一个随机数。普通栏 1–6 号，未解锁或已满时不消耗长枪随机数。狼王传入 `'wolfKing'`，首次狼牙保留第 7 位，此后和默认收藏模式一样补缺少的普通词条。首次拾取解锁基础长枪，每把独立强化，新增实例从 +0 开始。面板和挥击均由 resolveWeaponStats 计算。

`gear.preview(option)`、`gear.optionSerial(option)` 和 `gear.cycleWeapon(option)` 使用相同的候选顺序。最多十个候选。存档以冻结的 instances、selectedSerial 为准，rolls 和 selected 为兼容投影。旧档按原列表去重，恢复时确定编号并保留已选词条。编号只在当前存档的实例存续期间有效，空位可复用。

装备页调用 `gear.requestRemoval(serial)` 预览，`gear.pendingRemoval()` 查询。允许未装备的普通长枪、再铸铁剑与双刃、编号猎装。保护锁定件、狼牙、当前武器和基础款。预览绑定当时的装备快照，不入档，切换面板或目标时调用 `gear.cancelRemoval()`。在模拟步结束的稳定写档阶段，应用检查选中位置并调用 `gear.confirmRemoval(serial)`，过期及重复确认无效。分解前通过 `inventory.prepare` 校验凝胶容量，确认成功才应用回收，奖励数量与确认页共用 `SPEAR_SALVAGE.gel`。写入失败时应用调用该次库存变更的 `rollback()` 与 `gear.restore(before)`，同时恢复库存和装备。此流程使用直接命令和查询，无新增订阅。


### 长枪强化与兼容

有实例时，基础款等级存在 `finds.baseRank`，每把枪的 `instances[].rank` 缺省为 0。旧档无 baseRank，`gear.restore` 将原等级赋给当时已有的每一把和基础款。没有任何实例时仍沿用原 levels。删除最后一把备用枪保留基础款等级，复用空位不会复用已分解枪的等级。

应用和战斗继续读取 `gear.read().levels.traveler_spear`，它反映当前选中实例，未选中词条枪时反映基础款。例：装备 #2 后调用 `gear.preview(0)` 比较候选，预览按候选自己的编号查等级。交易使用 `gear.prepare(next)`，按原快照中的选中编号写回，换装后旧计划失效。强化从熔炉在稳定阶段提交，写档失败按逆序撤回装备与库存，无新事件或订阅。

### 铁剑与疾风双刃逐把强化

应用查询 `gear.copySlot()`，第 8–13 号槽由两类共用，1–7 保留原长枪协议。基础款仍由 ownedWeapons 解锁。重复锻造的报价携带 duplicate，应用交给 `gear.prepare`，提交前再验证持有、槽位和快照身份。装备域保存 copies 中的基础等级和每把编号武器等级，向战斗投影当前等级，换到其他类型后投影基础等级。旧档没有 copies 时保持原等级，最后一件副本分解后还原旧结构。编号为空位复用标识，分解确认额外绑定快照。无新增事件、跨域依赖或写入口。

### 编号武器属性

确认再铸时应用在报价成功后从独立制造流抽一次，将 `forgeTraits(session.rng.forge())` 传给装备交易。点击预览、拒绝旧订单、换装及强化均不抽取。写档失败回滚库存和装备，已消耗的制造随机数不回退。装备预览、实战和强化预览按同一编号向数据域传递 `resolveWeaponStats(id, levels, undefined, copy)`，先取基础强化值，再应用该实例的加成。未持有、基础款、无词条旧档和其他武器不继承加成。没有新增事件、场景状态或依赖方向。

### 按实例防误拆

装备域在普通长枪、再铸武器与猎装实例上保存可选的 `locked: true`。旧档缺省为未锁定，狼牙和基础款本身不可拆。面板通过 `gear.isLocked(serial)` 查询，应用在稳定帧核对选择和快照，再调用 `gear.setLocked(serial, true)`，保存失败恢复快照。显式传目标值可避免重复请求反转锁定状态。锁定不阻止换装和强化，分解预览由装备域拒绝，状态变更会使旧确认失效。锁随实例消失，空槽复用不继承。

### 衣裤与传奇

`workshop.ts` 私有。每局 createEquipment 独占六格、衣裤穿戴、印记及确认状态。gear.collectKit(style, draw) 处理首领掉落。gear.selectKit(2) 后可查询 gear.kitView(gel)，确认后调用 gear.workOnKit(action, draw, marked)。返回空串表示成功。预览绑定原快照，切换、还原和换局清理确认。应用负责预算和持久化。

### P2 猎装实例

应用层判断击杀资格和掉落来源，使用独立的会话随机流调用 `gear.collectHunt('oak_staff', 'boss', rng.hunt)`。装备域只负责入栏，返回新实例或 undefined，不自动换装。首次入栏同时解锁该种基础款。沿用 copies 选择、锁定、分解与存档校验，猎装编号 14–19，20 仅供首领使用。满栏不抽词条，不替换任何装备。编号是可复用槽位，分解确认须绑定当时快照。

猎装只持久化四项整数，缺项用零。品质取非零项数，传奇效果由武器类型推导。读档拒绝越界、重复编号和未拥有类型。普通再铸的 rank、traits 不参与猎装结算。

setLoadout 和 useLoadout 按 A/B 保存或恢复武器实例、衣裤和三技能引用。readLoadouts 每次重建时验证归属，拆解清除引用。技能合法性、写盘失败回滚由应用协调，装备不直接修改技能。

画笔随 A/B 的实例引用和技能一起保存。setBrushTone 调整当前画法，setLoadout 保存，useLoadout 恢复。切换不重算已存在的屏障或冷却，不消耗材料。

### 实际属性和掉落

`equipmentAttributes(kit, weapon)` 只读展示已结算的武器、衣裤、套装贡献。力量对应普攻加值，敏捷对应相对同型号基础出手速度的百分位差，智力对应火球加值。调用方不能把展示值再次加入攻击。衣服的体质与裤子的幸运分别为该件等级 + 1，未穿为 0。`clothingBenefits(kit)` 提供生命上限、步速和掉落修正，可与鞋和披风叠加，切装不叠加旧装备。

只有获得随机猎装并入栏时，`rollHuntWeapon(source, draw, luck)` 将稀有档最高的 0–3 张品质签转给史诗档。传奇、其他奖励与直接掉落概率独立。取整后每档按百分之一为单位。`scripts/balance/kit.mjs` 按合法穿戴枚举，`tests/integration/hunt.test.mjs` 覆盖两类来源的全部 100 张签。

### 指定重铸

`gear.kitView(gel).reforge` 仅返回选中实例的合法选项。预览保存当前装备快照和操作，切页、换件、移除或锁定使其失效。应用先保留主线费用并准备 `kitCost` 报价，再调用 `gear.workOnKit('reroll:attack', rng.forge)`。只对有效操作抽一次，不接受客户端传入结果。写盘失败复原原件、穿戴和材料，制造流沿用原回滚边界。

- 猎装按 `HUNT_LIMITS` 中已有属性的闭区间等权重掷。编号长枪保留锋锐或疾风，只取该系列的三个档次。
- 再铸铁剑、双刃与衣裤沿用已有词条两档。固定传奇组合、狼牙、基础款和缺失项不参与。回蓝、火球用实际显示单位换算，存档仍保存原整数。
- `tests/integration/reforge.test.mjs` 核实解码、跨武器与过期预览。`tests/e2e/reforge.mjs` 用受控库存验证双宽触屏、取消、保存和面板。

### 一把武器的一次命名

装备域负责实物和持久化。`wielded()` 返回带实例编号、强化级与身份标记的只读信息，`honor(serial)` 返回行囊使用的品名、来源与条件。游戏和仿真在同一个战斗动作实现中判断命中经历。应用在击杀掉落和存盘之前提交 `gear.awardWeapon(proof.item, proof.deed)`。装备端再次确认当前实物、强化级、种类与未命名状态。锁定保护财产，不妨碍战斗留名。

持久化只写入封闭枚举 `deed` 和可选掉落来源 `origin`。显示文字、颜色、视觉状态以及用于区分编号复用的临时身份都不进存档。无来源历史件显示「旧藏」，再铸件来自铁砧。满强化的编号长枪可获得 `pierce` 或 `riposte`，其余五种编号武器使用 `finish`。旧档缺失、不兼容、未满级或未知事件均不显示专名。切换配装、重铸及再次保存保留战绩，分解该件则一并失效。

### 同名配装引用

可掉落武器的基础款保存为 `{weapon,base:true}`，独立副本保存为 `{weapon,serial}`。读档时同时检查持有模板和副本归属，二者矛盾或副本不存在则放弃对应方案。该标记不创建第二把基础武器，不迁移到同名随机装备。

## [技能与衣裤共鸣](../../decisions/017.md)

gear.workOnKit 接受 Weave，由熔炉提交。每次给第一个空格分配独立的零级实例，保留原穿戴和印记。成功返回空串并选中新件，满栏返回错误且不抽词条。库存和持久化由应用提交，失败恢复原快照。KitAction 仍仅允许管理动作。
