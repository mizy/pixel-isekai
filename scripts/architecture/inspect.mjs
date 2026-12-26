import ts from 'typescript';
import path from 'node:path';
import {readFileSync, existsSync} from 'node:fs';
import {allowed, domains} from './domains.mjs';
import {checkProtocol} from './protocol.mjs';

const code = /\.(?:[cm]?[jt]sx?|css|scss|html|sh|py|wgsl|glsl|vert|frag|lua|rs|c|cpp|h)$/i;
const source = /\.[cm]?[jt]sx?$/i;
const domain = file => /^src\/([^/]+)\//.exec(file)?.[1];
const slash = name => name.split(path.sep).join('/');
export function lines(body) {
  return body ? body.split(/\r\n?|\n/).length - Number(/[\r\n]$/.test(body)) : 0;
}

function connect(graph, a, b) {
  if (!graph.has(a)) graph.set(a, new Set());
  graph.get(a).add(b);
}
function cycles(graph, report) {
  const seen = new Set(), trail = [];
  function visit(node) {
    const start = trail.indexOf(node);
    if (start >= 0) return report('CYCLE ' + [...trail.slice(start), node].join(' -> '));
    if (seen.has(node)) return;
    seen.add(node);
    trail.push(node);
    for (const child of graph.get(node) ?? []) visit(child);
    trail.pop();
  }
  for (const node of graph.keys()) visit(node);
}

function reference(n) {
  if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return n.moduleSpecifier;
  if (ts.isImportEqualsDeclaration(n) && ts.isExternalModuleReference(n.moduleReference)) return n.moduleReference.expression;
  if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument)) return n.argument.literal;
  if (ts.isCallExpression(n) && (n.expression.kind === ts.SyntaxKind.ImportKeyword ||
      n.expression.getText() === 'require')) return n.arguments[0];
}

export function inspect(root, files) {
  const issues = [], graph = new Map(), modules = new Map();
  const config = path.join(root, 'tsconfig.json');
  let options = {moduleResolution: ts.ModuleResolutionKind.Bundler, allowJs:true, resolveJsonModule:true};
  if (existsSync(config)) {
    const result = ts.readConfigFile(config, ts.sys.readFile);
    if (result.error) throw Error('Invalid tsconfig');
    options = {...options, ...ts.parseJsonConfigFileContent(result.config, ts.sys, root).options};
  }
  const known = new Set(files);
  const entries = new Set(files.map(domain).filter(Boolean));
  for (const name of entries) {
    if (!Object.hasOwn(domains, name)) issues.push('DOMAIN unknown ' + name);
    if (!known.has('src/'+name+'/index.ts')) issues.push('ENTRY missing src/'+name+'/index.ts');
    if (files.some(f => f.startsWith('src/'+name+'.') && source.test(f)))
      issues.push('SHADOW src/'+name+' resolves to a flat file');
  }
  for (const file of files) {
    if (!code.test(file) || /^(node_modules|dist|coverage|vendor)\//.test(file)) continue;
    const full = path.resolve(root,file);
    const body = readFileSync(full,'utf8');
    const count = lines(body);
    if (count > 500) issues.push('LINES '+file+' '+count+' > 500');
    if (!source.test(file)) continue;
    const own = domain(file);
    const sf = ts.createSourceFile(full,body,ts.ScriptTarget.Latest,true);
    const report = (rule,n,detail='') => issues.push(rule+' '+file+':'+
      (sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1)+' '+detail);
    const external = new Set();
    const runtime = file.startsWith('src/');
    for (const e of sf.parseDiagnostics) issues.push('SYNTAX '+file+' '+e.messageText);
    function walk(n) {
      if (own && own !== 'platform' && (
        (ts.isIdentifier(n) && /^(localStorage|sessionStorage)$/.test(n.text)) ||
        (ts.isElementAccessExpression(n) && /^(localStorage|sessionStorage)$/.test(n.argumentExpression?.text))
      )) report('PLATFORM', n, 'browser storage');
      if (file.startsWith('src/application/sessions/')) {
        const browser = /^(document|window|FileReader|navigator|location|localStorage|sessionStorage)$/;
        if ((ts.isIdentifier(n) && browser.test(n.text) && !ts.isPropertySignature(n.parent)) ||
            (ts.isElementAccessExpression(n) && browser.test(n.argumentExpression?.text)))
          report('PLATFORM', n, 'inject browser capability into session');
      }
      const ref = reference(n);
      if (ref) {
        if (!ts.isStringLiteralLike(ref)) {
          if (runtime) report('DYNAMIC',n,'nonliteral module');
        } else {
          const spec = ref.text.split(/[?#]/)[0];
          const request = spec.startsWith('/src/') ? path.join(root,spec) : spec;
          const resolved = ts.resolveModuleName(request,full,options,ts.sys).resolvedModule;
          const raw = path.resolve(path.dirname(full),request);
          const target = slash(path.relative(root,resolved?.resolvedFileName ?? raw));
          const local = resolved ? !resolved.isExternalLibraryImport :
            spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('@/') || known.has(target);
          if (local) {
            const other = domain(target);
            if (known.has(target)) connect(graph,file,target);
            if (other && own !== other) {
              external.add(n);
              if (target !== 'src/'+other+'/index.ts') report('PRIVATE',n,target);
              if (own) {
                connect(modules,own,other);
                if (!allowed(own).includes(other)) report('DIRECTION',n,own+' -> '+other);
              }
              if (runtime && ts.isExportDeclaration(n)) report('REEXPORT',n,target);
            }
            if (own && !other) report('ESCAPE',n,target);
            if (file==='src/main.ts' && other && other!=='application') report('DIRECTION',n,target);
            if (runtime && !known.has(target)) report('UNRESOLVED',n,spec);
          }
          if (own && spec.startsWith('node:')) report('PLATFORM',n,spec);
          if (own && /^(pixi\.js|@pixi\/)/.test(spec) && !['graphics','application','assets'].includes(own))
            report('PLATFORM',n,spec);
        }
      }
      if (runtime && ts.isCallExpression(n) && n.expression.getText().startsWith('import.meta.glob'))
        report('DYNAMIC',n,'glob');
      ts.forEachChild(n,walk);
    }
    walk(sf);
    if (runtime) checkProtocol(sf,own,external,report);
    if (runtime && !own && !['src/main.ts','src/sw.js'].includes(file)) issues.push('FLAT '+file);
  }
  cycles(graph,x=>issues.push(x));
  cycles(modules,x=>issues.push(x));
  return issues;
}
