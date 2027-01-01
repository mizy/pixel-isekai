import test from 'node:test';
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const {creditFilm,creditAt}=(await runnerImport('./src/scenes/prologue/creditStory.ts',{configFile:false})).module;

test('第一章审片可逆跳镜，每个镜头有独立起点',()=>{
  const frames=creditFilm.chapters.map(([frame])=>frame);
  assert.equal(frames[0],0);
  assert.equal(new Set(frames.map(frame=>creditAt(frame).shot)).size,frames.length);
  for(const frame of frames){
    const sample=creditAt(frame);
    assert.equal(sample.elapsed,0);
    assert.ok(frame<creditFilm.end);
    if(frame>0)assert.notEqual(creditAt(frame-1).shot,sample.shot);
    creditAt(creditFilm.end-1);
    assert.deepEqual(creditAt(frame),sample);
  }
});

test('退钱先于担保，对白有头像，留白不暴露画外设定',()=>{
  const lines=[];
  for(let i=0;i<creditFilm.end;i++){
    const {line,charT}=creditAt(i);
    if(!line)continue;
    assert.ok(Number.isInteger(line.portrait));
    assert.ok(charT>=0);
    assert.doesNotMatch(line.text,/金币|像素|画布|手机|第零笔|创世|补桥|被遗忘/);
    if(lines.at(-1)!==line.text)lines.push(line.text);
  }
  const ordered=[/给多了一枚/,/这回数对了吧/,/作保/,/数错了/,/薪水里扣/,/数对了。$/];
  let previous=-1;
  for(const pattern of ordered){
    const index=lines.findIndex(line=>pattern.test(line));
    assert.ok(index>previous,String(pattern));
    previous=index;
  }
  const [promise]=creditFilm.chapters.at(-1);
  for(let i=7*25;i<9*25;i++)assert.equal(creditAt(promise+i).line,undefined);
});

test('每个镜头对白能完整读完，罗莎留饭后主角有回应',()=>{
  const turns=[];
  for(let i=0;i<creditFilm.end;i++){
    const {line,shot,charT}=creditAt(i);
    if(!line)continue;
    if(charT===0)turns.push({shot,...line});
    if(creditAt(i+1).line?.text!==line.text)assert.ok(charT>=line.text.length/36+1,line.text);
  }
  const inn=turns.filter(({shot})=>['inn','wood'].includes(shot));
  assert.deepEqual(inn.map(({speaker})=>speaker),['罗莎','我','罗莎','罗莎','我','罗莎','我','罗莎']);
  assert.match(inn.at(-1).text,/满满一车/);
});

test('先有亲历和生活所需，才有问路、求职、学剑',()=>{
  const turns=[];
  for(let i=0;i<creditFilm.end;i++){
    const {line,charT}=creditAt(i);
    if(line&&charT===0)turns.push(line);
  }
  assert.ok(turns.every(l=>!/留宿条|冒险者的活|留宿簿/.test(l.text)));
  for(const sequence of [
    [/房间的灯/,/米拉，你帮我/,/画过这里/,/跟哪辆车/,/没看清/,/一个也认不出来/,/中午那几辆车/,/门口那小伙子/,/那锅汤/],
    [/公会找米拉/,/管仓的画个勾/,/给多了一枚/,/住三晚/,/借我一截炭/,/画下来/,/歪烟囱/,/橱窗/,/面包摆哪儿/],
    [/回公会问问/,/怕那道缝/,/西北遗迹/,/六十枚/,/芬是冒险者/,/别的活儿/,/咬伤/,/有人肯教吗/,/去找格伦/,/作保/],
  ]){
    let cursor=-1;
    for(const re of sequence){
      cursor=turns.findIndex(({text},i)=>i>cursor&&re.test(text));
      assert.ok(cursor>=0,String(re));
    }
  }
  assert.ok(turns.some(l=>l.speaker==='面包师'&&l.text.includes('昨天的')));
});
