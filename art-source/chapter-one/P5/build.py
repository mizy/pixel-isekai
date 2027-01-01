from pathlib import Path
import json,html,re,subprocess,hashlib
from PIL import Image
root=Path(__file__).resolve().parent; base=root.parent;repo=base.parents[1]
rows=[]
def pth(s):
 p=base/s
 assert p.is_file(),s
 return '../'+str(p.relative_to(base))
def shot(d,prefer=()):
 p=base/d
 for s in prefer:
  if (p/s).is_file():return d+'/'+s
 for pat in ['factory-*844x390.png','evidence-*844x390.png','review-*844x390.png','native-preview.png','native-real-state-pairs.png','*.png']:
  fs=sorted(p.glob(pat))
  if fs:return str(fs[0].relative_to(base))
 raise ValueError(d)
def add(group,no,id,name,d,st,note,imgs=None,review=None):
 if review is None and (base/d/'review.html').is_file():review=d+'/review.html'
 if imgs is None:imgs=[shot(d)]
 for i in imgs: pth(i)
 if review:pth(review)
 rows.append(dict(group=group,no=no,id=id,name=name,status=st,note=note,images=imgs,review=review))
O='原有／复用';P='独立候选通过 · 待接入';Q='兼容预览 · 高清依赖待修';B='未交付 · 阻塞';A='原流程 + 独立补充 · 待接入'
def weapon(no,id,name,d,st,note='原家族动作与本次候选原稿，正式登记与数值待主会话核实'):
 if st==O:
  imgs=['P5/old-'+id+'-844x390.png','P5/old-'+id+'-568x320.png']
 elif st==B:
  imgs=['A6/native-audit.png']
 else:
  imgs=[shot(d,[f'factory-{id}-eight-844x390.png',f'review-{id}-844x390.png']),shot(d,[f'factory-{id}-eight-568x320.png',f'review-{id}-568x320.png'])]
 add('装备',no,id,name,d,st,note,imgs)
for n,id,name,d in [('A1','apprentice_sword','学徒短剑','A1'),('A1','iron_sword','铁剑','A1'),('A2','gale_dualblade','疾风双刃','A2-A3'),('A3','traveler_spear','旅者长枪','A2-A3'),('A4','oak_staff','青橡长棍','A4-A5'),('A5','boxing_gloves','破空拳套','A4-A5'),('A6','hunting_bow','林猎弓','A6'),('A6','reed_shortbow','芦羽短弓','A6')]:weapon(n,id,name,d,O,'原已登记正式ID，本轮只打开原工厂证明既有资源，不重复制作')
for no,d,ids in [
 ('A1','A1',[('road_short_sword','巡路短剑'),('fine_steel_sword','精钢剑'),('silver_mane_sword','银鬃剑'),('ancient_ruin_sword','遗迹古剑')]),
 ('A2','A2-A3',[('hunter_twin_daggers','猎人双匕'),('moonshadow_dualblade','月影双刃')]),
 ('A3','A2-A3',[('wooden_spear','木杆枪'),('guard_long_spear','卫兵长枪'),('ruin_war_spear','遗迹战枪')]),
 ('A4','A4-A5',[('road_cudgel','守路短棍（旧候选）'),('iron_hoop_staff','铁箍棍'),('star_pattern_staff','星纹长棍')]),
 ('A5','A4-A5',[('reed_wraps','练习拳套（旧候选）'),('leather_gauntlets','皮革拳套'),('steel_gauntlets','钢拳套')])]:
 for id,name in ids:
  if no in ['A3','A4']:weapon(no,id,name,d,Q,'4×高清原稿或旧1×原件保留，实际1×杆件兼容验证通过；公共握距/尖端密度未统一，不能计正式高清')
  else:weapon(no,id,name,d,P)
