# 开发脚本与验证

在仓库根目录执行命令。

```bash
pnpm assets                  # 程序化回退素材（不触碰 public/assets/ai/）
pnpm ai-modern:generate      # 豆包重出第一幕 key art（原始图 .verify/ai-modern/；额度耗尽报错、不自动走付费兜底）
pnpm ai-modern:build         # 1920×1080 key art + 手机/画布/窗特写裁切 + modern-manifest.json
node scripts/ai-art/generate.mjs --only hero-civil --asset walk|faces   # 现代装主角表（豆包）
pnpm ai-art:build -- --only hero-civil   # 重切 hero-civil 精灵表/头像（需 .verify/ai-art/raw）
pnpm ai-art:generate / pnpm ai-art:build / pnpm ai-env:generate / pnpm ai-env:build  # 历史角色/环境管线
pnpm typecheck && pnpm build
pnpm preview --port 5184 --strictPort
pnpm playtest                # node scripts/playtest.mjs http://localhost:5184
node scripts/ai-art/generate.mjs --only hero,hero-civil --asset actions  # v1.6 动作表（豆包）
pnpm ai-art:build -- --only hero,hero-civil                              # 切片动作表 + 行走表/头像
```

回归依赖本机 Chrome 和项目内的 playwright-core。`scripts/playtest-v17.mjs` 使用隔离槽位覆盖交易、支线、存档异常、地图分块与碰撞。回归中使用测试夹具，正常输入 E2E 独立验收。

`scripts/playtest.mjs` 覆盖：标题（v1.2 菜单 + v1.6 动作表加载）→ 新游戏/槽位（v6 存档默认字段）→ 现代幕 key art/热点/手机相机特写/便签/窗/画布/转场（或跳过回放卡）→ 落镇冲锋衣（J/K 拦截、0 金币、0 药水、无剑无魔法）→ 罗兰/世界边缘劝回 → 米拉登记预支 20 → 格伦买剑（J 解锁）→ 莉莉买衣（换装、0 金币、冲锋衣入包）→ 露娜学火球（K 解锁）→ 米拉接清剿 + 试用药 → 首次击杀/17 秒刷新 → 3 杀尾款 → **v1.6 自动锁定/3 段连击/跳斩/火球自动瞄准** → 地牢入口 → 艾拉 → 技能点/像素改写 → **技能页 3 槽切换与技能升级数值** → 两处据点 → reload → 夜潮守住/失败/加固/修补/补给 → 地牢/哥布林王三阶段/镇子定稿 → 行囊/卷轴/**装备页武器购买切换与时装切换**/商店/暂停/帮助/音效/药水/采药 → 存档导出/非法导入/v1 旧档迁移（推导 v5 武器/时装/技能槽）/合法导入/删除/读取 → 终章（8:47 惊醒）→ 通关画面 → 后日谈（传送门/卷轴 v1.2 口径）→ reload → 触屏 844×390（8 键布局/紧凑 HUD/触屏跳斩/跳过回放卡/对话隐藏控件）。报告：`.shots/playtest-v17-report.json`、`.verify/v17-playtest-report.json`、`.verify/v17-exported-save-slot1.json`；截图 `.shots/v17-*.png`。

## 架构约束与夹具

| 命令 | 判定对象 | 失败含义 |
| --- | --- | --- |
| `pnpm test:fixtures` | 临时工程和运行轨迹正反例 | 检查器误判、漏判或行为断言未识别错误字段 |
| `pnpm check:architecture` | Git 已跟踪和未忽略的新代码、目录树、模块文档、依赖白名单 | 逐项打印规则、路径、行号或依赖链。旧代码同样受检 |
| `pnpm test:contracts` | application、combat、memory、compute 真实入口和集成适配器 | PENDING 表示尚无入口，CONTRACT 表示适配器缺失或行为不符，均返回非零 |
| `pnpm test` 或 `pnpm test:architecture` | 上述三项和 typecheck | 全部运行，任一失败返回非零。PR 与 main 推送的 Architecture 工作流逐项运行 |

### 静态边界

