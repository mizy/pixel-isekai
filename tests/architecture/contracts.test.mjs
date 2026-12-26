import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contracts, verify} from './fixtures/contracts.mjs';

for (const [domain, scenarios] of Object.entries(contracts)) {
  test(domain+' oracle accepts the reference trace',()=>verify(domain,key=>structuredClone(scenarios[key])));
  for (const [id,expected] of Object.entries(scenarios)) {
    test(domain+' rejects broken trace '+id,async()=>{
      for (const [field,value] of Object.entries(expected)) {
        await assert.rejects(verify(domain,key=>key!==id ? scenarios[key] :
          {...expected,[field]:typeof value==='boolean' ? !value : value+1}),
          error=>error.code==='ERR_ASSERTION' && error.message.startsWith(domain+'/'+id));
      }
    });
  }
}
