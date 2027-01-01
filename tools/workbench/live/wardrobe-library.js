export const names = {
  face: '面部',
  hair: '发型',
  hat: '帽子',
  coat: '上衣',
  skirt: '下装',
  socks: '袜子',
  shoes: '鞋子',
};
export function wardrobeRows(rows, open, originals, recipe) {
  const extra = [];
  const add = (value, name, run, preview, category = '城镇居民') =>
    extra.push({
      id: 'actor',
      value,
      name,
      run,
      category,
      builtin: true,
      ok: true,
      variant: '分件库',
      version: '搭配预览',
      preview: { kind: 'wardrobe', originals: originals?.['female-base'], ...preview, open },
    });
  add(recipe.source, recipe.name, 'closet-' + recipe.source, {
    look: recipe.source,
    reference: true,
    originals: originals?.[recipe.source],
  });
  for (const [id, look] of Object.entries(recipe.looks))
    if (look.candidate) add(id, look.name, 'closet-' + id, { look: id }, '试装候选');
  return extra;
}
function thumbnail(entry) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  canvas.setAttribute('aria-hidden', 'true');
  const [, , width, height] = entry.uv;
  const scale = 88 / Math.max(width, height);
  canvas.getContext('2d').drawImage(entry.texture, ...entry.uv,
    (96 - width * scale) / 2, (96 - height * scale) / 2, width * scale, height * scale);
  return canvas;
}

export function showParts(panel, lib, preset) {
  const rack = document.createElement('section');
  rack.className = 'wardLibrary';
  rack.setAttribute('aria-label', '试装部件');
  panel.append(rack);

  const slots = document.createElement('div');
  slots.className = 'wardSlots';
  const picker = document.createElement('div');
  picker.className = 'wardPicker';
  const status = document.createElement('small');
  status.setAttribute('role', 'status');
  rack.append(slots, picker, status);

  let custom = null;
  let opened;
  let generation = 0;
  const selected = () => custom ?? lib.looks[preset.value].slots;
  const customOption = new Option('自选搭配', 'custom');
  const parts = slot => lib.entries.filter(entry => entry.slot === slot);
  const optional = new Set(['hat', 'socks']);
  const title = (slot, id) => id === 'none' ? '无' : parts(slot).find(entry => entry.id === id)?.name ?? '体型默认';
  const notify = () => rack.dispatchEvent(new Event('input', { bubbles: true }));

  function apply(slot, id) {
    custom = { ...selected() };
    if (id === undefined) delete custom[slot];
    else custom[slot] = id;
    if (!customOption.parentNode) preset.add(customOption);
    preset.value = customOption.value;
    refresh();
    slots.querySelector('[data-slot="' + slot + '"]')?.focus({ preventScroll: true });
    notify();
  }

  function button(name, action) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = name;
    element.addEventListener('click', action);
    return element;
  }

  async function choices() {
    const request = ++generation;
    const slot = opened;
    picker.replaceChildren();
    status.textContent = '';
    if (!slot) return;
    const option = (name, id) => {
      const item = button(name, () => apply(slot, id));
      item.setAttribute('aria-pressed', String(selected()[slot] === id));
      picker.append(item);
      return item;
    };
    picker.append(button('恢复原装' + names[slot], () => apply(slot, lib.recipe.slots[slot])));
    if (optional.has(slot)) option('无', 'none');
    option('体型默认', undefined);
    const entries = parts(slot);
    status.textContent = '正在加载' + names[slot] + '…';
    await Promise.all(entries.map(async entry => {
      const item = option(entry.name, entry.id);
      item.disabled = true;
      try {
        const ready = await lib.loadPart(entry);
        if (request !== generation) return;
        if (!ready || !entry.texture) throw Error('分件素材缺失');
        item.prepend(thumbnail(entry));
        item.disabled = false;
      } catch {
        if (request === generation) item.append(' · 素材不可用');
      }
    }));
    if (request === generation) status.textContent = '';
  }

  function refresh() {
    const current = selected();
    slots.replaceChildren();
    for (const [slot, label] of Object.entries(names)) {
      const item = button(label + ' · ' + title(slot, current[slot]), () => {
        opened = opened === slot ? undefined : slot;
        refresh();
        slots.querySelector('[data-slot="' + slot + '"]')?.focus();
      });
      item.dataset.slot = slot;
      item.setAttribute('aria-expanded', String(slot === opened));
      slots.append(item);
    }
    void choices();
  }

  preset.addEventListener('input', () => {
    if (preset.value !== customOption.value) custom = null;
    if (!custom) customOption.remove();
    refresh();
  });
  refresh();
  return { slots: selected, get name() { return custom ? '自选搭配' : lib.looks[preset.value].name; } };
}
