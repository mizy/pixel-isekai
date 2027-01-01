import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync} from 'node:fs';
import {load} from './load.mjs';
import {validate,separate} from '../../.agents/skills/pixel-character-factory/scripts/templates.mjs';
import {bind,prepare,forms} from './resident-fixture.mjs';
import {animalRig,animalMotions} from '../../.agents/skills/pixel-character-factory/scripts/quadruped.mjs';

const {facePose,paintTalkingPortrait}=await load('animation');
const {chapterArt,dialogueFaces}=await load('assets');

test('说话、标点、补全、停顿与眨眼各自计时',()=>{
  const text='好，出发！';
  assert(facePose(text,.02,.5,'speak').opening>0);
  for(const t of [0,.03,1,80])assert.equal(facePose(text,t,.5,'speak').opening,0);
  assert(facePose(text,2,.90,'think').blink>.95);
  assert.equal(facePose(text,2,.90,'think').opening,0);
  assert(facePose(text,.1,.2,'surprise').emphasis>0);
});

test('米拉、格伦和罗兰实时口型与闭眼影响面部像素，未知身份不借用',async()=>{
  for(const id of ['mira','roland','geln']){
    const image=await loadImage('public/assets/actors/expressions/'+id+'-dialogue.webp');
    const [mx,my,l,,ey]=dialogueFaces[id];
    const ctx=createCanvas(480,480).getContext('2d');
    function frame(elapsed,clock,x,y){
      ctx.clearRect(0,0,480,480);
      assert(paintTalkingPortrait(ctx,image,id+'-dialogue','speak','公会欢迎你，今天要办理登记吗？',elapsed,clock,0,0,480));
      return ctx.getImageData(x*3-12,y*3-6,24,15).data;
    }
    assert.notDeepEqual(frame(.085,.1,mx,my),frame(1,.1,mx,my));
    assert.deepEqual(frame(0,.1,mx,my),frame(1,.1,mx,my));
    assert.notDeepEqual(frame(1,.9,l,ey),frame(1,.6,l,ey));
    assert(!paintTalkingPortrait(ctx,image,'unknown-dialogue','speak','好',.1,0,0,0,80));
  }
});

test('按身份加载近景并回退，重复采样只发起一次请求',async()=>{
  const seen=[],img={};
  const batch={signal:new AbortController().signal,async loadOptional(url){seen.push(url);return img}};
  const art=chapterArt('/assets/',batch);
  assert(!art.portrait('tom-dialogue'));
  assert(!art.portrait('mira-dialogue'));
  await Promise.resolve();
  assert.equal(art.portrait('mira-dialogue'),img);
  assert.equal(seen.length,1);
  assert(seen[0].endsWith('actors/expressions/mira-dialogue.webp'));
});

test('四套人形真实分件重绑，儿童腿更短，壮硕肩更宽，四足无手臂轨道',async()=>{
  const sizes={};
  for(const body of Object.keys(forms)){
    const id=body==='quadruped'?'xiaoman_cat':'roland';
    const root='art-source/characters/'+id;
    const p=JSON.parse(readFileSync(root+'/profile.json'));
    const {views,source}=await prepare(root,{...p,body});
    assert.equal(Object.keys(views).length,5);
    for(const [dir,v] of Object.entries(views)){
      if(v.animal){
        const {rig}=animalRig(dir,source[dir]);
        const {run}=animalMotions(dir);
        assert.equal(new Set(rig.layers).size,7);
        assert(rig.bones.tail&&rig.bones.nearHind&&!rig.bones.nearHand);
        assert.notDeepEqual(run.tracks['nearFront.y'],run.tracks['nearHind.y']);
      }else{
        const {rig}=bind(dir,source[dir],v);
        if(dir==='down')sizes[body]=rig.bones;
        assert.equal(rig.meshes.skirt.vertices.length,14);
        assert(rig.bones.nearHand[2]>rig.bones.nearArm[2]);
      }
    }
  }
  assert(sizes.sturdy.nearArm[1]>sizes.male.nearArm[1]);
  assert(sizes.child.hip[2]>sizes.female.hip[2]);
  assert.throws(()=>validate({id:'../a',body:'male'}));
  assert.throws(()=>validate({id:'aa',name:'不明',identity:'未知',body:'constructor'}));
  assert.throws(()=>separate(createCanvas(840,840),20),/分件数/);
});

