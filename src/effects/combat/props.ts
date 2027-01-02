import { bloom } from '../magic/radiance';
// The same small slate chip on the ground and in flight. World feet stay
// beneath the shadow. Only the chip lifts, never its hit point on the map.
const slate = Object.freeze(['..aaa...', '.abbbca.', 'abdbbcca', 'abbbceca', 'acceefea', '.aeeffa.', '..aaaa..']);
const color = Object.freeze({
  a: '#372e3c',
  b: '#f7d8a0',
  c: '#b78e68',
  d: '#fff1c0',
  e: '#886458',
  f: '#564656',
});
export function paintStone(ctx: CanvasRenderingContext2D, x: number, y: number, shadow = false) {
  if (shadow) {
    ctx.fillStyle = '#1b102a73';
    ctx.fillRect(x - 4, y - 1, 8, 2);
    ctx.fillRect(x - 3, y - 2, 6, 3);
    return;
  }
  for (let i = 0; i < slate.length; i++)
    for (let j = 0; j < slate[i]!.length; j++) {
      const c = slate[i]![j]!;
      if (c !== '.') {
        ctx.fillStyle = color[c as keyof typeof color];
        ctx.fillRect(x + j - 4, y + i - 3, 1, 1);
      }
    }
}

// Sparse grit follows the stone's screen-space velocity. No target marker.
export function paintStoneGrit(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#f9e1aece';
  ctx.fillRect(x - 7, y - 1, 3, 1);
  ctx.fillRect(x - 8, y + 2, 2, 1);
  ctx.fillStyle = '#eec39795';
  ctx.fillRect(x - 11, y, 2, 1);
  ctx.fillRect(x - 13, y - 2, 1, 1);
}

type Prop = Readonly<{
  appearance: import('../../data').BodyTemplate['appearance'];
  x: number;
  y: number;
  z: number;
  trailAngle?: number;
  wet?: boolean;
  frozen?: boolean;
  burning?: boolean;
  charged?: boolean;
}>;

