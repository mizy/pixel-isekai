export const sketches = Object.freeze([
  {id:'bridge', x:2568,y:2568,label:'补绘断桥'},
  {id:'stone',x:2520,y:2568,label:'擦除巨石'},
  {id:'tree',x:2520,y:2520,label:'上色枯木'},
  {id:'lamp',x:2568,y:2520,label:'临摹路灯'},
].map(s=>Object.freeze(s)));

export function moonlit(day:number,h:number){
  return (h>=20&&day%3===1)||(h<5&&day%3===2);
}
export function onLake(x:number,y:number){
  return Math.abs(x-3080)<13 && y>=900 && y<=1104;
}
export const secrets=Object.freeze([
  {id:'home',x:2648,y:2248,label:'回蓝顶小屋 · 画册与小满'},
  {id:'vine',x:4200,y:2696,label:'擦开藤蔓 · 1 墨'},
  {id:'cave',x:4200,y:2632,label:'洞底的笔匣'},
  {id:'vendor',x:4424,y:3208,label:'夜商 · 4 墨换斗篷'},
  {id:'moon',x:3080,y:904,label:'湖心星光'},
  {id:'return',x:2680,y:2904,label:'归来的旅人'},
].map(s=>Object.freeze(s)));
