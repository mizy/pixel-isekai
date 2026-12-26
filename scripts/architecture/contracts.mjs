import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {contracts,verify} from '../../tests/architecture/fixtures/contracts.mjs';

for (const name of Object.keys(contracts)) {
  const entry = 'src/'+name+'/index.ts';
  const adapter = 'tests/integration/'+name+'.contract.mjs';
  if (!existsSync(entry)) {
    console.error('PENDING',entry,'not implemented');
    process.exitCode = 1;
    continue;
  }
  try {
    const {run} = await import(pathToFileURL(resolve(adapter)));
    await verify(name,run);
    console.log('PASS',adapter);
  } catch (error) {
    console.error('CONTRACT',adapter,error.message);
    process.exitCode = 1;
  }
}
