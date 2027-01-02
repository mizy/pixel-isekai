// Loaded only in an isolated Chrome benchmark context.
import { createWorldDetails } from '/src/scenes/index.ts';
import { nightFactorAt } from '/src/world/index.ts';

export async function prepareStage({ images, count, atlas = false, atlasImage }, snapshot, sheets) {
  const { width, height } = snapshot.viewport;
  const textures = await Promise.all(
    images.map(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext('2d').drawImage(img, 0, 0);
      return canvas;
    }),
  );
  // Explicit benchmark-only alternative. The normal renderer and world
  // builder are not edited; all original poses/texture identities remain.
  const atlasFrames = new Map();
  let shared = null, offlineEvidence = null;
  if (atlas) {
    if (!textures.length) throw Error('no atlas textures');
    const pad=2, cols=Math.ceil(Math.sqrt(textures.length)), rows=Math.ceil(textures.length/cols),
      cellW=Math.max(...textures.map(t=>t.width))+2*pad,cellH=Math.max(...textures.map(t=>t.height))+2*pad;
    shared=document.createElement('canvas');// Power-of-two dimensions keep normalized frame bounds binary-exact;
    // first non-POT trial produced sparse nearest-texel tie changes at 1000 props.
    shared.width=atlas==='pot'?2**Math.ceil(Math.log2(cols*cellW)):cols*cellW;shared.height=atlas==='pot'?2**Math.ceil(Math.log2(rows*cellH)):rows*cellH;
    const g=shared.getContext('2d',{willReadFrequently:true});g.imageSmoothingEnabled=false;
    for(const [i,tex] of textures.entries()){
      const x=i%cols*cellW+pad,y=Math.floor(i/cols)*cellH+pad,w=tex.width,h=tex.height;
      g.drawImage(tex,x,y);
      // Copy actual border texels without filtering to guard texture-frame edges.
      for(const [sx,sy,sw,sh,dx,dy,dw,dh] of [
        [0,0,w,1,x,y-pad,w,pad],[0,h-1,w,1,x,y+h,w,pad],
        [0,0,1,h,x-pad,y,pad,h],[w-1,0,1,h,x+w,y,pad,h],
        [0,0,1,1,x-pad,y-pad,pad,pad],[w-1,0,1,1,x+w,y-pad,pad,pad],
        [0,h-1,1,1,x-pad,y+h,pad,pad],[w-1,h-1,1,1,x+w,y+h,pad,pad]
      ])g.drawImage(tex,sx,sy,sw,sh,dx,dy,dw,dh);
      const original=tex.getContext('2d').getImageData(0,0,w,h).data,reconstructed=g.getImageData(x,y,w,h).data;
      if(!original.every((v,i)=>v===reconstructed[i]))throw Error('atlas changed native texels '+i);
      atlasFrames.set(tex,{x,y,width:w,height:h});
    }
    if(atlasImage){
      const im=new Image();im.src=atlasImage;await im.decode();
      if(im.width!==shared.width||im.height!==shared.height)throw Error('offline atlas size mismatch');
      const next=document.createElement('canvas');next.width=im.width;next.height=im.height;
      const q=next.getContext('2d',{willReadFrequently:true});q.drawImage(im,0,0);
      const actual=q.getImageData(0,0,next.width,next.height).data,expected=g.getImageData(0,0,shared.width,shared.height).data;
      let badPixels=0,maxDelta=0,frameBad=0,frameDelta=0;
      for(let k=0;k<actual.length;k+=4){const e=Math.max(...[0,1,2,3].map(j=>Math.abs(actual[k+j]-expected[k+j])));if(e){badPixels++;maxDelta=Math.max(maxDelta,e);}}
      for(const [tex,f]of atlasFrames){const a=q.getImageData(f.x,f.y,f.width,f.height).data,b=tex.getContext('2d').getImageData(0,0,f.width,f.height).data;for(let k=0;k<a.length;k+=4){const e=Math.max(...[0,1,2,3].map(j=>Math.abs(a[k+j]-b[k+j])));if(e){frameBad++;frameDelta=Math.max(frameDelta,e);}}}
      offlineEvidence={badPixels,maxDelta,frameBad,frameDelta};
      // Every sprite frame must be exact. Canvas border extrusion can round
      // premultiplied antialiased gutter texels by one compared with direct
      // offline edge-copy. No visible atlas frame allowance; gutter only.
      if(frameBad||maxDelta>1)throw Error('offline atlas texels mismatch '+JSON.stringify(offlineEvidence));
      shared=next;
    }
  }
  const columns = Math.ceil(Math.sqrt((count * width) / height)),
    rows = Math.ceil(count / columns),
    size = Math.min(width / columns, height / rows, 96);
  const props = Array.from({ length: count }, (_, i) => {
    const x = (((i % columns) + 0.5) * width) / columns - size / 2,
      y = ((Math.floor(i / columns) + 0.5) * height) / rows - size / 2;
    return {
      id: 'bench:' + i,
      x,
      y,
      width: size,
      height: size,
      sortY: y + (size * 58) / 64,
      alpha: 1,
      source: textures[i % textures.length],
    };
  });
  const view = {
    player: snapshot.actors[0],
    hours: 10,
    day: 1,
    assets: { actors: sheets },
    lowDetail: false,
    nightFactor: () => nightFactorAt(view.hours),
    drawn: () => false,
    world: { visitMotion() {} },
    poiFound: {},
    flags: {},
    interactables: [],
    monsters: [],
    pickups: [],
    arcFx: [],
  };
  const query = { details: createWorldDetails(view), lowDetail: false, nightFactor: view.nightFactor };
  const world = {
    visibleDecorations: () => props,
    lamps: [{ kind: 'lamp', x: width / 2, y: height / 2, r: 130, color: [255, 204, 128], intensity: 1 }],
  };

  const uploadedTextures=shared?[shared]:textures;
  const uploads = new Map(),
    original = GPUQueue.prototype.copyExternalImageToTexture;
  GPUQueue.prototype.copyExternalImageToTexture = function (input, ...args) {
    if (uploadedTextures.includes(input.source)) uploads.set(input.source, (uploads.get(input.source) ?? 0) + 1);
    return original.call(this, input, ...args);
  };
  async function verify(build, host, device, stage) {
    const frames = [];
    for (const hours of [10, 15, 22, 10]) {
      view.hours = hours;
      const scene = build(),
        items = scene.sprites.filter((s) => s.id.startsWith('bench:'));
      const rain = scene.sprites.filter((s) => s.id.startsWith('rain:')).length,
        night = scene.lighting?.night ?? 0;
      if (
        items.length !== count ||
        new Set(items.map((s) => s.texture.source)).size !== uploadedTextures.length ||
        (shared && items.some((s,i)=>{const expected=atlasFrames.get(props[Number(s.id.slice(6))]?.source),f=s.texture.frame;return !expected||!f||Object.keys(expected).some(k=>f[k]!==expected[k]);})) ||
        (hours === 15) !== !!rain ||
        night !== nightFactorAt(hours)
      )
        throw Error('scene state mismatch ' + hours);
      host.render(scene);
      const out = document.createElement('canvas');
      out.width = width;
      out.height = height;
      out.getContext('2d').drawImage(stage.querySelector('canvas'), 0, 0);
      frames.push({ hours, rain, night, items: items.length, png: out.toDataURL() });
      await device.queue.onSubmittedWorkDone();
    }
    if (new Set(frames.map((f) => f.png)).size !== 3 || frames[0].png !== frames.at(-1).png)
      throw Error('weather pixel replay mismatch');
    const bytes = uploadedTextures.reduce((n, c) => n + c.width * c.height * 4, 0);
    return { frames, bytes, unique: uploadedTextures.length, variants:textures.length, ...(shared?{atlas:{layout:atlas==='pot'?'pot':'compact',size:[shared.width,shared.height],padding:2,allPixelExact:true,offlineAtlasVerified:!!atlasImage,offlineEvidence,frames:[...atlasFrames.values()]}}:{}) };
  }
  return {
    query,
    world,
    verify,
    drawnCount(scene, probe) {
      // The legacy sprite pool keys individual character layers by id. Compact rigs
      // additionally submit each resident part as a separate instance.
      const ids = new Set();
      let parts = 0, props = 0;
      for (const sprite of scene.sprites) {
        if (sprite.id.startsWith('bench:')) props++;
        if (ids.has(sprite.id)) {
          if (!sprite.id.startsWith('npc:') || sprite.resident) throw Error('Duplicate scene id ' + sprite.id);
          (probe.duplicateActorLayers ??= {})[sprite.id] = true;
        }
        ids.add(sprite.id);
        parts += sprite.resident?.parts.length ?? 0;
      }
      if (props !== count) throw Error('Missing decoration');
      return ids.size + parts;
    },
    ...(shared?{transform(scene){
      if(!scene)return scene;
      return {...scene,sprites:scene.sprites.map(s=>{
        if(!s.id.startsWith('bench:'))return s;
        const f=atlasFrames.get(s.texture.source);
        if(!f)throw Error('unknown scenery texture '+s.id);
        return {...s,texture:{source:shared,frame:f}};
      })};
    }}:{}),
    uploads: () => uploadedTextures.map((c) => uploads.get(c) ?? 0),
    dispose() {
      GPUQueue.prototype.copyExternalImageToTexture = original;
    },
  };
}
