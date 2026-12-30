# 武器与手持物

[配方样例](../templates/equipment.json)

- `sword`、`hammer`、`lantern` 输出可编辑 mesh.json 和 8 向正交转台，格 256×288，4 倍密度，武器握点 (128,224)，灯底 (128,240)。脚本 forge.mjs 用截面构型、深度缓冲、材料色带、方向光和高光。改造新轮廓时复用 band 和材料，不把原点跟着包围盒移动。生成武器转台不自动绑定手掌或增加装备数值。
- 需要在 Blender 中修改形体时运行下方命令。可用系统 blender 替换 macOS 路径。导出是单向的，当前脚本没有从修改后的 .blend 回写网格的步骤。

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python .agents/skills/pixel-art-factory/scripts/export/blender.py -- .verify/art-factory/atelier/dawn/mesh.json .verify/dawn-v2.blend
```

检查四向近手和远手遮挡、转腕和命中时的握把。换装时保持手掌挂点，武器长度和外观不得改写判定。
