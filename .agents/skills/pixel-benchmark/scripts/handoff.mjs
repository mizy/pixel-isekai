import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const read=p=>readFileSync(p,'utf8');
export function priorities(rows,todo,routes){
  const order=['REGRESSION','FAIL','UNSUPPORTED','PARTIAL','UNKNOWN'];
  return rows.filter(r=>r.status!=='PASS').map(r=>{
    const [task,skill]=routes[r.id]??routes[r.id.split('-')[0]]??['','pixel-benchmark'];
    const active=task&&todo.split('\n').some(l=>/^(\| [🟡🔴]|- \[ \])/.test(l)&&l.includes(task));
    return {...r,task:active?task:'待关联',skill};
  }).sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status));
}
export function handoff(r,current,write=false){
  const todo=read('docs/project/pixel-isekai-todo.md');
  const suggestions=priorities(r.rows,todo,JSON.parse(read('benchmarks/targets/routes.json')));
  const headline=todo.split('\n').find(l=>l.startsWith('**Dot'))??'查看 TODO.md';
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
  const lines=['# 研发交接',git('rev-parse','--short','HEAD')+' · '+(git('status','--porcelain')?'含工作区变更':'干净'),
    (write?headline.replaceAll('](#','](../docs/project/pixel-isekai-todo.md#'):headline),current?'规则摘要一致':'历史结果，先重新评测，不能据此判定当前退化',
    '优先处理真实阻断，再按清单选择。以下关联仅供参考。','',
    ...suggestions.map(t=>'- '+[t.status,t.id,t.task,t.skill,t.title,(t.reason??'').replaceAll('\n',' '),'pnpm benchmark '+t.id].join(' · ')),
    '', '证据 benchmarks/MATRIX.md · '+r.rules,''];
  if(write){
    mkdirSync('.verify',{recursive:true});
    writeFileSync('.verify/HANDOFF.md',lines.join('\n'));
  }
  console.log(lines.slice(2,write?undefined:8).join('\n'));
}
