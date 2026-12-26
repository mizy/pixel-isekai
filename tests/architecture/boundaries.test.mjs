import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scan} from './fixtures/project.mjs';
import {lines} from '../../scripts/architecture/inspect.mjs';

const sample = {
  'src/characters/index.ts': "export {hp} from './health/read'",
  'src/characters/health/read.ts': 'export const hp = () => 42',
  'src/combat/index.ts': "import {hp} from '../characters'; export const query = () => hp()",
};
const combat = code => ({...sample,'src/combat/index.ts':code});
const imported = "import * as hero from '../characters'; ";
test('public entry, internal module, typed queries, readonly events, injected dependencies',()=>{
  assert.deepEqual(scan(sample),[]);
  assert.deepEqual(scan(combat(`
    import type {hp} from '@/characters/index.js'
    export interface HitEvent { readonly damage: number }
    export const createCombat = (hero: {hp:typeof hp}) => {
      const state = new Map()
      function fireHit() {}
      return { query: () => hero.hp(), onHit() {}, offHit() {} }
    }
  `)),[]);
  assert.deepEqual(scan({'src/application/index.ts':
    'class Device {private constructor(){} static readonly instance = new Device()}'}),[]);
});
test('physical lines count blank lines, comments, final line and CRLF exactly',()=>{
  assert.equal(lines(''),0);
  assert.equal(lines('\n'),1);
  assert.equal(lines('a\r\nb\rc\n'),3);
  for (const file of ['src/world/index.ts','scripts/a.mjs','tests/a.ts','tools/a.py','src/sw.js','scripts/check.sh','src/graphics/a.wgsl']) {
    const body = '// comment\r\n\r\n'.repeat(250);
    const entry=file.endsWith('.wgsl')?{'src/graphics/index.ts':'export const shaderName="a"'}:{};
    assert.deepEqual(scan({...entry,[file]:body}),[]);
    assert.ok(scan({...entry,[file]:body+' '}).some(x=>x.startsWith('LINES ') && x.includes('501 > 500')));
  }
  assert.deepEqual(scan({'docs/guide.md':'\n'.repeat(501),'data.json':'\n'.repeat(501)}),[]);
});
const cases = [
  ['GLOBAL',combat('export const state = {hp:1}')],
  ['PAYLOAD',combat('export type HitEvent = Readonly<{pos:{x:number}}>')],
  ['EMITTER',combat('export const create = () => ({ send: emitHit })')],
  ['FOREIGN_WRITE',combat("import type {Hero} from '../characters'; function bad(x:Hero){ x.hp-- }")],
  ['DIRECTION',{...sample,'src/main.ts':"import './combat'"}],
  ['PLATFORM',combat("import 'node:fs'")],
  ['PRIVATE',combat("import '../characters/health/read'")],
  ['PRIVATE',combat("export {hp} from '../characters/health/read.js'")],
  ['PRIVATE',combat("type T = import('@/characters/health/read').T")],
  ['PRIVATE',combat("import type {T} from '../characters/health/read'")],
  ['PRIVATE',combat("import x = require('../characters/health/read')")],
  ['PRIVATE',combat("require('../characters/health/read')")],
  ['PRIVATE',combat("import('../characters/health/read?raw')")],
  ['DYNAMIC',combat('import(name)')],
  ['DYNAMIC',combat("import.meta.glob('../world/*.ts')")],
  ['REEXPORT',combat("export * from '../characters'")],
  ['DIRECTION',{...sample,'src/ui/index.ts':"import '../combat'"}],
  ['DIRECTION',{...sample,'src/characters/index.ts':"import '../combat'"}],
  ['ESCAPE',{...combat("import '../outside'"),'src/outside.ts':''}],
  ['SHADOW',{...sample,'src/characters.ts':''}],
  ['ENTRY',{'src/world/terrain/.gitkeep':''}],
  ['ENTRY',{'src/world/terrain/load.ts':'export const x=1'}],
  ['FLAT',{'src/helpers.ts':''}],
  ['CYCLE',{...sample,'src/characters/index.ts':"import type {T} from '../combat'"}],
  ['CYCLE',{'src/world/index.ts':"import './a'",'src/world/a.ts':"import './index'"}],
  ['CLASS',combat('export class Monster {}')],
  ['CLASS',combat('const x = class {}')],
  ['CLASS',{'src/application/index.ts':'export class Game {}'}],
  ['GLOBAL',combat('let state = 1')],
  ['GLOBAL',combat('const events = createEventBus()')],
  ['GLOBAL',combat('export const actors = new Map()')],
  ['PLATFORM',combat("import {Sprite} from 'pixi.js'")],
  ['PAYLOAD',combat('export interface HitEvent {damage:number}')],
  ['WRITABLE',combat('export interface State {readonly hp: Float32Array}')],
  ['EMITTER',combat('export function emitHit() {}')],
  ['EMITTER',combat('export interface Combat {fireHit():void}')],
  ['EMITTER',combat('export function create(){ return { emitHit() {} } }')],
  ['EMITTER',combat(imported+'hero.emitHit()')],
  ['FOREIGN_WRITE',combat(imported+'hero.hp = 2')],
  ['FOREIGN_WRITE',combat(imported+'hero.hp++')],
  ['FOREIGN_WRITE',combat(imported+'const a=hero.state; a.hp -= 1')],
  ['FOREIGN_WRITE',combat(imported+'delete hero.state.hp')],
  ['FOREIGN_WRITE',combat(imported+'hero.list.push(1)')],
  ['FOREIGN_WRITE',combat(imported+'Object.assign(hero.state,{hp:2})')],
];
for (const [i,[rule,files]] of cases.entries()) test(rule+' rejection '+i,()=>{
  const issues=scan(files);
  assert.ok(issues.some(x=>x.startsWith(rule+' ')),issues.join('\n'));
});

