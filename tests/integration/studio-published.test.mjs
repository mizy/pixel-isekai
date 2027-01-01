import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {load} from './load.mjs';
import {publishedCatalog,releaseRows} from '../../tools/workbench/published.mjs';
import {submissions} from '../../tools/workbench/submissions.mjs';
import release from '../../tools/workbench/chapter-published.json' with {type:'json'};

const {loadAssembly,wardrobeAssets,chapterGear,chapterPortrait}=await load('assets');
const {errandSource}=await load('quests');
test('分件库优先取游戏登记，缺少候选文件也能打开正式包',async()=>{
  const data=async path=>JSON.parse(readFileSync('public/assets/'+path));
  const lib=await loadAssembly(async path=>existsSync('public/assets/'+path)?{}:null,data);
  assert.equal(lib.cells[4].id,'geln');
  for(const name of ['geln-hd.webp','mira-hd.webp'])
    assert(!existsSync('public/assets/actors/'+name));
  assert(!existsSync('public/assets/chapter-one/resident-library.png'));
  await assert.rejects(loadAssembly(async()=>({}),async path=>{
    const v=await data(path);
    if(path.endsWith('cast.json'))v.geln.id='roland';
    return v;
  }),/缺少角色/);
  for(const file of Object.values(wardrobeAssets))assert(existsSync('public/assets/'+file));
  for(const ext of ['json','webp'])assert(!existsSync('art-source/characters/female-base/layers.'+ext));
});
test('Studio 正式索引与工程发布结果一致，正式预览不读取候选图集',()=>{
  const {items,errors}=submissions('art-source/chapter-one');
  assert.deepEqual(errors,[]);
  const actual=publishedCatalog(releaseRows(items,release.sources));
  assert.throws(()=>releaseRows(items,['missing']),/缺少正式源工程/);
  assert.throws(()=>releaseRows(items,[release.sources[0],release.sources[0]]),/重复项/);
  assert.deepEqual(JSON.parse(JSON.stringify(actual)),release);
  const pending=submissions('art-source/chapter-one',new Set(release.sources));
  assert.deepEqual(pending.errors,[]);
  assert(!pending.items.some(r=>release.sources.includes(r.run)));
  for(const {preview,value} of actual.items){
    if(preview.kind==='portrait')assert(existsSync('public/assets/chapter-one/'+chapterPortrait(preview.key)));
    if(preview.kind==='quest')assert(errandSource(value)?.steps.length);
    if(preview.kind!=='project')continue;
    const base='public/assets/chapter-one/'+preview.key;
    const project=JSON.parse(readFileSync(base+'.json'));
    assert(existsSync('public/assets/chapter-one/'+(project.texture??preview.key+'.png')));
    assert(project.poses.down);
    assert.equal(preview.views,undefined);
  }
  for(const read of [chapterGear,chapterPortrait,errandSource])assert.equal(read('__proto__'),undefined);
  const route=errandSource('missing_herbs');
  route.steps.length=0;
  assert(errandSource('missing_herbs').steps.length);
});
