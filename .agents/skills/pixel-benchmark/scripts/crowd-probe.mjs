// A second pass, outside timed frames, uses the renderer's actual storage bindings.
export function captureBindings(){
  const sets=new WeakMap(), selected={};
  const create=GPUDevice.prototype.createBindGroup, bind=GPURenderPassEncoder.prototype.setBindGroup;
  GPUDevice.prototype.createBindGroup=function(desc){
    const group=create.call(this,desc);
    const buffers=desc.entries.filter(e=>e.resource.buffer);
    if(buffers.some(e=>e.binding===8))sets.set(group,buffers);
    return group;
  };
  GPURenderPassEncoder.prototype.setBindGroup=function(i,g,...args){
    const entries=sets.get(g);
    if(i===2&&entries)selected[entries.some(e=>e.binding===9)?'resident':'blade']=entries;
    return bind.call(this,i,g,...args);
  };
  return {selected,restore(){
    GPUDevice.prototype.createBindGroup=create;
    GPURenderPassEncoder.prototype.setBindGroup=bind;
  }};
}

export async function verify({device,build,host,actors,sheets,sampleActorRig,residentLooks,scale,selected,shader}){
  const metrics={layers:0,mixed:0,blades:0,maxPosition:0,maxDegrees:0,maxTip:0};
  async function read(kind,values,source,compute){
    if(!selected[kind]||!values.length)throw Error('No GPU bindings for '+kind);
    const code=source.replaceAll('@group(2)','@group(0)')+`
      @group(0) @binding(0) var<storage,read_write> result: array<vec4f>;
      @compute @workgroup_size(64) fn probe(@builtin(global_invocation_id) id:vec3u){
        let i=id.x;
        if(i>=arrayLength(&result)){return;}
        let v=result[i];
        ${compute}
      }`;
    const pipeline=await device.createComputePipelineAsync({layout:'auto',
      compute:{module:device.createShaderModule({code}),entryPoint:'probe'}});
    const size=values.length*4;
    const result=device.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC});
    const staging=device.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
    try{
      device.queue.writeBuffer(result,0,new Float32Array(values));
      const encoder=device.createCommandEncoder(), pass=encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0,device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
        entries:[...selected[kind],{binding:0,resource:{buffer:result}}]}));
      pass.dispatchWorkgroups(Math.ceil(size/1024));
      pass.end();
      encoder.copyBufferToBuffer(result,0,staging,0,size);
      device.queue.submit([encoder.finish()]);
      await staging.mapAsync(GPUMapMode.READ);
      return new Float32Array(staging.getMappedRange().slice(0));
    }finally{staging.destroy();result.destroy()}
  }
  for(const weight of [0,.37,1]){
    for(const a of actors)a.animation.transition={moving:false,stride:0,weight};
    const scene=build();
    host.render(scene);
    const sorted=[...scene.sprites].sort((a,b)=>a.sortY-b.sortY||(a.id<b.id?-1:1));
    const input=[], expected=[];
    for(const [i,item] of sorted.entries()){
      const n=Number(item.id.split('-')[1].split(':')[0]), a=actors[n];
      const cpu=moving=>sampleActorRig(sheets,residentLooks[n%residentLooks.length].cell,
        {dir:a.facing,time:59/60,phase:a.animation.phase,stride:moving?a.animation.animT:0,
          moving,aimAngle:a.moveAngle},a,scale).live.layers;
      const walk=cpu(true), idle=cpu(false), t=item.resident.blend?weight:0;
      if(t)metrics.mixed++;
      for(const [j,l] of walk.entries()){
        input.push(i,j+1,0,0);
        const mix=k=>l[k]+(idle[j][k]-l[k])*t;
        expected.push([mix('x'),mix('y'),mix('rotation')]);
      }
    }
    const out=await read('resident',input,shader.residentTransform,`
      let actor=states[u32(v.x)];
      let p=solve(actor,u32(v.y));
      result[i]=vec4f(actor.actor.xy+p.rect.xy,p.pivot.z,1.);
    `);
    for(const [j,[x,y,r]] of expected.entries()){
      metrics.layers++;
      metrics.maxPosition=Math.max(metrics.maxPosition,Math.hypot(x-out[j*4],y-out[j*4+1]));
      metrics.maxDegrees=Math.max(metrics.maxDegrees,Math.abs(r-out[j*4+2])*180/Math.PI);
    }
  }
  for(const a of actors)delete a.animation.transition;
  const sprites=[],tips=[],input=[];
  const skin=sheets.skins[residentLooks[0].cell];
  const heroSheets={...sheets,hero:skin.sheet,skins:[skin]};
  for(let dir=0;dir<8;dir++)for(const strike of [-1,-.45,0,.22,.6,1]){
    const rig=sampleActorRig(heroSheets,0,{dir:'down',aimAngle:dir*Math.PI/4,weapon:'iron_sword',
      moving:false,stage:0,phase:0,time:0,stride:0,strike},{x:100,y:100},scale).live;
    const b=rig.layers.find(l=>l.name==='near-blade'), f=b.part;
    sprites.push({id:'blade'+sprites.length,sortY:sprites.length,actorPart:true,
      texture:{source:b.source??rig.sheet,frame:f},x:b.x,y:b.y,width:f.width*Math.abs(b.scaleX),
      height:f.height*b.scaleY,rotation:b.rotation,mirrorX:b.scaleX<0,anchorX:f.pivotX/f.width,anchorY:f.pivotY/f.height});
    input.push(b.x,b.y,(f.tipLength??f.pivotY)/f.height,0);
    tips.push(rig.tip);
  }
  host.render({...build(),sprites});
  if(host.diagnostics().actorStats.instances!==tips.length)throw Error('Missing blades');
  const out=await read('blade',input,shader.pointTransform+shader.actorTransform,`
    let p=poses[i];
    result[i]=vec4f(v.xy+rotatePoint(vec2f(0.,-p.rect0.w*v.z),p.pivot0.z),0.,1.);
  `);
  for(const [i,tip] of tips.entries()){
    metrics.blades++;
    metrics.maxTip=Math.max(metrics.maxTip,Math.hypot(tip.x-out[4*i],tip.y-out[4*i+1]));
  }
  if(!(metrics.mixed>0&&metrics.maxPosition<=.25&&metrics.maxDegrees<=.2&&metrics.maxTip<=.5))
    throw Error('GPU precision '+JSON.stringify(metrics));
  return metrics;
}