for name,id in [('练习短弓','待定：练习短弓'),('复合猎弓','待定：复合猎弓'),('月影长弓','待定：月影长弓')]:weapon('A6',id,name,'A6',B,'新原稿未交；既有 heldArt 协议对原图探测丢失动态弦箭，实际384样本。不可算完成')
clothes=[('traveler','旅人短衣','旅人长裤'),('adventurer','冒险者外衣','冒险者长裤'),('hunter','猎人皮衣','猎人皮裤'),('guard','卫兵链甲','卫兵护腿'),('smith','铁匠围裙','铁匠工裤'),('mage','学徒法袍','学徒长裤'),('silver','银鬃衣','银鬃裤'),('ember','星火衣','星火裤'),('forest','林地斗篷','林地长裤'),('moon','月影外衣','月影长裤'),('ruin','遗迹胸甲','遗迹护腿'),('starlight','星辉旅衣','星辉长裤')]
for id,upper,lower in clothes:
 d='A7-A8' if id=='silver' else 'A7-A8-'+id
 for no,slot,name,ico in [('A7','coat',upper,'coat-icon.png'),('A8','trousers',lower,'trousers-icon.png')]:
  add('装备',no,id+'-'+slot,name,d,P,'独立上下装分别计数；原部件或新原创剪裁，八向混搭预览；正式穿戴、取得与存档仍待接入',[d+'/'+ico,shot(d,['factory-844x390.png']),shot(d,['factory-568x320.png'])])
add('装备补充','A 图标质量复核','equipment-icon16-binding-v2','39已有候选小图标与真实背包对照','A-icon-qc',P,'原入口35候选落入4组相同回退图标。39稳定ID局部图集、30小图标可读性修正、9保留；实际drawBag三页矩形外零差，不执行物品状态。6枪棍高清共享接口待修、3弓仍未交。',['A-icon-qc/bag-page-1-legacy.png','A-icon-qc/bag-page-1-candidate.png','A-icon-qc/compare-22-selected.png'])
skills=[('B01','jump_slash','跳斩','B01-B02'),('B02','crescent','月牙斩','B01-B02'),('B03','fire','火球术','B03'),('B04','frost','冰环','B04-B06'),('B05','stone','飞石术','B05-B07'),('B06','starlight','星辉护体','B04-B06'),('B07','parry','盾反','B05-B07'),('B08','gust','疾风步','B08-B09'),('B09','dodge','闪避','B08-B09'),('B10','rewrite','像素改写','D05-B10')]
for no,id,n,d in skills:
 add('技能',no,id,n,d,P,'原正式ID及规则，原生/工厂实际采样；正反例见详细页，不宣称游戏改动已接入',[shot(d,[f'factory-{id}_hit-844x390.png',f'factory-{id}-single-844x390.png',f'factory-skill-teach_rewrite-844x390.png']),shot(d,[f'factory-{id}_miss-568x320.png',f'factory-{id}-single-568x320.png',f'factory-skill-rewrite_no_target-568x320.png'])])
add('支线','C01','pond','月影池塘的名钉','P5',O,'原工厂真实正式规则，两分支完成后重复推进不变化；不新增原任务。',['P5/C01-light-844x390.png','P5/C01-stone-568x320.png'],review='P5/C01-review.html')
for no,id,n,d,st in [('C02','missing_herbs','缺少的药草','C02',P),('C03','tavern_lost_item','酒馆的失物','C03',P),('C04','traveler_forest','森林里的旅人','C04',A),('C05','ruin_folio','遗迹残稿','C05',P),('C06','lake_watcher / fishing_lake','湖边的旧渔具','C06',A),('C07','merchant_boar','商路上的野猪','C07',P),('C08','anchorPatrol','卫兵的巡逻','C08',A),('C09','mira_old_order','米拉的旧委托','C09',P)]:
 add('支线',no,id,n,d,st,'原事件引用或单独候选配置；前置、返访、取消、领奖边界见详细页，未绑定正式存档',[shot(d,['factory-complete-844x390.png','evidence-844x390.png','evidence-active-844x390.png']),shot(d,['factory-denied-568x320.png','evidence-568x320.png','evidence-locked-568x320.png'])])
