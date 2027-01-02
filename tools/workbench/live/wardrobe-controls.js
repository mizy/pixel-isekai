const GROUPS = [
  { key: 'play', title: '演什么', ids: ['wardrobeBody', 'wardrobeMood', 'clip', 'direction'] },
  { key: 'view', title: '怎么看', ids: ['wardrobeSet', 'wardrobe', 'wardrobeJoints'] },
];

function labelText(label) {
  const name = document.createElement('span');
  name.className = 'ctlName';
  name.textContent = label.firstChild.textContent.trim();
  label.replaceChild(name, label.firstChild);
  return name;
}

export function groupControls(panel, steps, legend) {
  const made = {};
  for (const group of GROUPS) {
    const box = document.createElement('section');
    box.className = 'controlGroup';
    box.dataset.group = group.key;
    box.setAttribute('aria-label', group.title);
    const head = document.createElement('div');
    head.className = 'groupHead';
    const title = document.createElement('b');
    title.textContent = group.title;
    head.append(title);
    if (group.key === 'view') {
      const hint = document.createElement('small');
      hint.className = 'groupHint';
      hint.textContent = '点选方向放大';
      hint.title = '点选方向放大，再点返回全览；WASD 组合切换朝向';
      head.append(hint);
    }
    box.append(head);
    panel.append(box);
    made[group.key] = box;
  }
  for (const group of GROUPS)
    for (const id of group.ids) {
      const select = panel.querySelector('#' + id);
      const label = select?.parentElement;
      if (!label || label.tagName !== 'LABEL') continue;
      labelText(label);
      made[group.key].append(label);
    }
  if (steps) made.view.append(steps);
  if (legend) made.view.append(legend);
  return made;
}
