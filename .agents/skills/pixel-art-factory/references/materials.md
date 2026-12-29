# 纹理、装备及场景

## 工厂配方

- `texture` 原样接收 PNG 或 WebP。w、h 是单格原图像素，cols、rows 默认 1，最多四行。anchor 以单格左上为原点，density 为每单位逻辑像素所用纹理像素。origin 记录来源。参考 batch.json 中的醉月鹿吧台。源图不做强制色阶截断或透明度二值化。相同类别采用统一正交俯视方向，主光左上，暖色受光与冷色遮蔽，暗部保留材质差异。使用同一项目实景作为比较基准。
- `sword`、`hammer`、`lantern` 输出可编辑 mesh.json 和 8 向正交转台，格 256×288，4 倍密度，武器握点 (128,224)，灯底 (128,240)。脚本 forge.mjs 用截面构型、深度缓冲、材料色带、方向光和高光。改造新轮廓时复用 band 和材料，不把原点跟着包围盒移动。生成武器转台不自动绑定手掌或增加装备数值。
- 需要在 Blender 中修改形体时运行下方命令。可用系统 blender 替换 macOS 路径。导出是单向的，当前脚本没有从修改后的 .blend 回写网格的步骤。
- `district` 用 rows 输入等宽平面布局，点为草地，井号为道路，加号为已有灯具。北东南西连接掩码依次为 1、2、4、8。seed 复现纹理，wet 切换路面。道路基础单格 16，布局样板按 4 倍密度细化，独立于真实地图碰撞、寻路和交互。
- `legacy` 通过 `pnpm art:factory templates` 选择现有怪物。只兼容已有资产，四向下上左右，每帧 72×96，16 列，脚底或虚拟地面 Y84，2px 留白。0–3 行走、4–5 待机、6–9 攻击、10–13 蓄力、14–15 受击。狼与史莱姆王 7/8 离地，禁止逐帧居中。sameAsShipped 只证明源图字节一致。哥布林王是独立程序骨架，不适用此模板。

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/art-factory/blender.py -- .verify/art-factory/atelier/dawn/mesh.json .verify/dawn-v2.blend
```

## 七个参考的取舍

下列为设计参考，项目不自动安装外部仓库，也不打包其示例素材。

| 参考 | 应用与限制 |
| --- | --- |
| [Agent Sprite Forge](https://github.com/0x0funky/agent-sprite-forge) | 固定母版、分阶段复查接触与纹理，只重制出错部件。生成模型条款需单独确认。 |
| [Humanoit](https://github.com/azakhary/humanoit) | 分开皮肤、发型、衣装与动作。第三方素材授权另查。 |
| [Bob](https://github.com/Bndrwe/bob) | 从简洁几何和灯光参数生成可复用物件，保留模型。 |
| [Matsynth](https://github.com/xirtus/Matsynth) | 使用稳定种子、材质和湿度参数，避免逐帧闪烁。未复制 MPL 代码。 |
| [Conceptual Smooth Rigging](https://github.com/gokayfem/conceptual-smooth-rigging) | 全动作检查握持、支撑与关节。未引入该仓库脚本或场景。 |
| [Dotta](https://github.com/aimrdy/dotta-experiments) | 从单件模型生成一致的多角度视图，游戏端只使用审核后的 2D 资源。 |
| [FlyaroundBKK](https://github.com/pk-code-pk/flyaroundbkk) | 布局和地景表现分开，使用原创道路数据。禁止把样例中非商用底图混入产品。 |