test('游戏对话框按说话者选图，跳过字幕时闭口，普通头像不串用',async()=>{
  const {drawDialogue}=await load('ui');
  const panel=await loadImage('public/assets/ui/panel.png');
  const portraits={};
  for(const id of ['roland','mira'])portraits[id+'-dialogue']=await loadImage('public/assets/actors/expressions/'+id+'-dialogue.webp');
  const ctx=createCanvas(480,270).getContext('2d');
  const assets={panel,portraits:panel,actors:{chapter:{portrait:id=>portraits[id]}}};
  function frame(speaker,t){
    ctx.clearRect(0,0,480,270);
    drawDialogue(ctx,assets,{lines:[{speaker,text:'你好，欢迎来到公会。',portrait:8}],index:0,charT:t},.4);
    return ctx.getImageData(16,182,80,80).data;
  }
  assert.notDeepEqual(frame('米拉',.02),frame('米拉',1));
  assert.deepEqual(frame('接待员·米拉',1),frame('米拉',0));
  assert.notDeepEqual(frame('卫兵·罗兰',1),frame('米拉',1));
  assert.deepEqual(frame('米拉',2),frame('米拉',1));
});

test('角色工厂拒绝跨身份覆盖、错位特征与断开的轮廓',async()=>{
  const {checkIdentity}=await import('../../.agents/skills/pixel-character-factory/scripts/install.mjs');
  const {classify,islands}=await import('../../.agents/skills/pixel-character-factory/scripts/quality.mjs');
  const profile={cell:4,id:'geln'},actor={actorId:'geln'};
  checkIdentity(profile,{2:'mira'},actor,profile);
  assert.throws(()=>checkIdentity(profile,{4:'mira'},actor,profile));
  assert.throws(()=>checkIdentity(profile,{},actor,{...profile,id:'mira'}));
  const matrix=[[0,1,2,3],[1,0,3,2],[2,3,0,1],[3,2,1,0]];
  classify(matrix,['head','head','body','body']);
  assert.throws(()=>classify(matrix,['head','body','head','body']));
  const data=new Uint8Array(4*64);
  data[3+4*9]=data[3+4*10]=255;
  assert.equal(islands(data,8),0);
  data[3+4*52]=255;
  assert(islands(data,8)>.3);
});

test('无缓存生产连续三次全身原图不合格即停止，原登记不变',async()=>{
  const {spawnSync}=await import('node:child_process');
  const {resolve,join}=await import('node:path');
  const {mkdirSync,mkdtempSync,writeFileSync}=await import('node:fs');
  const current='.verify/residents/geln/current.json';
  const readCurrent=()=>{try{return readFileSync(current,'utf8')}catch(e){if(e.code!=='ENOENT')throw e}};
  const before=readCurrent();
  mkdirSync('.verify',{recursive:true});
  const bad=join(mkdtempSync(resolve('.verify','invalid-sheet-')),'blank.png');
  writeFileSync(bad,createCanvas(640,640).toBuffer('image/png'));
  const child=spawnSync(process.execPath,['.agents/skills/pixel-character-factory/scripts/build.mjs','geln','--fresh'],{
    env:{...process.env,RESIDENT_IMAGE_COMMAND:'codex'},encoding:'utf8',
    input:(JSON.stringify({file:bad})+'\n').repeat(3),timeout:30000
  });
  assert.equal(child.status,1);
  const requests=child.stdout.split('\n').filter(s=>s.startsWith('RESIDENT_REQUEST '));
  assert.equal(requests.length,3);
  assert(requests.slice(1).every(line=>line.includes('Correct this issue')));
  const root=child.stdout.split('\n')[0].slice(4);
  const log=JSON.parse(readFileSync(join(root,'journal.json')));
  assert.equal(log.events.filter(e=>e.step==='rejected').length,3);
  assert.equal(readCurrent(),before);
});