// Sheets for the small field objects. State overlays stay inside the same
// anchor in production, the studio and the replay viewer.
const props = Object.freeze({
  crate: [
    '..aaaaaaaaaaaaaa..',
    '.afggggggggggggfa.',
    'afeeeeeeeeeeeeeeea',
    'agfffffffffffffffh',
    'afccccccccccccccda',
    'abfhbbddbhbbbdfhba',
    'abhffhddbhbbffbdba',
    'abdheffhbhffhbbdba',
    'abcddefffehdbbddba',
    'abcdbefffebdbcddba',
    'abddffhbdeffhcddba',
    'abffhddbbbdffhddba',
    'afhccccccccccdfhda',
    'afeeeeeeeeeeeeeeea',
    'abbbbbbbbbbbbbbbba',
    '.aaaaaaaaaaaaaaaa.',
  ],
  jar: [
    '....aaaaaa....',
    '...afggggfa...',
    '...abjjjjba...',
    '...affeeefa...',
    '..aecddddcea..',
    '.afggfeddcbba.',
    'afgfedccbbbbba',
    'afefdcbbbbbbba',
    'aeeeeeeeeeeeha',
    'adfdcdccbbccha',
    '.aeeedccbbbha.',
    '..accccbbbha..',
    '...addccbha...',
    '....aaaaaa....',
  ],
  coil: [
    '.....aaaa.....',
    '....almmna....',
    '.....annh.....',
    '...affggffa...',
    '..afggfeeeha..',
    '...abbbbbba...',
    '..afeffeeeda..',
    '...abnnnnba...',
    '..afggfeeeha..',
    '...abbbbbba...',
    '..afeffeeeda..',
    '...abnnnnba...',
    '.ahlnnmmnnnha.',
    'almmnnnnnnnhha',
    '.ahhhhhhhhhha.',
    '..aaaaaaaaaa..',
  ],
});
const pigments: Readonly<Record<string, string>> = Object.freeze({
  a: '#241b2d',
  b: '#62393a',
  c: '#a86743',
  d: '#8b4837',
  e: '#cb7442',
  f: '#edab59',
  g: '#ffe39b',
  h: '#44333a',
  j: '#55b3da',
  l: '#eefcff',
  m: '#b8c8d2',
  n: '#69758c',
});
export function paintBody(c: CanvasRenderingContext2D, body: Prop, x: number, y: number, phase = 0) {
  if (body.appearance === 'stone') return paintStone(c, x, y);
  const sheet = props[body.appearance];
  const left = x - sheet[0].length / 2,
    top = y - sheet.length / 2;
  for (let i = 0; i < sheet.length; i++)
    for (let j = 0; j < sheet[i].length; j++) {
      const p = sheet[i][j];
      if (p === '.') continue;
      c.fillStyle = pigments[p];
      c.fillRect(left + j, top + i, 1, 1);
      if (body.frozen || body.wet) {
        c.fillStyle = body.frozen ? (i < 3 ? '#c2fcffca' : '#54c9eba8') : '#5481be4d';
        c.fillRect(left + j, top + i, 1, 1);
      }
    }
  if (body.charged) {
    c.fillStyle = '#8df2ff';
    c.fillRect(x - 2, top, 4, 2);
    c.fillStyle = '#eefaff';
    c.fillRect(x - 1, top - 1, 2, 3);
    c.fillRect(x + 3 + phase, top - 1, 1, 1);
    c.fillRect(x - 5, top + phase, 1, 1);
  }
  if (body.burning)
    for (let i = 0; i < 5; i++) {
      const base = x - 6 + i * 3,
        height = 7 + ((phase * 3 + i * 5) % 8);
      c.fillStyle = '#d13c18dd';
      c.fillRect(base - 1, top + 8 - height, 4, height);
      c.fillStyle = '#ff8e28';
      c.fillRect(base, top + 6 - height, 2, height);
      c.fillStyle = '#fff0a6';
      c.fillRect(base, top + 5 - height / 2, 2, Math.floor(height / 2));
      c.fillRect(base + phase - 1, top + 3 - height, 1, 1);
    }
}
// One rotating stone and a directional wake, sampled identically in the atlas and Canvas.
export function paintAirStone(c:CanvasRenderingContext2D,x:number,y:number,time:number,low=false){
  c.save();
  c.translate(x,y);
  const phase=Math.floor(time*24)%12;
  if(!low){
    bloom(c,-3,0,14,'#ff9a34',.56);
    for(let i=0;i<3;i++){
      c.fillStyle=['#d878304f','#ffae5077','#ffed9dbb'][i];
      const w=5-i*1.6;
      c.beginPath();c.moveTo(0,-w);c.lineTo(-29+i*5,0);c.lineTo(0,w);c.fill();
    }
    for(let i=0;i<12;i++){
      const age=(phase+i*5)%12/12;
      c.globalAlpha=1-age;
      c.fillStyle=i%2?'#fff2ac':'#ee9c50';
      c.fillRect(-6-Math.round(age*24),Math.round(((i%5)-2)*(2+age*3)),i%3?2:4,1);
    }
    c.globalAlpha=1;
  }
  c.rotate(phase*Math.PI/6);
  c.fillStyle='#ffda86';
  c.fillRect(-4,-4,8,8);
  paintStone(c,0,0);
  c.fillStyle='#fffacb';c.fillRect(-3,-4,4,1);
  c.restore();
}

export function paintPhysicalBodies(
  ctx: CanvasRenderingContext2D,
  bodies: readonly Prop[],
  camX = 0,
  camY = 0,
  time = 0,
  low=false,
) {
  for (const s of bodies) {
    const x = Math.round(s.x - camX),
      y = Math.round(s.y - camY);
    if(s.appearance==='stone' && s.trailAngle!==undefined){
      ctx.save();ctx.globalAlpha*=Math.max(.32,1-s.z/36);
      paintStone(ctx,x,y,true);
      ctx.restore();
    }else paintStone(ctx, x, y, true);
    const top = Math.round(s.y - camY - s.z);
    if (s.trailAngle !== undefined) {
      ctx.save();
      ctx.translate(x, top);
      ctx.rotate(s.trailAngle);
      if(s.appearance==='stone'){
        paintAirStone(ctx,0,0,time,low);
        ctx.restore();
        continue;
      }
      paintStoneGrit(ctx,0,0);
      ctx.restore();
    }
    paintBody(ctx, s, x, top, Math.floor(time * 8) % 4);
  }
}
