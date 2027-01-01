# 用户提供的五款角色原子包
## 来源和保留

2027-01-01 用户指定 Downloads/pixel-isekai-5-characters-atoms.zip。完整包内 172 个文件（28张五向原始总图 + 140个方向PNG + 3个JSON + README）逐字节保留在 source/，CRC及SHA256核验见 source-zip.sha256 和 preview/source-integrity.json。原 manifest 内的旧路径与设计文字不改，实际路径与现行挂点映射另见 source-map.json。原件尺寸每方向154×256，不将上采样宣称为高清。

## 现行原子库

六张分类页 art-source/actor-parts/{faces,hair,coats,skirts,socks,shoes}/user-five-npc-atoms.{json,png}，28个可导入候选（脸5、发5、上装5、腰衣/裙4、腿部4、鞋靴5），239个实际骨骼方向绑定。源角色ID：tavern_singer、tower_scribe、market_perfumer、forest_scout、portal_keeper。candidate-recipes.json 是五套候选搭配，只用于隔离工厂预览；未添加正式居民、未修改正式 cast 或共享运行时代码。

原包明确五真向，其余三向现行运行时镜像，所以单侧耳饰、发针、开衩等细节在镜像方向不保证保持人物自身左右。原始源全部保存；正式需要严格左右时，应由主会话开放独立八向或提供对侧原稿。

## 绑定修整

- 按实际男性/女性 2.8 头身 bone/pivot 裁剪，移除导出白边、邻格碎片。
- 多个发型原图有白色占位假脸/耳朵，独立去掉占位，并按真实脸型 alpha 对遮挡做面部开口修整；原图不变。
- 调香师的连袖分拆到左右上臂。诺兰外衣拆成独立上臂与前臂，使用现有手部素材填合袖口；原包存在人物设计与实际外衣版型不一致的情况，以现有男性素体 alpha 做纹理剪裁及衣领内搭适配，保留原始材质和外衣原图。
- 诺兰长裤从原 skirt 源转换为 native socks/腿部槽，按真实走路骨骼分别拼装，不将长裤误当刚性裙片。
- 瑟琳和卡蜜的原 socks 图含不完整腿/护具，保留共享基础腿袜为底层，再用实际原件覆盖适用部位；鞋靴按真实足底位置对齐。
- 当前五向原图的实际服装造型与 prompt 某些细节不同；尤其诺兰版型、部分鞋筒长度、卡蜜肤色与通用基础手部的色差，正式角色选配时应再确认。既有服装、角色和用户原稿全部保留。
- 新增五个脸型真实200×200局部嘴部、眼睛与皮肤采色挂点。face-expression-parts.json 提供候选源数据，src/assets/atlases/face-expressions.json 只追加5个唯一的 face:zip-* 项，不改原数据；工厂说话、思考、惊讶实时采样已验证。

## 验收

实际最新 main 分类 importer 成功导入六页28条；在真实工厂页面隔离用5个现有同体型测试角色试穿新搭配：5×2前后×4动作×8方向×3采样 = 960真实帧，320组皆有实际变化；五人3表情×5采样=75真表情帧，无 JS/HTTP 错误。真实动作预览及脸发/衣物独立裁片见 review.html 和 preview。离线浏览器1120/390宽核验所有动作方向、15表情控制、140真实来源方向槽与239原生bone裁片。所有候选均未正式登记为游戏NPC。