test('正面步态肩点跟随胸廓，拒绝独立耸肩和同侧摆臂',async()=>{
  const {frontStride}=await import('../../.agents/skills/pixel-character-factory/scripts/shoulders.mjs');
  const pack=JSON.parse(readFileSync('art-source/characters/geln/parts.json'));
  assert(frontStride(pack)<1);
  const part=(tick,id)=>pack.clips['down-walk'][tick].find(([i])=>pack.parts[i].id===id);
  part(4,'nearArm')[2]+=18;
  assert.throws(()=>frontStride(pack),/肩点/);
  part(4,'nearArm')[2]-=18;
  part(0,'nearHand')[2]=part(0,'farHand')[2]-1;
  assert.throws(()=>frontStride(pack),/对侧/);
});

test('格伦正面摆臂时后手自然垂到围裙下半段',()=>{
  const pack=JSON.parse(readFileSync('art-source/characters/geln/parts.json'));
  for(const key of ['down-walk','down-run'])for(const rows of pack.clips[key]){
    const parts=Object.fromEntries(rows.map(r=>[pack.parts[r[0]].id,r]));
    const reach=['farHand','nearHand'].map(name=>{
      const [index,,y,angle,,sy,,py]=parts[name];
      const height=pack.parts[index].variants[0][3];
      return y+(height-py)*2*sy*Math.cos(angle*Math.PI/180);
    });
    assert(Math.max(...reach)>parts.skirt3[2],key+' 双手缩在腰间');
  }
});

test('格伦站姿双脚分开，肩窝与手肘按本轮原图校准，换图不套用旧锚点',async()=>{
  const root='art-source/characters/geln';
  const profile=JSON.parse(readFileSync(root+'/profile.json'));
  const {standingArt}=await import('../../.agents/skills/pixel-character-factory/scripts/standing.mjs');
  await assert.rejects(standingArt(root+'/standing',{...profile,standing:{}}),/重新校准/);
  const {source}=await standingArt(root+'/standing',profile);
  const pack=JSON.parse(readFileSync('art-source/characters/geln/parts.json'));
  for(const dir of ['down','up']){
    const {rig,images,parts}=source[dir];
    const pose=Object.fromEntries(pack.clips[dir+'-idle'][0].map(([i,...v])=>[pack.parts[i].id,v]));
    assert(pose.near[0]-pose.far[0]>images.near.width*.8);
    for(const side of ['near','far']){
      const arm=pose[side+'Arm'],hand=pose[side+'Hand'];
      // The painted sleeve has its own elbow angle at zero rotation.
      assert((hand[0]-arm[0])*(side==='near'?1:-1)>0);
      assert(hand[1]>arm[1]&&hand[1]<pose.skirt3[1]);
      const top=pose.body[1]-parts.find(p=>p.id==='body').pivot[1];
      assert(arm[1]>top&&arm[1]<pose.skirt0[1]);
      for(const key of [side+'Arm',side+'Hand'])for(const i of [0,1])
        assert(Math.abs(pose[key][i]-rig.bones[key][i+1])<1);
    }
  }
});

