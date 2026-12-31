const $ = (id) => document.getElementById(id);
const { catalog, items, live } = payload;
const records = new Map(items.map((d) => [d.id, d]));
const cache = new WeakMap();
function images(d) {
  if (!cache.has(d))
    cache.set(
      d,
      (d.frames || []).map((src) => {
        const im = new Image();
        im.src = src;
        return im;
      }),
    );
  return cache.get(d);
}
const mint = '#85f0c9',
  gold = '#ffcf86',
  muted = '#96aac8';
function paint(el, d, t) {
  const c = el.getContext('2d');
  c.clearRect(0, 0, 540, 340);
  function rect(x, y, w, h, col) {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  }
  function label(s, x, y, size = 22, col = 'white') {
    c.fillStyle = col;
    c.font = '600 ' + size + 'px system-ui';
    c.fillText(s, x, y);
  }
  if (!d) {
    label('等待首次生成', 189, 180);
    return;
  }
  const list = images(d);
  if (list.length) {
    const im = list[Math.floor(t * list.length) % list.length];
    if (im.naturalWidth) c.drawImage(im, 0, 0);
    if (d.clips && d.value === 'hero-four') {
      const clip = d.clips.find(({ start, count }) => t * list.length >= start && t * list.length < start + count);
      if (clip) {
        rect(210, 146, 120, 36, '#172437');
        c.textAlign = 'center';
        label(clip.name, 270, 172, 22, mint);
        c.textAlign = 'left';
      }
    }
  }
  if (d.path) {
    const p = d.path,
      q = (1 - Math.abs(t * 2 - 1)) * (p.length - 1),
      i = Math.min(p.length - 2, Math.floor(q));
    const [x, y] = p[i].map((v, j) => v + (p[i + 1][j] - v) * (q - i));
    c.beginPath();
    c.arc(x, y, 12, 0, 7);
    c.fillStyle = 'white';
    c.fill();
    label('FULL   /   ' + d.value.toUpperCase(), 18, 32, 17);
  }
  if (d.steps) {
    const phase = Math.floor(t * 4);
    d.steps.forEach((p, i) => {
      const y = 45 + i * 78,
        active = i <= phase;
      rect(36, y, 468, 62, active ? '#254958' : '#1b2a40');
      label(i < phase ? '✓' : '0' + (i + 1), 55, y + 40, 24, mint);
      label(p.hint, 118, y + 40, 23, active ? 'white' : muted);
    });
    label(phase === 3 ? d.states[7].lines[0] : '整备进度   ' + phase + ' / 3', 39, 315, 21, gold);
  }
  if (d.rows) {
    const max = Math.max(...d.rows.map((r) => r.total));
    label('三段连击期望伤害', 32, 42, 22);
    label(d.rows[0].name, 285, 42, 19, mint);
    label(d.rows[3].name, 406, 42, 19, gold);
    d.rows.forEach((r, i) => {
      const y = 80 + (i % 3) * 85 + (i >= 3 ? 29 : 0),
        len = (r.total / max) * 310;
      if (i < 3) label('Lv.' + r.level, 28, y + 30, 20, muted);
      rect(110, y, len, 17, i < 3 ? mint : gold);
      label(r.total.toFixed(1), 123 + len, y + 16, 18);
    });
  }
  if (d.positions) {
    const i = Math.min(d.positions.length - 1, Math.floor(t * d.positions.length)),
      p = d.positions[i];
    for (let j = 0; j < 10; j++) rect(20 + 50 * j, 110, 1, 160, '#36485f');
    for (let j = 0; j < 4; j++) rect(20, 115 + 50 * j, 500, 1, '#36485f');
    const mid = (p[0][0] + p[1][0]) / 2;
    p.forEach(([x, y, hp], k) => {
      const col = k ? gold : mint,
        bar = 30 + 256 * k;
      label(k ? '石像守护者' : '铁剑 · 主角', bar, 44, 21, col);
      label(Math.max(0, hp), bar + 157, 44, 21);
      rect(bar, 61, 215, 10, '#43506b');
      rect(bar, 61, (215 * Math.max(hp, 0)) / d.positions[0][k][2], 10, col);
      const X = 270 + (x - mid) * 2.2,
        Y = 187 + (y - 160) * 0.9;
      c.beginPath();
      c.arc(X, Y, k ? 24 : 14, 0, 7);
      c.fillStyle = col;
      c.fill();
      label(k ? 'B' : 'A', X - 7, Y + 7, 18, '#142033');
    });
    label('TICK   ' + i + ' / ' + d.result.ticks, 30, 306, 20, muted);
    label('结局  ' + (d.result.winner || '平局'), 360, 306, 20);
  }
}
function duration(d) {
  return d?.fps ? d.frames.length / d.fps : d?.positions ? d.positions.length / d.hz : 5;
}
let chosen,
  current,
  paused = false,
  base = 0;
