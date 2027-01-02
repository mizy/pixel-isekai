import { liveParts } from '../../.agents/skills/pixel-character-factory/scripts/live-parts.mjs';
import {actorArtwork} from '../../.agents/skills/pixel-character-factory/scripts/artwork.mjs';
import {residentPreviews} from '../../.agents/skills/pixel-character-factory/scripts/resident-previews.mjs';
import {load} from './frames.mjs';
const {bodyVariants,assemblyFiles,dialogueFaces:faces,wardrobeAssets,maleWardrobeAssets,chapterPortrait}=await load('assets');
const {errandSource}=await load('quests');
const {createWorldQuery}=await load('world');
const residentNames=Object.fromEntries(createWorldQuery().npcSpawns.map(n=>[n.id,n.name]));
const {source,name,looks}=JSON.parse(readFileSync('public/assets/'+wardrobeAssets.data));
const wardrobe={source,name,looks};
const hdFiles=new Set([
  ...Object.values(bodyVariants).map(({texture})=>'/assets/'+texture),
  ...Object.values(assemblyFiles).map(file=>"/assets/"+file),
  ...Object.values(maleWardrobeAssets).map(file=>'/assets/'+file),
  ...Object.values(wardrobeAssets).map(file=>'/assets/'+file),
  ...Object.keys(faces).map(id=>'/assets/actors/expressions/'+id+'-dialogue.webp')
]);
import chapter from './chapter-published.json' with {type:'json'};
import {root as sceneRoot,list as sceneVersions} from '../scenes/store.mjs';
import { submissions, readCandidate } from './submissions.mjs';
import { build } from 'vite';
import { readdirSync, readFileSync, realpathSync, existsSync } from 'node:fs';
import { join, resolve, extname, sep } from 'node:path';
import { catalog } from './catalog.mjs';
import { root, history } from './run.mjs';

