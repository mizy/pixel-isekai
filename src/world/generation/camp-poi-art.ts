import type { EnvAssets } from '../../assets';
type Sprite=EnvAssets['props'][string][number];
export type CampPoiArt=Readonly<{tent:Sprite;hearth?:Sprite;scale:number}>;
const tentById:Readonly<Record<string,string>>=Object.freeze({
 camp_south:'river-bivouac',camp_west:'creek-bivouac',camp_bandit:'bandit-bivouac'
});
/** These are existing POI camps; a pure visual lookup only. The original
 * interaction, discovery label, flame animation and all hitboxes stay intact. */
export function wildernessCampPoiArt(env:EnvAssets|null,id:string):CampPoiArt|undefined{
 const k=tentById[id];if(!env||!k)return undefined;
 const tent=env.props['bandit-life-'+k]?.[0];if(!tent||!tent.img.naturalWidth)return undefined;
 const hearth=env.props['bandit-life-dark-hearth']?.[0];
 return {tent,...(hearth?.img.naturalWidth?{hearth}:{}),scale:env.hdScale};
}
export function paintCampPoiTent(ctx:CanvasRenderingContext2D,art:CampPoiArt,x:number,y:number){
 const {tent,scale}=art;
 ctx.save();ctx.imageSmoothingEnabled=false;
 ctx.drawImage(tent.img,x-13+tent.ox,y+tent.oy,tent.img.naturalWidth/scale,tent.img.naturalHeight/scale);
 ctx.restore();
}
export function paintCampPoiHearth(ctx:CanvasRenderingContext2D,art:CampPoiArt,x:number,y:number){
 const {hearth,scale}=art;if(!hearth)return;
 ctx.save();ctx.imageSmoothingEnabled=false;
 ctx.drawImage(hearth.img,x+8+hearth.ox,y-2+hearth.oy,hearth.img.naturalWidth/scale,hearth.img.naturalHeight/scale);
 ctx.restore();
}
