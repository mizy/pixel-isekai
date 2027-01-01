import { PLAYER_RUN, HEAVY_HOLD } from '../../../src/data/index.ts';
import { settlePose } from './recovery.js';
import { JUMP_SECONDS } from '../../../src/combat/index.ts';
import { practiceUnit } from './sparring.js';
import { sword } from './visual.js';
import { controls } from './controls.js';
import { asset } from '../catalog.mjs';

const octants = ['right', 'se', 'down', 'sw', 'left', 'nw', 'up', 'ne'];
const labels = {
  idle: '待机',
  walk: '行走',
  run: '奔跑',
  attack: '攻击',
  windup: '蓄力',
  hurt: '受击',
  death: '倒地',
  crash_stop: '撞停',
  miss: '挥空',
  parried: '被格挡',
  front_guard: '正面格挡',
  rear_hit: '背后受击',
};
const names = ['右', '右下', '下', '左下', '左', '左上', '上', '右上'];

export function practice($, selected) {
  let stop;
  function close() {
    stop?.();
    stop = undefined;
    $('arena').hidden = true;
    document.body.classList.remove('playing');
    $('practice').textContent = '动作试玩';
  }
  $('practice').onclick = async () => {
    if (stop) return close();
    const { current, player } = selected();
    if (!player) return;
    $('practice').disabled = true;
    try {
      let blade = null;
      if (current.id === 'weapon' || (!current.preview && current.value === 'hero-sword')) {
        blade = player;
      } else if (player.practiceSwordSheets || (!current.preview && current.value === 'hero-four')) {
        blade = await sword({ id: 'actor', value: 'hero-sword' }, controls(document.createDocumentFragment()),
          player.practiceSwordSheets?.());
      }
      if (selected().player !== player) return;
      stop = mount($, current, player, blade, close);
      $('arena').hidden = false;
      document.body.classList.add('playing');
      $('practice').textContent = '返回预览';
      $('practice').blur();
    } catch (e) {
      $('status').textContent = e.message;
    } finally {
      if (selected().player === player) $('practice').disabled = false;
    }
  };
}
function mount($, row, model, blade, close) {
  const events = new AbortController();
  const on = (target, event, fn) => target.addEventListener(event, fn, { signal: events.signal });
  const canvas = $('stageCanvas'),
    ctx = canvas.getContext('2d');
  const options = $('move'),
    stick = $('stick'),
    pad = stick.firstElementChild;
  const keys = new Set(),
    held = new Map();
  const directions = $('direction')?.dataset.views.split(',') ?? [row.value === 'stride' ? 'right' : 'down'];
  const clips = [
    ...(model.practiceClips ?? model.clips ?? [{ id: 'walk', duration: row.value === 'stride' ? 0.8 : model.duration }]),
  ];
  if (blade && model !== blade) {
    const swordIds = new Set(blade.clips.map(clip => clip.id));
    const remaining = clips.filter(clip => !swordIds.has(clip.id));
    clips.splice(0, clips.length, ...remaining, ...blade.clips);
  }
  if (model === blade) clips.push({ id: 'jump', name: '跳跃', duration: 0.96 });
  const chainLength = clips.filter(c => c.stage !== undefined).length;
  const find = (id) => clips.find((c) => c.id === id);
  const title = (clip) => labels[clip.id] ?? clip.name;
  const onlyWalk = !!model.drawWalk;
  const selected = find($('clip')?.value);
  options.replaceChildren(
    ...clips.map((c) => new Option(c.id === 'attack' && blade ? '直拳' : title(c), c.id)),
  );
  options.value = selected?.id ?? (blade ? 'cut0' : find('attack') ? 'attack' : find('walk') ? 'walk' : clips[0].id);
  const name = row.name ?? asset(row).name;
  const opponent=model.createTarget?.();
  const heavy=model.heavy?.();
  let hold=null,demoHeavy=false,previousCut=null,skyZoom=1;
  if(heavy)options.add(new Option('重击 · '+heavy.profile.name,'heavy'));
  if(opponent?.jumpAttack){
    find('jump').duration=JUMP_SECONDS;
    options.add(new Option(opponent.jumpName,'jumpAttack'));
  }
  const initial = $('direction')?.value || (opponent?'right':directions[0]);
  let facing, x, y, time, step, active, age, queue, combo, comboLeft, pointer, dx, dy, request, previous;
  function release() {
    hold=null;demoHeavy=false;
    keys.clear();
    held.clear();
    pointer = null;
    dx = dy = 0;
    pad.style.transform = '';
    for (const b of $('keys').children) b.classList.remove('held');
  }
  function reset() {
    release();
    skyZoom=1;
    facing = initial;
    x = 320;
    y = 238;
    if(opponent){
      x=initial==='left'?420:220;
      y=initial==='down'||initial.startsWith('s')?157:267;
      opponent.reset(x,y,initial);
    }
    time = step = age = queue = combo = comboLeft = 0;
    previousCut=null;
    active = hold = null;demoHeavy=false;
  }
  reset();
  const down = (key) => keys.has(key) || [...held.values()].includes(key);
  function play(clip) {
    if (!clip) return;
    active = opponent?.begin(clip,x,y,facing)??clip;
    if(active.dir)facing=active.dir;
    age = 0;
    combo = clip.heavy || clip.stage === undefined ? 0 : (clip.stage + 1) % chainLength;
    comboLeft = 0.46;
  }
  function unpress(key){
    if(key!=='j'||hold===null||down('j'))return;
    const charged=heavy.release(hold);
    hold=null;
    play(charged??find('cut'+combo));
  }
  function press(key) {
    demoHeavy=false;
    if(['k',' ','l'].includes(key))hold=null;
    if(key==='j'&&canGuard&&down('l'))return;
    if(key==='j'&&heavy&&!active){
      hold=0;
      return;
    }
    if(active?.id==='jump'&&opponent?.jumpAttack){
      if(key==='j'&&!active.armed){
        active=opponent.jumpAttack(x,y,facing,age);
        facing=active.dir??facing;
      }
      return;
    }
    if (key === 'j') {
      if (active?.stage !== undefined) {
        if(active.heavy)return;
        queue = Math.min(chainLength - 1 - active.stage, queue + 1);
        return;
      }
      play(blade ? find('cut' + combo) : (find('attack') ?? find(options.value) ?? find('walk')));
    } else if (key === 'k' || key === ' ') {
      queue = 0;
      play(find('jump') ?? find('windup'));
    }
  }
  const commands = $('keys');
  commands.replaceChildren();
  function button(text, key) {
    const b = document.createElement('button');
    b.textContent = text;
    b.dataset.key = key;
    on(b, 'pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      held.set(e.pointerId, key);
      b.classList.add('held');
      press(key);
    });
    on(b,'pointercancel',()=>{if(key==='j')hold=null});
    on(b,'pointerup',e=>{held.delete(e.pointerId);unpress(key)});
    on(b, 'lostpointercapture', (e) => {
      if(held.has(e.pointerId)&&key==='j')hold=null;
      held.delete(e.pointerId);
      b.classList.remove('held');
    });
    commands.append(b);
  }
  const canGuard=blade&&blade.canGuard!==false;
  if (canGuard) button('格挡', 'l');
  if (find('jump') || find('windup') || blade) button(blade || find('jump') ? '跳跃' : '蓄力', 'k');
  button(row.id==='weapon'?'攻击':blade ? '挥剑' : onlyWalk ? '迈步' : find('attack') ? '攻击' : '动作', 'j');
  $('help').textContent = onlyWalk
    ? 'WASD 移动 · 当前仅有' + (row.value === 'stride' ? '长腿侧向' : '正面') + '步态'
    : blade
      ? 'WASD 跑步 · Shift 加速 · J 连击'+(heavy?' · 长按 J 松手重击':'')+' · K 跳跃'+(opponent?.jumpAttack?' · 空中 J '+opponent.jumpName:'')+(canGuard?' · L 格挡':'')
      : find('attack') ? 'WASD 移动 · J 攻击 · K '+(find('jump')?'跳跃':'蓄力') : 'WASD 移动 · J 播放所选动作';
  on($('once'), 'click', () => {
    queue = 0;
    hold=null;
    if(options.value==='heavy'&&heavy){
      active=null;demoHeavy=true;hold=0;
      return;
    }
    if(options.value==='jumpAttack'&&opponent?.jumpAttack){
      play(find('jump'));
      press('j');
    }else play(find(options.value));
  });
  on($('reset'), 'click', reset);
  on(window, 'keydown', (e) => {
    if (e.key === 'Escape') return close();
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const key = e.key.toLowerCase();
    if (!['w', 'a', 's', 'd', 'j', 'k', 'l', 'shift', ' '].includes(key)) return;
    e.preventDefault();
    keys.add(key);
    press(key);
  });
  on(window,'keyup',e=>{
    const key=e.key.toLowerCase();
    keys.delete(key);unpress(key);
  });
  on(window, 'blur', release);
  on(document, 'visibilitychange', release);
  function steer(e) {
    if (e.pointerId !== pointer) return;
    const b = stick.getBoundingClientRect(),
      r = b.width * 0.34;
    const u = (e.clientX - b.x - b.width / 2) / r,
      v = (e.clientY - b.y - b.height / 2) / r;
    const length = Math.max(1, Math.hypot(u, v));
    dx = u / length;
    dy = v / length;
    pad.style.transform = 'translate(' + dx * r + 'px,' + dy * r + 'px)';
  }
  on(stick, 'pointerdown', (e) => {
    if (pointer != null) return;
    pointer = e.pointerId;
    stick.setPointerCapture(pointer);
    steer(e);
  });
  on(stick, 'pointermove', steer);
  on(stick, 'lostpointercapture', (e) => {
    if (e.pointerId === pointer) {
      pointer = null;
      dx = dy = 0;
      pad.style.transform = '';
    }
  });
  function update(now) {
    const dt = previous ? Math.min(0.08, (now - previous) / 1000) : 0;
    previous = now;
    const vx = dx + Number(down('d')) - Number(down('a')),
      vy = dy + Number(down('s')) - Number(down('w'));
    const length = Math.hypot(vx, vy);
    if(opponent&&!active?.shot&&(active?.motion||active?.spell)&&age===0&&length>.16){
      facing=octants[(Math.round(Math.atan2(vy,vx)*4/Math.PI)+8)%8];
      active=opponent.begin(active,x,y,facing);
    }
    if (active) {
      if(active.offset){
        const at=a=>active.offset(active.phase(Math.min(1,a/active.duration))).x;
        const distance=(at(age+dt)-at(age))*practiceUnit;
        const angle=active.heading??octants.indexOf(facing)*Math.PI/4;
        x=Math.max(72,Math.min(568,x+Math.cos(angle)*distance));
        y=Math.max(153,Math.min(329,y+Math.sin(angle)*distance));
      }
      age += dt;
      if (age >= active.duration) {
        previousCut=active.motion&&!active.last?active:null;
        comboLeft=.46;
        active = null;
        if (queue) {
          queue--;
          play(find('cut' + combo));
        }
      }
    } else if ((comboLeft -= dt) <= 0) combo = 0;
    const guard = !active && canGuard && down('l');
    const moving = length > 0.16 && !active && !guard && !demoHeavy;
    if(hold!==null){
      hold+=dt;
      if(demoHeavy&&hold>=heavy.profile.seconds){
        demoHeavy=false;unpress('j');
      }
    }
    const run = hold===null && moving && !!(blade || find('run'));
    if (moving || (active && !active.armed && age === dt && length > 0.16)) {
      const oct = (Math.round((Math.atan2(vy, vx) * 4) / Math.PI) + 8) % 8;
      const dir = octants[oct];
      facing = directions.includes(dir)
        ? dir
        : directions.length === 1
          ? directions[0]
          : vx < 0
            ? (directions.includes('left')?'left':directions[0])
            : (directions.includes('right')?'right':directions[0]);
    }
    if (moving || guard)previousCut=null;
    if (moving) {
      const boost = run && down('shift') ? PLAYER_RUN.boost : 1;
      const speed = ((run ? 200 : 112) * boost * dt) / length;
      x = Math.max(72, Math.min(568, x + vx * speed));
      y = Math.max(153, Math.min(329, y + vy * speed));
      step = (step + boost * dt / (run ? 0.56 : 0.8)) % 1;
    }
    time += dt;
    const id = active?.id ?? (guard ? 'guard' : run ? 'run' : moving ? 'walk' : 'idle');
    const clip = active ?? find(id) ?? (model !== blade ? find('idle') ?? clips[0] : undefined);
    const t = active
      ? age / active.duration
      : guard
        ? 0.4
        : moving
          ? step
          : clip
            ? (time / clip.duration) % 1
            : 0;
    const aim=hold!==null?opponent?.aim?.(x,y,facing):undefined;
    if(aim)facing=aim.dir;
    const direction = names[octants.indexOf(facing)];
    const action = active
      ? active.id === 'attack' && blade
        ? '直拳'
        : title(active)
      : guard
        ? '格挡'
        : labels[id];
    const charging=hold===null||hold<HEAVY_HOLD?null:{...heavy.prepare(Math.min(hold,heavy.profile.seconds)),clock:hold,...aim};
    const status=charging?heavy.profile.name+' · '+(charging.power===1?'蓄满，松手释放':Math.floor(charging.power*100)+'%'):action;
    $('motion').textContent = name + '　/　' + direction + ' · ' + status;
    canvas.dataset.action = id;
    if(opponent)canvas.dataset.contact=active?.armed&&active.hit===undefined?'air':active?.motion||active?.spell||active?.armed?(active.hit?'hit':'miss'):'idle';
    canvas.dataset.direction = facing;
    canvas.dataset.actor = asset(row).key;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 640, 360);
    ctx.save();
    const sky=charging?.spell==='neutral'?charging:active?.sky?active:null;
    const top=sky?y+Math.sin(sky.heading)*sky.range*practiceUnit-264:0;
    const zoom=top<0?344/(344-top):1;
    skyZoom+=(zoom-skyZoom)*(1-Math.exp(-dt*(sky?18:10)));
    if(skyZoom<.999){
      ctx.translate(320,344);ctx.scale(skyZoom,skyZoom);ctx.translate(-320,-344);
    }
    if(id==='jump'&&y<215)ctx.translate(0,(215-y)*Math.sin(Math.PI*Math.min(1,age/JUMP_SECONDS))**2);
    opponent?.draw(ctx,active,t,time,x,y,facing);
    ctx.translate(x, y);
    ctx.fillStyle = '#060d1f70';
    ctx.beginPath();
    const jump=active?.armed?Math.min(1,age/JUMP_SECONDS):t;
    const shadow=id==='jump'?1-.36*Math.sin(Math.PI*jump):1;
    ctx.ellipse(0, 1, 47 * shadow, 10 * shadow, 0, 0, Math.PI * 2);
    ctx.fill();
    if(active?.armed&&!active.mark&&age>=JUMP_SECONDS){
      const u=(age-JUMP_SECONDS)/(active.duration-JUMP_SECONDS);
      ctx.save();
      ctx.globalAlpha=(1-u)**2;
      ctx.strokeStyle=active.hit?'#ffe2a3':'#aabacb';
      ctx.lineWidth=active.hit?3:1;
      ctx.beginPath();
      const r=active.radius*practiceUnit*Math.sqrt(u);
      ctx.ellipse(0,0,r,r*.36,0,0,Math.PI*2);
      ctx.stroke();
      if(active.kind==='single'&&active.hit){
        ctx.globalCompositeOperation='lighter';
        for(let i=0;i<14;i++){
          const a=i*2.4,d=r*(.58+.14*(i%4));
          const px=Math.cos(a)*d,py=Math.sin(a)*d*.32-Math.sin(u*Math.PI)*d*(.34+i%3*.26);
          ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px*.72,py*.72);
          ctx.strokeStyle=i%3?'#ffb24a':'#fff7d4';ctx.lineWidth=2+i%3;ctx.stroke();
        }
      }
      ctx.restore();
    }
    if (!opponent && !row.preview && row.id!=='actor' && id === 'jump') ctx.translate(0, -32 * Math.sin(Math.PI * jump));
    ctx.scale(1.27, 1.27);
    if(active?.offset)ctx.translate(0,active.offset(active.phase(t)).y*2.35/2.6);
    if(charging)blade.drawClip(ctx,charging,0,facing);
    else if (onlyWalk) model.drawWalk(ctx, t);
    else if (clip?.stage !== undefined) blade.drawClip(ctx, clip, t, facing);
    else if (clip && model !== blade) model.drawClip(ctx, clip, t, facing);
    else
      blade.drawBase(ctx, facing, {
        time,
        moving,
        sprint: !!run,
        stride: step,
        defense: guard ? { kind: 'guard', progress: 1 } : undefined,
        jump: id === 'jump' ? jump : undefined,
        ...(active?.mark?{aimAngle:active.heading}:{}),jumpAttack:active?.armed,airStart:active?.airStart,
        airTarget:active?.armed?{x:((active.mark?.x??x)-x)/1.27,y:((active.mark?.y??y)-y)/1.27-30,
          radius:active.radius*practiceUnit/1.27,start:active.airStart}:undefined,
        ...(opponent && id==='idle' && clips[0]?.motion
          ? settlePose(clips[0],previousCut,facing,previousCut ? .46-comboLeft : 1,time)
          : {}),
      });
    ctx.restore();
    request = requestAnimationFrame(update);
  }
  request = requestAnimationFrame(update);
  return () => {
    events.abort();
    cancelAnimationFrame(request);
    release();
    commands.replaceChildren();
    delete canvas.dataset.contact;
  };
}
