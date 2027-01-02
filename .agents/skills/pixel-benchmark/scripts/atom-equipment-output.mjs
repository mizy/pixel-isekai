import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {realpathSync,statSync} from 'node:fs';
// Historic per-batch default retained, optional distinct forensic run only.
export function equipmentOutput(run,defaultUrl,root=process.cwd()){
 if(run===undefined||run==='')return defaultUrl;
 if(!/^[a-zA-Z0-9_-]{1,80}$/.test(run))throw Error('safe equipment run label required');
 const rootDir=realpathSync(root),base=resolve(rootDir,'.verify/equipment-production'),dir=resolve(base,run);
 if(realpathSync(base)!==base||realpathSync(dir)!==dir||!statSync(dir).isDirectory())throw Error('fresh local equipment output required');
 return pathToFileURL(dir+'/');
}
