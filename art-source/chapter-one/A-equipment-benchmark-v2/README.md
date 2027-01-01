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
