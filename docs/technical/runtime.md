# 运行时接口与存档

画面默认按硬件并发数和减少动态效果偏好降低部分波纹与草簇密度。可用 `?quality=low` 强制低画质。生产预览首次联网打开并等待离线资源装完，随后可离线继续。缓存按版本和构建标识隔离，资源下载失败时保留原版。

## 网页运行时

- 以 HTTPS 或本机回环地址打开。主世界和地牢读取 `document.body.dataset.renderer` 确认实际后端。标题、选档、序章和菜单采用 Canvas。使用 `?renderer=canvas` 对照画面。首次丢失设备会尝试重建一次。初始化失败或再次丢失时切回原画布，保留当前会话、输入与存档。单独的火花计算管线失败时，主场景继续由 WebGPU 绘制。
- 主循环每秒模拟 60 步。CPU 当步结算攻击和交易。命中后由战斗所有者通知表现层。图形宿主把命中位置传给冲击波和粒子计算，两个效果都不参与伤害结算。
- 调试桥 `window.__pixelIsekai` 仅在开发环境或本机回环地址可用。正式站点不暴露可写会话。自动化试玩需在本机运行。
- 从 `application` 调用 `createSession(seed, bytes)` 可独立驱动模拟时钟、分配页、任务和提交。浏览器从 `startBrowser()` 启动。业务调用方用 `quoteAction` 获取报价，用 `planCraft` 获取配方预览。确认交易时使用当前库存重新计算并批量提交，提交完成后再播放音效和存档。

## 运行时接口

- `src/economy/index.ts` 的 `quoteAction(snapshot, { kind: 'upgrade', id: 'iron_sword' })` 以快照计算成本和结果。每次返回独立的 `cost`，失败时返回原因及 `next: null`。预览不写入，确认时 `Game` 重算并一次应用，再保存。只依赖公开装备、据点、支线规则及据点存档类型。每种操作固定单次用量，不接收客户端报价。
- `src/inventory/index.ts` 提供 `Inventory`、`ITEM_LIMITS` 和纯校验 `validInventory(items)`。交易前后各项须为容量内的非负整数。游戏按该上限逐项结算奖励，存档模块用同一上限归一化旧档和导入数据。`writeSlot(slot, data)` 对越界库存返回 false，保留原槽位。
- `src/data/index.ts` 的 `resolveWeaponStats(id, levels)` 供预览和实战共用。只依赖武器表。`src/quests/index.ts` 的 `advanceQuest(state, event, stage)` 仅推进合法步骤，`getQuestView` 返回下一目标。两者无 I/O。守夜胜利时由 `Game` 结算，终态读档不发奖。
- `src/world/index.ts` 的 `drawStatic` 只缓存地面，最多 12 个 768×768 块。`drawMotion` 接收时间、画质和相机。`scenery` 绘制可见物件投影并返回按脚底排序所需的绘制项。世界仅依赖资源和地图定义，人物、剧情灯光与结算归 `Game`。
- `Game` 以 `HudData.tideAlert` 标记夜潮，受袭墨锚进入视野时再设 `defending`，收起探索提示。桌面与触控共用实时倒计时。`drawToasts(ctx, toasts, combat)` 默认显示探索消息，守夜现场和 Boss 战只在技能栏上方显示最新一条。`drawDungeonHud` 将阶段和招式并入 Boss 血条。绘制只读取视图数据与资源，不改游戏状态。据点产出照常入账，`Game` 在夜潮和结算提示结束后合并显示相同收益，读档时清空待显示的通知。
- `normalizeSave(raw, slot)` 按白名单和持有关系限制新增字段，未来版本或无效格式报错。`Game.saveNow()` 返回是否实际写入，写失败持续显示警告，成功后清除。`Game.backToTitle()` 写入成功后才清理地牢并切换标题。`src/ui/index.ts` 的 `drawPauseMenu` 读取 `PauseView.saveFailed` 显示取消与重试选项，写入和切换状态由 `Game` 负责。

## 存档（localStorage，3 槽位，**v6**）

- 若返回标题时显示「进度尚未保存」，请保留页面，检查浏览器存储空间，选择「重试保存并返回」或取消退出继续玩。刷新或关闭页面可能丢失上次成功保存之后的进度。
- 自动保存：序章完成/跳过回放卡、主线阶段变化、购置/换装/学火球、加点、落墨/加固/修补/补给、夜潮开始与结算、Boss 击败、终章通关、后日谈、暂停/返回标题、切后台/关闭页面，以及每 9 秒定时。
- v6 保存字段包括 `version: 6`、`levels`、`side`、`prologueSeen/prologueMode`、`items`、`equipment {sword,cloak,amulet,boots,crown, weapon, outfit}`、`ownedWeapons`、`skillSlots`（3 个主动技能槽，默认 `fire/rewrite/jump_slash`）、`skills`（含新增 `jumpSlash/starlight/gust/crescent`）、`flags`、`quest.stage` 0–10、据点/夜潮/坐标、`discoveries`、`explored`、`seenRegions`。
- **旧档兼容迁移**：读入/导入 `version: 1–5` 时保留进度/金币/据点/技能；v1 阶段映射沿用；v1/v2 旧坐标落到新晨星广场；v1–v3 缺省探索字段补空；v1–v4 按已有装备推导 v5 新字段——`sword=true → weapon='apprentice_sword'` + `ownedWeapons`、`cloak/outfitBought=true → outfit='adventurer'`、技能槽补默认值、新技能等级补 0。旧档强化等级补 0，支线补 idle。导出总是写出 v6。
- 标题界面：继续游戏（最近槽位摘要）、新游戏（选槽，覆盖二次确认）、存档管理（读取/删除二次确认/导出 JSON/导入 JSON；非法输入提示「导入失败：…」不影响现有存档）。
