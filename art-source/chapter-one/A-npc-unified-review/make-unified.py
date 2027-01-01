"""One portable review for all 23 actual resident recipes from the unified native capture."""
from pathlib import Path
from PIL import Image,ImageDraw
import json,base64,io,sys
root=Path(__file__).parent;source=Path(sys.argv[1])
report=json.loads((source/'unified-report.json').read_text());natives=json.loads((source/'unified-frames.json').read_text())
motion=json.loads((source/'unified-motion-frames.json').read_text()) if (source/'unified-motion-frames.json').exists() else {}
motionreport=json.loads((source/'unified-motion-report.json').read_text()) if motion else None
actors=tuple(natives);dirs=['down','se','right','ne','up','nw','left','sw'];actions=['idle','walk','run','greet']
names={'mira':'接待员·米拉','roland':'卫兵·罗兰','geln':'铁匠·格伦','luna':'学徒法师·露娜','rosa':'老板娘·罗莎','aila':'觉醒者·艾拉','balo':'行商·巴洛','lily':'杂货商·莉莉','vera':'草药师·薇拉','ranger':'巡林客·芬','tom':'镇民·托姆','pip':'酒客·老皮','nico':'采药少女·妮可','bain':'守卫·贝恩','south_keeper':'守驿人·诺伊','river_netmender':'补网人·芮娜','portal_bookbinder':'装帧师·佑岚','creek_bridgekeeper':'修桥人·榆川','lake_watcher':'晒网人·缇雅','farmer':'农夫·赫克','town_child':'镇中儿童·小洛','forest_hunter':'猎人·洛奎','ruins_scholar':'遗迹调查员·伊芙琳'}
designs={'mira':'原专属接待制服及长靴保留','roland':'原卫兵板甲、护腰、长裤、钢靴保留','bain':'原共享卫兵全套保留','geln':'铁匠皮革围裙、工裤、耐热靴','luna':'复用月华衣裙鞋、星雨法帽','rosa':'暖炉旅店上衣与围裙，原棕靴','aila':'绯日冒险衣裙、复用潮织皮靴','balo':'刺绣行商上装、行旅裤与靴','lily':'桃绒杂货衣裙、复用月华鞋','vera':'森叶草药衣裙、复用森径靴','ranger':'复用暮叶巡林装重新拆分','tom':'原衫帽；复用老皮裤鞋腰片','pip':'夹棉酒客上衣、羊毛裤与软鞋','nico':'复用一期森径衣裙鞋','south_keeper':'守驿短披肩衣及衣尾，复用巴洛裤靴','river_netmender':'潮织工衫、补网围裙、防水靴','portal_bookbinder':'紫织装帧衣、工具裙，复用老皮裤鞋','creek_bridgekeeper':'蓝灰修桥衣与工具腰片，复用赫克裤和格伦靴','lake_watcher':'雾蓝湖畔衣裙、共用防水靴','farmer':'丰土工衫、种子袋腰绳、补丁裤与泥靴','town_child':'星纹宽松童装、深蓝裙与平底短靴','forest_hunter':'苔纹猎装、猎具腰包、工裤与山地靴','ruins_scholar':'遗迹调查衣与工具裙、森径靴'}
assert len(actors)==23 and len(report['checks'])==23*4*8
assert set(actors)==set(names)
def im(s):return Image.open(io.BytesIO(base64.b64decode(s.split(',')[1]))).convert('RGBA')
# Equal fixed viewport crop across all residents. No per-frame reposition or redrawing.
bounds=[]
for a in actors:
 for ac in actions:
  for d in dirs:bounds.append(im(natives[a][ac][d]).getbbox())
for a in actors:
 if a in motion:
  for f in motion[a]['walk']['se']:bounds.append(im(f).getbbox())
u=[min(b[0]for b in bounds),min(b[1]for b in bounds),max(b[2]for b in bounds),max(b[3]for b in bounds)]
assert u[0]>0 and u[1]>0 and u[2]<1080 and u[3]<680,u
crop=[u[0]-8,u[1]-6,u[2]+8,u[3]+6]
def compressed(s,limit=(210,320)):
 a=im(s).crop(crop);a.thumbnail(limit,Image.Resampling.LANCZOS);b=io.BytesIO();a.save(b,'WEBP',quality=75,method=4);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
