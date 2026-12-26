// 萤灯信使·柚 — local coordinates measured from the art-kit pivots.
import { strict as assert } from 'node:assert';
import { C, makeBuf, px, writePng } from '../../../scripts/pixel-buffer.mjs';

const palette = Object.fromEntries(Object.entries({
  '#':'231d34', d:'38273f', h:'5c3445', b:'924843', c:'cd6844', o:'f69650',
  s:'d07762', p:'ffb687', f:'ffdbac', w:'fff5d5', W:'ffffff',
  D:'173347', t:'195157', u:'23766a', m:'39aa84', l:'7ae6ac', L:'c3ffce',
  a:'722640', r:'bf3538', R:'f55a38', A:'ff923e', g:'fabe4e', G:'fff194',
  n:'35405a', v:'546180', V:'8990a6', e:'54e7cc', i:'177d88',
}).map(([key,hex])=>[key,C(hex)]));

function painter(buf,ox,oy,flip=1,shade=false){
  function dot(x,y,k){
    const color=palette[k];
    assert(color,k);
    const X=ox+x*flip,Y=oy+y;
    assert(X>=0 && X<buf.w && Y>=0 && Y<buf.h);
    px(buf,X,Y,shade?color.map((v,j)=>j===3?v:Math.round(v*.73)):color);
  }
  function stamp(x,y,rows){
    rows.trim().split(/\s+/).forEach((row,j)=>{
      [...row].forEach((k,i)=>{if(k!=='.')dot(x+i,y+j,k)});
    });
  }
  function spans(y,rows){
    rows.forEach(([x,end,k],j)=>{
      for(let i=x;i<=end;i++)dot(i,y+j,k);
    });
  }
  return {stamp,spans,dot};
}

// A low, swept cap, with a folded band, a brass citrus pin and split flight feather.
function cap({stamp},side,back){
  stamp(side?-17:-16,-30,`
.........#############
......###lllllllllllll###
....##llLLLLLLLLllmllllll##
...#llLLLlllllllmmmmmmlllll#
..#llLlllllmmmmmmummmmmmllll#
.#mlllllmmmmmmmmmmummmmmmmmml#
.#mlmmmmmmmmmuuummmummmmmmumm#
#ummmmmmmuuuuuuuuuuuuuuuuttuu#
#tummuuuuttttttttttttttttttut#
#ttuuttttDDDDDDDDDDDDDDDDDDtt#
.#ttDDDDDttuuummmmmmmmuuutDDD#
..#DDtuummlLLLLLLLLLLLLllmmut#
...#umllLllmmmmmmmmmmmmmuuutt#
...#tttttttttDDDDDDDDDDDDDDD#
....#########`);
  if(side)stamp(1,-21,`
tttttttttttDD
Dttttuuuuuuttt#
ummmlllllllmmmu##
LLLLLLLLLLLLllllm#
mmmmmmmmmmuuuuutt#
tttttttDDDDDDDD##
###########`);
  if(back)stamp(-5,-21,`
DDDDDDDDDDD
tuu######ut
mmm#Gggg#mm
lll#gttg#ll
mmm#gggo#mm
ttt######tt`);
  stamp(side?-17:-18,-32,`
.#####
.#wGGG###
..#wwwwGG##
..#GGwwwwwG#
...##gGwwwww#
...#wwgGwwwG#
....#GwggGwG.#
.....##wwogGG#
.......##wogG#
.........##og#
...........#o#`);
  if(!side){
    stamp(-21,-32,'.###### ..#wwGGG## ...##wwwGG## .....##wwwGG# .......##wwGG#');
    stamp(12,-24,'u# tu# ttu# Dut# uut# ut# ##');
  }
  stamp(side?-10:-11,-23,`
..##..###
.#Ll##lm#
.#mm#mu#
..#####
.#GGggb#
.#GwAgb#
.#gARob#
..#obb#
...###`);
}

