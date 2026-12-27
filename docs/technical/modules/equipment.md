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

## 武器与时装轮换

每局创建一个 `gear = createEquipment()`。应用用 getter 将 `gear.read()` 的 equipment、ownedWeapons、levels 投影到原字段。快照及子对象均冻结，后续命令不会改变旧快照。重开调用 `reset()`，读档用 `restore({ equipment, ownedWeapons, levels })` 复制规范化的字段。没有全局状态或订阅。

应用扣款后用 `gear.grantWeapon()` 获得并装备初始短剑，或用 `gear.grantCloak()` 获得并穿上冒险装。剧情、角色生命、音效和保存由应用协调。守夜奖励用 `gear.grantAccessory('boots')` 或 `gear.grantAccessory('amulet')`。调试授予武器可用 `gear.grantWeapon(id, false)` 保留当前选择。

- `nextWeaponId(current, option)` 按同武器族原循环顺序后接其他武器族候选；数字 option 从零开始，D 循环候选，不要求买齐中间武器。预览和提交共用该顺序。
- `planWeaponChange({ sword, current, option, owned })` 未持剑返回 `needsSword`。已持有目标时返回 `equip`，可购买的目标返回 `buy`。若持有列表缺少初始短剑，轮换到它时返回 `unchanged`，不发起购买。
- `planOutfitChange('civil', true)` 返回 `adventurer`，再次切换回 `civil`。没有旧冒险装时返回 `null`。读档时仍用 `resolveOutfit` 处理无效或未持有的时装。

菜单调用 `gear.cycleWeapon(option)` 或 `gear.cycleOutfit(hasAdventurerOutfit())`。领域按上述计划提交已持有的选择。返回 buy 时由应用发起交易，失败保留跳选状态。预览直接调用纯函数，不触发命令。

## 交易

应用将报价中的 `gear.prepare({ ownedWeapons, levels, equip })` 与背包、支线和据点变更交给同一个 settlement。prepare 复制输入，拒绝过期快照、重复持有、未持有的目标和非法强化。apply 同时替换三个字段，后续步骤异常时 rollback 恢复原快照。只有整批成功才反馈和保存。见[领域及装配测试](../../../tests/integration/owned-loadouts.test.mjs)。

## 基础系统 v1.15.0

toggleWeapon() 仅对已拥有的当前武器切换 sheathed。无武器返回 false，成功返回 true。卸下保留 sword 任务凭证和 ownedWeapons，应用层 weaponDef() 返回 null。

换装和武器交易由应用在当前连段及施法完成后提交；动作中明确拒绝且不消费，不允许将旧动作的前摇与新武器的命中形状混合。初始/旧档强化等级由同一武器目录派生，缺长枪等级归零而非赠送武器。

## 精英掉落的旅者长枪

应用只在主世界精英首次结算时调用 `gear.collectSpear(rng.loot)`。已取得学徒短剑时，从尚未收集的六个词条档位等概率抽一个，返回本次武器预览，当前装备保持不变。未解锁或收齐时返回 undefined 且不消耗随机数。首次获得同时解锁基础长枪。基础款和词条款共享原有长枪强化等级。

`gear.optionCount()`、`gear.preview(option)` 和 `gear.cycleWeapon(option)` 使用同一顺序。最新掉落优先，其后是其他未装备词条、可切回的基础枪与原有武器。只有当前选择生效。切换武器清除选中词条，卸下再佩戴同一件则保留。存档只保存不可变的词条标识列表和选中标识。

在主世界银鬃狼王结算时调用 `gear.collectSpear(rng.loot, 'wolfKing')`。首次有效掉落定向选择 fang，之后复用普通池。基础款与七个词条共用原来的装备所有者，最多十个候选格，不增加背包或存档结构。面板和实际挥击从 resolveWeaponStats 获取同一 reach 与 atkBonus。
