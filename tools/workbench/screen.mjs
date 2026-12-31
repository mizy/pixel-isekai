import {createServer as http} from 'node:http';
import { createServer } from 'vite';

// Use a separate loopback origin so the review never opens a player's save slot.
export async function screenHost(parent){
  const host=http();
  const server=await createServer({
    cacheDir:'node_modules/.vite-studio',
    server:{host:'127.0.0.1',middlewareMode:true,open:false,hmr:{server:host},cors:false},
    define:{'import.meta.env.PROD':'false'},logLevel:'error',
    plugins:[{
      name:'studio-screen',
      transformIndexHtml(){
        return [{tag:'script',attrs:{type:'module',src:'/tools/workbench/live/screen.js'},injectTo:'body'}];
      },
    }],
  });
  host.on('request',server.middlewares);
  parent.once('close',()=>{host.close();server.close()});
  await new Promise((resolve,reject)=>host.once('error',reject).listen(0,'127.0.0.1',resolve));
  return {origin:'http://127.0.0.1:'+host.address().port};
}
