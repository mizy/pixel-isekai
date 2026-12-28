# 成长 · progression

[模块索引](README.md) · [目标目录](../../../src/progression/) · [架构契约](../architecture.md)

公开入口为 `src/progression/index.ts`。允许直接依赖：data。

| 契约 | 约束 |
| --- | --- |
| 输入 | 经验、加点意图与成长配置 |
| 输出 | 经验计算结果、冻结的 ProgressionSnapshot、技能命令结果 |
| 独占状态 | 角色等级、当前经验、下一级门槛、技能等级、可用技能点、主动技能栏 |
| 副作用与清理 | 提交后供角色重算属性 |
| 验收场景 | 一级存读门槛一致，跨级奖励一次结清，点数不足不改变等级或属性 |

## 技能查询与变更计划

应用从当前局提取 `SkillAccess`，只传持剑、已学火球、改写解锁和等级四项。技能键从 data 的主动技能映射及三个固定技能得到。领域不持有会话，不读装备模块。

- `skillUnlocked('crescent', access)` 同时要求持剑和等级达到 2。菜单查询、装槽与升级共用这一判断。
- `planSkillSlot('jumpSlash', 0, slots, access)` 以零为起始下标。成功返回 `assign` 和新槽位数组，已有技能与目标槽交换。无效选择、固定技能和未解锁技能分别返回 `invalid`、`fixed`、`locked`。
- `planSkillUpgrade('fire', access, rank, points, maxRank)` 依次检查解锁、上限和点数。只有 `upgrade` 给出新等级和剩余点数，消耗一点。

## 按局提交

每次创建玩家时独立调用 `createProgression()`。应用通过 getter 读取 `progression.read()`，玩家视图只读暴露 `ExperienceSnapshot` 的 level、exp、expNext。快照、技能等级表和技能栏均冻结。重开时重置旧实例并随玩家替换，旧命令无法写入新局。实例没有外部监听器。

- 一级门槛固定为 40，二级起为 `30 + level * 18`。存档仍只保存等级和当前经验。读档调用 `restore({ level, exp, skills, skillPoints, skillSlots })`，按等级重算门槛。旧档一级 40–47 点经验转为二级 0–7 点，并补一个技能点。按新等级恢复生命、法力上限，保留存档当前值，不重放升级反馈。仅恢复技能时保留现有等级和经验。
- `createAdvancement` 调用 `const plan = progression.prepareExperience(107)`。新局下 `plan.levels` 为 2。若有升级，应用先调用 `vitals.levelUp(plan.levels)`，失败就丢弃计划。成功后同步调用 `plan.commit()`，一次提交等级、余量、门槛与每级一点奖励，再逐级播放反馈。负数或非安全整数经验抛出 RangeError，重复或过期提交抛错，均不写入。

- `progression.assign('jumpSlash', 0, access)` 和 `progression.upgrade('fire', access)` 复用上述计划。只有成功才替换快照，升级同时扣点和加级。技能上限统一取 SKILL_MAX_RANK。旧技能栏保留原值，调用方重新读取最新快照。
- `gainExperience(player, amount)` 仍为纯计算。应用在剧情确认或首次占领后调用 `progression.grantPoints(1)`，负责反馈和保存。
- `progression.debugSetSlot(0, 'gust')` 仅供调试入口使用，检查技能和下标后直接替换该槽，保留跳过解锁与交换的调试语义。

见[经验与存档测试](../../../tests/integration/owned-experience.test.mjs)和[领域及装配测试](../../../tests/integration/owned-loadouts.test.mjs)。

## 基础系统 v1.15.0

allocate(key, access) 对 power、guard 和技能复用等级与点数检查，返回 preview、confirmed 或 locked / max / noPoints。仅同一快照再次选择相同项才扣 1 点。pending() 查询，cancel() 清空。读档、重置与换槽令预览失效。原 upgrade 命令用于直接提交。
`preparePoints(amount)` 为一次性的对话奖励提供可回滚的事务计划，检查安全正整数、快照仍有效以及 999 点上限。不满足容量不得扣除或标记奖励；应用将其与剧情旗标一起提交，不影响经验或装备。

### 横屏战斗界面

恢复技能时用 combatSlots，画笔可升级但装槽返回 fixed。
