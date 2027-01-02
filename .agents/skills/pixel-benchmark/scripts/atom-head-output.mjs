import {resolve} from 'node:path';import {realpathSync,statSync} from 'node:fs';
export function headOutput(run,defaultDir,root=process.cwd()){
 if(run===undefined||run==='')return defaultDir;
 if(!/^[a-zA-Z0-9_-]{1,75}$/.test(run))throw Error('safe head run required');
 const base=resolve(realpathSync(root),'.verify/atoms'),dir=resolve(base,run+'-head-evidence');
 if(realpathSync(base)!==base||realpathSync(dir)!==dir||!statSync(dir).isDirectory())throw Error('fresh head evidence path required');
 return dir;
}
