import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readdirSync,readFileSync} from 'node:fs';

test('美术只保留源工程与游戏资产，工作台不归档历史审片',()=>{
  const files=readdirSync('art-source',{recursive:true});
  assert.deepEqual(files.filter(p=>/\.(html?|panel\.json|mp4|webm|log)$|(^|\/)dot-art\.json$/i.test(p)),[]);
  for(const path of ['art-source/chapter-one/_media','tools/workbench/reviews','tools/workbench/review-archive.json'])
    assert(!existsSync(path),path);
  for(const file of ['studio-server.mjs','live/review.js','live/main.js'])
    assert.doesNotMatch(readFileSync('tools/workbench/'+file,'utf8'),/art-review|review-archive|美术审片/);
  const review=readFileSync('tools/workbench/live/review.js','utf8');
  for(const key of ['tab-opening','tab-main','review-return'])assert(review.includes(key));
});
