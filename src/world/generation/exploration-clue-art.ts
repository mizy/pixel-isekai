import type { EnvAssets } from '../../assets';
import type { DrawJob } from './townScenery';
import { T, tileToWorld } from './tiles';

type Ground = { getG(x:number,z:number):number; query:{circleBlocked(x:number,y:number,r:number):boolean} };
type Mark = Readonly<{route:number;tx:number;tz:number;asset:string;angle:number;size:number;alpha:number;preferred?:string}>;
const mark=(route:number,tx:number,tz:number,asset:string,angle:number,size:number,alpha:number,preferred?:string):Mark=>Object.freeze({route,tx,tz,asset,angle,size,alpha,...(preferred?{preferred}:{})});
// Reconstructed from surviving route evidence, original world collision and
// legal road bends. Flat baked textures only; no new pickups or terrain.
export const EXPLORATION_CLUES=Object.freeze([
 mark(293,171,97,'river-life-campfire-ash',.2,14,.78),
 mark(293,166,96,'farm-road-life-road-pebbles',0,16,.88),
 mark(293,160,96,'farm-road-life-stele-contact-stones',.3,18,.9),
 mark(293,160,115,'farm-road-life-road-pebbles',.5,20,.9),
 mark(293,165,117,'farm-road-life-stele-contact-stones',.55,18,.95),
 mark(293,167,120,'farm-road-life-road-pebbles',1.2,17,.9),
 mark(294,174,96,'forest-life-mud-footprints',0,15,.82),
 mark(294,184,96,'farm-road-life-road-pebbles',.4,18,.92),
 mark(294,186,91,'forest-life-mud-footprints',1.5,15,.86),
 mark(294,186,87,'farm-road-life-stele-contact-stones',.1,19,.92),
 mark(294,183,87,'forest-life-mud-footprints',0,14,.83),
 mark(295,132,71,'river-life-drainage-stones',0,17,.9),
 mark(295,126,71,'forest-life-trail-stones',0,15,.85),
 mark(295,116,71,'river-life-drainage-stones',.55,21,.95),
 mark(295,116,81,'river-life-drainage-stones',.2,21,.94),
 mark(295,114,81,'lake-life-rope-and-floats',0,15,.9),
 mark(296,96,74,'bandit-life-wagon-ruts',-.8,18,.9),
 mark(296,97,71,'bandit-life-wagon-ruts',.3,20,.92),
 mark(296,103,70,'bandit-life-wagon-ruts',.6,20,.92),
 mark(296,104,66,'river-life-repair-planks',.2,14,.85),
 // Original vine and its state stay intact; do not point down the blocked direct east shortcut.
 mark(297,258,169,'forest-life-mud-footprints',1.4,15,.96),
 mark(297,266,169,'farm-road-life-stele-contact-stones',0,20,.97,'exploration-forest-waymark-v1'),
 mark(297,266,162,'forest-life-trail-stones',1.5,17,.9),
 mark(297,284,162,'farm-road-life-stele-contact-stones',.15,22,.98,'exploration-forest-waymark-v1'),
 mark(298,160,298,'bandit-life-wagon-ruts',-.6,20,.93),
 mark(298,159,299,'river-life-drainage-stones',1.2,18,.9,'exploration-river-wet-stones-v1'),
 mark(298,158,307,'river-life-drainage-stones',-.35,20,.9,'exploration-river-wet-stones-v1'),
 mark(298,148,308,'lake-life-rope-and-floats',-.1,15,.9),
 mark(298,160,289,'bandit-life-wagon-ruts',1.4,18,.9),
 mark(298,156,282,'river-life-repair-planks',-.15,18,.91),
]);
const dry=(t:number)=>[T.GRASS,T.GRASS_TUFT,T.GRASS_FLOWER,T.FOREST,T.DIRT,T.DIRT_DARK,T.COBBLE,T.COBBLE_DARK,T.STONE,T.STONE_DARK,T.RUIN_FLOOR,T.FLOWERS].some(value=>value===t);
export function explorationClueJobs(env:EnvAssets|null,input:Ground):DrawJob[]{
 if(!env)return [];
 return EXPLORATION_CLUES.flatMap(m=>{
  const x=tileToWorld(m.tx),y=tileToWorld(m.tz),sprite=(m.preferred?env.props[m.preferred]?.[0]:undefined)??env.props[m.asset]?.[0];
  if(!sprite||!dry(input.getG(m.tx,m.tz))||input.query.circleBlocked(x,y,6))return [];
  const {img}=sprite;const iw=img.naturalWidth,ih=img.naturalHeight;if(!iw||!ih)return [];
  // Fit the flat art inside a legal original footprint. Shrink before skipping.
  let width=m.size*iw/Math.max(iw,ih),height=m.size*ih/Math.max(iw,ih),radius=Math.hypot(width,height)/2;
  while(radius>4&&input.query.circleBlocked(x,y,radius)){width*=.8;height*=.8;radius*=.8;}
  if(radius<4||input.query.circleBlocked(x,y,radius))return [];
  return [{x0:x-radius,x1:x+radius,y0:y-radius,y1:y+radius,y,radius:0,ground:true as const,
   draw(c:CanvasRenderingContext2D){c.save();c.imageSmoothingEnabled=false;c.globalAlpha*=m.alpha;c.translate(x,y);c.rotate(m.angle);c.drawImage(img,-width/2,-height/2,width,height);c.restore();}}];
 });
}
