import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';

const load = async name => (await runnerImport(resolve('src/assets', name + '.ts'), {configFile:false})).module;
const {createImageCache} = await load('cache/images');
const {createImageBatch} = await load('loading/images');
const {loadRoom,loadRooms} = await load('loading/room');

const picture = id => ({
  id, file:id+'.webp', logicalWidth:16, logicalHeight:12, artWidth:16, artHeight:12, pad:0, anchor:{x:8,y:12},
});
const source = {path:'guild/', ids:['floor'], optionalIds:['red','blue']};
const decoded = {naturalWidth:48,naturalHeight:36};
function manifest(t, rows=['floor','red','blue'].map(picture)) {
  t.mock.method(globalThis,'fetch',async () => Response.json({assets:rows}));
}
function batch(t,read) {
  const images=createImageBatch(createImageCache(read));
  t.after(images.release);
  return images;
}

test('optional decorations are selected per room and decoder failures leave siblings and other rooms intact',async t=>{
  manifest(t);
  const calls=[];
  const images=batch(t,async url=>{
    calls.push(url);
    if(url.endsWith('/guild/red.webp'))throw Error('bad webp');
    return decoded;
  });
  const rooms=await loadRooms(images,{
    'morningstar-guild':{...source,optionalIds:['red','blue','blue']},
    'moon-deer-tavern':{path:'inn/',ids:['red']},
  });
  const guild=rooms['morningstar-guild'];
  assert.deepEqual(Object.keys(guild),['floor','blue']);
  assert.equal(guild.blue.img,decoded);
  assert.ok(Object.isFrozen(guild)&&Object.isFrozen(guild.blue));
  assert.deepEqual(Object.keys(rooms['moon-deer-tavern']),['red']);
  assert.equal(calls.length,4);
});

test('missing, mismatched and unusable decorations never start an image request',async t=>{
  manifest(t,[picture('floor'),null,{...picture('red'),file:'blue.webp'}, {...picture('blue'),anchor:null}]);
  const calls=[];
  const images=batch(t,async url=>{calls.push(url);return decoded;});
  const room=await loadRoom(images,{...source, optionalIds:['missing','red','blue']});
  assert.deepEqual(Object.keys(room),['floor']);
  assert.equal(calls.length,1);
  assert.ok(calls[0].endsWith('/guild/floor.webp'));
});

test('required entries stay mandatory even on overlap, and legacy rooms ignore undeclared art',async t=>{
  manifest(t);
  const images=batch(t,async url=>{
    if(url.endsWith('/red.webp'))throw Error('cannot decode');
    return decoded;
  });
  assert.equal(await loadRoom(images,{...source,ids:['red']}),undefined);
  assert.equal(await loadRoom(images,{...source,ids:['missing']}),undefined);
  assert.deepEqual(Object.keys(await loadRoom(images,{path:source.path,ids:source.ids})),['floor']);
});

test('releasing one room lease during an optional decode does not publish it or cancel the next lease',async t=>{
  manifest(t);
  const started=Promise.withResolvers(),finish=Promise.withResolvers();
  const cache=createImageCache(async url=>{
    if(!url.endsWith('/blue.webp'))return decoded;
    started.resolve();
    return finish.promise;
  });
  const a=createImageBatch(cache),b=createImageBatch(cache);
  t.after(a.release);t.after(b.release);
  const first=loadRoom(a,source),second=loadRoom(b,source);
  await started.promise;
  a.release();
  finish.resolve(decoded);
  assert.equal(await first,undefined);
  assert.equal((await second).blue.img,decoded);
});