data={a:{ac:{d:compressed(natives[a][ac][d])for d in dirs}for ac in actions}for a in actors}
motionData={a:[compressed(f) for f in motion[a]['walk']['se']] for a in actors if a in motion}
for row,start in enumerate(range(0,len(actors),8)):
 selection=actors[start:start+8];o=Image.new('RGB',(8*176,340),'#182533');dr=ImageDraw.Draw(o)
 for i,a in enumerate(selection):
  v=im(natives[a]['idle']['se']).crop(crop);v.thumbnail((170,305));o.paste(v,(i*176+(176-v.width)//2,20),v);dr.text((i*176+4,3),a,fill='white')
 o.save(root/'preview'/f'roster-{row+1}.png')
payload=dict(names=names,designs=designs,data=data,motion=motionData,actors=actors,dirs=dirs,actions=actions,recipes=report['recipes'],unchanged=report['unchanged'],count=sum(x['frames'] for x in report['checks'])+(sum(x['frames'] for x in motionreport['checks'])if motionreport else 0),groups=len(report['checks']),union=u,consistentAtFinish=report['consistentAtFinish'])
page='''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>像素尽头 · 23 NPC 装备统一验收</title><style>
*{box-sizing:border-box}body{margin:0;background:#111923;color:#e5e8eb;font:15px/1.5 system-ui,sans-serif}header,main{max-width:1280px;margin:auto;padding:20px}.tag{border:1px solid #527764;color:#b5eed7;background:#244539;border-radius:6px;padding:4px 8px;font-size:12px}h1{font-size:clamp(26px,4vw,45px);letter-spacing:.01em;margin:10px 0}h2{font-size:23px;color:#f2d09a;margin:0 0 10px}.note{color:#acbac9}.stat{display:flex;gap:8px;flex-wrap:wrap}.stat div{padding:11px 15px;background:#1d2a39;border:1px solid #40546b;border-radius:8px;flex:1;min-width:120px}.stat strong{font-size:22px;display:block;color:#f4d7a7}.panel{margin:14px 0;border:1px solid #3c5066;border-radius:10px;background:#192535;padding:14px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:8px}.card,button,select{font:inherit;border:1px solid #465b71;color:#dde8f4;background:#122031;border-radius:7px;padding:8px;cursor:pointer}.card img{width:100%;height:167px;object-fit:contain;display:block}.card.active{border-color:#e1ae58;background:#2d3d4f}.card small{font-size:11px;color:#a6d8ce}.card b{font-size:12px;display:block;white-space:nowrap}.interaction{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:12px}.stage{background:#111c29;border:1px solid #42566b;border-radius:8px;text-align:center}.stage img{width:100%;height:430px;object-fit:contain}.eight{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.eight img{width:100%;height:145px;display:block;object-fit:contain}.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}code{font-size:11px;color:#b5dce1;overflow-wrap:anywhere}footer{font-size:12px;color:#9fb1bd}@media(max-width:620px){header,main{padding:10px}.interaction{grid-template-columns:1fr}.stage img{height:340px}.grid{grid-template-columns:repeat(3,minmax(0,1fr))}.card{padding:4px}.card img{height:140px}.card b{font-size:11px;white-space:normal}.eight img{height:125px}}
</style></head><body><header><span class="tag">独立分支 · NPC 装备候选统一验收</span><h1>23 名现有居民 · 装备补齐总览</h1><p class="note">20 名缺口角色获得新候选或复用适配；米拉、罗兰、贝恩原有完整套装保留。所有角色均来自真实项目的共享角色工厂，不是重新生成的人物图。未写入正式 cast、未合入 main，身份及现有脸发均保持。</p><div class="stat"><div><strong>23</strong>现有居民</div><div><strong>20</strong>候选补缺</div><div><strong>42</strong>本轮新NPC装备原子</div><div><strong id="count"></strong>真实原生采样</div></div></header><main>
<section class="panel"><h2>角色总览 · 单击查看实际穿戴</h2><div id="actors" class="grid"></div></section><section id="detail" class="panel"><h2 id="name"></h2><p class="note" id="design"></p><div class="row"><label>动作 <select id="action"></select></label><label>方向 <select id="dir"></select></label><button id="turn">逐方向查看</button><button id="play">右前实际走路播放</button><button id="stop">停止</button><span class="note" id="mode"></span></div><div class="interaction"><div class="stage"><img id="mainimg" alt="当前角色真实试穿"></div><div id="eight" class="eight"></div></div><h3>候选配方（保留原角色身份和体型）</h3><code id="recipe"></code></section>
<section class="panel"><h2>核验说明</h2><p>当前实际 Studio 六页共用图集按原生分页协议加载。每个角色在待机、行走、跑步、招手的八个真实方向，分别采三相位并检查至少两帧像素差异。此页显示对应中间相位，切换方向只换实际试穿采样；另可播放每人右前走路的12个实际连续采样帧，不以虚构动画代替骨骼动作。每批更详细的原稿、试穿前后与连续动作 HTML 保存在独立分支对应批次目录。</p><p class="note">脸型、发型及剧情动画不在装备补缺范围内，个别角色现有通用脸发仍由主会话后续维护。正式接入、游戏行为及玩家验收尚不代表完成。</p><p id="receipt" class="note"></p></section></main><script>
const P=__PAYLOAD__,$=id=>document.getElementById(id),dirs=P.dirs,names=['下','右下','右','右上','上','左上','左','左下'],actions={idle:'待机',walk:'行走',run:'奔跑',greet:'招手'};let actor=P.actors[0],timer=null;function opts(el,vals,labels){el.replaceChildren(...vals.map((v,i)=>{let o=document.createElement('option');o.value=v;o.textContent=labels[i];return o}))}
opts($('action'),P.actions,P.actions.map(a=>actions[a]));opts($('dir'),dirs,names);$('dir').value='se';$('count').textContent=P.count;
function stop(){if(timer){clearInterval(timer);timer=null}$('mode').textContent='真实采样帧'}
function render(){stop();const a=$('action').value,d=$('dir').value;$('mainimg').src=P.data[actor][a][d];$('eight').replaceChildren(...dirs.map((k,i)=>{let b=document.createElement('button'),im=new Image();im.src=P.data[actor][a][k];im.alt=names[i];b.append(im,names[i]);b.onclick=()=>{$('dir').value=k;render()};return b}));$('name').textContent=P.names[actor]+(P.unchanged.includes(actor)?' · 已有装保留':' · 装备候选');$('design').textContent=P.designs[actor];$('recipe').textContent=JSON.stringify(P.recipes[actor]);}
for(const id of P.actors){let b=document.createElement('button');b.dataset.actor=id;b.className='card';let im=new Image();im.src=P.data[id].idle.se;im.alt=P.names[id];let t=document.createElement('b');t.textContent=P.names[id];let small=document.createElement('small');small.textContent=P.unchanged.includes(id)?'已有装保留':'已补缺候选';b.append(im,t,small);b.onclick=()=>{actor=id;for(const c of $('actors').children)c.classList.toggle('active',c.dataset.actor===id);render();$('detail').scrollIntoView({block:'start',behavior:'smooth'})};$('actors').append(b)}
for(const k of ['action','dir'])$(k).onchange=render;$('turn').onclick=()=>{stop();let i=0;$('mode').textContent='真实八向逐次切换';timer=setInterval(()=>{$('dir').value=dirs[i%8];$('mainimg').src=P.data[actor][$('action').value][dirs[i++%8]]},350)};$('play').onclick=()=>{stop();const seq=P.motion[actor];if(!seq?.length){$('mode').textContent='本角色连续采样未提供';return}let n=0;$('action').value='walk';$('dir').value='se';$('mode').textContent='右前走路 · '+seq.length+'个实际连续帧';timer=setInterval(()=>{$('mainimg').src=seq[n++%seq.length]},95)};$('stop').onclick=render;$('receipt').textContent=P.groups+'组×3相位，另有23人连续采样 · 原始画布边界 '+P.union.join(',')+' · 结束源码摘要一致 '+(P.consistentAtFinish?'是':'主会话期间变动，详仓库实际收据');$('actors').firstElementChild.classList.add('active');render()
</script></body></html>'''
(root/'review.html').write_text(page.replace('__PAYLOAD__',json.dumps(payload,ensure_ascii=False,separators=(',',':'))))
(root/'preview'/'unified-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
if motionreport:(root/'preview'/'unified-motion-report.json').write_text(json.dumps(motionreport,ensure_ascii=False,indent=2)+'\n')
(root/'preview'/'manifest.json').write_text(json.dumps(dict(actors=23,groups=report['checks'].__len__(),frames=payload['count'],previewImages=23*4*8+sum(len(x)for x in motionData.values()),union=u,crop=crop,consistentAtFinish=report['consistentAtFinish']),indent=2)+'\n')
print('portable', (root/'review.html').stat().st_size,payload['count'],u)