async function bundle() {
  const result = await build({
    configFile: false,
    define: {
      __STUDIO_ENV__: JSON.stringify(
        [...resources]
          .filter((p) => /^\/assets\/(ai\/(env|interiors|modern)|environments)\//.test(p)),
      ),
    },
    publicDir: false,
    logLevel: 'error',
    build: {
      write: false,
      lib: { entry: resolve('tools/workbench/live/main.js'), formats: ['es'], fileName: 'studio' },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
  return (Array.isArray(result) ? result[0] : result).output[0].code;
}
const types = {
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.html': 'text/html',
};
const resources = new Set(
  ['monsters/rigs', 'ai/portraits-hd', 'ai/env', 'ai/interiors', 'ai/modern', 'environments'].flatMap(
    (folder) =>
      readdirSync('public/assets/' + folder,{recursive:true})
        .filter((file) => /^[a-zA-Z0-9_/-]+\.(png|webp)$/.test(file))
        .map((file) => '/assets/' + folder + '/' + file),
  ),
);
export function sourceFile(path) {
  if (/^\/assets\/audio\/[a-z0-9-]+\.mp3$/.test(path)) return resolve('public'+path);
  if (/^\/assets\/ai\/interiors\/[a-z0-9-]+\/room-art\.json$/.test(path)) return resolve('public'+path);
  if (path==='/assets/ai/env/env.json' || /^\/assets\/web\/(title|dawn-decor|guild|lanes|paving)\.webp$/.test(path))
    return resolve('public'+path);
  if(/^\/assets\/chapter-one\/[a-zA-Z0-9_.-]+\.(png|json)$/.test(path)&&existsSync('public'+path))return resolve('public'+path);
  if(/^\/assets\/actors\/parts\/[a-z][a-z0-9_-]*\.webp$/.test(path))return resolve('public'+path);
  if (hdFiles.has(path)) return resolve('public'+path);
  if (resources.has(path)) return resolve('public' + path);
  if (
    /^\/assets\/(web\/dawn-hero|actors\/production)\.webp$/.test(path) ||
    /^\/assets\/ai\/env\/(buildings|props)\/[a-z0-9_]+\.png$/.test(path)
  )
    return resolve('public' + path);
  const match = path.match(
    /^\/source\/(run-[a-zA-Z0-9]+)\/(recipe\.json|stride\.json|fitting\/wardrobe\.json|(?:edit|(?:side|down|right|up|ne|se|fitting)\/runtime)\/(?:runtime\.json|project\.json|textures\/[a-zA-Z0-9_-]+\.png))$/,
  );
  if (!match) return;
  const file = join(root, match[1], match[2]);
  if (existsSync(file) && realpathSync(file).startsWith(realpathSync(root) + sep)) return file;
}
export function studioFiles(directory) {
  const serveParts = liveParts();
  let script, art, hdFiles=new Map(), candidateFiles = new Map();
  return async (path, res) => {
    if (serveParts(path, res)) return true;
    let file, content;
    if (path === '/' || ['/life','/review','/cinema','/audio','/bgm','/sfx'].includes(path) || catalog.some((item) => path === '/' + item.id)) file = 'index.html';
    else if(path==='/scene-v2'||path==='/layout-v2'){
      res.writeHead(302,{Location:path==='/scene-v2'?'/scene':'/map','Cache-Control':'no-store'});
      res.end();
      return true;
    } else if(/^\/scene-data\/(assets|layouts)$/.test(path)){
      file='versions.json';
      content=JSON.stringify(sceneVersions(path.split('/').pop()));
    } else if(/^\/scene-data\/spaces\/[a-f0-9]{16}\/(manifest|space-[a-z][a-z0-9-]{0,35})\.json$/.test(path) ||
              /^\/scene-data\/(assets|layouts)\/[a-f0-9]{16}\/(index\.json|[a-z][a-z0-9-]{0,48}\.png)$/.test(path)){
      file=join(sceneRoot,path.slice('/scene-data/'.length));
      if(!existsSync(file)||!realpathSync(file).startsWith(realpathSync(sceneRoot)+sep))return false;
      content=readFileSync(file);
    } else if (path === '/studio.css'||path==='/cinema.css'||path==='/review.css') file = path.slice(1);
    else if (path === '/submissions') {
      const local=directory||process.env.STUDIO_CHAPTER_ONE;
      const {files, items, errors}=submissions(directory,new Set(local?[]:chapter.sources));
      candidateFiles=files;
      file='index.json';
      const current=local?items:items.concat(chapter.items.map(row=>{
        const preview={...row.preview};
        if(preview.kind==='portrait'){
          const file=chapterPortrait(preview.key);
          if(!file)throw Error('缺少正式头像 '+preview.key);
          preview.image=new URL(file,'http://localhost/assets/chapter-one/').pathname;
        }
        if(preview.kind==='quest')preview.config=errandSource(row.value);
        return {...row,preview};
      }));
      if(!directory){
        const hd=residentPreviews();
        hdFiles=hd.files;
        current.push(...hd.items);
        errors.push(...hd.errors);
      }
      art=directory?undefined:actorArtwork();
      content=JSON.stringify({items:current,errors,artwork:art?.items,wardrobe});
    } else if (/^\/actor-body\/[A-Z][0-9]+\/((down|se|right|ne|up)\.png|rig\.json)$/.test(path)) {
      file=resolve('art-source/characters/references/profiles/standards/candidate',path.slice('/actor-body/'.length));
      if(!existsSync(file)||realpathSync(file)!==file)return false;
      content=readFileSync(file);
    } else if(path.startsWith('/actor-art/')){
      file=art?.files.get(path);
      if(!file||!existsSync(file)||realpathSync(file)!==file)return false;
      content=readFileSync(file);
    } else if (path.startsWith('/resident-preview/')) {
      file=hdFiles.get(path);
      if(!file||!existsSync(file))return false;
      content=readFileSync(file);
    } else if (path.startsWith('/candidate/')) {
      file=path;
      content=readCandidate(candidateFiles,path);
      if (!content) return false;
    } else if (path === '/studio.js') {
      file = 'studio.js';
      script ??= bundle().catch((e) => {
        script = null;
        throw e;
      });
      content = await script;
    } else {
      file = sourceFile(path);
      if (!file || !existsSync(file)) return false;
      content = readFileSync(file);
    }
    content ??= readFileSync(new URL('./live/' + file, import.meta.url));
    if (path === '/studio.css') content=Buffer.concat([content,readFileSync(new URL('./live/life.css',import.meta.url)),readFileSync(new URL('./live/wardrobe.css',import.meta.url)), readFileSync(new URL('./live/artwork.css',import.meta.url)), readFileSync(new URL('./live/scene-assets.css',import.meta.url)),readFileSync(new URL('./live/audio.css',import.meta.url))]);
    res.writeHead(200, {
      'Content-Type': types[extname(file)],
      'Cache-Control': 'no-store',
      'X-Frame-Options': 'DENY',
    });
    res.end(content);
    return true;
  };
}

// Embed the same runtime and only the selected sources. Never include old frame strips.
export async function offlinePage(items) {
  const files = {};
  function include(path) {
    if (files[path]) return files[path];
    const file = sourceFile(path);
    if (!file) throw Error('缺少离线资源 ' + path);
    const raw = readFileSync(file);
    return (files[path] = path.endsWith('.json')
      ? JSON.parse(raw)
      : 'data:' + types[extname(file)] + ';base64,' + raw.toString('base64'));
  }
  function rig(base, project = false) {
    const json = include(base + (project ? '/project.json' : '/runtime.json'));
    for (const part of json.parts) include(base + '/' + part.texture);
  }
  for (const path of resources) include(path);
  for(const path of hdFiles)include(path);
  for(const page of JSON.parse(readFileSync('public/assets/'+assemblyFiles.kit)).pages??[])include('/assets/actors/parts/'+page+'.webp');
  for (const path of ['web/dawn-hero', 'actors/production'])
    include('/assets/' + path + '.webp');
  files['/history'] = items.map(({ run, id, value, time, summary, check }) => ({
    run,
    id,
    value,
    time,
    summary,
    check,
    ok: true,
  }));
  for (const { run } of items) {
    const base = '/source/' + run;
    const d = include(base + '/recipe.json');
    if (d.value === 'hero-four') {
      include('/assets/web/dawn-hero.webp');
      include('/assets/actors/production.webp');
    }
    if (d.value === 'hero-four') {
      for (const [dir, index] of Object.entries(d.views))
        if (typeof index === 'number') rig(base + '/' + dir + '/runtime');
      if (d.frontProject) rig(base + '/edit', true);
      else {
        const front = history().find((r) => r.ok && r.id === 'actor' && r.value === 'hero');
        if (!front) throw Error('缺少主角正面工程');
        rig('/source/' + front.run + '/edit', true);
        d.frontRun = front.run;
      }
    } else if (d.value === 'stride') {
      rig(base + '/side/runtime');
      include(base + '/stride.json');
    } else if (d.id === 'actor' && d.value === 'hero') rig(base + '/edit', true);
    else if (d.id === 'scene') for (const layer of d.layers) include('/assets/ai/env/' + layer.path);
    else if (d.id === 'dress' || d.id === 'weapon' || d.value === 'strike' || d.value === 'hero-sword') {
      include('/assets/web/dawn-hero.webp');
      include('/assets/actors/production.webp');
    }
  }
  const read = (name) => readFileSync(new URL('./live/' + name, import.meta.url), 'utf8');
  const script = await bundle();
  return read('index.html')
    .replace(
      '<link rel="stylesheet" href="/studio.css" />',
      () => '<style>' + read('studio.css') + '</style>',
    )
    .replace(
      '<script type="module" src="/studio.js"></script>',
      () =>
        '<script>window.studioFiles=' +
        JSON.stringify(files).replaceAll('<', '\\u003c') +
        '</script><script type="module">' +
        script.replaceAll('</script', '<\\/script') +
        '</script>',
    );
}
