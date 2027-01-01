# 成长 · progression

[模块索引](README.md) · [目标目录](../../../src/progression/) · [架构契约](../architecture.md)

公开入口为 `src/progression/index.ts`。允许直接依赖：data。

| 契约 | 约束 |
| --- | --- |
| 输入 | 经验、有效操作、技能升级与成长配置 |
| 输出 | 经验计算结果、冻结的 ProgressionSnapshot、技能命令结果 |
| 独占状态 | 角色等级、当前经验、下一级门槛、技能等级、可用技能点、主动技能栏、有效战斗贡献与近期习惯 |
| 副作用与清理 | 提交后供角色重算属性 |
| 验收场景 | 一级存读门槛一致，跨级奖励一次结清，点数不足不改变等级或属性 |

## 技能查询与变更计划

应用从当前局提取 `SkillAccess`，传入持武器标记、武器家族、已学火球、改写解锁与等级。旧调用只传 sword 为真时按剑处理。安装、升级、施放、离线参战和穿戴配装都使用同一条件，穿戴时传目标家族。改写不可升级或装入普通槽，画法由角色等级开放。技能键从 data 的主动技能映射及三个固定技能得到。领域不持有会话，不读装备模块。

- `skillUnlocked('crescent', access)` 要求至少 2 级并持剑或长枪。等级、习得标志和武器家族取自 `ACTIVE_SKILL_BY_ID`。装槽、升级、配装预览和释放复核都使用这一查询。
- `planSkillSlot('jumpSlash', 0, slots, access)` 以零为起始下标。成功返回 `assign` 和新槽位数组，已有技能与目标槽交换。无效选择、固定技能和未解锁技能分别返回 `invalid`、`fixed`、`locked`。
- `planSkillUpgrade('fire', access, rank, points, maxRank)` 依次检查解锁、上限和点数。只有 `upgrade` 给出新等级和剩余点数，消耗一点。

## 按局提交

每次创建玩家时独立调用 `createProgression()`。应用通过 getter 读取 `progression.read()`，玩家视图只读暴露 `ExperienceSnapshot` 的 level、exp、expNext。快照、技能等级表和技能栏均冻结。重开时重置旧实例并随玩家替换，旧命令无法写入新局。实例没有外部监听器。

- 一级门槛固定为 40，二级起为 `30 + level * 18`。经验曲线只持久化等级和当前经验，习惯记录独立保存。读档调用 `restore({ level, exp, skills, skillPoints, skillSlots })`，按等级重算门槛。旧档一级 40–47 点经验转为二级 0–7 点，并补一个技能点。按新等级恢复生命、法力上限，保留存档当前值，不重放升级反馈。仅恢复技能时保留现有等级和经验。
- `createAdvancement` 调用 `const plan = progression.prepareExperience(107)`。新局下 `plan.levels` 为 2。若有升级，应用先调用 `vitals.levelUp(plan.levels)`，失败就丢弃计划。成功后同步调用 `plan.commit()`，一次提交等级、余量、门槛与每级一点奖励，再逐级播放反馈。负数或非安全整数经验抛出 RangeError，重复或过期提交抛错，均不写入。

- `progression.assign('jumpSlash', 0, access)` 和 `progression.upgrade('fire', access)` 复用上述计划。只有成功才替换快照，升级同时扣点和加级。技能上限统一取 SKILL_MAX_RANK。旧技能栏保留原值，调用方重新读取最新快照。
- `gainExperience(player, amount)` 仍为纯计算。应用在剧情确认或首次占领后调用 `progression.grantPoints(1)`，负责反馈和保存。
- `progression.debugSetSlot(0, 'gust')` 仅供调试入口使用，检查技能和下标后直接替换该槽，保留跳过解锁与交换的调试语义。

见[经验与存档测试](../../../tests/integration/owned-experience.test.mjs)和[领域及装配测试](../../../tests/integration/owned-loadouts.test.mjs)。

## 基础系统 v1.15.0

技能页使用 `allocate(key, access)` 检查等级与点数。`power`、`guard` 是兼容旧档的字段，游戏菜单仅开放技能升级。该命令返回 preview、confirmed 或 locked / max / noPoints。仅同一快照再次选择相同项才扣 1 点。pending() 查询，cancel() 清空。读档、重置与换槽令预览失效。原 upgrade 命令用于直接提交。
`preparePoints(amount)` 为一次性的对话奖励提供可回滚的事务计划，检查安全正整数、快照仍有效以及 999 点上限。不满足容量不得扣除或标记奖励；应用将其与剧情旗标一起提交，不影响经验或装备。

### 横屏战斗界面

恢复技能时用 combatSlots，画笔可升级但装槽返回 fixed。

### 习惯成长

每位玩家一个 `training`。动作开始时生成一个不可变的 `practiceAction`，多目标挥击、分裂弹、举盾或星辉各自复用同一个对象。只在提交伤害或确认防护成功后调用 `training.credit(action)`。本局按对象身份去重，每次实际挥击按出手秒数乘 10 取整，限 1–6。战技、法术和防守每次 6，同一方向每场至多 12。当前只计会造成真实效果的动作，不含药水、被动伤害与纯演出。护盾先于举盾结算，已经无敌时的闪避不冒领。

例如先用 `training.credit(practiceAction('weapon', .3))` 记录一次有效普攻，再调用 `prepareExperience(18).commit()`。仅正经验且有样本时写入一场，跨级只记一次。读档、离场清除未结动作和未命中弹体的动作关联。升级时只展示本次实际发生变化的成长项，连升多级只在最后一级展示一次合计变化。换槽只恢复技能字段，不能清掉同场样本。存档、切换装备和撤销预览本身不产生贡献。已结算历史只保留最近六场。每场按贡献比例投一票，基础点数与被动等级不变。公式见[成长计算](data.md#成长计算)。

## [技能与衣裤共鸣](../../decisions/017.md)

技能页追加 patternIds，等级键与技能 ID 相同，初始 0 级，最多 3 级。planSkillSlot 和 planSkillUpgrade 使用原有三槽、交换与技能点协议，十招均可从角色 1 级起使用。
