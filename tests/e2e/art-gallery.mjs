// Run only inside the isolated browser fixture, after the final scene capture.
export function sampleGallery() {
  const g = window.__pixelIsekai.game;
  g.debugNewGame(0, true);
  g.debugGiveWeapon('apprentice_sword');
  const p = g.player;
  const strips = [];
  const sample = (name, n, paint, cell = g.heroCell()) => {
    const c = document.createElement('canvas');
    c.width = 192 * n;
    c.height = 192;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const poses = new Set();
    const bones = document.createElement('canvas');
    bones.width = c.width;
    bones.height = c.height;
    const overlay = bones.getContext('2d');
    const draw = ctx.drawImage.bind(ctx);
    const skin = g.assets.actors.skins[cell];
    const joints = new Map();
    const lib=g.assets.actors.assembly;
    const hd=lib.bases[['female','child'].includes(lib.cells[cell===1?0:cell].body)?'female':'male'];
    const parts=Object.values(hd.views).flatMap(v=>v.layers.map(l=>({...l,variants:[l.uv]})));
    const atlas=hd.source;
    // Inspect actual production draw calls, without a parallel animation implementation.
    ctx.drawImage = (source, ...args) => {
      if(source===atlas){
        const [x,y,w,h,,dy]=args;
        const part=parts.find(p=>p.variants.some(v=>v[0]===x&&v[1]===y&&v[2]===w&&v[3]===h));
        const id=part?.id;
        const label={head:'head',nod:'head',body:'chest',nearArm:'shoulder',farArm:'shoulder2',
          nearHand:'elbow',fist:'elbow',farHand:'elbow2',near:'thigh',far:'thigh2',nearBoot:'knee',farBoot:'knee2'}[id];
        if(label){
          const point=v=>ctx.getTransform().transformPoint(new DOMPoint(0,v));
          joints.set(label,point(0));
          if(label.startsWith('elbow'))joints.set(label.replace('elbow','hand'),point(dy+h*(id==='fist'?.53:.8)));
          if(label.startsWith('knee'))joints.set(label.replace('knee','foot'),point(dy+h));
          // Rigid legs in front/back views have one continuous image. Annotate its midpoint and sole.
          if(['near','far'].includes(id)&&Object.values(hd.views).some(v=>
            v.layers.some(l=>l.uv===part.uv)&&!v.layers.some(l=>l.id===id+'Boot'))){
            joints.set(label.replace('thigh','knee'),point(dy+h/2));
            joints.set(label.replace('thigh','foot'),point(dy+h));
          }
          const a=joints.get('thigh'),b=joints.get('thigh2');
          if(a&&b)joints.set('hip',new DOMPoint((a.x+b.x)/2,(a.y+b.y)/2));
        }
      }
      if (source === skin.sheet) {
        const [x, y] = args;
        for(const v of [skin.front,skin.back,skin.side]) {
        const matrix = ctx.getTransform();
        for (const [name, part] of Object.entries({
          head: v.head,
          chest: v.torso,
          hip: v.coat,
          shoulder: v.near.upper,
          elbow: v.near.glove,
          shoulder2: v.far.upper,
          elbow2: v.far.glove,
          thigh: v.near.thigh,
          knee: v.near.boot,
          thigh2: v.far.thigh,
          knee2: v.far.boot,
        })) {
          if (part.x !== x||part.y!==y) continue;
          joints.set(name, matrix.transformPoint(new DOMPoint()));
          if (name.startsWith('elbow') || name.startsWith('knee')) {
            const end = name.replace('elbow', 'hand').replace('knee', 'foot');
            joints.set(
              end,
              matrix.transformPoint(
                new DOMPoint(0, part.height - part.pivotY - (name.startsWith('elbow') ? 3 : 0)),
              ),
            );
          }
        }
      }
      }
      draw(source, ...args);
    };
    ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.translate(i * 192, 0);
      ctx.beginPath();
      ctx.rect(0, 0, 192, 192);
      ctx.clip();
      joints.clear();
      const result = paint(ctx, i, i / n);
      if (result?.tip) {
        const hand = joints.get('hand');
        if (
          !hand ||
          Math.abs(hand.x - result.nearHand.x - i * 192) > 0.01 ||
          Math.abs(hand.y - result.nearHand.y) > 0.01
        )
          throw Error(name + ' grip drift');
        overlay.strokeStyle = '#ffdc65';
        overlay.lineWidth = 2;
        overlay.beginPath();
        overlay.moveTo(hand.x, hand.y);
        overlay.lineTo(result.tip.x + i * 192, result.tip.y);
        overlay.stroke();
      }
      if (n === 12) {
        if (joints.size !== 15) throw Error(name + ' missing skin joints ' + joints.size);
        overlay.lineWidth = 1.5;
        for (const chain of [
          'head chest hip',
          'chest shoulder elbow hand',
          'chest shoulder2 elbow2 hand2',
          'hip thigh knee foot',
          'hip thigh2 knee2 foot2',
        ]) {
          overlay.strokeStyle = chain.endsWith('2') ? '#ed90ff' : '#6cfff8';
          overlay.beginPath();
          chain.split(' ').forEach((key) => {
            const { x, y } = joints.get(key);
            overlay.lineTo(x, y);
          });
          overlay.stroke();
        }
        overlay.fillStyle = '#ffad45';
        for (const { x, y } of joints.values()) overlay.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
      ctx.restore();
      const rgba = ctx.getImageData(i * 192, 0, 192, 192).data;
      let visible = 0,
        hash = 17;
      for (let j = 3; j < rgba.length; j += 4) {
        if (rgba[j] < 32) continue;
        visible++;
        if (j < 768 || j >= rgba.length - 768 || j % 768 === 3 || j % 768 === 767)
          throw Error(name + ' clipped ' + i);
        hash = Math.imul(hash ^ j ^ rgba[j - 1] ^ (rgba[j - 2] << 8) ^ (rgba[j - 3] << 16), 16777619);
      }
      if (visible < 500) throw Error(name + ' blank ' + i);
      poses.add(hash);
    }
    if (poses.size < 2) throw Error(name + ' frozen');
    strips.push({ name, n, src: c.toDataURL(), bones: n === 12 ? bones.toDataURL() : null });
  };
  function hero(name, pose) {
    sample(name, 12, (ctx, i, t) => {
      pose(t, i);
      ctx.scale(3, 3);
      g.drawHeroSprite(ctx, p.x - 32, p.y - 53);
    });
  }
  for (const [cell, label] of [
    [0, '主角'],
    [2, '米拉'],
    [6, '罗莎'],
  ]) {
    for (const [stage, action] of ['斜斩', '反撩', '重劈', '躲闪', '格挡'].entries()) {
      sample(
        label + ' · ' + action,
        12,
        (ctx, i) => {
          const progress = i / 11;
          const pose = {
            dir: 'right',
            phase: 0,
            time: 0,
            stride: 0,
            moving: false,
            weapon: 'apprentice_sword',
          };
          if (stage < 3) Object.assign(pose, { stage, strike: i < 5 ? (i - 5) / 5 : (i - 5) / 6 });
          else
            pose.defense = {
              kind: stage === 3 ? 'dodge' : 'guard',
              progress: stage === 3 ? progress : Math.min(1, i / 3, (11 - i) / 3),
            };
          return window.__pixelIsekai.drawPose(ctx, cell, pose);
        },
        cell,
      );
    }
  }
  p.moving = true;
  for (const [dir, title] of Object.entries({ down: '向前', up: '向后', left: '向左', right: '向右' })) {
    p.dir = dir;
    hero(title, (t) => {
      p.animT = t;
    });
  }
  p.moving = false;
  for (let stage = 0; stage < 3; stage++) {
    p.comboNext = stage;
    g.startSwing();
    hero('连击 · ' + (stage + 1), (t) => {
      p.attackElapsed = p.attackDur * t;
      p.attackT = p.attackDur - p.attackElapsed;
    });
  }
  p.attackT = 0;
  hero('施法', (t) => {
    g.casting.cancel(); if (t < 0.5) g.casting.begin({ t: 1 - 2 * t, windup: 1 });
    p.castT = 0.52 * (1 - t);
  });
  p.castT = 0;
  hero('跳跃', (t) => {
    g.actions.leap({ total: 1, t: 1 - t });
  });
  g.actions.land();
  hero('受击', (t) => {
    p.hurtT = 0.2 * (1 - t);
    p.flashT = t < 0.25 ? 0.05 : 0;
  });
  p.hurtT = 0;
  hero('冲刺姿势', (_, i) => {
    if (i >= 2 && i < 9) g.actions.gust({ vx: 1, vy: 0 }); else g.actions.endDash();
  });
  g.actions.endDash();
  for (const [cell, label] of [
    [2, '红发'],
    [6, '长裙'],
  ]) {
    for (const [dir, title] of [
      ['down', '正面'],
      ['right', '侧面'],
      ['up', '背面'],
    ]) {
      sample(label + ' · ' + title, 8, (ctx, i) => {
        window.__pixelIsekai.drawPose(ctx,cell,{dir,phase:0,stride:i/8,time:i/8,moving:true});
      });
    }
  }
  for (const [key, label] of [
    ['goblin', '哥布林'],
    ['slime', '史莱姆'],
  ]) {
    for (const [row, dir] of ['正', '背', '左', '右'].entries()) {
      sample(label + ' · ' + dir, 16, (ctx, i) =>
        ctx.drawImage(g.assets.sprites[key], i * 72, row * 96, 72, 96, 24, 0, 144, 192),
      );
    }
  }
  return strips;
}

