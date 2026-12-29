# 晨星镇住宅外观 · 六栋六款

旧城镇六处民居在运行时交替复用两种 lanes 外观。依据 2026-12-29 用户希望城镇视觉更丰富的要求，制作六种原创完整剪影：玫瑰紫坡屋、青苔草药民居、靛蓝双坡阳台、赤瓦蓄雨筒单层小屋、紫瓦八角窗民居和青灰河畔屋。不同屋顶、层高、窗户、材料及体块，不是六张换色图。靛蓝原位保留蓝顶身份。

图集由内置 image_gen 生成，透明原始图 original-atlas.png（1536×1024）未做破坏性修改；brief 为六幢原创动漫异世界/JRPG城镇封闭住宅（统一俯视3/4视角、独立格、无文字/人物/街道/公共商铺标识）。保留所有旧城镇原图和两种 fallback。 baked/manifest.json 对应六处精确原 footprint、原地面脚锚、原图和 runtime SHA 及验证数据，禁止替换郊外其他建筑。

同一原建筑体积与实体数据，只更新外观。视觉门槛与新封闭门对齐原 terrain paving 绘制；**原对象/门绑定/区域/碰撞及原有POI完全不改变**，不添加虚假住宅入口或服务。两处烟囱由独立的小型 time-frame overlay 产生缓慢烟雾，不给整个大屋复制动态纹理，不增加持久状态。

## 移动端资源

六张原图裁切后为3×原生透明PNG（保留原始alpha，清理透明边极低 alpha 噪声），runtime 用 WebP q94/alpha100/sharp-yuv，而非在移动端额外加载整张大图集。对源3×PNG逐像素alpha核对相等，暗绿地面合成PSNR 38.33–38.93dB，总512318B，相比原始无损运行包约1.4MB。实际2种屏幕目视原生细节可辨。可使用 python3 scripts/ai-art/town-residence-bake.py art-source/town-residences-v1 public/assets/ai/env/town-residences 重建，Pillow和cwebp；原图和烘焙源保留。

## 实际游戏验证

tests/e2e/town-residence-compare.mjs 真实生产两构建、568×320及844×390、六栋同坐标合法站点和同机位前后配对共24图；控制起点/时钟与镜头用于完整展示屋顶而非虚构地图。两栋烟囱的实际渲染时间帧像素变化、六处周边每8px玩家半径6碰撞查询结果及完整世界交互注册列表，均与基线一一验证。真实游戏截图见 verification/844-{before,after}-*.webp。另从新档实际触控走四门进出/市场既有路线，不把受控截图说成实际自然徒步。
