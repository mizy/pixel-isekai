// Runs inside an isolated browser context. No changes to the game or its save data.
export async function measureCrowd({count, frames, warmup, width, height, compare, gpuTime, production,verify,shader,varied,scenery}) {
  const probe=verify?await import('/crowd-probe.js'):null;
  const bindings=probe?.captureBindings();
  const modules=production?await import('/crowd-prod.js'):{};
  const {loadAssembly, bindHero, bindResidentLibrary, residentLooks} = modules.assets??await import('/src/assets/index.ts');
  const {sampleActorRig, visitSkin} = modules.animation??await import('/src/animation/index.ts');
  const {createWorldSceneBuilder, WORLD_ACTOR_SCALE} = modules.scenes??await import('/src/scenes/index.ts');
  const {WebGpuRendererHost} = modules.graphics??await import('/src/graphics/index.ts');
  const image = async path => {
    const img = new Image();
    img.src = '/assets/' + path;
    await img.decode();
    return img;
  };
  const assembly = await loadAssembly(image, async path => (await fetch('/assets/' + path)).json());
  if (assembly.missing.length) throw Error(assembly.missing.join(','));
  const skins = bindResidentLibrary(bindHero(await image('web/dawn-hero.webp')));
  const cells = new Map();
  const sheets = {assembly, skins, clips:{residentCell:id=>cells.get(id), find:()=>undefined}};
  const columns = Math.ceil(Math.sqrt(count * width / height));
  const rows = Math.ceil(count / columns);
  const actors = Array.from({length:count}, (_,i)=>{
    const id = 'crowd-' + i;
    cells.set(id, residentLooks[i % residentLooks.length].cell);
    return {kind:'npc', id:'npc:'+id, type:'resident', facing:'down', moveAngle:(i%8)*Math.PI/4,
      x:64+(i%columns+.5)*(width-128)/columns, y:96+(Math.floor(i/columns)+.5)*(height-128)/rows,
      animation:{moving:true, animT:0, phase:0, flashT:0, hurtT:0, attackT:0, castT:0}};
  });
  const snapshot = {sceneId:'world', time:0, tick:0, camera:{x:0,y:0}, viewport:{width,height}, actors, projectiles:[]};
  const empty = Object.freeze([]);
  const stageProbe = scenery ? await (await import('/scene-stage.js')).prepareStage(scenery,snapshot,sheets) : null;
  const buildWorld = createWorldSceneBuilder({
    ...stageProbe?.query,
    mode:'play', sceneGeneration:()=>1, sceneSnapshot:()=>snapshot, heroPose:()=>({}), heroCell:()=>0,
    world:{npcSpawns:[...cells.keys()].map(id=>({id, portrait:0})), visibleTerrainChunks:()=>empty, visibleDecorations:()=>empty,...stageProbe?.world}
  }, {actors:sheets});
  const build = stageProbe?.transform ? () => stageProbe.transform(buildWorld()) : buildWorld;
  const advance = tick => {
    snapshot.time=tick/60;
    snapshot.tick=tick;
    for(let i=0;i<count;i++){
      const a=actors[i].animation;
      a.animT=snapshot.time+i*.137;
      a.phase=a.animT%1;
      if(varied){
        a.moving=(i+Math.floor(tick/24))%3!==0;
        actors[i].moveAngle=((i+Math.floor(tick/15))%8)*Math.PI/4;
        actors[i].x=64+(i%columns+.5)*(width-128)/columns+12*Math.sin(a.animT);
        actors[i].y=96+(Math.floor(i/columns)+.5)*(height-128)/rows+8*Math.cos(a.animT);
      }
    }
  };
  const now=()=>performance.now();
  const raf=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(now())));
  let instances=0, draws=0, submits=0, device;
  const hook=(proto,name,increment)=>{
    const original=proto[name];
    proto[name]=function(...args){increment(...args);return original.apply(this,args)};
    return ()=>{proto[name]=original};
  };
  const restore=['draw','drawIndexed','drawIndirect','drawIndexedIndirect'].map(name=>
    hook(GPURenderPassEncoder.prototype,name,(vertices,n=1)=>{draws++;instances+=n*(scenery&&name==='drawIndexed'?vertices/6:1)}));
  restore.push(hook(GPUQueue.prototype,'submit',()=>submits++));
  // Opt-in timestamps in this isolated benchmark context. Resolve once after all timed frames.
  let queries, queryCount=0, timing=false;
  const intervals=[];
  if(gpuTime && frames<=1024){
    const request=GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice=function(options={}){
      if(!this.features.has('timestamp-query'))return request.call(this,options);
      const requiredFeatures=[...new Set([...(options.requiredFeatures??[]),'timestamp-query'])];
      return request.call(this,{...options,requiredFeatures});
    };
    restore.push(()=>{GPUAdapter.prototype.requestDevice=request});
    const begin=GPUCommandEncoder.prototype.beginRenderPass;
    GPUCommandEncoder.prototype.beginRenderPass=function(desc){
      if(!timing || !queries || desc.timestampWrites || queryCount>=2048)return begin.call(this,desc);
      const timestampWrites={querySet:queries,beginningOfPassWriteIndex:queryCount,endOfPassWriteIndex:queryCount+1};
      queryCount+=2;
      return begin.call(this,{...desc,timestampWrites});
    };
    restore.push(()=>{GPUCommandEncoder.prototype.beginRenderPass=begin});
  }
  document.body.replaceChildren();
  document.body.dataset.ready='true';
  const stage=document.createElement('div');
  document.body.append(stage);
  const host=WebGpuRendererHost({width,height,container:stage,sceneProvider:build,onComputeDevice:d=>{device=d}});
  try {
    const status=await host.start();
    if(status.actualBackend!=='webgpu'||!device)throw Error(status.reason??'WebGPU unavailable');
    if(gpuTime && frames<=1024 && device.features.has('timestamp-query'))
      queries=device.createQuerySet({type:'timestamp',count:2048});
    const samples=[];
    const logicalCount=scene=>scene.sprites.reduce((n,s)=>n+1+(s.resident?.parts.length??0),0);
    const sources = new Set();
    for(const item of build().sprites){
      sources.add(item.texture.source);
      for(const part of item.resident?.parts??[])sources.add(part.texture.source);
    }
    const sourceBytes = [...sources].reduce((n,s)=>n+s.width*s.height*4,0);
    const sceneProbe = await stageProbe?.verify(build, host, device,stage);
    let start=await raf();
    for(let tick=0;tick<warmup+frames;tick++){
      if(tick===warmup)performance.mark('crowd-begin');
      advance(tick);
      const before=now();
      const scene=build();
      const built=now();
      instances=draws=submits=0;
      timing=tick>=warmup;
      const first=queryCount;
      host.render(scene);
      timing=false;
      const end=now();
      if(tick>=warmup)intervals.push([first,queryCount]);
      const diagnostics=host.diagnostics();
      const expectedDrawn=sceneProbe?stageProbe.drawnCount(scene,sceneProbe):diagnostics.lastSprites;
      if(!host.isReady||!scene||diagnostics.lastSprites!==logicalCount(scene)||instances!==expectedDrawn||!draws||!submits)
        throw Error('Incomplete WebGPU frame '+JSON.stringify({diagnostics,expected:logicalCount(scene),instances,draws,submits}));
      if(tick===0||tick===warmup){
        const shadows=scene.sprites.filter(s=>s.id.endsWith(':shadow'));
        if(new Set(shadows.map(s=>s.id)).size!==count)throw Error('Missing live actors');
      }
      const row={sceneMs:built-before,submitMs:end-built,draws,submits,instances,sprites:diagnostics.lastSprites,actorStats:diagnostics.actorStats};
      const next=await raf();
      if(tick>=warmup)samples.push({...row,frameMs:next-start});
      start=next;
    }
    performance.mark('crowd-end');
    await device.queue.onSubmittedWorkDone();
    if(queries && queryCount && queryCount<2048){
      const size=queryCount*8;
      const result=device.createBuffer({size,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC});
      const read=device.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      try{
        const encoder=device.createCommandEncoder();
        encoder.resolveQuerySet(queries,0,queryCount,result,0);
        encoder.copyBufferToBuffer(result,0,read,0,size);
        device.queue.submit([encoder.finish()]);
        await read.mapAsync(GPUMapMode.READ);
        const stamps=new BigUint64Array(read.getMappedRange());
        intervals.forEach(([first,last],i)=>{
          if(first===last)return;
          let ns=0;
          for(let j=first;j<last;j+=2){
            if(stamps[j+1]<stamps[j])return;
            ns+=Number(stamps[j+1]-stamps[j]);
          }
          samples[i].gpuPassMs=ns/1e6;
        });
        read.unmap();
      }finally{result.destroy();read.destroy()}
    }
    // Measure the public rig sampler separately. Never add this time to sceneMs.
    const rigMs=[];
    const repeats=Math.max(1,Math.ceil(100/count));
    for(let j=0;j<23;j++){
      advance(j);
      const before=now();
      for(let n=0;n<repeats;n++)for(let i=0;i<count;i++){
        const actor=actors[i];
        const result=sampleActorRig(sheets,residentLooks[i%residentLooks.length].cell,
          {dir:actor.facing,time:snapshot.time,phase:actor.animation.phase,stride:actor.animation.animT,
            moving:actor.animation.moving,aimAngle:actor.moveAngle},actor,WORLD_ACTOR_SCALE);
        if(!result?.live?.layers.length)throw Error('Missing rig '+i);
      }
      if(j>=3)rigMs.push((now()-before)/repeats);
    }
    // Pixel checks run outside the timed loop using the public CPU rig sampler and ordinary sprites.
    const comparisons=[];
    if(compare){
      const canvas=document.createElement('canvas');
      canvas.width=width;
      canvas.height=height;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      const capture=scene=>{
        host.render(scene);
        ctx.drawImage(stage.querySelector('canvas'),0,0);
        return ctx.getImageData(0,0,width,height).data;
      };
      for(const tick of [0,7,23,59]){
        advance(tick);
        const scene=build(), sprites=[];
        const gpu=capture(scene);
        for(let i=0;i<count;i++){
          const actor=actors[i];
          const rig=sampleActorRig(sheets,residentLooks[i%residentLooks.length].cell,
            {dir:actor.facing,time:snapshot.time,phase:actor.animation.phase,stride:actor.animation.animT,
              moving:actor.animation.moving,aimAngle:actor.moveAngle},actor,WORLD_ACTOR_SCALE).live;
          sprites.push({id:actor.id+':shadow',texture:{source:rig.sheet,frame:rig.shadow},x:actor.x,y:actor.y,
            width:14*WORLD_ACTOR_SCALE,height:4*WORLD_ACTOR_SCALE,anchorX:.5,anchorY:.5,sortY:actor.y-.002});
          let order=0;
          visitSkin(rig,(layer,pass,dx,alpha)=>{
            const f=layer.part;
            sprites.push({id:actor.id+':'+pass+':'+layer.name,texture:{source:layer.source??rig.sheet,frame:f},
              x:layer.x+dx,y:layer.y,width:f.width*Math.abs(layer.scaleX),height:f.height*layer.scaleY,
              rotation:layer.rotation,mirrorX:layer.scaleX<0,alpha,anchorX:f.pivotX/f.width,anchorY:f.pivotY/f.height,
              sortY:actor.y-.0005+order++*.00001});
          });
        }
        const cpu=capture({...scene,sprites});
        if(sprites.length!==logicalCount(scene))throw Error('Reference layer count mismatch');
        let pixels=0,diff=0,error=0,max=0;
        for(let j=0;j<cpu.length;j+=4){
          let delta=0,ink=false;
          for(let k=0;k<3;k++){
            ink ||= cpu[j+k]!==cpu[k] || gpu[j+k]!==gpu[k];
            const d=Math.abs(cpu[j+k]-gpu[j+k]);
            error+=d;
            delta=Math.max(delta,d);
          }
          if(ink)pixels++;
          if(delta)diff++;
          max=Math.max(max,delta);
        }
        comparisons.push({tick,pixels,diff,max,similarity:1-error/(pixels*765)});
      }
    }
    varied=false;
    for(let i=0;i<count;i++){actors[i].animation.moving=true;actors[i].moveAngle=(i%8)*Math.PI/4}
    advance(59);
    const precision=probe?await probe.verify({device,build,host,actors,sheets,sampleActorRig,residentLooks,
      scale:WORLD_ACTOR_SCALE,selected:bindings.selected,shader}):null;
    const info=device.adapterInfo;
    if(sceneProbe)sceneProbe.uploads=stageProbe.uploads();
    return {count, sceneProbe, samples, rigMs, comparisons, precision, sourceBytes, adapter:info&&[info.vendor,info.architecture,info.description], backend:host.status.actualBackend};
  } finally {
    stageProbe?.dispose();
    bindings?.restore();
    queries?.destroy();
    host.destroy();
    restore.forEach(fn=>fn());
  }
}

