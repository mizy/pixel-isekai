import type { createImageBatch } from './images';
import type { InteriorId } from '../../data';

type Picture = Readonly<{
  id:string; file:string; logicalWidth:number; logicalHeight:number;
  artWidth:number; artHeight:number; pad:number; anchor:{x:number;y:number};
}>;
export type RoomSource = Readonly<{path:string; ids:readonly string[]}>;
export type RoomImages = Readonly<Record<string, Picture & {readonly img:HTMLImageElement}>>;

export async function loadRoom(images:ReturnType<typeof createImageBatch>,source?:RoomSource):Promise<RoomImages|undefined> {
  if(!source)return;
  const base=import.meta.env.BASE_URL+source.path;
  try {
    const response=await fetch(base+'room-art.json',{signal:images.signal});
    if(!response.ok)return;
    const {assets}:{assets:Picture[]}=await response.json();
    const rows=await Promise.all(source.ids.map(async id=>{
      const ref=assets.find(p=>p.id===id);
      if(!ref || ref.file!==id+'.webp')throw new Error('Invalid interior image '+id);
      const img=await images.loadImage(base+ref.file);
      return [id,Object.freeze({...ref,img})] as const;
    }));
    return Object.freeze(Object.fromEntries(rows));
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