function head(p,dir){
  const {stamp,spans}=p, side=dir==='right',back=dir==='up';
  spans(-21,[
    [-12,11,'#'],[-13,12,'#'],[-14,13,'#'],[-14,14,'#'],[-15,14,'#'],
    [-15,14,'#'],[-15,14,'#'],[-15,14,'#'],[-15,14,'#'],[-15,14,'#'],
    [-15,14,'#'],[-15,14,'#'],[-15,14,'#'],[-15,14,'#'],[-15,14,'#'],
    [-15,13,'#'],[-14,13,'#'],[-14,12,'#'],[-13,11,'#'],[-11,10,'#'],
    [-7,7,'#'],[-4,4,'#'],
  ]);
  stamp(-14,-18,`
hhhhhhhhhhhhhhhhhhhhhhhhhhhh
bbbbbbbbbbbbbbbbbbbbbbbbbbbb
cccccccccccccccccccccccccccb
ccoooccccooccccccooccccccccb
booccooocccccooocccoooocccbb
bccccccccccccccccccccccccbbh
bbcccccbccccccbccccccccbcbbh
hbbccbbbccccbbccccccbcbbbcbh
hbbccbbbccbcbbccccbcbbbbbcbh
hbbccbbbcbbcbbcbccbcbbhbbcbh
hbcbbbcbhbbbchcbbbhbbbhhbbbh
bccbhbcbhbbbcbbbhbhbbbhhbbhh
bcbhhbbbhbbbbbbhhbhhbbhhbbh
hbhdbbbhhbhbbbhhhbhhbhhdbh
hhdhbbhdhhbhbbhhdhhhbhhdh
.dhhbhdhhhhhbhhdhhhhhhdh
...hhdhhhhdhhhdhhhdhhhd
......hhdhdhhhhdhhhhd`);
  if(!side&&!back){
    stamp(-12,-14,`
....sssssssssssssssss
..sspppppppppppppppppss
.spppfffffffffffffffppps
.sppfffffffffffffffffpps
sppfffffffffffffffffffpps
sppfffffffffffffffffffpps
sppfffffffffffffffffffpps
sppfffffffffffffffffffpps
.sppfffffffffffffffffpps
.spppfffffffffffffffppps
..sppppfffffffffffpppps
...ssppppfffffffppppss
.....sspppppppppppss
........sssssssss`);
    for(const x of [-8,4])stamp(x,-11,`
.####.
#####d
#WWDDw
#WDiDw
#Dieew
.LLe.
..ww`);
    stamp(-10,-5,'ssps.............spss');
    stamp(-1,-3,'hb#');
    stamp(-13,-17,`
bbccccccccccccccccccccccbb
bcooocbcooccccoocccooocccb
bcccccbcccccbcccccbccccccb
hcccbbcccbccbbccccbbcccbch
hccbhbccbbcbhhbbccbhhccbch
bcbh.bcbhbbh..hbbcbh.hcbcb
bcb..bh.hbh.....hbbh..hbcb
cbh....hh.........hh...hbc
cb......................bc
bh......................hb`);
  }
  if(side){
    stamp(-2,-14,`
....ssssssssssss
...spppppppppppps
..sppfffffffffff#
.sppffffffffffff#
sppffffffffffffp#
ppfffffffffffffp#
ppfffffffffffffp#
ppfffffffffffffp#
ppffffffffffffff#
pppffffffffffffp#
spppffffffffffph#
.ssppfffffffffp#
...ssppppfffpp#
.....ssssssssh#`);
    stamp(8,-11,`
.#####
d######
w#WWDD
w#WDii
w#Diee
..LLe
..ww`);
    stamp(6,-5,'spss');
    stamp(11,-4,'hb#');
    stamp(-6,-17,`
cccooccccccooccccccc#
cccccccccccccccccbbcb#
cccbccccccbccccccbhbb#
bccbbccccbbcccbccbh.h#
hccbbbcccbhbbcbhbbh
hbccbbccbh.hbbh.hh
sbbccbbcbh..hh
ppbccbhbh
fpbbcbhh
spbbcbh
hhbbch
.g#bbh
.G#bh
..#h`);
  }
  if(back)stamp(-9,-13,`
ccbccccccbbcccccccb
occcoooccccccoooccb
ccbbccccccccccccbbb
cbbhccbcbbbbbccbhbb
bbhbcbhbbbbbhbcbhhb
bhbcbhhbbhbbhbbbhhb
hbbbhhbbhhbbhhbbbhh
hbbhdbbhhhbbhdhbbhh
bhhdhbhhdhhbhhdhbbh
hhdhhhhdhhhbhhddhhh
ddhhhdhhhdhhhhhdhhd
..dddhhhdddhhhddd
.....ddd...ddd`);
  cap(p,side,back);
}

