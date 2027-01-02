import groups from '../quality-samples.json';

const element = (parent, tag, text, attrs = {}) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  Object.assign(node, attrs);
  parent.append(node);
  return node;
};
const source = (path) => '/quality-diagnostics/samples/' + path;
function choices(parent, name, options, pick) {
  const controls = element(parent, 'div', '', { className: 'sample-actions' });
  for (const [key, label] of Object.entries(options)) {
    const button = element(controls, 'button', label, { type: 'button' });
    button.dataset[name] = key;
    button.onclick = () => {
      for (const item of controls.children) item.setAttribute('aria-pressed', String(item === button));
      pick(key);
    };
  }
  return controls;
}

function scene(box, find) {
  let layout = 'atelier';
  const buttons = choices(box, 'layout', { atelier: '工坊', market: '市集' }, (value) => {
    layout = value;
    update();
  });
  const shadow = element(element(buttons, 'label', '阴影'), 'input', '', {
    id: 'shadow',
    type: 'checkbox',
    checked: true,
  });
  const image = element(box, 'img', '', { id: 'scene', alt: '原生场景对照' });
  function update() {
    image.src = find(layout + (shadow.checked ? '-on.png' : '-off.png'));
  }
  shadow.onchange = update;
  buttons.firstChild.click();
}

function equipment(box, find, sword) {
  const image = element(box, 'img', '', { id: 'mix', alt: '四种实际搭配' });
  const buttons = choices(box, 'd', { 1: '1×', 4: '4×', 8: '8×', 16: '16×' }, (d) => {
    image.src = find('combinations-' + d + 'x.png');
    image.style.imageRendering = d === '1' ? 'pixelated' : 'auto';
  });
  if (sword) {
    let combo = '0/0';
    const canvas = element(box, 'canvas', '', { width: 512, height: 512, id: 'stage' });
    const matrix = choices(
      box,
      'combo',
      { '0/0': '潮汐 × 珍珠', '0/1': '潮汐 × 橡冠', '1/0': '日曜 × 珍珠', '1/1': '日曜 × 橡冠' },
      (v) => {
        combo = v;
        draw();
      },
    );
    const guide = element(element(matrix, 'label', '配准点'), 'input', '', { type: 'checkbox', id: 'guide' });
    function draw() {
      if (!image.complete || !image.naturalWidth) return;
      const ctx = canvas.getContext('2d'),
        size = image.naturalWidth / 2;
      const [row, col] = combo.split('/').map(Number);
      ctx.clearRect(0, 0, 512, 512);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, col * size, row * size, size, size, 0, 0, 512, 512);
      if (guide.checked) {
        ctx.fillStyle = '#ff5577';
        for (const y of [34, 38]) {
          ctx.fillRect(240, y * 8, 32, 2);
          ctx.fillRect(255, y * 8 - 12, 2, 24);
        }
      }
      canvas.dataset.combo = combo;
      canvas.dataset.density = size / 64;
    }
    image.onload = guide.onchange = draw;
    matrix.firstChild.click();
  }
  buttons.children[1].click();
}

function fountain(box, find) {
  const still = new Image(),
    atlas = new Image();
  const pair = element(box, 'div', '', { className: 'sample-actions' });
  const [base, view] = ['static', 'view'].map((id) =>
    element(pair, 'canvas', '', { id, width: 256, height: 256 }),
  );
  const controls = element(box, 'div', '', { className: 'sample-actions' });
  const toggle = element(controls, 'button', '停在静态', { id: 'toggle' });
  const pause = element(controls, 'button', '暂停', { id: 'pause' });
  const density = element(controls, 'select', '', { id: 'density' });
  for (const d of [4, 1]) density.add(new Option(d + '×', d));
  density.setAttribute('aria-label', '显示密度');
  const seek = element(controls, 'input', '', { id: 'seek', type: 'range', min: 0, max: 47, value: 0 });
  seek.setAttribute('aria-label', '水流帧');
  let playing = true,
    dynamic = true,
    timer;
  const draw = () => {
    if (!view.dataset.ready) return;
    const ctx = view.getContext('2d'),
      frame = +seek.value;
    ctx.clearRect(0, 0, 256, 256);
    if (dynamic)
      ctx.drawImage(atlas, (frame % 8) * 256, Math.floor(frame / 8) * 256, 256, 256, 0, 0, 256, 256);
    else ctx.drawImage(still, 0, 0);
  };
  toggle.onclick = () => {
    dynamic = !dynamic;
    toggle.textContent = dynamic ? '停在静态' : '开启水流';
    draw();
  };
  pause.onclick = () => {
    playing = !playing;
    pause.textContent = playing ? '暂停' : '播放';
  };
  seek.oninput = () => {
    playing = false;
    pause.textContent = '播放';
    draw();
  };
  density.onchange = () => {
    for (const c of [base, view]) c.style.width = 64 * density.value + 'px';
  };
  still.src = find('static.png');
  atlas.src = find('native-loop-atlas.png');
  Promise.all([still.decode(), atlas.decode()])
    .then(() => {
      if (!view.isConnected) return;
      base.getContext('2d').drawImage(still, 0, 0);
      view.dataset.ready = 'true';
      draw();
      timer = setInterval(() => {
        if (playing && dynamic) {
          seek.value = (+seek.value + 1) % 48;
          draw();
        }
      }, 1000 / 24);
    })
    .catch(() => {
      if (view.isConnected) element(box, 'p', '喷泉图集读取失败');
    });
  return () => clearInterval(timer);
}

export function showSamples() {
  const panel = document.getElementById('samples'),
    box = document.getElementById('sample-view');
  const select = document.getElementById('sample-set');
  for (const [key, group] of Object.entries(groups)) select.add(new Option(group.title, key));
  let dispose;
  function render() {
    dispose?.();
    box.replaceChildren();
    if (!panel.open) return;
    const { kind, images } = groups[select.value];
    const find = (suffix) => source(images.find((path) => path.endsWith('/' + suffix)));
    if (kind === 'props') scene(box, find);
    if (kind === 'focus' || kind === 'sword') equipment(box, find, kind === 'sword');
    if (kind === 'fountain') dispose = fountain(box, find);
    const cards = element(box, 'div', '', { className: 'sample-cards' });
    for (const path of new Set(images)) {
      if (/\/(combinations-\d+x|(?:atelier|market)-(?:on|off)|native-loop-atlas|static)\.png$/.test(path))
        continue;
      const card =
        /\/(atoms|parts)\/.*(down-(face|hair)-raw|down-4x|\/raw)/.test(path) ||
        (kind === 'props' && !path.includes('/preview/'));
      const link = element(card ? cards : box, 'a', '', {
        href: source(path),
        target: '_blank',
        rel: 'noopener',
        className: card ? 'card' : '',
      });
      const img = element(link, 'img', '', { src: link.href, alt: path.split('/').pop() });
      if (/native-(role-comparison|hat-review)\.png$/.test(path)) img.id = 'native';
    }
  }
  panel.ontoggle = render;
  select.onchange = () => {
    history.replaceState(null, '', '#' + select.value);
    render();
  };
  function route() {
    const id = location.hash.slice(1);
    if (!Object.hasOwn(groups, id)) return;
    select.value = id;
    if (panel.open) render();
    else panel.open = true;
    panel.scrollIntoView();
  }
  window.addEventListener('hashchange', route);
  route();
}