test('fire damage is scalar data, function properties and references remain private',()=>{
  assert.deepEqual(scan(combat('export interface Stats {readonly fire:number}; export function stats(){return {fire:1, fireDamage:roll() satisfies number}}')),[]);
  for(const value of ['()=>0','owner.publish','createPublisher()','owner.fire as ()=>void']){
    assert.ok(scan(combat('export function create(){return {fire:'+value+'}}')).some(x=>x.startsWith('EMITTER ')));
  }
  const shadow=imported+'function read(){const cursor=hero.hp;return cursor} function own(){const cursor={x:0};cursor.x++}';
  assert.deepEqual(scan(combat(shadow)),[]);
  assert.ok(scan(combat(shadow+'function mutate(){const cursor=hero.hp;cursor.x++}')).some(x=>x.startsWith('FOREIGN_WRITE ')));
});

test('parameters retain ownership within their declaration, including captured closures', () => {
  const defs = "import type {Hero} from '../characters'; type Local={hp:number}; function read(h:Hero){return h.hp}";
  assert.deepEqual(scan(combat(defs+' function heal(h:Local){h.hp++}')),[]);
  for (const bad of ['function damage(h:Hero){h.hp--}', 'function capture(h:Hero){return ()=>{h.hp--}}']) {
    assert.ok(scan(combat(defs+bad)).some(x=>x.startsWith('FOREIGN_WRITE ')));
  }
});

test('only the web platform accesses browser storage, consumers use injected capabilities', () => {
  assert.deepEqual(scan({'src/platform/index.ts':'export function storage(){return window.localStorage}'}),[]);
  assert.deepEqual(scan({'src/saves/index.ts':'export function read(store: Storage){return store.getItem("k")}'}),[]);
  for (const expr of ['localStorage', 'window.sessionStorage', 'globalThis["localStorage"]']) {
    assert.ok(scan({'src/audio/index.ts':'export const read = () => '+expr}).some(x=>x.startsWith('PLATFORM ')));
  }
});

test('sessions consume injected browser capabilities', () => {
  const session = body => scan({'src/application/index.ts':'export {}','src/application/sessions/load.ts':body});
  assert.deepEqual(session('export function load(read:()=>string){return read()}'),[]);
  for (const expr of ['document.body', 'new FileReader()', 'globalThis["window"]', 'location.hostname']) {
    assert.ok(session('export const load = () => '+expr).some(x=>x.startsWith('PLATFORM ')));
  }
});
