# 外部参考与使用边界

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

## 在本项目中的应用

借鉴 [Agent Sprite Forge](https://github.com/0x0funky/agent-sprite-forge) 的母版一致性与局部返修思路。工厂用配方条目和显式输入文件的摘要锁定待生产版本，按资产 ID 重做。骨骼、明暗和接触点沿用本项目规范。这里没有引入外部生成服务或第三方素材。
