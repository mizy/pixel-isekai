# F.B4 原重甲三 Boss 共用验收脚本

当前三套候选为哥布林王、断线骑士、石像守卫。使用原工厂与原 native rig/pose/paint、原战斗 owner 仿真，不创建游戏运行时平行工厂。原图/收据保留。顺序 pack.py → build.mjs → verify-contact.mjs → witness.mjs → pack-review.py → factory-check.mjs → make-review.mjs → browser-check.cjs；临时 .frames.json 与 .review-data.json 不入库（由脚本重建）。

第二批：月影水妖/无面傀儡。现有同一脚本增加浮游根、面具、真实原始双潮锁点与纸身原始透明度验证；使用相同候选工厂契约，不改运行时。只传所需 kind 或 folder 参数即可，不需要重复处理前三个通过项。无面傀儡额外执行 paper-opacity.mjs。

第三批：噬色兽/未完成之我，真八向原四足/原持武器锚证据；原 owner 同机位局部帧将取景降低至1.15以覆盖实际危险圈和全标签，原警示alpha不可触边已断言。无运行时变更。
