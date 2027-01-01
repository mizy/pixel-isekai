# CC0 开源拟音替代库 · 01

2027-01-01 14:11–14:12 用户认为上一批程序化拟音效果不佳，要求使用开源音效。此批 **不合成音色**，只精选成熟的明确 CC0 非音乐原声，保留原始文件、作者、来源页与下载原包 SHA。8 个功能槽，共 27 个真实变体（同一功能槽多次采样不重复计数）：木门开/关、木板/石板脚步、翻页、金币、装备皮革扣件、药瓶拔塞。用户听感待复审，未写正式声音工厂或游戏配置。

## 原作者与许可

| 原作者 | 原始发布页 | 许可 |
|---|---|---|
| Kenney Vleugels | [50 RPG sound effects](https://opengameart.org/content/50-rpg-sound-effects) | CC0；源 ZIP 内原许可保留 |
| TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) | CC0；发布页明确标注 |
| Fantozzi（qubodup 提交） | [Fantozzi's Footsteps](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) | CC0；发布页信用与原 Freesound 包 |
| Vehicle / Jan Schupke | [Fantasy Sound Effects (Tinysized SFX)](https://opengameart.org/content/fantasy-sound-effects-tinysized-sfx) | CC0；原作者描述为真实有机声音，源 ZIP 内原许可保留 |

四个原始发布页的许可徽标与 CC0 链接已核对。实际来源是作者/提交者在 OpenGameArt 发布的原始压缩包；不是二手音效网站或 AI 合成音效。逐项 provenance 见 source-receipts.json、selection.json、asset-manifest.json 和 licenses/；各选中原始文件按字节保留 source/。不复制整包无关内容、不包含背景音乐。

转换方法：仅将选中的原始声音解码为 48kHz mono PCM16 WAV，按实测首尾低电平裁剪（保留预卷和余响），短淡入淡出、保守峰值整理，不改变音高/播放速度、不叠合、不合成。原格式、原长度、实际裁剪区间、音量增益、转换文件 SHA、峰值/RMS与波形均记录。音效许可允许商业使用、编辑及随游戏分发；保留可追溯署名。

## 试听及接入边界

- review.html 可离线试听全部真实变体、同组试听、每类快速试听、步行组合、交易组合、调音量及单独下载 WAV。每个变体有实际出处链接。通过真实 WebAudio 解码及浏览器播放验证；不声称用户听感已通过。
- audio-candidates.json 为独立交接建议，未覆盖现有声音；正式稳定协议与事件触发由主会话决定。历史程序拟音 interaction-01 标记为用户拒绝。
- acquire.py 从已下载的明确 CC0 压缩包中重建选定源文件。prepare.py 从原声转换可读 WAV；review.py 输出精简相对 HTML 或自包含离线版本；verify.mjs 真实浏览器离线双宽验证。
