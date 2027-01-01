# 武器与副手外观

swords、bows、polearms、fists 以稳定武器 ID 命名 JSON。palette 依次为描边、主体、高光和长度。弓可用 pixels 引用本目录下的格点原图描述。shields 保存盾牌各材质色表，双手刀剑的可编辑分层位于 swords/two-handed.mjs。复用第一章已有武器时沿用原始项目和稳定外观 ID。

武器定义在 src/data/equipment，握法由 grip 和 family 解析。动作在 [combat](../animation/README.md)。渲染器按握法调用挂点和 IK。已有握法换外观不添加按装备 ID 判断的渲染代码。新握法和新玩法需单独确认。
