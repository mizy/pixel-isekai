// Vite dev only. Accept bounded recipes from the same loopback origin.
import {fork} from 'node:child_process';
import {fileURLToPath} from 'node:url';
export function ironWorkshop(){
 let busy=false;
 return {name:'local-iron-workshop',apply:'serve',configureServer(server){
  server.middlewares.use('/__iron_bake',async(req,res)=>{
   const reply=(code,msg)=>{res.statusCode=code;res.end(msg)};
   if(req.method!=='POST'||req.headers['content-type']!=='application/json'||
    !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(req.headers.origin??'')||
    req.headers.origin!=='http://'+req.headers.host||
    !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress))return reply(403,'仅限本机工作台');
   if(busy)return reply(409,'已有批次在生产');
   let data='';
   try{
    req.setEncoding('utf8');
    for await(const part of req){data+=part;if(data.length>4096)return reply(413,'配方太长')}
    const batch=JSON.parse(data);
    if(!Array.isArray(batch)||!batch.length||batch.length>8||!batch.every(valid))throw Error();
    if(busy)return reply(409,'已有批次在生产');
    busy=true;
    const child=fork(fileURLToPath(new URL('./bake.mjs',import.meta.url)),['--append',JSON.stringify(batch)],{execArgv:[]});
    child.once('close',code=>{busy=false;reply(code===0?200:500,code===0?'已生成':'烘焙失败，原清单已保留')});
    child.once('error',err=>console.warn(err.message));
   }catch{reply(400,'配方格式不正确')}
  });
 }};
}
function valid(r){
 return r&&Object.keys(r).every(k=>['name','coat','hair','scarf','metal','style','cut'].includes(k))&&
 [undefined,'tail','short'].includes(r.cut)&&[undefined,'crisp','soft','normal'].includes(r.style)&&typeof r.name==='string'&&/^[\p{L}\p{N} _-]{1,30}$/u.test(r.name)&&
 ['coat','hair','metal','scarf'].every(k=>typeof r[k]==='string'&&/^[a-fA-F0-9]{6}$/.test(r[k]));
}
