import { rigBinding as viewBinding } from '../../../src/animation/index.ts';

export function hierarchy(nav, project, bone, view, choose, patch) {
  nav.replaceChildren();
  function visit(parent, depth) {
    for (const item of project.bones.filter((b) => b.parent === parent)) {
      const row = document.createElement('div'),
        label = document.createElement('button'),
        eye = document.createElement('button');
      row.style.paddingLeft = 8 + depth * 13 + 'px';
      row.classList.toggle('on', bone === item.id);
      const icon = document.createElement('span');
      icon.textContent = depth ? '└ ◇' : '◆';
      label.append(icon, item.label);
      label.title = item.id;
      label.onclick = () => choose(item.id);
      const hidden = view ? viewBinding(item, view).hidden : item.hidden;
      eye.title = hidden ? '显示' : '隐藏';
      eye.textContent = hidden ? '○' : '◉';
      eye.onclick = () => patch(item.id, { hidden: !hidden });
      row.append(label, eye);
      nav.append(row);
      visit(item.id, depth + 1);
    }
  }
  visit(null, 0);
}

export function timeline(track, project, clip, view, renderer, seek) {
  track.replaceChildren();
  for (let n = 0; n < clip.frames; n++) {
    const btn = document.createElement('button'),
      img = new Image(),
      num = document.createElement('small');
    num.textContent = String(n + 1).padStart(2, '0');
    btn.append(img, num);
    if (clip.keys.some((k) => k.view === view && k.frame === n)) {
      const key = document.createElement('em');
      key.textContent = '◆';
      btn.append(key);
    }
    btn.onclick = () => {
      seek(n);
    };
    track.append(btn);
    renderer.sample(project, clip.id, n).then((data) => (img.src = data.canvas.toDataURL()));
  }
}