export function summarize({count,samples,rigMs,backend},frames){
  if(backend!=='webgpu'||samples.length!==frames||rigMs.length!==20)throw Error('Incomplete run');
  const percentile=(values,p)=>{
    if(values.some(x=>!Number.isFinite(x)||x<0))throw Error('Invalid metric');
    return +[...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1].toFixed(3);
  };
  const values=key=>samples.map(s=>s[key]);
  if(samples.some(s=>!(s.frameMs>0&&s.draws>0&&s.submits>0&&s.sprites>=count)))throw Error('Missing frame');
  const gpu=values('gpuPassMs');
  return {count,gpuPassP50Ms:gpu.every(Number.isFinite)?percentile(gpu,.5):null,fps:+(1000*frames/values('frameMs').reduce((a,b)=>a+b,0)).toFixed(2),
    p99Ms:percentile(values('frameMs'),.99),p95Ms:percentile(values('frameMs'),.95),rigP50Ms:percentile(rigMs,.5),rigP95Ms:percentile(rigMs,.95),
    sceneP50Ms:percentile(values('sceneMs'),.5),submitP50Ms:percentile(values('submitMs'),.5),
    drawsP50:percentile(values('draws'),.5),submitsP50:percentile(values('submits'),.5),
    spritesP50:percentile(values('sprites'),.5)};
}
