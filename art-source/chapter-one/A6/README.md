# A6 · 原弓候选接口审计（阻塞，未交新武器）

原林猎弓 hunting_bow、芦羽短弓 reed_shortbow 已有真实八向动作与原图标，直接计入已有成果；见 D16/bow-report.json、art-source/equipment/reed-shortbow-v1、art-source/exploration/bow-icon-review-20261231；不重复制作它们。

期望新增练习短弓、复合猎弓、月影长弓的独立原稿未交付。本轮实际审计官方 044b3a3 的原弓接口：用已有旧芦羽短弓原PNG（仅用于诊断，未新造武器）作为 heldArt 传入原游戏 sampleActorRig/drawSkin，对照相同武器、真实八向、三个原攻击段各八个采样时刻。两原正式弓共48组、384原生采样及384候选协议探测。两弓正式原轨道全有 bow-top/bow-bottom 动态弦，射击阶段有真实 shaft；使用独立候选 heldArt 后，所有384探测都丢失动态弓弦与箭，握点仍为0。原共享 bow.ts explicitly skips these layers when heldArt is supplied. 诊断不能冒称新武器已经完成或已正确展示拉弓。当前独立候选新素材尚缺，先转服装等独立任务；统一交接请主会话提供合适的候选动态弦箭协议，再补原稿与八向真工厂验证。

audit.json 为采样收据，native-audit.png 从实际原采样器画面生成，六行交错为原弓/相同原图探测的拉弓、释放、回复三相。review.html 直接内嵌实际原生像素对照，不是正式工厂接入或新弓游戏验收。禁止改共享逻辑或重做旧弓。