function torso({stamp},dir){
  const side=dir==='right';
  stamp(side?-7:-10,-17,side?`
...#########
..#mmlllllmm#
.#mmmlmmmumm#
.#ummmmmuummm#
#tummmmuummmm#
#tuumuuhggbmm#
#ttuuuhgobumm#
#tttuhgobummm#
#ttthgobummmu#
#tthgobummmuu#
#thgobuuummuu#
#hgobttuuuuut#
#bobttttttttt#
#hhhhhhhhhggb#
#bbbbbbbbbggb#
#dddddddddddd#
#tttttttuummu#
#tuummmmmlmlm#
#mmlllllmmtum#
.############`:`
.....###########
...##mmlllllllmm##
..#lmmmmwwwGwwummm#
.#lmmmmumwGwwtummmm#
.#lmmmmtuwGwtummmmm#
#mlmmmmutuwtummmmmmm#
#mmmmmumtggtummmmmmu#
#ummmmuutootuummmmuu#
#uummmuutggtuummmmuu#
#tummmuutootuummmuut#
#tuummuutggtuummmuut#
.#tuuuuutootuuuuuut#
.#tttttttggtttttttt#
.#hbbbbhGGGghbbbbbh#
.#hhhhhhghhghhhhhhh#
.#ddddddggggddddddd#
.#tttuuutDDtuummuut#
#uummmmutDDtummmmmuu#
#mllllmutDDtumlLllmm#
#uuuuuutD..Dtuuuuuut#
.#######....########`);
  if(dir==='down')for(let i=0;i<13;i++)stamp(5-i,i-15,'dhgcbh');
  if(dir==='up')stamp(-8,-16,`
ummmmmmmmmmmmmmmu
uummmmmmmmmmmmmuu
uuummmmmmmmmmmuuu
buummmmmmmmmmmuub
cbbuummmmmmmuubbc
hgcbbuuumuuubbcgh
uhhgcbbuuubbcghhu
uuuhhgcbbbcghhuuu
uuuuuhhgcghhuuuuu
uuuuuuuhhhuuuuuuu`);
  // Wax-sealed letters in a gusseted saddlebag.
  if(dir!=='down')stamp(side?-12:-8,-12,`
....##########
..##wwwwwwwww#
.#ggGgwRRwggG##
#b###########cb#
#cogggggggggocb#
#cooooooooooccb#
#bcooooooocccbh#
#bhccogggccbbhh#
#cbhbggGgbbhhbb#
#cobhhogohhbbcb#
#cocbbbbbbbbbcb#
#bcbccccccccbcb#
#hbgohhhhhhhgbh#
.##############`);
  stamp(side?-9:-11,-19,side?`
..###############
.#rRRRAAAAARRRRrr#
#rRAAAARRRRRrrrra#
#RRRRRRRrrrrrRRRa#
#arrrrrrRRRRRRra#
.#aaaarrrrrraaa#
..#############`:`
...#################
.##rrRRRRAAAAAAARRrr##
#rRAAAARRRRRRRRRrrrrra#
#rRRRRRRrrrrrrrrrRRRra#
#arrRRRRRRRRRRRAARRra#
.#aaarrrrrRRRRRrrraa#
..###aaaaaaaaaaaa###
.....############`);
  if(dir==='down')stamp(2,-16,`
.#####
#AGGgo#
#gwwgg#
#oggoa#
.#aaar#
..#rRRr#
..#rggo#
...#rrr#
....###`);
}

