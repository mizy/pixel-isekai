// From the repository root: node scripts/ai-art/bake-residents.mjs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readRigPng } from '../../tools/assets/rig-png.mjs';
import { bakeResidentParts, residentCells } from '../../tools/skeleton/resident-layers.mjs';
import { makeBuf, writePng, encodePng } from '../pixel-buffer.mjs';
import { bakeResident } from '../../tools/skeleton/resident-walk.mjs';

function visitSourceRows(copy) {
  const seen = new Set();
  for (const [slot, cell] of residentCells.entries()) {
    if (!Number.isInteger(cell) || cell < 2 || cell > 15 || seen.has(cell))
      throw Error('Invalid resident cell ' + cell);
    seen.add(cell);
    for (let y = 0; y < 96; y++) {
      const offset = ((Math.floor(cell / 4) * 96 + y) * 384 + (cell % 4) * 96) * 4;
      copy(offset, (slot * 96 + y) * 384);
    }
  }
}

// Keep only the registered cells. Normal verification never spawns a WebP decoder.
const sourceDir = 'tools/art/residents';
function sourcePair(name) {
  const file = sourceDir + '/cast' + name;
  const digest = createHash('sha256').update(readFileSync(file+'.png')).digest('hex');
  if(readFileSync(file+'.sha256','utf8').trim()!==digest)throw Error('居民源稿校验失败 '+file);
  const packed = readRigPng(file + '.png', 96 * residentCells.length);
  if (packed.w !== 96 || packed.h !== 96 * residentCells.length)
    throw Error('Invalid resident source dimensions');
  const data = Buffer.alloc(384 * 384 * 4);
  visitSourceRows((offset, src) => data.set(packed.data.subarray(src, src + 384), offset));
  return { w: 384, h: 384, data };
}

export function readResidentSources() {
  return { front: sourcePair(''), back: sourcePair('-back') };
}

// Room composition previews use the editable pixels without publishing another atlas.
export function residentReference(){
  return 'data:image/png;base64,'+encodePng(sourcePair('')).toString('base64');
}

// A single atlas for all views. The first 144 px in the editor are reserved for weapons.
export function residentLibrary(sources,editor=false){
  const bindings=[],atlas=makeBuf(288,144*residentCells.length);
  const dir='.verify/resident-input';
  if(editor)mkdirSync(dir,{recursive:true});
  for (const [i,cell] of residentCells.entries()){
    const parts=bakeResidentParts(cell,sources);
    bindings.push([cell,parts.views]);
    for(let y=0;y<144;y++){
      const row=parts.sheet.data.subarray(y*720*4,(y+1)*720*4);
      if(row.subarray(432*4).some(Boolean))throw Error('Resident atlas overflow '+cell);
      atlas.data.set(row.subarray(144*4,432*4),(i*144+y)*288*4);
    }
    if(editor){
      writePng(dir+'/'+cell+'-parts.png',parts.sheet);
      const {sheet,manifest}=bakeResident(cell,sources);
      writePng(dir+'/'+cell+'.png',sheet);
      writeFileSync(dir+'/resident'+cell+'.json',JSON.stringify(manifest));
    }
  }
  return {atlas,bindings};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if(process.argv.includes('--editor'))residentLibrary(readResidentSources(),true);
  else {
    execFileSync(process.execPath,['tools/art/chapter-one.mjs'],{stdio:'inherit'});
  }
}
