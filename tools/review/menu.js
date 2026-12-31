import { stages } from './stages.js';
if (!import.meta.env.VITE_ISOLATED_REVIEW) {
  document.querySelector('main').textContent = '请在项目目录运行 pnpm review 后使用独立验收地址。';
  throw Error('Review server required');
}
const nav = document.querySelector('nav'),
  list = document.querySelector('section');
function render() {
  const main = location.hash === '#main';
  const group = main ? '主线任务' : '序章演出';
  for (const b of nav.children) b.setAttribute('aria-pressed', String(b.textContent === group));
  list.replaceChildren();
  for (const [i, row] of stages.filter((r) => r.group === group).entries()) {
    const link = document.createElement('a');
    link.href = '/?at=' + row.id;
    const number = document.createElement('i'),
      text = document.createElement('span'),
      name = document.createElement('strong'),
      hint = document.createElement('small');
    number.textContent = String(i + 1).padStart(2, '0');
    name.textContent = row.name;
    hint.textContent = row.hint;
    text.append(name, hint);
    link.append(number, text);
    list.append(link);
  }
  document.querySelector('#note').textContent = main
    ? '主线从预设进度载入，装备与任务条件按所选阶段准备。'
    : '补绘需要你亲自操作。到达跟随阶段后，可以按 E 或点按画面自动跟随。';
}
for (const group of new Set(stages.map((r) => r.group))) {
  const b = document.createElement('button');
  b.textContent = group;
  b.onclick = () => {
    history.replaceState(null, '', group === '主线任务' ? '#main' : '#opening');
    render();
  };
  nav.append(b);
}
render();
