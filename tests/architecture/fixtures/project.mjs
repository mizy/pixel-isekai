import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {inspect} from '../../../scripts/architecture/inspect.mjs';

export function scan(files) {
  const root = mkdtempSync(join(tmpdir(),'pixel-architecture-'));
  const project = {
    'tsconfig.json': JSON.stringify({compilerOptions:{paths:{'@/*':['./src/*']}}}),
    ...files,
  };
  try {
    for (const [name,body] of Object.entries(project)) {
      mkdirSync(dirname(join(root,name)),{recursive:true});
      writeFileSync(join(root,name),body);
    }
    return inspect(root,Object.keys(project));
  } finally {
    rmSync(root,{recursive:true,force:true});
  }
}