- 以仓库根目录运行。代码按物理行计数，注释和空行均计入，行尾换行不额外增加一行。第 500 行允许，第 501 行失败。文档、资源、依赖与构建产物不参与。不得在扫描中排除历史超长代码。
- 每个源码领域以 `src/<领域>/index.ts` 暴露能力。领域内可相对导入内部实现，外部只能使用公开入口。禁止同名平铺文件抢占解析、跨域转导出、跨域内部路径、循环依赖和不透明的动态加载。只有 main.ts 和 sw.js 作为平台入口允许保留在源码根部。main.ts 只接入 application。
- 规则依据 TypeScript 解析静态导入、类型导入、转导出、字面量动态导入和 require。白名单表示可直接引用的源码领域，调用能力可以经 application 注入。模块目录变更同时更新 [模块协议](modules/README.md)、[架构目录树](architecture.md) 和 scripts/architecture/domains.mjs。
- 结构检查覆盖业务类、常见可变全局、直接或简单别名写入、发布接口泄漏、事件字段可写等模式。自定义类只接受 application 私有构造、静态只读实例、无继承的内部资源形式。第三方对象允许调用。静态语法检查无法证明所有别名、闭包、深层只读和副作用安全，仍需类型检查、真实行为测试及所有权评审。

### 行为协议接入

[行为夹具](../../tests/architecture/fixtures/contracts.mjs) 为每个场景定义可观察结果。每个领域对应 `tests/integration/<领域>.contract.mjs`，导出 `async function run(scenario)`，从实际领域公开入口驱动一份隔离实例，返回观测记录，finally 销毁。适配器可使用测试设备或确定性时间源，禁止导入期望表构造结果。Node 22 下可用项目已有 Vite 的 ssrLoadModule 加载 TS 入口。真实 WebGPU 仍需浏览器验收。

- combat 从 100 HP 和 10 点伤害开始，检查提交后通知、被拒绝和取消、重复候选、跨场景、兼容 onFireHit/offFireHit、退订销毁以及无订阅时结算。观察者只能订阅。
- memory 用小容量池强制复用、耗尽和作用域重置，检查对齐、越界、代次及未完成提交的租期。
- compute 注入可控完成顺序，检查迟到、溢出、取消、设备丢失、脏区间、常驻粒子和任务环。CPU 补算只提交一次。
- application 以满包制作、重复领奖、暂停、关闭表现、多步追赶验证一致性。对相同输入与种子比较伤害、掉落和任务结果。

夹具自测只验证规则与断言。所有实际入口和适配器通过之前，禁止宣称运行时合格。合入还须执行架构规范中的浏览器、存档、网络、性能和降级验收。工作流报告失败，是否阻止 GitHub 合并取决于仓库分支保护的必需检查配置。

### 基础运行时实测

- `pnpm test:runtime` 使用 Vite 加载真实入口，覆盖内容依赖、固定时钟、回滚、重入、设备失效、资源回收和内存布局。此项纳入 pnpm test。
- `pnpm test:webgpu` 使用本机 Chrome 和临时本地服务，验证实际 Worker 消息、取消、背压及 WebGPU 计算。GPU 测试以 100003 个元素执行两轮累加，包含非完整工作组，最终只回读一次逐项比对。无可用设备时失败，不计入 Canvas 回退成功。此项需在有 WebGPU 的机器上单独执行。

### 浏览器与性能

先运行 `pnpm build`。以下命令使用独立 Chrome 配置，不读取日常浏览器标签和存档。

| 命令 | 核验内容 |
| --- | --- |
| `pnpm test:renderer` | 启动本地生产预览。实际渲染器标记、主世界和地牢往返、单次命中、WGSL 冲击波编译、64 实例绘制、设备丢失、无适配器、强制 Canvas、离线重载和存档逐字比对 |
| `pnpm test:webgpu` | 除上述 Worker 和常驻缓冲用例，运行 `tests/performance/candidates.mjs`。批量生成投射物候选位图，逐字比较 CPU 与 GPU，再用连续接触时间检查漏判 |
| `pnpm preview --port 5184 --strictPort` | 保持本机服务运行，供下列独立试玩脚本使用 |
| `pnpm playtest http://127.0.0.1:5184` | 标题至后日谈、三槽存档、锻造与触屏。检查报告的 failed、failedChecks、consoleErrors、pageErrors 和 networkErrors |
| `node scripts/playtest-portrait.mjs http://127.0.0.1:5184` | 横竖屏切换、当前可见世界画布与 HUD 对齐、摇杆、地牢、暂停和继续 |
| `node scripts/playtest-motion.mjs http://127.0.0.1:5184` | 拦截 Canvas drawImage 验证角色动画、背面行走、立绘和服装换色。两后端共享的图集采样另由 test:runtime 验证 |
| `node scripts/playtest-paving.mjs http://127.0.0.1:5184` 和 `node scripts/playtest-lanes.mjs http://127.0.0.1:5184` | 铺装及降级、区块缓存、街道与 NPC 路线 |

离线比对先正常返回标题再记录存档，避免把离开游戏时自动保存的更新时间误认为进度变动。桌面浏览器模拟移动视口不覆盖 Android 真机 GPU 驱动、温度和续航。
