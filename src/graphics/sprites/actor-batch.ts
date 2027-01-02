import { residentBatches } from './resident-batch';
import { poseTable } from './actor-poses';
import type { Container } from 'pixi.js';
import { actorAtlas, atlasSize, maxPages, type Cut } from '../materials/actor-atlas';
import { actorShader } from '../shaders/actor';
import type { PixiModule } from '../webgpu/pixi';
import type { WorldSprite } from '../webgpu/scene';

const floats = 5;
type Atlas = ReturnType<typeof actorAtlas>;
function batch(pixi: PixiModule, parent: Container, atlas: Atlas, poses: ReturnType<typeof poseTable>) {
  const geometry = new pixi.MeshGeometry({});
  let data = new Float32Array(64 * floats);
  const buffer = new pixi.Buffer({ data, usage: pixi.BufferUsage.VERTEX | pixi.BufferUsage.COPY_DST });
  for (const [i, name] of ['aInstance', 'aPage'].entries()) {
    geometry.addAttribute(name, {
      buffer, format: i === 1 ? 'float32' : 'float32x4', stride: floats * 4, offset: i * 16, instance: true,
    });
  }
  const resources = Object.fromEntries(Array.from({length: maxPages}, (_, i) => ['page' + i, atlas.source(i)]));
  const shader = pixi.Shader.from({ gpu: {
    name: 'pixel-actor-batch', vertex: {source: actorShader, entryPoint: 'vert'},
    fragment: {source: actorShader, entryPoint: 'frag'},
  }, resources: {...resources, poses: poses.buffer} });
  const mesh = new pixi.Mesh({geometry, shader});
  parent.addChild(mesh);
  let offset = 0;
  return {
    start(z: number, additive: boolean) {
      mesh.blendMode = additive ? "add" : "normal";
      offset = 0;
      mesh.zIndex = z;
      mesh.visible = true;
    },
    add(item: WorldSprite, cut: Cut) {
      if (offset === data.length) {
        const next = new Float32Array(data.length * 2);
        next.set(data);
        data = next;
      }
      data[offset++] = item.x;
      data[offset++] = item.y;
      data[offset++] = item.ratio ?? 0;
      data[offset++] = poses.index(item, cut);
      data[offset++] = cut.page;
    },
    flush() {
      geometry.instanceCount = offset / floats;
      buffer.setDataWithSize(data, offset, true);
      for (let i = 0; i < atlas.pageCount; i++) shader.resources['page' + i] = atlas.source(i);
    },
    hide() { mesh.visible = false; },
    destroy() { mesh.destroy(); shader.destroy(); geometry.destroy(true); },
  };
}

export function actorBatches(pixi: PixiModule, layer: Container) {
  const atlas = actorAtlas(pixi);
  const poses = poseTable(pixi);
  const residents = residentBatches(pixi,layer,atlas);
  let instances = 0;
  const groups: ReturnType<typeof batch>[] = [];
  let current: ReturnType<typeof batch> | undefined;
  let used = 0;
  let additive = false;
  const eligible = (item: WorldSprite) => item.actorPart && !item.stretch && item.tint === undefined;
  return {
    get stats() {
      const stats=residents.stats;
      return {instances:instances+stats.instances, draws:used+stats.draws, residentCount:stats.actors,
        residentLayers:stats.instances, tableBytes:stats.tableBytes, pages:atlas.pageCount, atlasBytes:atlas.pageCount*atlasSize*atlasSize*4, cuts:atlas.count, uploadBytes:stats.bytes+poses.bytes+instances*floats*4};
    },
    begin(items: readonly WorldSprite[]) {
      // Pack tall cuts first on dense cold starts, without changing painter order.
      if (!atlas.count && (items.length > 1024 || items.some(i=>i.resident))) {
        const cuts = new Set<WorldSprite['texture']>();
        for (const item of items) {
          if (eligible(item) && item.texture.frame) cuts.add(item.texture);
          if (item.resident) for(const part of item.resident.parts)cuts.add(part.texture);
        }
        const sorted = [...cuts].sort((a,b)=>b.frame!.height-a.frame!.height);
        for (const cut of sorted) atlas.get(cut);
      }
      instances = 0;
      poses.begin();
      residents.begin();
      for (const group of groups) group.hide();
      current = undefined;
      used = 0;
    },
    run(items:readonly WorldSprite[],start:number,end:number) {
      current=undefined;
      return residents.draw(items,start,end);
    },
    add(item: WorldSprite, index: number) {
      const cut = eligible(item)
        ? atlas.get(item.texture) : undefined;
      if (!cut) {
        current = undefined;
        return false;
      }
      if (!current || additive !== !!item.additive) {
        additive = !!item.additive;
        current = groups[used] ??= batch(pixi, layer, atlas, poses);
        current.start(index, additive);
        used++;
      }
      instances++;
      current.add(item, cut);
      return true;
    },
    end() {
      atlas.upload();
      poses.upload();
      residents.end();
      for (let i = 0; i < used; i++) groups[i].flush();
      while (groups.length > used + 8) groups.pop()!.destroy();
    },
    clear() {
      for (const group of groups) group.destroy();
      groups.length = 0;
      current = undefined;
      residents.clear();
      poses.buffer.destroy();
      atlas.clear();
    },
  };
}
