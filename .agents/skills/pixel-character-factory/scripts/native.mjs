// Local stdio protocol. The host owns image generation. A terminal without a host
// must select a renderer explicitly instead of silently spending provider credits.
import {readSync,writeFileSync,copyFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
export function request(payload){
  process.stdout.write('RESIDENT_REQUEST '+JSON.stringify(payload)+'\n');
  const buf=Buffer.alloc(1);
  const line=[];
  while(line.length<8192){
    if(!readSync(0,buf,0,1,null))throw Error('缺少生成宿主响应');
    if(buf[0]===10)return JSON.parse(Buffer.from(line).toString('utf8'));
    line.push(buf[0]);
  }
  throw Error('生成宿主响应过长');
}
export function nativeImage(brief,path,reference){
  const {file}=request({kind:'image',brief,reference});
  if(!file?.endsWith('.png'))throw Error('生图没有返回 PNG');
  copyFileSync(file,path);
  writeFileSync(path+'.receipt.json',JSON.stringify({brief,generated:new Date().toISOString(),
    sha256:createHash('sha256').update(readFileSync(path)).digest('hex')},null,2));
}
