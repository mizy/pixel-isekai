export async function data(path) {
  if (window.studioFiles) {
    if (!window.studioFiles[path]) throw Error('缺少离线数据 ' + path);
    return structuredClone(window.studioFiles[path]);
  }
  const r = await fetch(path);
  if (!r.ok) throw Error('无法读取 ' + path);
  return r.json();
}
export function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d', { willReadFrequently: true });
}
export async function image(path, pixels = false) {
  const im = new Image();
  im.src = window.studioFiles?.[path] ?? path;
  await im.decode();
  if (pixels) {
    const ctx = surface(im.width, im.height);
    ctx.drawImage(im, 0, 0);
    im.pixels = ctx.getImageData(0, 0, im.width, im.height).data;
  }
  return im;
}
export function label(ctx, text, x, y, size = 16, color = '#d7e8ff', align = 'center') {
  ctx.font = '600 ' + size + 'px system-ui';
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
export function controls(panel) {
  function add(title, el) {
    const field = document.createElement('label');
    field.append(title, el);
    panel.append(field);
    return el;
  }
  return {
    select(title, options, id) {
      const el = add(title, document.createElement('select'));
      if (id) el.id = id;
      for (const [key, value] of Object.entries(options)) el.add(new Option(value, key));
      return el;
    },
    range(title, min, max, value) {
      const el = add(title, document.createElement('input'));
      el.type = 'range';
      el.min = min;
      el.max = max;
      el.value = value;
      return el;
    },
    button(title, click) {
      const el = document.createElement('button');
      el.textContent = title;
      el.onclick = click;
      panel.append(el);
      return el;
    },
  };
}
export function timeline(ui, clips, paint) {
  const select = ui.select(
    '动作',
    { '': '全部动作', ...Object.fromEntries(clips.map((c) => [c.id, c.name])) },
    'clip',
  );
  const chosen = () => (select.value ? clips.filter((c) => c.id === select.value) : clips.filter(c=>!c.manual));
  return {
    clips,
    setClips(next) {
      clips.splice(0,clips.length,...next);
      select.replaceChildren(new Option('全部动作',''),...clips.map(c=>new Option(c.name,c.id)));
    },
    get single(){return !!select.value},
    drawClip: paint,
    get duration() {
      return chosen().reduce((n, c) => n + c.duration, 0);
    },
    paint(ctx, t) {
      let seconds = Math.min(0.999999, t) * this.duration;
      for (const clip of chosen()) {
        if (seconds < clip.duration) {
          paint(ctx, clip, seconds / clip.duration);
          return clip.name;
        }
        seconds -= clip.duration;
      }
    },
  };
}
