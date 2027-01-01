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
export function showParts(panel, lib, preset) {
  const rack = document.createElement('div');
  rack.className = 'wardLibrary';
  rack.setAttribute('aria-label', '当前搭配部件');
  panel.append(rack);
  function refresh() {
    rack.replaceChildren();
    const slots = lib.looks[preset.value].slots;
    for (const key of Object.keys(names)) {
      const entry = lib.entries.find((e) => e.slot === key && e.id === slots[key]);
      if (!entry?.texture) continue;
      const cell = document.createElement('div'),
        thumb = document.createElement('canvas');
      const [, , w, h] = entry.uv,
        k = 96 / Math.max(w, h);
      thumb.width = thumb.height = 104;
      thumb
        .getContext('2d')
        .drawImage(entry.texture, ...entry.uv, 52 - (w * k) / 2, 52 - (h * k) / 2, w * k, h * k);
      const title = document.createElement('small');
      title.textContent = names[key];
      cell.append(thumb, title, document.createTextNode(entry.name));
      rack.append(cell);
    }
    if (!rack.childElementCount) rack.textContent = '使用角色原装部件';
  }
  preset.addEventListener('input', refresh);
  refresh();
}
