# Benchmark V2 · 剑/法杖视觉原子专用检测

本轮独立复核已有原子，不是新资产：原生原创剑部件4件、原创法杖部件8件、CC0 Cethiel剑/法杖部件8件，共20件、56张不同密度实际PNG。只审游戏虚拟美术装配，不改变运行时、装备数值或正式角色。

## 原子像素结构
从实际输出PNG重新读取尺寸、可见alpha、裁片边界、配件连接点和下半件握持点，测量两件在声明连接点附近的真实alpha重合，而不是仅有任意像素交叠/读旧manifest通过状态。所有同类兼容、共享密度组合128次，20/20结构候选、0断开、0空握持。静态结构分100只说明这五类约束（几何20%/纹理20%/连接点25%/握点15%/拼装20%；上半件的握点明确不适用），不证明角色六维或审美。真实坏件：晶刃数字素材挪8逻辑像素后连接点距离4.90、4组合失败；剑柄握点附近实际alpha擦除后最近像素距离2.77，均FAIL。每密度边界变化保留诊断值，不把不同合法造型当误差。

## 当前原生游戏采样与 MZ P0 审核
使用现行 game sampleActorRig、drawSkin、weaponStage/sampleHeroAttack（旧 workbench weapon-moves 已不存在），128组合共享密度、8向、剑的6类动作与法杖2类施放、3真实相位，共 **9,984** 实际候选帧。剑走原生 heldArt；法杖在实际原生姿态仅替换显示层，不修改运行时。每帧实绘；非装备层完整保持，MZ Animate c4a0f099 inspectMotion 使用实际外部采样的手/端点，0挂点错误，坐标最大误差握点0、端点4.02e-14px。独立装备层渲染实际alpha靠近手的最近像素9984/9984有效，最差0.718px，阈值1.5px。实测动画检查约4.90s（输入已加载，非创作时间）。

故障反例：两类真实采样的外部握点各故意错移4px，MZ均检出；只擦除数字素材握点alpha、坐标保持0差异，实际原生握点像素距离0.623→4.211px, 仍被独立像素门禁检出。证明不能仅看数学挂点。保留现有正式运行时、资产库和旧报告，不宣称已接入。

- [逐件与128组合静态成绩](preview/equipment-visual-quality.json)
- [真实静态负例绘图](preview/equipment-visual-negatives.png)
- [全9984帧原生摘要](preview/equipment-native-visual-motion.json)
- [当前真实八向代表帧](preview/equipment-native-visual-motion.png)

复现：在项目根目录运行 node art-source/chapter-one/A-equipment-benchmark-v2/check-visual.mjs，再运行同目录 check-native-motion.mjs。

## 量产一键复核（04:18 增量）
已有高清原子准备完成后，一条命令依序做实际源/透明图尺寸及SHA确认、廉价1×拼装预检、完整原生静态与八向、与独立旧报告严格逐组回归：
```sh
node .agents/skills/pixel-benchmark/scripts/atom-equipment-production.mjs <新验证批次名> \
  --batch=A-fourth-modular-sword-atoms:sword \
  --batch=A-sixth-modular-focus-atoms:staff \
  --baseline=A-sixth-modular-focus-atoms
```
新目录 `.verify/equipment-production/<新验证批次名>`，不覆盖历史证据、不写正式登记。静态或1×预检失败即停止全套原生；缺失原生组合、旧指标差异和候选源在运行期间变化均阻止候选通过。MZ已提交版本源码不允许脏改，独立 checkout 的安装依赖目录例外；测试代码和输入文件实际hash固定。

实际同范围两次 R3/R4（无结果缓存）：完整28原子、272真实搭配、23,040真实帧，13.32/13.38秒，两个候选门禁、源hash、工具hash、预检、旧组事实逐项一致。旧第六批真实初版4个隐形拼接缝实际重放，1×预检不到3ms即拒，避免等待全套13秒；另外删去实际报告一组native记录，或者改动实际旧部件测量值，两种门禁均确实拒绝。117/117相关单测通过。这里测的是**已备源图之后的全库自动质量门禁**，并非生成图、修复和浏览器全流程提速。
[两次实测](preview/production-repeat.json) · [真实负例](preview/production-negative-probes.json) · [原始门禁R3](preview/production-gate-r3.json) · [R4](preview/production-gate-r4.json)。

## 默认弓视觉对照（04:20 增量）
现有装备原子结构库及23,040帧的定量候选覆盖为剑、法器；弓的独立替换候选**未覆盖**。复用当前项目自带的弓视觉测试（真实运行现有测试1/1），进一步读取实际当前游戏主角纹理，按2个默认弓外观、3既有动作片段、8方向、3个代表视觉相位原生画出144帧；仅对比同一画面独立视觉叠层开关。144/144个默认画面存在实际叠层像素贡献，96个含既有箭矢绘制、48个末相位按既有画面不再显示箭矢。无新的弓部件、无替换候选合格声明。

当前已提交默认艺术渲染源中 heldArt 替换分支会隐藏默认叠层，尚无独立替换资产提供这些元素的明确绘制合同；因此标记 NOT_COVERED，而不是用默认控制或剑握点验证误宣称替换弓通过。此处仅游戏像素图层的读回，不是实际武器工程、技能或物理验证；未修改运行时。质量工作台28装备原子不计入默认弓，附独立图证和未覆盖状态，真实Chrome双宽核对成功，118项单测通过。

[默认八向实际画面](preview/bow-default-visual-control.png) · [144帧实际机器回执](preview/bow-default-visual-control.json) · [双宽复验](preview/bow-browser-review.json)。
