import {creatureSources} from '../../creatures/source.mjs';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {runnerImport} from 'vite';import {createCanvas,loadImage} from '@napi-rs/canvas';import assert from 'node:assert/strict';
import {decode} from '../../../tools/replay/decoder.mjs';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..','F.B4-faceless'),kind='faceless_puppet',a=creatureSources()[kind],cfg=JSON.parse(fs.readFileSync(path.join(root,'candidate.json'))),l=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module,A=await l('src/animation/index.ts');
const old={kind,rig:a.rig,image:await loadImage('art-source/creatures/'+a.file)},skin={kind,rig:{...a.rig,...cfg,views:{...a.rig.views,...cfg.views}},image:await loadImage(path.join(root,'atlas.png'))};
const replay=JSON.parse(fs.readFileSync(path.join(root,'original-replay-echo-dismiss.json'))),event=replay.events.find(e=>e.kind==='echo'),dismiss=replay.events.find(e=>e.kind==='dismiss'),reader=decode(replay);assert(event&&dismiss);
let tick=event.tick;while(tick<dismiss.tick&&!reader.seek(tick).find(a=>a.echo&&a.hp>0))tick++;
const units=reader.seek(tick),m=units[1],echo=units.find(a=>a.echo&&a.hp>0);assert(echo);const take=A.departure(echo,old);assert.equal(take.clip,'false_dissolve');assert.equal(A.sampleDeparture(take,take.duration),undefined);
const w=154,h=161,rows=[],sheet=createCanvas(w*7,h*4),sc=sheet.getContext('2d');
for(const [sidx,s] of [old,skin].entries())for(const [bidx,bg] of ['#223548','#dbcdb0'].entries()){
 const draw=(paint)=>{const cv=createCanvas(w,h),c=cv.getContext('2d');c.scale(3.2,3.2);paint(c);return cv};
 const vals=[{name:'true actual',cv:draw(c=>A.paintMonsterAction(c,{},m,{time:tick/60,camX:m.x-w/6.4,camY:m.y-h/3.2*.8},s))},{name:'echo actual',cv:draw(c=>A.paintMonsterAction(c,{},echo,{time:tick/60,camX:echo.x-w/6.4,camY:echo.y-h/3.2*.8},s))}];
 const dep=A.departure(echo,s);for(const ratio of [0,.25,.5,.85,1]){const p=A.sampleDeparture(dep,dep.duration*ratio);vals.push({name:'fade '+ratio,alpha:p?.alpha??0,cv:draw(c=>{if(p)A.paintDeparture(c,{},p,echo.x-w/6.4,echo.y-h/3.2*.8,s)})});}
 const alpha=cv=>{const p=cv.getContext('2d').getImageData(0,0,w,h).data;let max=0,sum=0;for(let j=3;j<p.length;j+=4){max=Math.max(max,p[j]);sum+=p[j];}return {max,sum};};
 const metrics=vals.map(v=>({name:v.name,expected:v.alpha??null,...alpha(v.cv)}));assert(metrics[0].max>=245);assert(metrics[1].max<metrics[0].max);assert(metrics[2].max<metrics[0].max);assert(metrics[2].sum>metrics[3].sum&&metrics[3].sum>metrics[4].sum&&metrics[4].sum>metrics[5].sum&&metrics[6].sum===0,metrics);
 for(const [i,v]of vals.entries()){const x=i*w,y=(sidx*2+bidx)*h;sc.fillStyle=bg;sc.fillRect(x,y,w,h);sc.drawImage(v.cv,x,y);sc.fillStyle=bidx?'#222':'#e9f3f8';sc.font='11px sans-serif';sc.fillText((sidx?'NEW':'OLD')+' '+v.name,x+5,y+13);}
 rows.push({skin:sidx?'new':'old',background:bg,metrics});
}
fs.writeFileSync(path.join(root,'paper-opacity.png'),sheet.toBuffer('image/png'));fs.writeFileSync(path.join(root,'paper-opacity.json'),JSON.stringify({source:'Original factory duel echo spawn and dismissal; actual paintMonsterAction, departure/sampleDeparture/paintDeparture, two neutral background colors',echoTick:tick,dismissTick:dismiss.tick,duration:take.duration,rows},null,2)+'\n');console.log('paper fade PASS',tick,dismiss.tick);
