import type { createImageBatch } from './images';
import type { InteriorId } from '../../data';

type Picture = Readonly<{
  id:string; file:string; logicalWidth:number; logicalHeight:number;
  artWidth:number; artHeight:number; pad:number; anchor:{x:number;y:number};
}>;
export type RoomSource = Readonly<{
  path:string;
  ids:readonly string[];
  /** Only decorations whose painter has an independent fallback. Required IDs take precedence. */
  optionalIds?:readonly string[];
}>;
export type RoomImages = Readonly<Record<string, Picture & {readonly img:HTMLImageElement}>>;

function validDecoration(ref:Picture) {
  return [ref.logicalWidth,ref.logicalHeight,ref.artWidth,ref.artHeight].every(n=>Number.isFinite(n)&&n>0)
    && Number.isFinite(ref.pad) && ref.pad>=0
    && Number.isFinite(ref.anchor?.x) && Number.isFinite(ref.anchor?.y);
}

export async function loadRoom(images:Pick<ReturnType<typeof createImageBatch>,'signal'|'loadImage'|'loadOptional'>,source?:RoomSource):Promise<RoomImages|undefined> {
  if(!source)return;
  const base=import.meta.env.BASE_URL+source.path;
  try {
    const response=await fetch(base+'room-art.json',{signal:images.signal});
    if(!response.ok)return;
    const {assets}:{assets:Picture[]}=await response.json();
    if(!Array.isArray(assets))return;
    const required=new Set(source.ids);
    const ids=new Set([...required,...(source.optionalIds??[])]);
    const rows=await Promise.all(Array.from(ids,async id=>{
      const ref=assets.find(p=>p?.id===id);
      const mandatory=required.has(id);
      if(!ref || ref.file!==id+'.webp'){
        if(mandatory)throw new Error('Invalid interior image '+id);
        return [];
      }
      if(!mandatory && !validDecoration(ref))return [];
      const url=base+ref.file;
      const img=mandatory?await images.loadImage(url):await images.loadOptional(url);
      return img?[[id,Object.freeze({...ref,img})] as const]:[];
    }));
    if(images.signal.aborted)return;
    return Object.freeze(Object.fromEntries(rows.flat()));
  } catch {
    // An unavailable room must not prevent starting the game or loading a town save.
    return;
  }
}

export type RoomSources=Readonly<Partial<Record<InteriorId,RoomSource>>>;
export type RoomArtMap=Readonly<Partial<Record<InteriorId,RoomImages>>>;
export async function loadRooms(images:ReturnType<typeof createImageBatch>,sources?:RoomSources):Promise<RoomArtMap>{
  const rows=await Promise.all(Object.entries(sources??{}).map(async ([id,source])=>[id,await loadRoom(images,source)] as const));
  return Object.freeze(Object.fromEntries(rows));
}

export async function loadStudio(images:ReturnType<typeof createImageBatch>,studio:Readonly<Record<string,{path:string}>>){
  const rows=await Promise.all(Object.entries(studio).map(async ([id,row])=>{
    const image=await images.loadOptional(import.meta.env.BASE_URL+row.path);
    return image?[[id,image] as const]:[];
  }));
  return Object.freeze(Object.fromEntries(rows.flat()));
}