add('支线','C10','未确认第一章正式挑战ID','格伦的旧剑','C10',B,'原教学、名钉、工厂陪练和第二章断剑挑战均不能当第一章独立挑战；没有真实截图，不算完成',[],review='C10/README.md')
npcs=[('D01','mira','米拉','D01','evidence-844x390.png'),('D02','roland','罗兰','D02','evidence-844x390.png'),('D03','geln','格伦','E3-D03','evidence-844x390.png'),('D04','luna','露娜','D04','evidence-844x390.png'),('D05','aila','艾拉','D05-B10','evidence-844x390.png'),('D06','lily','莉莉','D06-D07','evidence-lily-844x390.png'),('D07','rosa','罗莎','D06-D07','evidence-rosa-844x390.png'),('D08','vera','薇拉','D08-D13','evidence-vera-844x390.png'),('D09','balo','巴洛','D09-D10','evidence-balo-844x390.png'),('D10','bain','贝恩','D09-D10','evidence-bain-844x390.png'),('D11','tom','托姆','D11-D12','evidence-tom-844x390.png'),('D12','pip','老皮','D11-D12','evidence-pip-844x390.png'),('D13','nico','妮可','D08-D13','evidence-nico-844x390.png'),('D14','farmer','农夫','D14-D15','evidence-farmer-844x390.png'),('D15','town_child','镇中儿童','D14-D15','evidence-child-844x390.png'),('D16','ranger','芬','D16','review-watch-844x390.png'),('D17','lake_watcher','渔夫／缇雅','D17','review-cast_rod-844x390.png'),('D18','traveler_forest','旅人／梵恩','D18','review-idle-844x390.png'),('D19','forest_hunter','猎人','D19','review-crouch_watch-844x390.png'),('D20','ruins_scholar','遗迹调查员','D20','review-inspect_shard-844x390.png')]
for no,id,n,d,s in npcs:
 images=[shot(d,[s]),shot(d,[s.replace('844x390','568x320')])]
 if (base/'D.A4-expressions'/id/'native-comparison.png').exists():images.append('D.A4-expressions/'+id+'/native-comparison.png')
 add('角色',no,id,n,d,P,'职业行为与八向身份候选；身份计一次，头像和动作不额外算角色；新角色绑定仍待主会话',images)
for no,id,n,d,imgs,note in [
 ('D.A2','shared-retarget','17共享八向生活动作','D.A2-common',None,'3体型共享重定向，不重复计算角色'),
 ('D.A2','shared-interaction','共享拿取递交坐下起身等','D.A2-interactions',None,'真实道具持握与间隔验证'),
 ('D.A4','ferryman','摆渡人专属头像','D.A4-ferryman',['D.A4-ferryman/native-dialogue-comparison.png','D.A4-ferryman/factory-568x320.png'],'不覆盖原共用头像12，不计入20身份'),
 ('D.A5','xiaoman_cat','小满八向尾星演出','D.A5-cat',['D.A5-cat/native-compare.png','D.A5-cat/factory-tail_restored-eight-568x320.png'],'既有尾巴恢复和猫身份，不计入20身份'),
 ('D.A5','modern_room_touch','现代主角固定镜头触屏','D.A5-modern',['D.A5-modern/native-touch-440.png','D.A5-modern/existing-eight.png'],'原衣装/剧情/转场复用；实际方向角8向待机及行走均唯一。固定镜头非八向整套补完')]:
 add('角色补充',no,id,n,d,P,note,imgs)
for id,n in [('mira','米拉'),('roland','罗兰'),('geln','格伦'),('luna','露娜'),('aila','艾拉'),('hero','主角冒险装'),('hero-civil','主角冲锋衣')]:
 add('角色补充','D.A4',id+'-expressions',n+' · 三种表情','D.A4-expressions',P,'原中性 + 说话、思考、惊讶，原生真实80px；表情状态尚未接入',[f'D.A4-expressions/{id}/native-comparison.png',f'D.A4-expressions/factory/{id}-surprise-568x320.png'])
