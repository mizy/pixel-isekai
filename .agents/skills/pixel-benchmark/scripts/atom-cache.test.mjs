import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fingerprintFiles,cacheFingerprint} from './atom-cache.mjs';
test('cache is order-independent but invalidates changed dependency bytes and scope',()=>{
 const a=fingerprintFiles([['texture',Buffer.from('a')],['contract','v1']]);
 assert.equal(a,fingerprintFiles([['contract','v1'],['texture',Buffer.from('a')]]));
 assert.notEqual(a,fingerprintFiles([['contract','v2'],['texture',Buffer.from('a')]]));
 assert.notEqual(a,fingerprintFiles([['contract','v1'],['texture',Buffer.from('b')]]));
});
test('real target cache binds actual reference and pair profile, rejects unknown assets',()=>{
 const a=cacheFingerprint(['hair/dot-rosa-hair'],'quick');
 assert.match(a,/^[a-f0-9]{64}$/);
 assert.equal(a,cacheFingerprint(['hair/dot-rosa-hair'],'quick'));
 assert.notEqual(a,cacheFingerprint(['hair/dot-rosa-hair'],'batch'));
 assert.throws(()=>cacheFingerprint(['hair/no-such-atom'],'quick'),/unknown atom/);
});
