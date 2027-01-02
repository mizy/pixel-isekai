# 小洛 · 向阳套装

`town_child` 使用儿童体型和原有五官。双短马尾、星星背带衫、口袋裙、红搭扣鞋分别绑定四个槽位，白袜口随鞋移动。旧分件保留供换装。

`source.png` 是本次通过 ImageGen 生成的透明分件原稿。每行从左到右为正面、右前、右侧、右后、背面。反向由角色渲染器镜像。袖口跟随上臂，侧面衣领向上延伸以衔接跑动中的颈部。

在仓库根目录执行以下命令。第一步切出分件并写入各分类目录，第二步生成正式角色包，最后检查八向动作和面部遮挡。

```sh
node art-source/characters/xiaoluo/pack.mjs
node .agents/skills/pixel-character-factory/scripts/rebuild.mjs
pnpm benchmark atoms xiaoluo quick
```
