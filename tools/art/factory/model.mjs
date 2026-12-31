// Right, forward, up. Units in metres. All limbs and the blade share a 3D joint chain.
export const actions={idle:'待机',run:'奔跑',slash:'横斩',lift:'上挑',heavy:'重劈'};
export const size=192,pivot=[96,137],frames=12;
const {sin,cos,PI,hypot}=Math,add=(a,b,s=1)=>a.map((x,i)=>x+b[i]*s),
 sub=(a,b)=>add(a,b,-1),mix=(a,b,t)=>add(a,sub(b,a),t),
 unit=a=>a.map(v=>v/(hypot(...a)||1)),cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x],
 up=[0,0,1],right=[1,0,0];
export function recipe(name){
 if(!/主角|剑士|铁剑/.test(name))throw Error('请使用主角或剑士模板');
 return {name,...(name.includes('马尾')?{cut:'tail'}:{}),hair:name.includes('银发')?'c1c1da':'363159',coat:name.includes('绿衣')?'24867b':'334eb6',
 scarf:name.includes('红巾')?'df394d':'ffb728',metal:'c2e6ff'};
}
export function model(r,action,i){
 if(!Object.hasOwn(actions,action))throw Error(action);
 const tris=[];
 function rod(a,b,w,h,color,sides=8,flat=1){
  const axis=unit(sub(b,a)),u=unit(cross(axis,Math.abs(axis[2])>.94?right:up)),v=cross(axis,u);
  const edge=(o,r,j)=>add(add(o,u,r*cos(j*2*PI/sides)),v,flat*r*sin(j*2*PI/sides));
  for(let j=0;j<sides;j++){
   const p=edge(a,w,j),q=edge(a,w,j+1),s=edge(b,h,j),t=edge(b,h,j+1);
   tris.push([p,q,t,color],[p,t,s,color],[a,q,p,color],[b,s,t,color]);
  }
 }
 function ball(o,w,h,col,f=1){
  let a=add(o,up,-h),rad=0;
  for(let j=1;j<=5;j++){
   const b=add(o,up,-h*cos(j*PI/5)),n=w*sin(j*PI/5);
   rod(a,b,rad,n,col,10,f);a=b;rad=n;
  }
 }
 const t=i/12*PI*2,run=action==='run',swing=run?sin(t):0,
 hit=['slash','lift','heavy'].includes(action),heavy=action==='heavy',lift=action==='lift',
 power=hit?Math.min(1,i/3,(12-i)/3):0,
 sweep=Math.min(1,Math.max(0,(i-3)/6)),arc=(sweep-.5)*PI,
 lean=run?.22:power*(.26+.32*sin(arc)),twist=power*sin(arc)*(heavy?.28:1.15),
 hips=[0,power*.11,.78+(run?.085*Math.abs(cos(t)):.019*sin(t))-.1*power],
 neck=add(hips,[0,lean,.65-.36*lean*lean]),head=add(neck,[0,.025,.345]),
 belt=add(hips,up,.14),leather='563347',dark='20203e',gold='eb9c44',skin='ffbd91';
 for(const s of [-1,1]){
  const foot=[s*(.14+.08*power),s*(swing*.39+power*.29),.09+(run?.26*Math.max(0,-s*cos(t)):0)],
   knee=add(mix(add(hips,right,.12*s),foot,.5),[0,.11+foot[2]*.35,0]);
  rod(add(hips,right,.11*s),knee,.136,.1,dark);
  rod(knee,foot,.112,.088,leather);
  rod(knee,mix(knee,foot,.15),.125,.12,gold);
  ball(add(foot,[0,.06,0]),.115,.09,dark,1.64);
 }
 rod(add(hips,up,-.13),neck,.315,.234,r.coat,10,.74);
 rod(hips,belt,.284,.272,leather,10,.8);
 ball(add(belt,[0,.219,-.066]),.074,.071,gold);
 rod(belt,neck,.17,.26,'5776cd',8,.89);
 const tail=add(hips,[.1*sin(t),-.41-.6*Number(run)-.24*power,-.36+.055*sin(t)]);
 rod(tail,add(neck,[0,-.16,0]),.38,.23,r.coat,8,.26);
 rod(tail,mix(tail,neck,.052),.385,.38,gold,8,.26);
 // Gold piping, cape folds, straps and a brooch remain separate from body colours.
 for(const s of [-1,1]){
  rod(add(tail,right,s*.32),add(neck,[s*.195,-.2,0]),.021,.018,gold,5);
  rod(add(tail,[s*.17,-.1,0]),add(neck,[s*.08,-.22,0]),.061,.048,'263774',5);
  rod(add(hips,[s*.245,.12,-.127]),add(belt,[s*.14,.162,0]),.03,.041,gold,5);
 }
 rod(add(belt,[-.176,.144,0]),add(neck,[.16,.202,-.11]),.038,.05,leather,6);
 ball(add(neck,[.17,.21,-.122]),.08,.08,gold);
 ball(add(neck,[.17,.258,-.11]),.045,.045,'64efed');
 ball(head,.346,.353,skin,.93);
 ball(add(head,[0,-.098,.135]),.398,.357,r.hair);
 for(let j=0;j<15;j++){
  const a=j*2*PI/15,o=add(head,[.29*sin(a),.29*cos(a),.215]);
  rod(o,add(head,[.436*sin(a)-.048,.383*cos(a),cos(a)>.24?.085+.054*sin(j*4):-.15+.08*sin(j*3)]),.145,.012,r.hair,5);
 }
 for(let j=-2;j<=2;j++)rod(add(head,[j*.108,0,.308]),add(head,[j*.182-.128,-.117,.52-.046*Math.abs(j)]),.136,0,r.hair,5);
 for(const s of [-1,1]){
  ball(add(head,[s*.316,.034,-.078]),.069,.09,skin);
  ball(add(head,[s*.151,.282,-.049]),.059,.084,dark,.69);
  ball(add(head,[s*.316,.034,-.078]),.069,.09,skin);
  ball(add(head,[s*.151,.308,-.071]),.037,.052,'46d4ed',.64);
  ball(add(head,[s*.143,.334,-.033]),.016,.019,'ffffff');
 }
 ball(neck,.325,.127,r.scarf);
 rod(add(neck,[-.1,-.1,0]),add(neck,[-.48,-.6-.32*Number(run),.13*sin(t)-.14]),.1,.064,r.scarf,5);
 for(let j=0;j<9;j++){
  const a=j*2*PI/9;
  rod(add(head,[.28*sin(a),.26*cos(a)-.067,.36]),add(head,[.424*sin(a)-.125,.4*cos(a)-.039,.146+.067*cos(j*3)]),.081,.008,j%3===0?'514b80':r.hair,5);
 }
 if(r.cut==='tail'){
  const tie=add(head,[0,-.368,.245]),mid=add(tie,[.07*sin(t),-.26,-.145]);
  ball(tie,.117,.11,r.scarf);
  rod(tie,mid,.092,.153,r.hair);
  rod(mid,add(mid,[.12*sin(t),-.19-.23*Number(run),-.47+.117*cos(t)]),.153,.019,r.hair);
 }
 const yaw=action==='slash'?-arc:lift?.22:-.12,
 angle=heavy?-.29-arc*1.19:lift?.18+arc*.93:.13-.22*sin(arc),
 axis=(a,y)=>[sin(y)*cos(a),cos(y)*cos(a),sin(a)],
 blade=unit(mix([.47,.58,-.64],axis(angle,yaw),power)),
 grip=add(neck,mix([.4,.18-.23*swing,-.45],add([.08,0,-.115],axis(angle*.82-(heavy?.31:.15),yaw*.72),.58),power)),
 tip=add(grip,blade,1.08);
 let off;
 for(const s of [-1,1]){
  const shoulder=add(neck,[s*.266*cos(twist),s*.266*sin(twist),-.125]),
   hand=s===1?grip:mix(add(neck,[-.38,.15+.27*swing,-.46]),heavy?add(grip,blade,-.119):add(neck,[-.48,-.19,-.32]),power),
   elbow=add(mix(hand,shoulder,.5),[s*.135,-.126,-.11]);
  if(s<0)off=hand;
  rod(shoulder,elbow,.132,.108,r.coat);
  ball(shoulder,.176,.15,r.coat);
  rod(add(shoulder,up,-.06),add(shoulder,up,-.021),.166,.18,gold);
  ball(add(shoulder,up,.064),.153,.104,'7192b1');
  rod(elbow,hand,.109,.081,leather);
  rod(mix(elbow,hand,.6),hand,.114,.096,r.metal);
  ball(hand,.105,.1,leather);
 }
 const side=unit(cross(blade,Math.abs(blade[2])>.96?[0,1,0]:up)),guard=add(grip,blade,.146);
 rod(add(grip,blade,-.22),guard,.04,.04,dark);
 ball(add(grip,blade,-.218),.057,.057,gold);
 rod(add(guard,side,-.192),add(guard,side,.192),.042,.042,gold);
 const end=add(grip,blade,.91);
 rod(guard,end,.084,.059,r.metal,4,.65);rod(end,tip,.059,0,r.metal,4,.65);
 return {tris,grip,tip,off};
}
export function render(r,action,i,d,tilt=.34,mesh=model(r,action,i)){
 const a=d*PI/4,c=cos(a),s=sin(a),ct=cos(tilt),st=sin(tilt),scale=40;
 function project([x,y,z]){
  const f=s*x+c*y;
  return [96+scale*(c*x-s*y),137+scale*(st*f-ct*z),ct*f+st*z]
 }
 const rgba=new Uint8ClampedArray(size*size*4),depth=new Float32Array(size*size).fill(-Infinity);
 const colors=new Map();
 for(const [p,q,b,col] of mesh.tris){
  const [x,y,z]=project(p),[u,v,w]=sub(project(q),[x,y,z]),[l,m,n]=sub(project(b),[x,y,z]);
  const det=u*m-v*l;
  if(Math.abs(det)<.001)continue;
  const normal=unit(cross(sub(q,p),sub(b,p)));
  const lum=.74*normal[2]-.49*normal[0]+.42*normal[1],
   f=r.style==='crisp'?(lum>.18?1.05:.63):
    r.style==='soft'?(.84+.31*lum):lum>.69?1.15:lum>.14?1:lum>-.4?.77:.56;
  if(!colors.has(col))colors.set(col,col.match(/../g).map(x=>parseInt(x,16)));
  const rgb=colors.get(col);
  for(let Y=Math.max(0,Math.ceil(y+Math.min(0,v,m)));Y<=Math.min(191,y+Math.max(0,v,m));Y++)
   for(let X=Math.max(0,Math.ceil(x+Math.min(0,u,l)));X<=Math.min(191,x+Math.max(0,u,l));X++){
    const h=((X-x)*m-(Y-y)*l)/det,k=((Y-y)*u-(X-x)*v)/det;
    if(h<0||k<0||h+k>1)continue;
    const j=Y*size+X,Z=z+w*h+n*k;
    if(depth[j]>Z)continue;
    depth[j]=Z;
    for(let g=0;g<3;g++)rgba[j*4+g]=rgb[g]*f+(g===2?12*(1-f):0);
    rgba[j*4+3]=255;
   }
 }
 for(let j=0;j<depth.length;j++)if(depth[j]===-Infinity&&[1,-1,size,-size].some(k=>depth[j+k]>-Infinity))rgba.set([23,19,45,255],j*4);
 const point=p=>project(p).slice(0,2).map(Math.round);
 return {rgba,hand:point(mesh.grip),tip:point(mesh.tip),off:point(mesh.off)};
}
