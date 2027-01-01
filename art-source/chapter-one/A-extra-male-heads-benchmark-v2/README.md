# Benchmark V2 实际批产 · 5 名 NPC 的 10 个头部原子

负责人 Dot；真实新原子候选，只增加原子库，未改正式 cast，不建立原画参考库。5张独立生成的五向脸/发双层源图、50个真实裁块、2个原生分类页（不镜像冒充新原子）。5个真实NPC为赫克、洛奎、芬恩、汤姆、班恩；洛奎正式体型 sturdy，其余 male。实际游戏头部86%在runtime统一应用一次，源图不二次缩头。

- 可复算源：source 原文件、atoms裁片、fit.json，pack.py 使用真正 alpha 连通区域，landmarks.py 记录正面200标准坐标和明确定义眼/口可见度；原始文件哈希载于 source-provenance.json。
- 入库目标文件 art-source/actor-parts/{faces,hair}/dot-extra-male-npc-heads.{png,json}，使用现有 pack-parts.mjs 原生 importer，表情锚点使用已存在的 appearance.mjs。无正式角色配方写入。
- 第一批实际 V2 batch 定向10件（含全相邻风险八方向/六动作），十件覆盖100%、候选分96.63–100，正式PENDING 因独立标准待批准，不宣称AI自动批准。五组真实缩小/下移头发反例全检出；正常眼遮挡最大3.3%。复算脚本与数值见 preview/production-receipt-initial.json。
- native-check.mjs 使用真实游戏原生 sampler，五名实际角色、八向与5动作各3相位，原装/试穿1200实帧，600次比较。每件新脸发全120次角色姿态都在真实绘制层，非头部图层变换全部相同，原cast未改变；汤姆帽保留120帧，洛奎实际sturdy而非仅默认male。画面见 preview/native-role-comparison.png。
- 本批源图已在此前生成，制作计时从原始源准备开始，不把创作前置时间或缓存复用产能计为新生成效率。后续补旧V1与新V2严格同输入对照。