add('角色补充','D 质量复核','identity-routing-headshoulder-v2','原20角色身份与六张近景头像','D-binding',P,'15原NPC、1原旅人POI、4未登记候选；160八向源、300原对白计划、四个原共享槽实证。六张原候选只调整80px构图，实际工厂12组合；缇雅原404/共享槽待正式身份路由，不新增角色。',['D-binding/portrait-framing.png','D-binding/tia-shared-slot-comparison.png'])
scenes=[('E1','town_fountain_water','晨星镇喷泉与原街巷','E1-E2',['review-fountain-844x390.png','review-fountain-568x320.png']),('E2','town_banner','原建筑套件与旗帜','E1-E2',['factory-standard-kit-building.png','review-hall-844x390.png']),('E3','geln-forge','原城镇室内与锻打','E3-D03',['evidence-844x390.png','evidence-568x320.png']),('E4','farm_wheat_wind / farm_grass_wind','农田麦浪与草地','E4',['factory-wheat-motion-844x390.png','factory-grass-motion-568x320.png']),('E5','forest_canopy_leaves','东部森林','E5',['factory-canopy_breeze-844x390.png','factory-forest_leaf_drift-568x320.png']),('E6','lake_river_surface','湖泊、河流、水波','E6',['factory-water_hush-844x390.png','factory-cast_cue-568x320.png']),('E7','wilderness_camp_material','山道营地','E7',['factory-camp_warm-844x390.png','factory-camp_north_refined-568x320.png']),('E8','northwest_ruins','西北遗迹','E8-E9',['native-world-ruins.png','factory-ruin_inspect-844x390.png']),('E9','dungeon_gate / dungeon_interior','腐朽地牢入口和内部','E8-E9',['native-world-gate-refined.png','native-dungeon-original.png']),('E10','town_floral_petals / modern_room_curtain','区域共用花瓣与布帘','E10',['factory-market_day_petals-844x390.png','factory-room_curtain_breeze-568x320.png'])]
for n,id,name,d,imgs in scenes:
 add('场景',n,id,name,d,A,'本轮只补原资源缺口，原世界/动效/入口复用。正式场景接入、交互和实景遮挡待主会话',[shot(d,[x]) for x in imgs] if imgs else [shot(d),shot(d,['review-568x320.png','evidence-568x320.png'])])
def monster_shots(d):
 p=base/d
 files=[f for f in p.glob('factory-*-eight-844x390.png') if not any(x in f.name for x in ['idle','walk','move','turn'])]
 def rank(f):
  return (0 if any(x in f.name for x in ['windup','attack','charge','pounce','slam','strike','cast','bite','thrust']) else 1,f.name)
 files.sort(key=rank)
 f=files[0] if files else p/'factory-idle-eight-844x390.png'
 assert f.exists(),d
 a=[str(f.relative_to(base))]
 pair=p/f.name.replace('-eight-844x390','-ne-568x320')
 if pair.exists():a.append(str(pair.relative_to(base)))
 else:a.append(shot(d,['factory-idle-ne-568x320.png']))
 for nm in ['native-real-state-pairs.png','native-compare.png','native-contact.png']:
  if (p/nm).exists():a.append(d+'/'+nm);break
 return a
for batch in ['F.B3-common','F.B3-ecosystem','F.B3-studio','F.B3-elite']:
 for folder in sorted((base/batch).iterdir()):
  if not folder.is_dir() or not (folder/'studio.json').is_file():continue
  d=str(folder.relative_to(base));s=json.loads((folder/'studio.json').read_text())[0];id=s['target'];label=s['name']
  add('怪物','F.B3',id,label,d,P,'原登记怪物和攻击节奏，八向独立可编辑候选；实战与接入在统一审查后验证',monster_shots(d))
