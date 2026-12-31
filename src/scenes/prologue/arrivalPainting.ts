import { guildScene } from './guild';
import type { Assets } from '../../assets';
import { H,W } from '../../data';
import { drawDialogue, drawText } from '../../ui';
import { stageArrival,ease,unit } from './arrivalStage';
import type { ArrivalState } from './arrivalState';

const portraits=Object.freeze({'我':16,'我（心想）':16,'米拉':8,'莉莉':10,'贝恩':22,'巴洛':9});
const lines:readonly [number,number,keyof typeof portraits,string][]=Object.freeze([
  [3.4,5.8,'贝恩','大家往后退！让我看看。'],
  [6,8.6,'我','嘶……我的房间呢？'],
  [8.8,11.8,'我','等一下，我的手……怎么全是方块？'],
  [12,14.8,'贝恩','能听懂我说话吗？摔着哪儿了？'],
  [15,17,'我','这是……什么地方？'],
  [17.2,20.5,'贝恩','晨星镇。你从哪儿来的？这身衣服……'],
  [21,25.7,'我','喷泉、樱花树，还有那座蓝屋顶……'],
  [26.3,29.4,'我','这座桥……我小时候画到一半就搁下了。'],
  [29.5,32,'我','我掉进了自己的画里？'],
  [32.2,36,'我','连这支笔也在。那我能不能把桥画完？'],
  [38.7,41,'我','真的……画出来了。'],
  [41,43,'莉莉','快看！桥长出来了！'],
  [43,45.8,'巴洛','那桥都断了好几年了！'],
  [45.8,48,'贝恩','你到底是什么人？'],
  [48,51.6,'贝恩','米拉！他刚从天上掉下来，用那支笔修好了桥。'],
  [51.6,54,'米拉','这道光……我好像见过。'],
  [54,57,'米拉','这里人太多了。跟我去公会，坐下来缓缓。'],
  [58,61,'我','我想回家。你知道怎么离开这幅画吗？'],
  [61,64.4,'米拉','画？……西北遗迹的艾拉研究过裂隙。或许她知道。'],
  [64.4,66,'我','那我现在就去找她！'],
  [66,70,'米拉','等等。去遗迹得穿过荒野。天都黑了，你拿什么对付魔物？'],
  [70.6,73.3,'我（心想）','左边……右边……口袋里怎么什么都没有？'],
  [73.3,75.8,'我','米拉，镇上能借到一把剑吗？'],
  [75.8,78,'米拉','你带了多少钱？我帮你问问格伦。'],
  [78,79.3,'我','我……'],
  [79.5,81,'我（心想）','偏偏这时候肚子叫……'],
  [81,84,'米拉','你还没吃饭吧？今晚有地方住吗？'],
  [84,86,'我','没有。身上一枚铜板也没有。'],
  [86,89,'米拉','今晚可以在公会借宿。可明天呢？吃饭、住宿都得花钱。'],
  [89,92,'我','镇上缺人干活吗？我会画画，能画招牌。'],
  [92,95,'米拉','面包铺那块招牌用了八年。光靠画招牌，怕是要饿肚子。'],
  [95,99,'米拉','倒是公会每天都有委托。采药、送货、清理魔物……冒险者就靠这个谋生。'],
  [99,102,'我','冒险者？我连真剑都没摸过！'],
  [102,106,'米拉','格伦以前带过新兵。我给你写张条子，让他教你怎么用剑。'],
  [106,109,'我','可我连买剑的钱都凑不出来。'],
  [109,113,'米拉','登记后，公会能先垫一笔置办装备的钱。第一单做完，你就有饭钱了。'],
  [113,116,'米拉','你自己想好。签了名，这份活儿就得做完。'],
  [116,119.7,'我（心想）','我只想回家。可连今晚都得靠人收留，怎么走得到遗迹？'],
  [119.7,122,'我（心想）','先在这儿挣口饭吃，再去找艾拉。'],
  [122,124,'我','……好。我想登记。要怎么做？'],
  [124,guildScene.end,'米拉','来，先把名字写在这儿。'],
]);
export function arrivalLine(t:number) {
  const line=lines.find(([from,to])=>t>=from&&t<to);
  return line && {speaker:line[2],portrait:portraits[line[2]],text:line[3],elapsed:t-line[0]};
}
export function paintArrival(s:ArrivalState){
 function effects(c:CanvasRenderingContext2D,x:number,y:number){
  const {hx,hy,t,clock,escort}=stageArrival(s);
  const ink=ease((t-36.55)/1.65);
  c.save();c.translate(-x,-y);
  if(t>1&&t<4){
    const r=28*Math.sin(Math.PI*(t-1)/3);
    c.fillStyle='#fffde4';c.shadowColor='#b6faff';c.shadowBlur=22;
    c.fillRect(2568-r,2512,r*2,3);
    c.shadowBlur=0;
    for(let i=0;i<36;i++){
      const k=(i*.31+t*.7)%1;
      c.fillStyle=i%2?'#fffde4':'#a4ffff';
      c.fillRect(2568+r*Math.sin(i*9),2512+k*85,1,2);
    }
  }
  if(t>2.9&&t<4){
    const u=(t-2.9)/1.1;
    c.fillStyle='#232347';c.globalAlpha=1-u;
    for(let i=0;i<30;i++)c.fillRect(2568+u*42*Math.cos(i),2615+u*12*Math.sin(i)-18*u*(1-u),3,3);
    c.globalAlpha=1;
  }
  if(t>36.55&&t<39){
    c.strokeStyle='#bcfaff';
    for(let i=0;i<3;i++){
      const u=unit((t-36.55-i*.4)/1.6);
      c.globalAlpha=1-u;
      c.beginPath();c.ellipse(2540+28*i,2573,25*u,8*u,0,0,Math.PI*2);c.stroke();
    }
    c.globalAlpha=1;
  }
  if(t>31.6&&t<38.8){
    const lift=ease((t-36)/.55),drop=ease((t-38.2)/.55);
    const px=hx+8+(2530+ink*76-hx-8)*lift*(1-drop);
    const py=hy-18+(2568-hy+18)*lift*(1-drop)+Math.sin(t*6)*2;
    c.shadowBlur=12;c.shadowColor='#ffcb50';c.fillStyle='#fff9b2';
    if(ink)c.fillRect(2530,2568,76*ink,2);
    c.translate(px,py);c.rotate(.59);c.fillRect(-1,-13,2,13);c.fillStyle='#ffac42';c.fillRect(-2,-5,4,2);
  }
  if(escort){
    const px=s.mira.x,py=s.mira.y-41+2*Math.sin(clock*5);
    c.fillStyle='#ffdb68';c.beginPath();c.moveTo(px-6,py);c.lineTo(px+6,py);c.lineTo(px,py+6);c.fill();
  }
  c.restore();
 }
 function render(c:CanvasRenderingContext2D,a:Assets,touch:boolean,height:number=H){
  const {t,escort}=stageArrival(s);
  const matrix=c.getTransform();
  const side=Math.max(0,matrix.e/matrix.a);
  const top=Math.max(0,matrix.f/matrix.d+(H-height)/2);
  c.save();c.translate(0,(H-height)/2);
  if(t<2){c.fillStyle='rgba(4,4,14,'+(1-ease((t-.65)/1.35))+')';c.fillRect(-side,-top,W+2*side,height+2*top)}
  if(t>25.5&&t<29.5&&a.modern?.canvas){
    c.save();c.globalAlpha=ease((t-25.5)/.5)*(1-ease(t-28.5));
    c.fillStyle='#171123';c.fillRect(-side,-top,W+2*side,height+2*top);
    const img=a.modern.canvas,k=Math.min(W/img.width,height/img.height);
    c.drawImage(img,(W-img.width*k)/2,(height-img.height*k)/2,img.width*k,img.height*k);c.restore();
  }
  const label=(text:string,x:number,y:number,size=13,color='#fff8e4')=>drawText(c,text,x,y,size,color,'center',700);
  const box=(x:number,y:number,w:number,h:number)=>{
    c.fillStyle='#101326ed';c.fillRect(x,y,w,h);
    c.strokeStyle='#c99c58';c.lineWidth=1;c.strokeRect(x+.5,y+.5,w-1,h-1);
  };
  const line=arrivalLine(t);
  if(line){
    c.save();
    c.translate(0,(height-H)/2);
    drawDialogue(c,a,{lines:[line],index:0,charT:line.elapsed},t,touch,'auto');
    c.restore();
  }
  if(s.checkpoint==='bridge'){
    box(112,height-65,256,55);
    label((touch?'轻触':'[E]')+' 试着补上最后一笔',240,height-46,15,'#ffe58b');
  }else if(escort){
    box(100,7,280,38);label('跟随米拉前往冒险者公会',240,11,12,'#ffdb80');
    label(touch?'轻触画面跟随':'方向键移动  ·  E 自动跟随',240,28,10);
  }else if(t>1){
    c.fillStyle='#111329bb';c.fillRect(376,4,100,29);
    label(s.confirm?'再点一次跳过':touch?'跳过 ›':'长按 Esc 跳过',426,12,10);
    c.fillStyle='#ffe58b';c.fillRect(376,31,100*unit(s.hold),2);
  }
  c.restore();
 }
 return {effects,render};
}
