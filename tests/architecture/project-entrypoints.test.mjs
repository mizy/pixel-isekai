import assert from 'node:assert/strict';
import {existsSync,globSync,readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import test from 'node:test';

const read=path=>readFileSync(path,'utf8');
test('项目工具入口可发现，文档与决策的仓库相对链接均可到达',()=>{
  const index=read('docs/README.md');
  const skills=globSync('.agents/skills/*/SKILL.md');
  assert.ok(skills.length);
  for(const file of skills){
    const id=dirname(file).split('/').pop();
    assert.ok(index.includes('('+('../'+file)+')'),file);
    assert.equal(read(file).match(/^name: (.+)$/m)?.[1],id);
    assert.match(read(file),/^description: .+/m);
  }
  const docs=['AGENTS.md','README.md','STATUS.md','TODO.md','ROADMAP.md','docs/decisions/README.md',
    ...globSync('docs/**/*.md'),...skills];
  for(const file of new Set(docs)){
    for(const [,ref] of read(file).matchAll(/\]\(([^()\s]+)\)/g)){
      const path=ref.split('#')[0];
      if(!path||path.includes(':')||path.startsWith('/'))continue;
      assert.ok(existsSync(join(dirname(file),decodeURIComponent(path))),file+' → '+ref);
    }
  }
});

test('每个评测域都能路由到已登记工具，唯一清单编号不重复',()=>{
  const routes=JSON.parse(read('benchmarks/targets/routes.json'));
  const snapshot=JSON.parse(read('benchmarks/snapshot.json'));
  for(const {id} of snapshot.rows){
    const mapping=routes[id]??routes[id.split('-')[0]];
    assert.ok(mapping,id);
    assert.ok(existsSync('.agents/skills/'+mapping[1]+'/SKILL.md'),id);
  }
  const tasks=read('docs/project/pixel-isekai-todo.md');
  const numbers=[...tasks.matchAll(/^- \[ \] .+?\*\*(\d{3}) /gm)].map(m=>m[1]);
  assert.equal(numbers.length,new Set(numbers).size);
  assert.ok(read('TODO.md').includes('docs/project/pixel-isekai-todo.md'));
});