for d in ['F.B4-slime-king','F.B4-wolf-king','F.B4-goblin-king','F.B4-knight','F.B4-stone-guardian','F.B4-moon-water','F.B4-faceless','F.B4-chroma','F.B4-unfinished']:
 s=json.loads((base/d/'studio.json').read_text())[0]
 add('怪物','F.B4',s['target'],s['name'],d,P,'首领指定实际原攻击阶段、退场及视觉候选；不改命中、数值、时钟和掉落',monster_shots(d))
assert len([x for x in rows if x['group']=='装备'])==50
assert len([x for x in rows if x['group']=='技能'])==10
assert len([x for x in rows if x['group']=='支线'])==10
assert len([x for x in rows if x['group']=='角色'])==20
assert len([x for x in rows if x['group']=='怪物'])==35
assert all(len({x['id'] for x in rows if x['group']==g})==len([x for x in rows if x['group']==g]) for g in ['装备','技能','支线','角色','怪物'])
summary={g:{'target':len([x for x in rows if x['group']==g]),'status':{s:sum(x['group']==g and x['status']==s for x in rows) for s in sorted(set(x['status'] for x in rows if x['group']==g))}} for g in dict.fromkeys(x['group'] for x in rows)}
(root/'manifest.json').write_text(json.dumps({'base':'044b3a342ed512b6daf0f3629c3009b348b70e58','currentCandidateParent':subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),'counts':summary,'rows':rows},ensure_ascii=False,indent=2)+'\n')
e=html.escape
def thumbnail(src):
 d=root/'thumbs';d.mkdir(exist_ok=True)
 name=hashlib.sha256(src.encode()).hexdigest()[:20]+'.webp'
 f=d/name
 if not f.exists() or (base/src).stat().st_mtime > f.stat().st_mtime:
  with Image.open(base/src) as im:
   im.load();im=im.convert('RGBA');im.thumbnail((460,270),Image.Resampling.LANCZOS)
   im.save(f,format='WEBP',lossless=True,method=3)
 return 'thumbs/'+name
def render(row):
  images=''.join(f'<a href="{e(pth(i))}" target="_blank"><img loading="lazy" src="{e(thumbnail(i))}" alt="{e(row["name"])} · {e(Path(i).name)}"><small>{e(Path(i).name)}</small></a>' for i in row['images'])
  if not images:images='<span class="warn">本项没有合格截图；按阻塞证据处理，不算已交付。</span>'
  link=f'<a class="open" href="{e(pth(row["review"]))}" target="_blank">展开本项目的完整验收 ↗</a>' if row['review'] else '<span class="minor">原工厂截图证据</span>'
  css='blocked' if row['status']==B else 'compatible' if row['status']==Q else 'reused' if row['status']==O else 'dependency' if row['status'].startswith('演出通过') else 'candidate'
  return f'<article class="{css}"><div class="item"><span class="num">{e(row["no"])}</span><h3>{e(row["name"])}</h3><code>{e(row["id"])}</code><span class="state">{e(row["status"])}</span></div><p>{e(row["note"])}</p><div class="imgs">{images}</div>{link}</article>'