export function gallery(strips) {
  return `<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>晨星镇 · 动作校样</title><style>
body{margin:32px auto;padding:0 20px;max-width:1040px;background:#0b1020;color:#e7ecff;font:16px/1.6 system-ui}
small,b{color:#ffdb8a;letter-spacing:2px}h1{margin:4px 0 10px}p{color:#aabbdb}
header{position:sticky;top:0;background:#0b1020ed;padding:12px 0;z-index:1}
button{border:1px solid #607192;color:white;background:#19243d;padding:8px 14px;cursor:pointer;border-radius:6px}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(178px,1fr));gap:10px;margin-bottom:26px}
article{background:radial-gradient(ellipse at 50% 65%,#354468,#161e36 75%);border-radius:8px;text-align:center;padding:8px 0;overflow:hidden}
i{display:none;width:100%;height:100%;background-position:inherit}.inspect i{display:block}div{margin:auto;width:192px;height:192px;image-rendering:pixelated}img{width:100%}span{color:#91e6ed;font:14px monospace}
</style><small>PIXEL ISEKAI　 /　 WEB</small><h1>晨星镇 · 动作校样</h1>
<header><button id="toggle">暂停</button> <button id="next">下一帧 →</button> <button id="contact">命中帧</button> <button id="bones">显示骨骼</button>　<span id="tick"></span></header>
<p>前三排共用一套动作，第 6 帧为命中。格挡和躲闪仅演示姿势。开启骨骼可查看 15 个关节点，青色为近侧，紫色为远侧，金色为武器。红发与长裙居民展示三视图实时组装。怪物按行走、待机、攻击、施法、受击顺序展示图集。统一慢放。</p>
${strips.map(({ name, n, src, bones }, i) => ([0, 5, 10, 15, 26, 29, 32, 36].includes(i) ? (i ? '</section>' : '') + '<section>' : '') + '<article><div data-n="' + n + '" style="background-image:url(' + src + ')">' + (bones ? '<i style="background-image:url(' + bones + ')"></i>' : '') + '</div>' + name + '　<span></span></article>').join('')}</section>
<b>WEBGPU　/　游戏实景</b>${['day', 'night', 'dungeon'].map((id) => '<p><img src="webgpu-' + id + '.png" alt="' + id + '"></p>').join('')}
<script>
let i=0,play=true;
document.querySelector('#bones').onclick=e=>{
  const active=document.body.classList.toggle('inspect');
  e.target.textContent=active?'隐藏骨骼':'显示骨骼';
};
function show(){
  document.querySelectorAll('div').forEach(el=>{
    const n=+el.dataset.n;
    el.style.backgroundPosition=-(i%n)*192+'px 0';
    el.nextElementSibling.textContent=(i%n+1)+' / '+n;
  });
  document.querySelector('#toggle').textContent=play?'暂停':'播放';
  document.querySelector('#tick').textContent=play?'8 FPS':'逐帧';
}
document.querySelector('#toggle').onclick=()=>{play=!play;show()};
document.querySelector('#next').onclick=()=>{play=false;i++;show()};
document.querySelector('#contact').onclick=()=>{play=false;i=5;show()};
show();setInterval(()=>{if(play){i++;show()}},125);
</script></html>`;
}