function coat({stamp},dir){
  const side=dir==='right';
  stamp(side?-17:-15,-3,side?`
..........##############
.........#uttuuuuuuuuumt#
........#umtummmmmmmmmut#
.......#umtummmmutummmmu#
......#lmtummmmuttummmmu#
.....#lmtummmmuttuumummu#
....#lmtummmmutDtuumtuumu#
...#lmtummmmutDtuummtuumu#
..#lmtummmmutDtuummmtuumu#
.#lmtummmmutDtuummmmtuumu#
#lmtummmmutDtuummmmtuummu#
#tuggggggtDtuummmmttugggt#
.#ttuuuutDtuummmmttggttt#
..##ttttDtuggggggt######
....####.#########`:`
.....#####################
.....#tuuuuuuuuuuuuuuuuut#
....#ummlmmuuuuuuuuummlmmu#
....#ummmmuuttDDDttuummmmu#
...#ulmmmuuttDDDDDttuummmlu#
...#ummmuuttDDnnnDDttuummmu#
..#ulmmuuttDDnnnnnDDttuummlu#
..#ummmuutDDnnnnnnnDDtuummmu#
.#mlmmuutDDnnnnnnnnnDDtuummll#
.#lmmmuutDnnnvnnnvnnnDtuummml#
#lmmmuutDnnnvnnnnnvnnnDtuummmm#
#mmgggtDnnnvnnnnnnnvnnnDtgggmm#
#ggtttDnnnvvvvvvvvvvvnnnDtttgg#
.####DnnvvvvnnnnnnnvvvvnnD####
.....#####################`);
  if(dir==='up')stamp(-10,-1,`
uuuuuuuuuuuuuuuuuuuuu
mmmmuuuutttttuuuummmm
mmmuuuuttuuuttuuuummm
mmuuuutummmmmutuuuumm
muuuutummmlmmmutuuuum
uuuutummmmlmmmmutuuuu
uuutummmmmlmmmmmutuuu
uutummmmmllmmmmmmutuu
utummmmmmllmmmmmmmutu
tummmmmmllllmmmmmmmut
ummmgggggggggggggmmmu
ggggtttttttttttttgggg
#####################`);
}

const scarf=`
.######
#RRAAAR#####
#RRRRRAAAAAR####
#rRRRRRRRRRRAAAR###
#arrraarRRRRRggRRr#
.#######arRRRrggr#
........##arRrrgR#
..........##aarrRR#
............###aar#
...............####`;
// One column per joint sprite, read top to bottom. A single dot pads short columns.
const [sleeve,glove,thigh,boot,profileBoot,heel]=limbSprites();
function limbSprites(){
  const rows=`
..#####    .######   ..####    .#######     .#######       .#######
.#llllm#   #uummmu#  .#vvvv#   #bcccccb#    #bcccccb#      #bcccccb#
#lLllmmm#  #ttuuut#  #vVvvvn#  #ogggogb#    #ogggogb#      #ogggggb#
#llmmmmu#  #oggggo#  #vvvvnn#  #bhhhgbh#    #bhhhgbh#      #bhhhhhb#
#mmmmmuu#  #bbbbbh#  #vvvnnn#  #bccbbbh#    #bccbbbh##     #bccbbbh#
#ummmuut#  #hcccbh#  #vvvnnn#  #bcbhhbh#    #bcbbbbcco##   #bcbhhbh#
#tuuuutt#  #occcbb#  #vvnnnd#  #bbhhbbh##   #bbbbbccoooc#  #bbhhbbh#
.#tggggg#  #bbcbbh#  #nnnnnd#  #bbbbbccco#  #hbbbbbbbbbb#  #bhhhbbh#
.#uggGgo#  .#bhhhd#  #nnnndd#  #bbcccoooc#  #dhhhhhhhhhh#  #bccccccb#
.#tuummu#  ..#####   #dddddd#  #hbbcccccb#  #nnnnnnnnnnn#  #hhhhhhhh#
..#tttt#   .         #bbbbbh#  #dhhhhhhhh#  .###########   #nnnnnnnn#
...####    .         #hbbbhh#  #nnnnnnnnn#  .              .########
.          .         .#hhhh#   .#########   .              .
.          .         ..####    .            .              .`.trim().split('\n').map(row=>row.split(/\s+/));
  return rows[0].map((_,i)=>rows.map(row=>row[i]).join(' '));
}