sections=''.join(f'<section id="g{i}"><h2>{e(g)} · {len([x for x in rows if x["group"]==g])} 项</h2>'+''.join(render(x) for x in rows if x['group']==g)+'</section>' for i,g in enumerate(summary))
nav=''.join(f'<a href="#g{i}">{e(g)} {v["target"]}</a>' for i,(g,v) in enumerate(summary.items()))
page='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>像素尽头 · 第一章与怪物交付总账</title><style>
:root{color-scheme:dark}body{font:14px/1.5 system-ui,-apple-system,sans-serif;margin:0;background:#121d2b;color:#ebf4fa}main{max-width:1040px;margin:auto;padding:14px}h1{font-size:25px;margin:8px 0}h2{font-size:22px;margin:20px 0 10px;color:#ffdd94}h3{font-size:17px;margin:0}p{color:#bed2e0;margin:6px 0}.top{padding:14px;border:1px solid #51657e;border-radius:10px;background:#26394f}.metrics{display:grid;grid-template-columns:repeat(5,1fr);gap:7px;margin:12px 0}.metric{background:#1a2d44;padding:8px;border-radius:5px}.metric strong{display:block;font-size:23px;color:#9de8d8}nav{position:sticky;top:0;background:#122336;padding:10px 0;z-index:1;display:flex;flex-wrap:wrap;gap:5px}a{color:#9ee1ff;text-decoration:none}nav a,.open{display:inline-block;border:1px solid #4f7994;background:#25445d;padding:4px 7px;border-radius:5px}.open{margin-top:6px}article{margin:8px 0;border:1px solid #415974;border-radius:9px;padding:9px;background:#1e3044;content-visibility:auto;contain-intrinsic-size:320px}.item{display:flex;gap:7px;flex-wrap:wrap;align-items:center}.num,code,.state{font-size:11px}.num{padding:3px;background:#34516e;border-radius:4px}code{color:#c8e2ff;overflow-wrap:anywhere}.state{margin-left:auto;background:#315d56;color:#b0f9dc;padding:3px 6px;border-radius:4px}.blocked .state{background:#603a36;color:#ffbcb1}.dependency .state,.compatible .state{background:#64512b;color:#ffe3a0}.reused .state{background:#3f526e;color:#bfe0ff}.imgs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.imgs a{display:flex;flex-direction:column;justify-content:center;min-width:0;background:#101a25;border-radius:4px}.imgs img{width:100%;height:132px;object-fit:contain}.imgs small{font-size:9px;overflow-wrap:anywhere;padding:3px;color:#a8bfd4}.warn{color:#ffbcb1}.minor{color:#a9bfd2}.note{color:#ffe0a3}input,button{font:inherit}button{border:1px solid #7696b5;color:white;background:#344f69;border-radius:4px;padding:5px 9px}body.only .candidate,body.only .reused{display:none}@media(max-width:620px){main{padding:7px}h1{font-size:20px}h2{font-size:19px}.metrics{grid-template-columns:repeat(3,1fr)}.metric strong{font-size:19px}.item{gap:4px}.state{margin-left:0}.imgs img{height:89px}.imgs small{font-size:8px}article{padding:6px}}
</style><main><h1>第一章与全 35 怪物 · 独立交付总账</h1>
<div class="top"><strong>独立候选自验 / 非正式实装。</strong><p>主线基线 044b3a34 · v1.16.0。每一项为真实资源、原生绘制或真实工厂证据，点图放大，展开详情可离线复核完整逐帧与反例。各项独立候选不代表主线运行时已接入，统一审片前不推送主线。</p>
<div class="metrics"><div class="metric"><strong>47/50</strong>装备有原件或候选；6 兼容待高清</div><div class="metric"><strong>10/10</strong>技能独立候选</div><div class="metric"><strong>9/10</strong>支线原流程／候选</div><div class="metric"><strong>20/20</strong>角色身份候选</div><div class="metric"><strong>35/35</strong>22普通、4精英、9首领</div></div><p class="note">未交：三把新弓、C10 格伦旧剑支线；三枪三棍的高清共享握点待修；现代主角原八向真实方向角已复核。候选图标按稳定装备ID绑定，不覆盖原通用图标；D角色共享槽9/17/19/21禁止全局覆盖；场景 E1–E10 本轮缺口候选与已有素材引用齐列，正式可玩性与整章验收由主会话回归。</p><button id="show">只看阻塞与依赖</button></div><nav>'''+nav+'''</nav>'''+sections+'''</main><script>document.getElementById('show').onclick=e=>{let x=document.body.classList.toggle('only');e.target.textContent=x?'显示全部':'只看阻塞与依赖'}</script></html>'''
(root/'review.html').write_text(page)
print('P5_INDEX',len(rows),summary)
