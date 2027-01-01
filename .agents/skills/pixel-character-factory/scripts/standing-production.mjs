import {createCanvas,loadImage} from '@napi-rs/canvas';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {copyFileSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {directions} from './templates.mjs';
import {render} from './render.mjs';
import {request} from './native.mjs';
import {artPrompts} from './art-prompts.mjs';
import {faceFile} from './portrait.mjs';
import {span} from './proportions.mjs';
import {standingArt} from './standing.mjs';
import {finish} from './finish.mjs';

const save=(file,value)=>writeFileSync(file,JSON.stringify(value,null,2));
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');

export function bindingProof(art,out){
  const board=createCanvas(1250,900),ctx=board.getContext('2d');
  ctx.fillStyle='#19273b';ctx.fillRect(0,0,1250,900);
  for(const [i,key] of directions.entries()){
    ctx.drawImage(art.references[key],276,310,600,1040,250*i,0,250,440);
    ctx.drawImage(art.original[key],276,310,600,1040,250*i,450,250,440);
  }
  const proof=join(out,'binding.png');
  writeFileSync(proof,board.toBuffer('image/png'));
  save(join(out,'binding.json'),art.fidelity);
  return proof;
}

async function inspectImage(file){
  const image=await loadImage(file);
  assert(image.width>=512&&image.height>=512&&image.width*image.height<=24000000,'原图尺寸异常');
  const canvas=createCanvas(image.width,image.height);
  canvas.getContext('2d').drawImage(image,0,0);
  assert(span(canvas).height>=image.height*.5,'主体过小或为空');
  return [image.width,image.height];
}

export async function produceStanding(input,root,record,publish){
  const {standing:old,fit,fitSource,...profile}=input;
  const source=join(root,'source'),folder=join(source,'standing');
  mkdirSync(folder,{recursive:true});
  const paths={},sizes={},attempts={};
  async function image(kind,brief,reference,check=inspectImage,reason=''){
    for(;;){
      const i=attempts[kind]=(attempts[kind]??0)+1;
      assert(i<=3,kind+' 已达到三次上限 '+reason);
      const dir=join(root,kind+'-'+i);
      mkdirSync(dir);
      const path=join(dir,kind+'.png');
      const text=brief+(reason?' Correct this issue from the last attempt: '+reason:'');
      writeFileSync(join(dir,'prompt.txt'),text);
      record('generate',{kind,i,reference});
      await render(text,path,reference);
      try{
        sizes[kind]=await check(path,dir);
        paths[kind]=path;
        record('validated',{kind,path});
        return path;
      }catch(e){
        reason=e.message.slice(0,300);
        record('rejected',{kind,i,reason});
        if(i===3)throw e;
      }
    }
  }
  function review(stage,data){
    const result=request({kind:'review',stage,profile,
      styleBoard:join(process.cwd(),'.agents/skills/pixel-character-factory/assets/ayashi-style-board.png'),
      criteria:stage==='originals'?'A 造型、B 光影、C 五向像素表现。比对同一身份与服装，比例按体型。':'比较五向外轮廓、服装分层、接缝与近远肢体遮挡。',
      ...data});
    record(stage+'-review',result);
    assert(typeof result.pass==='boolean'&&result.notes?.trim(),'需要实际审图结论');
    return result;
  }
  const briefs=artPrompts(profile);
  save(join(root,'prompts.json'),briefs);
  let reason='';
  for(;;){
    const concept=await image('concept',briefs.concept,undefined,inspectImage,reason);
    const front=await image('front',briefs.front,concept);
    const back=await image('back',briefs.back,front);
    const result=review('originals',{concept,front,back,sizes});
    if(result.pass)break;
    reason=result.notes;
  }
  const {concept,front,back}=paths;
  for(const key of ['concept','front','back'])copyFileSync(paths[key],join(folder,key+'.png'));
  const guide=createCanvas(1536,1024),ctx=guide.getContext('2d');
  for(const [i,file] of [front,back].entries()){
    const img=await loadImage(file);
    const k=Math.min(1536/img.width,512/img.height);
    ctx.drawImage(img,0,512*i,img.width*k,img.height*k);
  }
  const reference=join(root,'views.png');
  writeFileSync(reference,guide.toBuffer('image/png'));
  let portrait,portraitReason;
  reason='';
  for(let i=1;i<=3;i++){
    const under=await image('under',briefs.under,reference,inspectImage,reason);
    const pieces=join(root,'under-'+i,'pieces.json');
    const reply=request({kind:'annotate',wardrobe:'按 references/standing.md 的 wear 协议标注五向发型、帽子、靴口和遮挡补件。',profile,front,back,under,sizes,pieces,reason});
    assert(reply.file===pieces,'标注必须保存在本轮指定路径');
    copyFileSync(under,join(folder,'under.png'));
    copyFileSync(pieces,join(folder,'pieces.json'));
    profile.standing={concept:hash(concept),front:hash(front),back:hash(back),under:hash(under),pieces:hash(pieces)};
    save(join(source,'profile.json'),profile);
    let proof;
    try{
      const art=await standingArt(folder,profile,join(root,"under-"+i));
      assert(directions.every(d=>art.rects[d].wear),'缺少五向 wear 换装标注');
      proof=bindingProof(art,join(root,'under-'+i));
      record('binding',{proof,metrics:art.fidelity});
    }catch(error){
      if(error.code&&error.code!=='ERR_ASSERTION')throw error;
      reason=error.message.slice(0,300);
      record('binding-rejected',{i,reason,pixelDiff:join(root,'under-'+i,'pixel-diff')});
      if(i===3)throw error;
      continue;
    }
    const result=review('binding',{proof,front,back,under,pixelDiff:join(root,'under-'+i,'pixel-diff')});
    if(!result.pass){reason=result.notes;continue}
    for(;;){
      if(!portrait)portrait=await image('portrait',briefs.portrait,concept,
        async(path,dir)=>{await faceFile(path,dir)},portraitReason);
      const batch={portrait,profile,root};
      save(join(root,'batch.json'),batch);
      try{return await finish(batch,publish)}
      catch(error){
        reason=error.message.slice(0,300);
        record('failure',{reason,kind:error.retry});
        if(error.retry==='binding')break;
        if(error.retry!=='portrait')throw error;
        portraitReason=reason;
        portrait=undefined;
      }
    }
  }
  throw Error('站姿返工三次未通过 '+reason);
}