test('静态比例按真实轮廓校验，拦截过大头部、小头、转向跳变及并脚',async t=>{
  const {stance,issuesFor}=await import('./resident-metrics.mjs');
  const {mkdtempSync,rmSync,existsSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const dir=mkdtempSync(tmpdir()+'/resident-stance-');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const root='art-source/characters/roland',p={...JSON.parse(readFileSync(root+'/profile.json')),body:'sturdy'};
  const parsed=await prepare(root,p);
  const {metrics}=stance(p,parsed,dir);
  assert(existsSync(dir+'/stance.png'));
  assert.equal(Object.keys(metrics).length,5);
  for(const [field,value] of [['heads',2.54],['stance',.98],['shoulderDrop',.4],['armLength',.35],['headStretch',1.4]]){
    const copy=structuredClone(metrics);
    copy.down[field]=value;
    assert(issuesFor('sturdy',copy).length,field);
  }
  for(const factor of [.7,1.28]){
    const views=structuredClone(parsed.views);
    views.down.head=views.down.head.map(v=>Math.round(v*factor));
    assert.throws(()=>stance(p,{...parsed,views},dir),/down heads/);
  }
  assert.equal(stance({body:'quadruped'},{},dir),undefined);
});

test('站姿对比同时识别轮廓偏移、错误配色和空图',async()=>{
  const {difference}=await import('../../.agents/skills/pixel-character-factory/scripts/compare.mjs');
  const ref=createCanvas(64,64),copy=createCanvas(64,64);
  assert.throws(()=>difference(ref,copy),/空站姿/);
  for(const c of [ref,copy])c.getContext('2d').fillRect(10,10,20,40);
  assert.deepEqual(difference(ref,copy),{iou:1,mae:0});
  const ctx=copy.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(10,10,20,40);
  assert.equal(difference(ref,copy).mae,255);
  ctx.clearRect(10,10,20,40);ctx.fillRect(14,10,20,40);
  assert(difference(ref,copy).iou<.97);
});

test('角色工厂按 2.8 基准适配五视角，保留总高、网格边界与四足例外',async()=>{
  const {targetHeads,checkRatios,span}=await import('../../.agents/skills/pixel-character-factory/scripts/proportions.mjs');
  const {renderRest}=await import('../../.agents/skills/pixel-character-factory/scripts/compare.mjs');
  const {prompt}=await import('../../.agents/skills/pixel-character-factory/scripts/templates.mjs');
  const root='art-source/characters/roland',profile=JSON.parse(readFileSync(root+'/profile.json'));
  for(const [body,target] of Object.entries({male:2.8,female:2.5,sturdy:3,child:2.2})){
    const p={...profile,body};
    assert.equal(targetHeads(body),target);
    assert(prompt(p).includes(target+' heads tall'));
    const {views,source}=await prepare(root,p);
    const ratios={};
    for(const [dir,v] of Object.entries(views)){
      const fitted=bind(dir,source[dir],v),raw=bind(dir,source[dir],{...v,proportion:null});
      const height=span(renderRest(fitted)).height;
      assert(Math.abs(height-span(renderRest(raw)).height)<=3);
      ratios[dir]=height/span(fitted.images.head).height;
      const skirt=fitted.images.skirt;
      assert.deepEqual(fitted.rig.meshes.skirt.vertices.at(-1).slice(0,2),[skirt.width,skirt.height]);
    }
    assert.deepEqual(checkRatios(body,ratios),[]);
    assert(checkRatios(body,{...ratios,down:target+.09}).length);
    assert(checkRatios(body,{...ratios,up:target-.07,down:target+.07}).some(s=>s.includes('转向')));
  }
  assert.equal(targetHeads('quadruped'),null);
  assert.throws(()=>targetHeads('unknown'));
});

test('格伦静态五向下颌至肩线不透出背景',async()=>{
  const pack=JSON.parse(readFileSync('art-source/characters/geln/parts.json'));
  const atlas=await loadImage('art-source/characters/geln/parts.webp');
  for(const dir of ['down','se','right','ne','up']){
    const ctx=createCanvas(1152,1408).getContext('2d');
    for(const [idx,x,y,r,sx,sy,px,py,a] of pack.clips[dir+'-idle'][0]){
      const uv=pack.parts[idx].variants[0];
      ctx.save();ctx.translate(x,y);ctx.rotate(r*Math.PI/180);ctx.scale(sx*2,sy*2);
      ctx.globalAlpha=a;ctx.drawImage(atlas,...uv,-px,-py,uv[2],uv[3]);ctx.restore();
    }
    // A central strip from inside the beard/hair into the shirt, excluding the outer contour.
    const strip=ctx.getImageData(564,569,24,149).data;
    for(let i=3;i<strip.length;i+=4)assert(strip[i]>=200,dir+' 颈部断开 '+Math.floor(i/96));
  }
});

test('女性模板逐向覆盖全部动作，保留挥剑握点、时长及支撑腿轨道',async()=>{
  const {motions}=await import('../../.agents/skills/pixel-character-factory/scripts/motion.mjs');
  const {library}=await import('../../tools/art/hero-four/library.mjs');
  const {sources}=await import('./resident-fixture.mjs');
  const root='art-source/characters/mira',recipe=JSON.parse(readFileSync(root+'/recipe.json'));
  const {source}=await sources(root,recipe),hero=library();
  for(const [dir,v] of Object.entries(recipe.views)){
    const {rig}=bind(dir,source[dir],v);
    const sample=body=>motions(dir,hero.rigs[dir].rig.bones,rig,body,v.runHeadLift);
    const female=sample('female'),base=sample('male');
    assert.equal(Object.keys(female).length,17);
    for(const [key,clip] of Object.entries(female)){
      assert.equal(clip.duration,base[key].duration);
      assert.notDeepEqual(clip.tracks,base[key].tracks,dir+' '+key);
      for(const [channel,keys] of Object.entries(clip.tracks)){
        assert(keys.every(([t,v])=>Number.isFinite(t)&&Number.isFinite(v)),dir+" "+key+" "+channel);
      }
      if(key.startsWith('cut')){
        for(const [channel,keys] of Object.entries(base[key].tracks)){
          if(!/^(head|skirt|farHand)\./.test(channel))assert.deepEqual(clip.tracks[channel],keys,channel);
        }
      }
    }
    if(v.runHeadLift){
      const run=female.run.tracks;
      for(const [i,[,a]] of run['head.r'].entries()){
        assert(Math.abs(a+run['chest.r'][i][1])<3);
        assert(run['head.y'][i][1]<-v.runHeadLift+2);
      }
    }
    assert.deepEqual(sample('male'),base);
  }
});

test('角色工厂按身份提供原画，拒绝任意配方、验收截图与跨目录路径',async()=>{
  const {actorArtwork}=await import('../../.agents/skills/pixel-character-factory/scripts/artwork.mjs');
  const {items,files}=actorArtwork();
  assert(items.mira.some(item=>item.url.endsWith('/mira/dialogue.png')));
  assert(items.geln.some(item=>item.url.endsWith('/geln/standing/front.png')));
  assert(items.mira.every(item=>files.has(item.url)&&item.url.includes('/mira/')));
  for(const path of ['recipe.json','proof.png','../geln/dialogue.png'])
    assert(!files.has('/actor-art/characters/mira/'+path));
});

test('新人形入口拒绝把绫汐的旧分件当作五向站姿',async()=>{
  const {spawnSync}=await import('node:child_process');
  const child=spawnSync(process.execPath,['.agents/skills/pixel-character-factory/scripts/build.mjs',
    'ayashi','--create'],{encoding:'utf8',timeout:10000,env:{...process.env,RESIDENT_IMAGE_COMMAND:''}});
  assert.equal(child.status,1);
  assert.match(child.stderr,/完整全身原画与五向站姿/);
});

test('离线宿主夹具验证审图顺序、错误骨点退回及绑定拒绝上限',async()=>{
  const {spawn}=await import('node:child_process');
  const {resolve}=await import('node:path');
  const {writeFileSync,existsSync}=await import('node:fs');
  const {createInterface}=await import('node:readline');
  const {once}=await import('node:events');
  const dir=resolve('art-source/characters/geln/standing');
  const current='.verify/residents/geln/current.json';
  const snapshot=()=>existsSync(current)?readFileSync(current,'utf8'):null;
  const before=snapshot();
  const child=spawn(process.execPath,['.agents/skills/pixel-character-factory/scripts/build.mjs','geln','--fresh'],{
    env:{...process.env,RESIDENT_IMAGE_COMMAND:'codex'},timeout:30000
  });
  const exit=once(child,'exit');
  const stages=[];
  let stderr='',annotations=0;
  child.stderr.on('data',chunk=>stderr+=chunk);
  try{
    for await(const line of createInterface({input:child.stdout})){
      if(!line.startsWith('RESIDENT_REQUEST '))continue;
      const job=JSON.parse(line.slice(17));
      stages.push(job.stage??job.kind);
      let reply;
      if(job.kind==='image'){
        const name=['front','front','back'][stages.length-1]??'under';
        reply={file:dir+'/'+name+'.png'};
      }else if(job.kind==='annotate'){
        const data=JSON.parse(readFileSync(dir+'/pieces.json'));
        // Synthetic masks for the host protocol fixture only. The archived Geln source predates wear.
        for(const view of Object.values(data))view.wear={
          hair:[[0,0],[1,0],[1,.35],[0,.35]],hat:[],shoes:{near:.7,far:.7}
        };
        if(++annotations===1)data.down.joints[0][0]=-1;
        if(annotations===2)assert.match(job.reason,/骨点越界/);
        writeFileSync(job.pieces,JSON.stringify(data));
        reply={file:job.pieces};
      }else{
        if(job.stage==='binding')assert(existsSync(job.proof));
        reply={pass:job.stage==='originals',notes:'离线夹具，仅测试路由，拒绝进入动画'};
      }
      child.stdin.write(JSON.stringify(reply)+'\n');
    }
    assert.equal((await exit)[0],1);
    assert.match(stderr,/站姿返工三次未通过/);
    assert.deepEqual(stages,['image','image','image','originals','image','annotate',
      'image','annotate','binding','image','annotate','binding']);
    assert.equal(snapshot(),before);
  }finally{if(child.exitCode===null)child.kill()}
});

test('五阶段人形模板分离原画与像素比例，保留身份和单侧配饰，四足独立',async()=>{
  const {artPrompts}=await import('../../.agents/skills/pixel-character-factory/scripts/art-prompts.mjs');
  const {portraitPrompt}=await import('../../.agents/skills/pixel-character-factory/scripts/portrait.mjs');
  const {prompt}=await import('../../.agents/skills/pixel-character-factory/scripts/templates.mjs');
  const loadProfile=id=>JSON.parse(readFileSync('art-source/characters/'+id+'/profile.json'));
  const ayashi=loadProfile('ayashi'),geln=loadProfile('geln');
  const a=artPrompts(ayashi),g=artPrompts(geln);
  assert.deepEqual(Object.keys(a),['concept','front','back','under','portrait']);
  assert.equal(a.portrait,portraitPrompt(ayashi));
  assert.equal(a.front,prompt(ayashi));
  for(const key of Object.keys(a)){
    assert(a[key].includes(ayashi.identity)&&g[key].includes(geln.identity));
    assert(!g[key].includes(ayashi.identity));
    assert.equal(a[key].includes('2.5 heads tall'),['front','back'].includes(key));
    assert.equal(g[key].includes('3 heads tall'),['front','back'].includes(key));
    assert.equal(a[key].includes('HD pixel art'),['front','back','under'].includes(key));
  }
  const child=artPrompts({name:'测试',body:'child',identity:'fixture'});
  assert(child.back.includes('2.2 heads tall'));
  assert(!child.concept.includes('bust contour'));
  assert.throws(()=>artPrompts(loadProfile('xiaoman_cat')),/人形体型/);
});

test('预览外部人设与实际生图共用模板，不登记人设或创建生产批次',async()=>{
  const {execFileSync}=await import('node:child_process');
  const {resolve,join}=await import('node:path');
  const {mkdtempSync,writeFileSync,readdirSync,rmSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const {artPrompts}=await import('../../.agents/skills/pixel-character-factory/scripts/art-prompts.mjs');
  const root=mkdtempSync(join(tmpdir(),'resident-prompts-'));
  try{
    const p=JSON.parse(readFileSync('art-source/characters/ayashi/profile.json'));
    writeFileSync(join(root,'profile.json'),JSON.stringify(p));
    const file=resolve('.agents/skills/pixel-character-factory/scripts/build.mjs');
    const result=execFileSync(process.execPath,[file,'profile.json','--prompts'],{cwd:root,encoding:'utf8'});
    assert.deepEqual(JSON.parse(result),artPrompts(p));
    assert.deepEqual(readdirSync(root),['profile.json']);
  }finally{rmSync(root,{recursive:true,force:true})}
});

test('回归参数和四足入口都不能绕过五向站姿检查', async()=>{
  const {prepare}=await import('../../.agents/skills/pixel-character-factory/scripts/templates.mjs');
  const root='art-source/characters/roland';
  const profile=JSON.parse(readFileSync(root+'/profile.json'));
  await assert.rejects(prepare(root,profile),/五向站姿/);
  const {spawnSync}=await import('node:child_process');
  for(const extra of [[],['--test-form=child']]){
    const result=spawnSync(process.execPath,['.agents/skills/pixel-character-factory/scripts/build.mjs',
      'roland','--verify-only',...extra],{encoding:'utf8'});
    assert.notEqual(result.status,0);
    assert.match(result.stderr,/五向站姿|体型由人设与原画确定/);
  }
});