const cards = [];
function tile(item, i) {
  const button = document.createElement('button');
  button.className = 'tile';
  button.innerHTML =
    '<canvas width="540" height="340"></canvas><div><div class="row"><strong></strong><em class="push"></em></div><small></small></div>';
  const d = records.get(item.id);
  button.querySelector('strong').textContent = item.title;
  button.querySelector('em').textContent = '0' + (i + 1) + '  ' + item.label;
  button.querySelector('small').textContent = d?.summary || '尚未生成';
  button.onclick = () => openItem(item);
  $('grid').append(button);
  cards.push({ button, item });
}
function refresh() {
  cards.length = 0;
  $('grid').replaceChildren();
  catalog.forEach(tile);
  $('filter').oninput();
}
$('filter').oninput = () => {
  for (const { item, button } of cards)
    button.hidden = ![item.id, item.label, item.title, records.get(item.id)?.summary, ...item.labels]
      .join(' ')
      .includes($('filter').value.trim());
};
function activeClip() {
  return current?.clips?.find((c) => c.id === $('clip').value);
}
function loopTime() {
  return activeClip()?.count / current?.fps || duration(current);
}
$('clip').onchange = () => {
  base = performance.now();
  $('seek').value = 0;
  paused = false;
  $('pause').textContent = '暂停';
};
function display(d) {
  $('clip').hidden = !d?.clips?.length;
  $('clip').replaceChildren(
    new Option('全部动作', ''),
    ...(d?.clips || []).map((c) => new Option(c.name, c.id)),
  );
  current = d;
  paused = false;
  base = performance.now();
  $('pause').textContent = '暂停';
  $('proof').textContent = d ? '已检查  ·  ' + d.run : '待生成';
  $('info').textContent = d?.check || '';
  $('description').textContent = d
    ? [chosen.labels[chosen.values.indexOf(d.value)], d.summary].join('　/　')
    : '';
  $('value').value = d?.value ?? chosen.values[0];
  $('raw').textContent = JSON.stringify(
    d ? { ...d, frames: undefined, positions: undefined } : null,
    null,
    2,
  );
  $('save').disabled = !d;
}
async function log() {
  const h = await (await fetch('/history')).json();
  $('history').replaceChildren(
    ...h
      .filter((x) => x.id === chosen.id)
      .map((x) => new Option((x.ok ? '✓ ' : '失败 ') + x.run + ' · ' + x.value, x.run)),
  );
  if (current) $('history').value = current.run;
}
async function openItem(item) {
  chosen = item;
  $('title').textContent = item.label + '工厂　/　' + item.title;
  $('field').textContent = item.field;
  $('value').replaceChildren(...item.values.map((x, i) => new Option(item.labels[i], x)));
  $('status').textContent = '';
  display(records.get(item.id));
  $('detail').showModal();
  if (live) await log();
}
$('history').onchange = async () => {
  const r = await (await fetch('/result/' + $('history').value)).json();
  if (r.error) {
    $('status').textContent = r.error;
    display(null);
  } else {
    display(r);
    $('status').textContent = '历史快照';
  }
};
$('run').onclick = async () => {
  const id = chosen.id,
    value = $('value').value;
  $('run').disabled = true;
  $('status').textContent = '生成中…';
  try {
    const r = await (
      await fetch('/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, value }),
      })
    ).json();
    if (r.error) throw Error(r.error);
    records.set(id, r);
    refresh();
    if (chosen.id === id) {
      display(r);
      $('status').textContent = '已生成独立候选';
      await log();
    }
  } catch (e) {
    $('status').textContent = e.message;
  } finally {
    $('run').disabled = false;
  }
};
$('save').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(current)], { type: 'application/json' }));
  a.download = current.id + '-' + current.run + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
};
$('close').onclick = () => $('detail').close();
$('pause').onclick = () => {
  paused = !paused;
  base = performance.now() - $('seek').value * loopTime();
  $('pause').textContent = paused ? '继续' : '暂停';
};
$('seek').oninput = () => {
  paused = true;
  $('pause').textContent = '继续';
};
$('mode').textContent = live ? 'LOCAL / 本地工作台' : 'OFFLINE / 实例展览';
$('controls').hidden = !live;
$('note').textContent = '选择卡片查看动作与检查依据。仿真使用实际坐标示意，技术检查与人工定稿分开记录。';
refresh();
let last = -99;
function draw(now) {
  if (now - last > 30) {
    last = now;
    if ($('detail').open) {
      const t = paused ? Number($('seek').value) / 1001 : ((now - base) / (1000 * loopTime())) % 1;
      if (!paused) $('seek').value = Math.round(t * 1000);
      const clip = activeClip();
      paint(
        $('big'),
        current,
        clip ? (clip.start + Math.floor(t * clip.count) + 0.5) / current.frames.length : t,
      );
      const n = clip?.count || current?.frames?.length || current?.positions?.length;
      $('count').textContent = n ? 1 + Math.floor(t * n) + ' / ' + n : '';
    } else
      for (const { button, item } of cards) {
        const d = records.get(item.id);
        if (!button.hidden) paint(button.firstChild, d, (now / (duration(d) * 1000)) % 1);
      }
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
