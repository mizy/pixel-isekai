# F.B3 第一批 · 七体型复用与实际战斗辨识

原F.B1/B2真实斜向及原非战斗/退场轨道复用，新增实际原战斗的八向轨道，用户要求不造假事件。所有候选仅美术独立自验。

- bristle_boar: 1704 native, 144 factory, 6816 samples
- cave_bat: 1400 native, 112 factory, 5600 samples
- cave_scorpion: 952 native, 96 factory, 3808 samples
- forest_wolf: 1928 native, 160 factory, 7712 samples
- goblin: 1320 native, 128 factory, 5280 samples
- paper_crane: 1416 native, 128 factory, 5664 samples
- slime: 1456 native, 144 factory, 5824 samples

原76个相关测试全通过。洞穴蝎显式西向负长度与真实原IK冲突，改为原求解器支持的左右镜像真斜向，实际360锁点通过，原F.B1八向288真实退场帧全部RGBA同字节，不需改共享求解器。基础史莱姆/哥布林不虚构前摇，只强化真实接触后动作。原工厂seek是归一化0–1000而非毫秒，纠正并完整重新验证7类全部轨道。独立离线review、真实owner与原引擎HP回放见各目录。