function parts(){
  const sheet=makeBuf(256,576);
  for(const [i,dir] of ['down','right','up'].entries()){
    const side=i===1;
    function cell(n,flip=1,shade=false){
      return painter(sheet,64*(n%4)+32,i*192+64*Math.floor(n/4)+(n===0?43:n===1?31:22),flip,shade);
    }
    head(cell(0),dir);
    torso(cell(1),dir);
    cell(2,i===0?1:-1).stamp(-1,-2,scarf);
    coat(cell(3),dir);
    for(const far of [false,true]){
      const n=far?6:4;
      const limb=id=>cell(id,far&&!side?-1:1,far&&side);
      limb(n).stamp(side?-4:-3,-2,sleeve);
      limb(n+1).stamp(-4,-1,glove);
      limb(n+4).stamp(-4,-2,thigh);
      limb(n+5).stamp(side?-3:-4,-1,side?profileBoot:i===2?heel:boot);
    }
  }
  return sheet;
}

function lamp(){
  const buf=makeBuf(16,20);
  for(let y=5;y<19;y++)for(let x=1;x<15;x++){
    const intensity=1-Math.hypot(x-7.5,y-11.5)/7;
    if(intensity>0)px(buf,x,y,C('ffbd38',Math.sqrt(intensity)*.95));
  }
  painter(buf,1,1).stamp(0,0,`
......###
.....#gGg#
....#g#.#o#
....#b#.#b#
.....##g##
....#ugGgu#
...#mlgglmu#
..#utttttttu#
.#ogGGGGGGgo#
..#hgGGwGgb#
..#bgGwWGgb#
..#boWWWWob#
..#bogwwgob#
..#hcoggocb#
.#ogggGGgggo#
..#tumllmut#
...###gg###
......##`);
  return buf;
}

function validate(buf,isLamp=false){
  const {w,h,data}=buf;
  assert.deepEqual([w,h],isLamp?[16,20]:[256,576]);
  const alpha=(x,y)=>data[(y*w+x)*4+3];
  const count=isLamp?1:36;
  for(let i=0;i<count;i++){
    const x0=i%4*64,y0=Math.floor(i/4)*64;
    const width=isLamp?w:64,height=isLamp?h:64;
    let pixels=0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      if(!alpha(x0+x,y0+y))continue;
      assert(x>0 && x<width-1 && y>0 && y<height-1,'edge '+i);
      pixels++;
    }
    assert(pixels>0,'empty '+i);
    const pivotY=i%12===0?43:i%12===1?31:22;
    assert(alpha(x0+(isLamp?8:32),y0+(isLamp?1:pivotY)),'pivot '+i);
  }
}

if(process.env.NODE_TEST_CONTEXT){
  const {test}=await import('node:test');
  test('all views cover their pivots and leave transparent margins',()=>{
    validate(parts());
    validate(lamp(),true);
  });
  test('reject clipped, empty and unanchored art',()=>{
    const sheet=parts();
    px(sheet,64,80,palette.g);
    assert.throws(()=>validate(sheet),/edge 5/);
    sheet.data.fill(0,512*256*4);
    sheet.data[(80*256+64)*4+3]=0;
    assert.throws(()=>validate(sheet),/empty 32/);
    const light=lamp();
    light.data[(16+8)*4+3]=0;
    assert.throws(()=>validate(light,true),/pivot/);
  });
}else{
  const sheet=parts(),light=lamp();
  validate(sheet);
  validate(light,true);
  writePng(new URL('parts.png',import.meta.url),sheet);
  writePng(new URL('lamp.png',import.meta.url),light);
}
